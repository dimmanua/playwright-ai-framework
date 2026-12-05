import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

export interface GeneratedCodeValidationResult {
  valid: boolean;
  diagnostics: string[];
}

export interface GeneratedCodeAttemptResult {
  ok: boolean;
  output: string;
  wroteExpectedSpec: boolean;
}

export interface GenerateUntilValidOptions {
  maxAttempts: number;
  previousAttempts: number;
  initialTaskFile: string;
  initialDiagnostics: string[];
  createRetryTask(diagnostics: string[]): string;
  onAttempt(attempt: number): void;
  runGeneration(taskFile: string): Promise<GeneratedCodeAttemptResult>;
  validate(): GeneratedCodeValidationResult | Promise<GeneratedCodeValidationResult>;
  onFailure(attempt: number, diagnostics: string[]): void;
}

export interface GenerateUntilValidResult {
  attempts: number;
  validation: GeneratedCodeValidationResult;
}

export const DEFAULT_MAX_GENERATED_CODE_ATTEMPTS = 3;
export const REQUIRED_PLAYWRIGHT_FIXTURE = '../../fixtures/step-screenshot-fixture';

export function getMaxGeneratedCodeAttempts(): number {
  const configured = process.env.MAX_GENERATED_CODE_ATTEMPTS;
  if (configured === undefined || configured.trim() === '') {
    return DEFAULT_MAX_GENERATED_CODE_ATTEMPTS;
  }
  const value = Number(configured);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(
      `[VALIDATION] MAX_GENERATED_CODE_ATTEMPTS must be a positive integer; received "${configured}".`,
    );
  }
  return value;
}

export async function generateUntilValid(
  options: GenerateUntilValidOptions,
): Promise<GenerateUntilValidResult> {
  let attempts = options.previousAttempts;
  let diagnostics = options.initialDiagnostics;

  while (attempts < options.maxAttempts) {
    const taskFile = attempts === 0 && diagnostics.length === 0
      ? options.initialTaskFile
      : options.createRetryTask(diagnostics);
    attempts += 1;
    options.onAttempt(attempts);

    const generation = await options.runGeneration(taskFile);
    if (!generation.ok) {
      diagnostics = [`Qwen invocation failed: ${generation.output.slice(-4000)}`];
    } else if (!generation.wroteExpectedSpec) {
      diagnostics = ['Qwen did not write the expected generated Playwright spec.'];
    } else {
      const validation = await options.validate();
      if (validation.valid) return { attempts, validation };
      diagnostics = validation.diagnostics;
    }

    options.onFailure(attempts, diagnostics);
  }

  throw new Error(
    `[VALIDATION] Generated Playwright code failed validation after ${attempts}/${options.maxAttempts} ` +
    `Qwen attempts. No Playwright tests were run. ${diagnostics.slice(0, 8).join(' | ')}`,
  );
}

function formatDiagnostic(
  diagnostic: ts.Diagnostic,
  projectRoot: string,
): string {
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');
  if (!diagnostic.file || diagnostic.start === undefined) {
    return `TS${diagnostic.code}: ${message}`;
  }
  const position = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);
  const relativePath = path.relative(projectRoot, diagnostic.file.fileName).split(path.sep).join('/');
  return `${relativePath}:${position.line + 1}:${position.character + 1}: TS${diagnostic.code}: ${message}`;
}

function namedImports(
  declaration: ts.ImportDeclaration,
  moduleName: string,
): Map<string, string> {
  const names = new Map<string, string>();
  if (
    !ts.isStringLiteral(declaration.moduleSpecifier) ||
    declaration.moduleSpecifier.text !== moduleName ||
    !declaration.importClause ||
    !declaration.importClause.namedBindings ||
    !ts.isNamedImports(declaration.importClause.namedBindings)
  ) {
    return names;
  }
  for (const element of declaration.importClause.namedBindings.elements) {
    names.set(element.propertyName?.text || element.name.text, element.name.text);
  }
  return names;
}

function hasCallTo(sourceFile: ts.SourceFile, localName: string, allowMemberCall: boolean): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      if (ts.isIdentifier(node.expression) && node.expression.text === localName) {
        found = true;
      } else if (
        allowMemberCall &&
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === localName
      ) {
        found = true;
      }
    }
    if (!found) ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

