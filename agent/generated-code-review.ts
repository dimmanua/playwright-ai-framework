import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

export type GeneratedCodeReviewClassification = 'APPROVED' | 'REQUIRES_REWORK';

export interface GeneratedCodeReviewFinding {
  category: 'selectors' | 'assertions' | 'maintainability' | 'duplication' | 'fixture_usage' | 'anti_patterns' | 'title_format';
  message: string;
  testTitle?: string;
}

export interface GeneratedCodeReviewResult {
  classification: GeneratedCodeReviewClassification;
  specFile: string;
  specHash: string;
  iteration: number;
  findings: GeneratedCodeReviewFinding[];
  reviewedAt: string;
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function callsIn(node: ts.Node, predicate: (call: ts.CallExpression) => boolean): ts.CallExpression[] {
  const calls: ts.CallExpression[] = [];
  const visit = (current: ts.Node): void => {
    if (ts.isCallExpression(current) && predicate(current)) calls.push(current);
    ts.forEachChild(current, visit);
  };
  visit(node);
  return calls;
}

function callName(call: ts.CallExpression): string {
  if (ts.isIdentifier(call.expression)) return call.expression.text;
  if (ts.isPropertyAccessExpression(call.expression)) return call.expression.name.text;
  return '';
}

function stringArgument(node: ts.Node | undefined): string | undefined {
  return node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : undefined;
}

function testDeclarations(sourceFile: ts.SourceFile): Array<{ title: string; node: ts.CallExpression }> {
  return callsIn(sourceFile, (call) => {
    const expr = call.expression;
    if (ts.isIdentifier(expr)) return expr.text === 'test' || expr.text === 'it';
    return ts.isPropertyAccessExpression(expr) &&
      (expr.expression.getText(sourceFile) === 'test' || expr.expression.getText(sourceFile) === 'it') &&
      ['only', 'skip', 'fixme'].includes(expr.name.text);
  }).flatMap((node) => {
    const title = stringArgument(node.arguments[0]);
    return title ? [{ title, node }] : [];
  });
}

/**
 * Validates that generated test titles strictly follow the `[TC-###]` prefix format.
 *
 * Accepts: `[TC-\d+]` followed by a space and description (e.g. `[TC-001] Describe the test scenario`).
 * Rejects:
 *   - `TC-###:` (missing brackets, colon variant)
 *   - `TC-###` (missing brackets)
 *   - `[TC-###` (missing closing bracket)
 *   - Any title that does not begin with `[TC-\d+] `.
 *
 * Also verifies that every expected `testCaseId` appears in the generated code with a valid title.
 */
export function validateTestTitles(
  generatedCode: string,
  testCaseIds: string[],
): GeneratedCodeReviewFinding[] {
  const findings: GeneratedCodeReviewFinding[] = [];

  // Extract all test() call titles from the generated code
  const testTitleRegex = /test\((?:'([^']*)'|"([^"]*)")/g;
  let match: RegExpExecArray | null;

  while ((match = testTitleRegex.exec(generatedCode)) !== null) {
    const title = match[1] ?? match[2] ?? '';

    // Valid format: starts with [TC-<digits>] followed by a space and description
    const validTitlePattern = /^\[TC-\d+\] .+/;
    if (!validTitlePattern.test(title)) {
      let finding: GeneratedCodeReviewFinding;

      if (title.startsWith('TC-')) {
        finding = {
          category: 'title_format',
          message: 'Test title is missing square brackets around the TC ID. Expected format: "[TC-001] Describe the test scenario".',
          testTitle: title,
        };
      } else if (title.includes('TC-')) {
        finding = {
          category: 'title_format',
          message: 'TC ID must appear at the very start of the title with square brackets.',
          testTitle: title,
        };
      } else {
        finding = {
          category: 'title_format',
          message: 'Test title must begin with [TC-###] prefix (e.g. "[TC-001] Describe the test scenario").',
          testTitle: title,
        };
      }

      findings.push(finding);
    }
  }

  // Verify all expected testCaseIds appear in the generated code with valid titles
  const extractedIds = new Set<string>();
  const tcIdRegex = /\[TC-(\d+)\]/g;
  let tcMatch: RegExpExecArray | null;
  while ((tcMatch = tcIdRegex.exec(generatedCode)) !== null) {
    extractedIds.add(`TC-${tcMatch[1]}`);
  }

  for (const expectedId of testCaseIds) {
    const normalizedId = expectedId.toUpperCase();
    if (!extractedIds.has(normalizedId)) {
      findings.push({
        category: 'title_format',
        message: `Expected test case ${normalizedId} not found in generated code.`,
      });
    }
  }

  return findings;
}

export function reviewGeneratedCode(
  source: string,
  specFile: string,
  iteration: number,
  testCaseIds: string[] = [],
): GeneratedCodeReviewResult {
  const findings: GeneratedCodeReviewFinding[] = [];
  const parsed = ts.createSourceFile(specFile, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const imports = parsed.statements.filter(ts.isImportDeclaration);
  const fixtureImport = imports.find((declaration) =>
    ts.isStringLiteral(declaration.moduleSpecifier) &&
    declaration.moduleSpecifier.text === '../../fixtures/step-screenshot-fixture',
  );
  if (!fixtureImport?.importClause?.namedBindings || !ts.isNamedImports(fixtureImport.importClause.namedBindings)) {
    findings.push({ category: 'fixture_usage', message: 'Import test and expect from the required step-screenshot fixture.' });
  } else {
    const importsByName = new Set(fixtureImport.importClause.namedBindings.elements.map((element) => element.propertyName?.text || element.name.text));
    if (!importsByName.has('test') || !importsByName.has('expect')) {
      findings.push({ category: 'fixture_usage', message: 'The required fixture import must provide both test and expect.' });
    }
  }
  if (imports.some((declaration) => ts.isStringLiteral(declaration.moduleSpecifier) && declaration.moduleSpecifier.text === '@playwright/test')) {
    findings.push({ category: 'fixture_usage', message: 'Do not bypass the project step-screenshot fixture by importing @playwright/test directly.' });
  }

  const tests = testDeclarations(parsed);
  const titles = new Map<string, string>();
  const bodies = new Map<string, string>();
  for (const test of tests) {
    const normalized = test.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const prior = titles.get(normalized);
    if (prior) {
      findings.push({ category: 'duplication', message: `Duplicate test title also declared as "${prior}".`, testTitle: test.title });
    } else {
      titles.set(normalized, test.title);
    }
    const body = test.node.arguments[1]?.getText(parsed).replace(/\s+/g, ' ').trim();
    if (body) {
      const previousBody = bodies.get(body);
      if (previousBody) {
        findings.push({ category: 'duplication', message: `Test body duplicates "${previousBody}".`, testTitle: test.title });
      } else {
        bodies.set(body, test.title);
      }
    }
    if (!callsIn(test.node, (call) => callName(call) === 'expect').length) {
      findings.push({ category: 'assertions', message: 'Test contains no expect assertion.', testTitle: test.title });
    }
    if (/\b(?:appropriate(?:ly)?|as needed|works as expected|somehow)\b/i.test(test.node.getText(parsed))) {
      findings.push({ category: 'maintainability', message: 'Test contains vague behavior or intent that is difficult to maintain.', testTitle: test.title });
    }
  }
  if (tests.length === 0) findings.push({ category: 'assertions', message: 'Spec declares no test cases.' });

  for (const call of callsIn(parsed, () => true)) {
    const expression = call.expression.getText(parsed);
    const selector = stringArgument(call.arguments[0]);
    if (selector && /^(?:div|span|button|input|a)(?:\s+.*)?$/i.test(selector) && /\.locator$/.test(expression)) {
      findings.push({ category: 'selectors', message: `Broad, unscoped locator("${selector}") is brittle; use a role, label, test ID, or scoped locator.` });
    }
    if (/^(?:page|this\.page)\.locator$/.test(expression) && selector && /:nth-(?:child|of-type)|\[\d+\]/i.test(selector)) {
      findings.push({ category: 'selectors', message: `Positional CSS selector "${selector}" is brittle; scope by semantic identity.` });
    }
  }

  const antiPatterns: Array<[RegExp, string]> = [
    [/\b(?:test|it)\s*\.\s*only\s*\(/, 'Remove test.only so the full suite executes.'],
    [/\b(?:test|it)\s*\.\s*(?:skip|fixme)\s*\(/, 'Do not skip or mark an approved Test Case as fixme.'],
    [/\bpage\s*\.\s*pause\s*\(/, 'Remove page.pause from generated automation.'],
    [/\bwaitForTimeout\s*\(/, 'Replace fixed sleeps with condition-based Playwright waits.'],
    [/\bforce\s*:\s*true\b/, 'Avoid forced actions; resolve the locator, state, or interaction issue.'],
    [/\bevaluate\s*\(/, 'Avoid page.evaluate for user behavior; use Playwright locators and actions.'],
  ];
  for (const [pattern, message] of antiPatterns) {
    if (pattern.test(source)) findings.push({ category: 'anti_patterns', message });
  }

  // Validate test title format and expected TC IDs
  const titleFindings = validateTestTitles(source, testCaseIds);
  findings.push(...titleFindings);

  const lines = source.split(/\r?\n/).length;
  if (lines > 900) findings.push({ category: 'maintainability', message: `Spec has ${lines} lines; split or simplify the generated implementation.` });
  const hash = sha256(source);
  return {
    classification: findings.length === 0 ? 'APPROVED' : 'REQUIRES_REWORK',
    specFile: specFile.replace(/\\/g, '/'),
    specHash: hash,
    iteration,
    findings,
    reviewedAt: new Date().toISOString(),
  };
}

export function saveGeneratedCodeReviewReport(
  reportFile: string,
  history: GeneratedCodeReviewResult[],
): void {
  const latest = history[history.length - 1];
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  const sections = history.flatMap((entry) => [
    `## Review ${entry.iteration}: ${entry.classification}`,
    '',
    `- Spec: \`${entry.specFile}\``,
    `- SHA-256: \`${entry.specHash}\``,
    `- Reviewed: ${entry.reviewedAt}`,
    ...(entry.findings.length
      ? entry.findings.map((finding) => `- **${finding.category}${finding.testTitle ? ` / ${finding.testTitle}` : ''}:** ${finding.message}`)
      : ['- No findings.']),
    '',
  ]);
  fs.writeFileSync(reportFile, [
    '# Generated Code Review Report',
    '',
    `**Classification:** ${latest?.classification || 'NOT REVIEWED'}`,
    `**Spec:** ${latest?.specFile || 'N/A'}`,
    `**SHA-256:** ${latest?.specHash || 'N/A'}`,
    '',
    ...sections,
  ].join('\n'), 'utf-8');
}