export function validateGeneratedSpecSource(
  source: string,
  specFile: string,
  projectRoot: string,
): string[] {
  const diagnostics: string[] = [];
  const sourceFile = ts.createSourceFile(
    specFile,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const syntaxCheck = ts.transpileModule(source, {
    fileName: specFile,
    compilerOptions: { target: ts.ScriptTarget.Latest, module: ts.ModuleKind.CommonJS },
    reportDiagnostics: true,
  });
  for (const diagnostic of syntaxCheck.diagnostics || []) {
    if (diagnostic.category !== ts.DiagnosticCategory.Error) continue;
    diagnostics.push(formatDiagnostic(diagnostic, projectRoot));
  }

  const imports = sourceFile.statements.filter(ts.isImportDeclaration);
  const fixtureImports = imports
    .map((declaration) => namedImports(declaration, REQUIRED_PLAYWRIGHT_FIXTURE))
    .filter((names) => names.size > 0);
  const testName = fixtureImports
    .map((names) => names.get('test'))
    .find((name): name is string => Boolean(name));
  const expectName = fixtureImports
    .map((names) => names.get('expect'))
    .find((name): name is string => Boolean(name));

  if (!testName || !expectName) {
    diagnostics.push(
      `Generated spec must import both "test" and "expect" from "${REQUIRED_PLAYWRIGHT_FIXTURE}".`,
    );
  }

  const fixtureResolution = ts.resolveModuleName(
    REQUIRED_PLAYWRIGHT_FIXTURE,
    specFile,
    ts.getDefaultCompilerOptions(),
    ts.sys,
  ).resolvedModule;
  if (!fixtureResolution || !fs.existsSync(fixtureResolution.resolvedFileName)) {
    diagnostics.push(
      `Required Playwright fixture cannot be resolved from ${path.relative(projectRoot, specFile)}.`,
    );
  }

  if (testName && !hasCallTo(sourceFile, testName, false)) {
    diagnostics.push('Generated spec must declare at least one active Playwright test.');
  }
  if (expectName && !hasCallTo(sourceFile, expectName, true)) {
    diagnostics.push('Generated spec must contain at least one Playwright assertion.');
  }

  const testTitles = extractTestTitles(sourceFile, testName!);
  for (const title of testTitles) {
    const match = title.match(/^\[(TC-\d+)\]/);
    if (!match) {
      const tcMatch = title.match(/(TC-\d+)/);
      if (tcMatch) {
        const tcRef = tcMatch[1];
        diagnostics.push(
          `Test title for ${tcRef} must begin with [${tcRef}] followed by a descriptive title.`,
        );
      } else {
        diagnostics.push(
          'Test title must begin with [TC-###] followed by a descriptive title.',
        );
      }
    }
  }

  return diagnostics;
}

/**
 * Extract string literal titles from `test('title', ...)` calls.
 */
function extractTestTitles(sourceFile: ts.SourceFile, testName: string): string[] {
  const titles: string[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      let isTestCall = false;

      if (ts.isIdentifier(node.expression) && node.expression.text === testName) {
        isTestCall = true;
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        ts.isIdentifier(node.expression.expression) &&
        node.expression.expression.text === testName
      ) {
        isTestCall = true;
      }

      if (isTestCall && node.arguments.length > 0) {
        const firstArg = node.arguments[0];
        if (ts.isStringLiteral(firstArg) || ts.isNoSubstitutionTemplateLiteral(firstArg)) {
          titles.push(firstArg.text);
        }
      }
    }

    ts.forEachChild(node, visit);
  };

  ts.forEachChild(sourceFile, visit);
  return titles;
}

export function validateGeneratedCode(
  specFile: string,
  projectRoot = process.cwd(),
): GeneratedCodeValidationResult {
  const absoluteRoot = path.resolve(projectRoot);
  const absoluteSpec = path.resolve(absoluteRoot, specFile);
  if (!fs.existsSync(absoluteSpec)) {
    return {
      valid: false,
      diagnostics: [`Expected generated Playwright spec does not exist: ${path.relative(absoluteRoot, absoluteSpec)}.`],
    };
  }

  const source = fs.readFileSync(absoluteSpec, 'utf-8');
  const diagnostics = validateGeneratedSpecSource(source, absoluteSpec, absoluteRoot);
  const configPath = ts.findConfigFile(absoluteRoot, ts.sys.fileExists, 'tsconfig.json');
  if (!configPath) {
    diagnostics.push(`TypeScript project configuration was not found under ${absoluteRoot}.`);
    return { valid: false, diagnostics };
  }

  const config = ts.readConfigFile(configPath, ts.sys.readFile);
  if (config.error) {
    diagnostics.push(formatDiagnostic(config.error, absoluteRoot));
    return { valid: false, diagnostics };
  }

  const parsedConfig = ts.parseJsonConfigFileContent(
    config.config,
    ts.sys,
    path.dirname(configPath),
  );
  diagnostics.push(...parsedConfig.errors.map((diagnostic) => formatDiagnostic(diagnostic, absoluteRoot)));
  if (parsedConfig.errors.length > 0) {
    return { valid: false, diagnostics };
  }

  const program = ts.createProgram(parsedConfig.fileNames, parsedConfig.options);
  diagnostics.push(
    ...ts.getPreEmitDiagnostics(program)
      .filter((diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error)
      .map((diagnostic) => formatDiagnostic(diagnostic, absoluteRoot)),
  );

  return { valid: diagnostics.length === 0, diagnostics };
}
