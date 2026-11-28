import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import { createHash } from 'crypto';
import { chromium, type Locator, type Page } from '@playwright/test';

export interface BehaviorValidationResult {
  valid: boolean;
  diagnostics: string[];
  checkedLocators: number;
  discoveryHash?: string;
}

export interface BehaviorLocatorStep {
  method: string;
  args: unknown[];
}

export interface BehaviorLocatorRecipe {
  steps: BehaviorLocatorStep[];
  expression: string;
  location: string;
  unresolvedReason?: string;
}

export interface BehaviorLocatorProbe {
  count: number;
  tagName?: string;
  disabled?: boolean;
  ariaDisabled?: boolean;
  readOnly?: boolean;
  contentEditable?: boolean;
  type?: string;
}

export type BehaviorProbe = (
  recipe: BehaviorLocatorRecipe,
) => Promise<BehaviorLocatorProbe>;

export function hashBehaviorDiscoveryArtifacts(
  selectorsFile: string,
  siteMapFile: string,
): string {
  return createHash('sha256')
    .update(fs.readFileSync(selectorsFile))
    .update(fs.readFileSync(siteMapFile))
    .digest('hex');
}

interface DiscoveredControl {
  tag?: string;
  selector?: string;
  id?: string;
  name?: string;
  type?: string;
  role?: string;
  label?: string;
  placeholder?: string;
  ariaLabel?: string;
  title?: string;
  testId?: string;
  alt?: string;
  href?: string;
  text?: string;
  disabled?: boolean;
  ariaDisabled?: boolean;
  readonly?: boolean;
  contentEditable?: boolean;
  multiple?: boolean;
}

interface LocatorAction {
  method: string;
  recipeKey: string;
  location: string;
}

interface ExtractedLocators {
  recipes: Map<string, BehaviorLocatorRecipe>;
  actions: LocatorAction[];
  diagnostics: string[];
}

const QUERY_METHODS = new Set([
  'getByRole',
  'getByLabel',
  'getByPlaceholder',
  'getByText',
  'getByTestId',
  'getByAltText',
  'getByTitle',
  'locator',
]);

const CHAIN_METHODS = new Set(['first', 'last', 'nth', 'filter']);

const ACTION_METHODS = new Set([
  'click',
  'dblclick',
  'fill',
  'type',
  'press',
  'check',
  'uncheck',
  'selectOption',
  'setInputFiles',
  'clear',
]);

const UNRESOLVED = Symbol('unresolved static expression');

type StaticValue = unknown | typeof UNRESOLVED;

function sourceLocation(node: ts.Node, source: ts.SourceFile, projectRoot: string): string {
  const position = source.getLineAndCharacterOfPosition(node.getStart(source));
  const relative = path.relative(projectRoot, source.fileName).split(path.sep).join('/');
  return `${relative}:${position.line + 1}:${position.character + 1}`;
}

function propertyName(name: ts.PropertyName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)) {
    return name.text;
  }
  return undefined;
}

function staticValue(
  node: ts.Expression,
  constants: Map<string, unknown>,
): StaticValue {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isIdentifier(node)) {
    if (node.text === 'undefined') return undefined;
    return constants.has(node.text) ? constants.get(node.text) : UNRESOLVED;
  }
  if (ts.isRegularExpressionLiteral(node)) {
    const literal = node.text;
    const lastSlash = literal.lastIndexOf('/');
    if (literal[0] !== '/' || lastSlash <= 0) return UNRESOLVED;
    try {
      return new RegExp(literal.slice(1, lastSlash), literal.slice(lastSlash + 1));
    } catch {
      return UNRESOLVED;
    }
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
    return staticValue(node.expression, constants);
  }
  if (ts.isPrefixUnaryExpression(node) && ts.isNumericLiteral(node.operand)) {
    const number = Number(node.operand.text);
    if (node.operator === ts.SyntaxKind.MinusToken) return -number;
    if (node.operator === ts.SyntaxKind.PlusToken) return number;
  }
  if (ts.isArrayLiteralExpression(node)) {
    const values = node.elements.map((element) =>
      ts.isExpression(element) ? staticValue(element, constants) : UNRESOLVED,
    );
    return values.some((value) => value === UNRESOLVED) ? UNRESOLVED : values;
  }
  if (ts.isObjectLiteralExpression(node)) {
    const result: Record<string, unknown> = {};
    for (const property of node.properties) {
      if (ts.isPropertyAssignment(property)) {
        const key = propertyName(property.name);
        const value = staticValue(property.initializer, constants);
        if (!key || value === UNRESOLVED) return UNRESOLVED;
        result[key] = value;
      } else if (ts.isShorthandPropertyAssignment(property)) {
        const key = property.name.text;
        if (!constants.has(key)) return UNRESOLVED;
        result[key] = constants.get(key);
      } else {
        return UNRESOLVED;
      }
    }
    return result;
  }
  return UNRESOLVED;
}

function isPageReference(node: ts.Expression): boolean {
  return (
    (ts.isIdentifier(node) && node.text === 'page') ||
    (ts.isPropertyAccessExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ThisKeyword &&
      node.name.text === 'page')
  );
}

function serializeRecipe(recipe: BehaviorLocatorRecipe): string {
  return JSON.stringify(recipe.steps, (_key, value: unknown) => {
    if (value instanceof RegExp) return { __regex: value.source, flags: value.flags };
    return value;
  });
}

function extractRecipe(
  node: ts.Expression,
  source: ts.SourceFile,
  projectRoot: string,
  constants: Map<string, unknown>,
): BehaviorLocatorRecipe | undefined {
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) {
    return undefined;
  }

  const method = node.expression.name.text;
  const queryMethod = QUERY_METHODS.has(method);
  const chainMethod = CHAIN_METHODS.has(method);
  if (!queryMethod && !chainMethod) return undefined;

  const owner = node.expression.expression;
  let baseSteps: BehaviorLocatorStep[] = [];
  if (queryMethod && !isPageReference(owner)) {
    const base = extractRecipe(owner, source, projectRoot, constants);
    if (!base) return undefined;
    baseSteps = base.steps;
  } else if (chainMethod) {
    const base = extractRecipe(owner, source, projectRoot, constants);
    if (!base) return undefined;
    baseSteps = base.steps;
  }

  const args: unknown[] = [];
  let unresolvedReason: string | undefined;
  for (const argument of node.arguments) {
    const value = staticValue(argument, constants);
    if (value === UNRESOLVED) {
      unresolvedReason = `arguments to ${method}() are not statically resolvable`;
      break;
    }
    args.push(value);
  }

  return {
    steps: [...baseSteps, { method, args }],
    expression: node.getText(source),
    location: sourceLocation(node, source, projectRoot),
    unresolvedReason,
  };
}

function collectConstants(source: ts.SourceFile): Map<string, unknown> {
  const constants = new Map<string, unknown>();
  const visit = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const value = staticValue(node.initializer, constants);
      if (value !== UNRESOLVED) constants.set(node.name.text, value);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return constants;
}

function extractLocators(
  source: string,
  specFile: string,
  projectRoot: string,
): ExtractedLocators {
  const sourceFile = ts.createSourceFile(specFile, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const constants = collectConstants(sourceFile);
  const variableRecipes = new Map<string, BehaviorLocatorRecipe>();
  const recipes = new Map<string, BehaviorLocatorRecipe>();
  const actions: LocatorAction[] = [];
  const diagnostics: string[] = [];

  const addRecipe = (recipe: BehaviorLocatorRecipe): string => {
    const key = serializeRecipe(recipe);
    if (!recipes.has(key)) recipes.set(key, recipe);
    return key;
  };

  const collectVariables = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const recipe = extractRecipe(node.initializer, sourceFile, projectRoot, constants);
      if (recipe) {
        variableRecipes.set(node.name.text, recipe);
        addRecipe(recipe);
      }
    }
    ts.forEachChild(node, collectVariables);
  };
  collectVariables(sourceFile);

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const recipe = extractRecipe(node, sourceFile, projectRoot, constants);
      if (recipe) addRecipe(recipe);

      const method = node.expression.name.text;
      if (ACTION_METHODS.has(method)) {
        const receiver = node.expression.expression;
        const actionRecipe =
          extractRecipe(receiver, sourceFile, projectRoot, constants) ||
          (ts.isIdentifier(receiver) ? variableRecipes.get(receiver.text) : undefined);
        if (actionRecipe) {
          actions.push({
            method,
            recipeKey: addRecipe(actionRecipe),
            location: sourceLocation(node, sourceFile, projectRoot),
          });
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  for (const recipe of recipes.values()) {
    if (recipe.unresolvedReason) {
      diagnostics.push(`${recipe.location}: ${recipe.unresolvedReason}: ${recipe.expression}`);
    }
  }

  return { recipes, actions, diagnostics };
}

function asControl(value: unknown): DiscoveredControl | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const control: DiscoveredControl = {};
  const stringFields: Array<keyof DiscoveredControl> = [
    'tag', 'selector', 'id', 'name', 'type', 'role', 'label', 'placeholder',
    'ariaLabel', 'title', 'testId', 'alt', 'href', 'text',
  ];
  for (const field of stringFields) {
    const item = record[field];
    if (typeof item === 'string') {
      Object.assign(control, { [field]: item });
    }
  }
  const booleanFields: Array<keyof DiscoveredControl> = [
    'disabled', 'ariaDisabled', 'readonly', 'contentEditable', 'multiple',
  ];
  for (const field of booleanFields) {
    const item = record[field];
    if (typeof item === 'boolean') Object.assign(control, { [field]: item });
  }
  return control;
}

function buildControls(selectors: unknown, siteMap: Record<string, unknown>): DiscoveredControl[] {
  if (!Array.isArray(selectors)) {
    throw new Error('selectors.json must contain an array of discovered elements.');
  }
  const controls = selectors.map(asControl).filter(
    (control): control is DiscoveredControl => Boolean(control),
  );

  const addTextControls = (field: string, tag: string, role: string): void => {
    const values = siteMap[field];
    if (!Array.isArray(values)) return;
    for (const value of values) {
      if (typeof value === 'string') controls.push({ tag, role, text: value });
    }
  };
  addTextControls('buttons', 'button', 'button');
  addTextControls('headings', 'h1', 'heading');

  if (Array.isArray(siteMap.links)) {
    for (const value of siteMap.links) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
      const link = value as Record<string, unknown>;
      controls.push({
        tag: 'a',
        role: 'link',
        text: typeof link.text === 'string' ? link.text : '',
        href: typeof link.href === 'string' ? link.href : undefined,
      });
    }
  }
  return controls;
}

function implicitRoles(control: DiscoveredControl): string[] {
  if (control.role) return control.role.toLowerCase().split(/\s+/);
  const tag = control.tag?.toLowerCase();
  const type = control.type?.toLowerCase();
  if (tag === 'button') return ['button'];
  if (tag === 'a' && control.href) return ['link'];
  if (tag === 'textarea') return ['textbox'];
  if (tag === 'select') return control.multiple ? ['listbox'] : ['combobox'];
  if (tag === 'input') {
    if (['button', 'submit', 'reset', 'image'].includes(type || '')) return ['button'];
    if (type === 'checkbox') return ['checkbox'];
    if (type === 'radio') return ['radio'];
    if (type === 'range') return ['slider'];
    if (type === 'number') return ['spinbutton'];
    if (type === 'hidden') return [];
    return ['textbox'];
  }
  if (/^h[1-6]$/.test(tag || '')) return ['heading'];
  return [];
}

function accessibleName(control: DiscoveredControl): string {
  return control.ariaLabel || control.label || control.text || control.name || '';
}

function normalizedText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function matchesExpected(actual: string, expected: unknown, exact: boolean): boolean {
  const normalized = normalizedText(actual);
  if (expected instanceof RegExp) {
    expected.lastIndex = 0;
    return expected.test(normalized);
  }
  if (typeof expected !== 'string') return false;
  if (exact) return normalized === expected;
  return normalized.toLocaleLowerCase().includes(normalizedText(expected).toLocaleLowerCase());
}

function cssMatchesControl(selector: string, control: DiscoveredControl): boolean {
  const trimmed = selector.trim();
  if (control.selector === trimmed) return true;

  const tagAndId = trimmed.match(/^([a-z][\w-]*)?#([\w-]+)$/i);
  if (tagAndId) {
    return (!tagAndId[1] || control.tag?.toLowerCase() === tagAndId[1].toLowerCase()) &&
      control.id === tagAndId[2];
  }

  const tag = trimmed.match(/^([a-z][\w-]*)$/i);
  if (tag) return control.tag?.toLowerCase() === tag[1].toLowerCase();

  const attributeSelector = trimmed.match(
    /^(?:([a-z][\w-]*))?\[(id|name|role|type|placeholder|aria-label|data-testid)=["']?([^"'\]]+)["']?\]$/i,
  );
  if (!attributeSelector) return false;
  if (attributeSelector[1] && control.tag?.toLowerCase() !== attributeSelector[1].toLowerCase()) {
    return false;
  }
  const field = attributeSelector[2].toLowerCase();
  const value = attributeSelector[3];
  const actual = field === 'aria-label'
    ? control.ariaLabel
    : field === 'data-testid'
      ? control.testId
      : control[field as keyof DiscoveredControl];
  return typeof actual === 'string' && actual === value;
}

function discoveryMatches(
  recipe: BehaviorLocatorRecipe,
  controls: DiscoveredControl[],
): DiscoveredControl[] {
  const query = recipe.steps.find((step) => QUERY_METHODS.has(step.method));
  if (!query) return [];
  const [first, second] = query.args;
  const options = second && typeof second === 'object'
    ? second as Record<string, unknown>
    : {};
  const exact = options.exact === true;

  switch (query.method) {
    case 'getByRole': {
      const role = typeof first === 'string' ? first.toLowerCase() : '';
      return controls.filter((control) =>
        implicitRoles(control).includes(role) &&
        (options.name === undefined || matchesExpected(accessibleName(control), options.name, exact)),
      );
    }
    case 'getByLabel':
      return controls.filter((control) =>
        [control.label, control.ariaLabel].some(
          (value) => typeof value === 'string' && matchesExpected(value, first, exact),
        ),
      );
    case 'getByPlaceholder':
      return controls.filter((control) =>
        typeof control.placeholder === 'string' && matchesExpected(control.placeholder, first, exact),
      );
    case 'getByText':
      return controls.filter((control) =>
        typeof control.text === 'string' && matchesExpected(control.text, first, exact),
      );
    case 'getByTestId':
      return controls.filter((control) => control.testId === first);
    case 'getByAltText':
      return controls.filter((control) =>
        typeof control.alt === 'string' && matchesExpected(control.alt, first, exact),
      );
    case 'getByTitle':
      return controls.filter((control) =>
        typeof control.title === 'string' && matchesExpected(control.title, first, exact),
      );
    case 'locator':
      return typeof first === 'string'
        ? controls.filter((control) => cssMatchesControl(first, control))
        : [];
    default:
      return [];
  }
}

function isDisambiguated(recipe: BehaviorLocatorRecipe): boolean {
  return recipe.steps.some((step) => ['first', 'last', 'nth'].includes(step.method));
}

function actionDiagnostic(
  action: LocatorAction,
  recipe: BehaviorLocatorRecipe,
  controls: DiscoveredControl[],
  probe?: BehaviorLocatorProbe,
): string | undefined {
  const controlDisabled = controls.some(
    (control) => control.disabled === true || control.ariaDisabled === true,
  ) || probe?.disabled === true || probe?.ariaDisabled === true;
  const controlReadOnly = controls.some((control) => control.readonly === true) ||
    probe?.readOnly === true;
  const tag = (probe?.tagName || controls[0]?.tag || '').toLowerCase();
  const type = (probe?.type || controls[0]?.type || '').toLowerCase();
  const controlEditable = probe?.contentEditable === true || controls.some(
    (control) => control.contentEditable === true,
  );
  const mutating = new Set(['click', 'dblclick', 'fill', 'type', 'press', 'check', 'uncheck', 'selectOption', 'setInputFiles', 'clear']);

  if (mutating.has(action.method) && controlDisabled) {
    return `${action.location}: ${action.method}() targets a disabled control: ${recipe.expression}`;
  }
  if (['fill', 'type', 'press', 'clear'].includes(action.method) && controlReadOnly) {
    return `${action.location}: ${action.method}() targets a readonly control: ${recipe.expression}`;
  }
  if (
    ['fill', 'type', 'clear'].includes(action.method) &&
    tag &&
    !['input', 'textarea'].includes(tag) &&
    !controlEditable
  ) {
    return `${action.location}: ${action.method}() targets a non-editable ${tag} control: ${recipe.expression}`;
  }
  if (['check', 'uncheck'].includes(action.method) && type && !['checkbox', 'radio'].includes(type)) {
    return `${action.location}: ${action.method}() targets a non-checkbox/radio control: ${recipe.expression}`;
  }
  if (action.method === 'selectOption' && tag && tag !== 'select') {
    return `${action.location}: selectOption() targets a non-select control: ${recipe.expression}`;
  }
  if ((action.method === 'click' || action.method === 'fill' || action.method === 'check') &&
      probe && probe.count > 1 && !isDisambiguated(recipe)) {
    return `${action.location}: ${action.method}() locator matches ${probe.count} controls and is ambiguous: ${recipe.expression}`;
  }
  return undefined;
}

export async function validateBehaviorSource(
  source: string,
  specFile: string,
  projectRoot: string,
  controls: DiscoveredControl[],
  probeLocator: BehaviorProbe,
): Promise<BehaviorValidationResult> {
  const extracted = extractLocators(source, specFile, projectRoot);
  const diagnostics = [...extracted.diagnostics];
  if (extracted.recipes.size === 0) {
    diagnostics.push('No statically resolvable Playwright locators were found; behavior cannot be validated.');
  }

  let checkedLocators = 0;
  const probeResults = new Map<string, BehaviorLocatorProbe>();
  for (const [key, recipe] of extracted.recipes) {
    if (recipe.unresolvedReason) continue;

    let probe: BehaviorLocatorProbe | undefined;
    try {
      probe = await probeLocator(recipe);
      probeResults.set(key, probe);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      diagnostics.push(`${recipe.location}: invalid or unresolvable locator ${recipe.expression}: ${detail}`);
      continue;
    }

    const matches = discoveryMatches(recipe, controls);
    if (matches.length === 0 && probe.count === 0) {
      diagnostics.push(
        `${recipe.location}: locator matched no discovered or live control: ${recipe.expression}`,
      );
      continue;
    }
    checkedLocators += 1;
  }

  for (const action of extracted.actions) {
    const recipe = extracted.recipes.get(action.recipeKey);
    if (!recipe || recipe.unresolvedReason) continue;
    const matches = discoveryMatches(recipe, controls);
    const issue = actionDiagnostic(
      action,
      recipe,
      matches,
      probeResults.get(action.recipeKey),
    );
    if (issue) diagnostics.push(issue);
  }

  return {
    valid: diagnostics.length === 0,
    diagnostics: [...new Set(diagnostics)],
    checkedLocators,
  };
}

function toLocator(root: Page | Locator, step: BehaviorLocatorStep): Locator {
  const first = step.args[0];
  const second = step.args[1];
  switch (step.method) {
    case 'getByRole':
      return root.getByRole(
        first as Parameters<Page['getByRole']>[0],
        second as Parameters<Page['getByRole']>[1],
      );
    case 'getByLabel':
      return root.getByLabel(
        first as Parameters<Page['getByLabel']>[0],
        second as Parameters<Page['getByLabel']>[1],
      );
    case 'getByPlaceholder':
      return root.getByPlaceholder(
        first as Parameters<Page['getByPlaceholder']>[0],
        second as Parameters<Page['getByPlaceholder']>[1],
      );
    case 'getByText':
      return root.getByText(
        first as Parameters<Page['getByText']>[0],
        second as Parameters<Page['getByText']>[1],
      );
    case 'getByTestId':
      return root.getByTestId(first as Parameters<Page['getByTestId']>[0]);
    case 'getByAltText':
      return root.getByAltText(
        first as Parameters<Page['getByAltText']>[0],
        second as Parameters<Page['getByAltText']>[1],
      );
    case 'getByTitle':
      return root.getByTitle(
        first as Parameters<Page['getByTitle']>[0],
        second as Parameters<Page['getByTitle']>[1],
      );
    case 'locator':
      return root.locator(
        first as Parameters<Page['locator']>[0],
        second as Parameters<Page['locator']>[1],
      );
    case 'first':
      return (root as Locator).first();
    case 'last':
      return (root as Locator).last();
    case 'nth':
      return (root as Locator).nth(first as number);
    case 'filter':
      return (root as Locator).filter(first as Parameters<Locator['filter']>[0]);
    default:
      throw new Error(`Unsupported locator method: ${step.method}`);
  }
}

async function probePageLocator(
  page: Page,
  recipe: BehaviorLocatorRecipe,
): Promise<BehaviorLocatorProbe> {
  let locator: Page | Locator = page;
  for (const step of recipe.steps) locator = toLocator(locator, step);
  const result = locator as Locator;
  const count = await result.count();
  if (count === 0) return { count };
  const element = await result.first().evaluate((node) => {
    const element = node as HTMLElement;
    const input = node as HTMLInputElement;
    return {
      tagName: node.tagName.toLowerCase(),
      disabled: 'disabled' in node && Boolean((node as HTMLButtonElement).disabled),
      ariaDisabled: node.getAttribute('aria-disabled') === 'true',
      readOnly: 'readOnly' in node && Boolean(input.readOnly),
      contentEditable: element.isContentEditable,
      type: 'type' in node ? String((node as HTMLInputElement).type || '') : '',
    };
  });
  return { count, ...element };
}

export async function validateGeneratedBehavior(
  specFile: string,
  artifactDirectory: string,
  targetUrl: string,
  projectRoot = process.cwd(),
): Promise<BehaviorValidationResult> {
  const absoluteRoot = path.resolve(projectRoot);
  const absoluteSpec = path.resolve(absoluteRoot, specFile);
  const selectorsFile = path.join(artifactDirectory, 'selectors.json');
  const siteMapFile = path.join(artifactDirectory, 'site-map.json');
  const diagnostics: string[] = [];

  for (const file of [absoluteSpec, selectorsFile, siteMapFile]) {
    if (!fs.existsSync(file)) diagnostics.push(`Required behavior-validation input is missing: ${file}.`);
  }
  if (diagnostics.length > 0) {
    return { valid: false, diagnostics, checkedLocators: 0 };
  }

  let selectors: unknown;
  let siteMap: Record<string, unknown>;
  try {
    selectors = JSON.parse(fs.readFileSync(selectorsFile, 'utf-8')) as unknown;
    const parsedSiteMap: unknown = JSON.parse(fs.readFileSync(siteMapFile, 'utf-8'));
    if (!parsedSiteMap || typeof parsedSiteMap !== 'object' || Array.isArray(parsedSiteMap)) {
      throw new Error('site-map.json must contain an object.');
    }
    siteMap = parsedSiteMap as Record<string, unknown>;
  } catch (error) {
    return {
      valid: false,
      diagnostics: [`Unable to read behavior discovery artifacts: ${error instanceof Error ? error.message : String(error)}`],
      checkedLocators: 0,
    };
  }

  let controls: DiscoveredControl[];
  try {
    controls = buildControls(selectors, siteMap);
  } catch (error) {
    return {
      valid: false,
      diagnostics: [error instanceof Error ? error.message : String(error)],
      checkedLocators: 0,
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(targetUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw new Error('Only HTTP(S) targets are supported.');
  } catch (error) {
    return {
      valid: false,
      diagnostics: [`Behavior validation requires a valid HTTP(S) target URL: ${error instanceof Error ? error.message : String(error)}`],
      checkedLocators: 0,
    };
  }

  const spec = fs.readFileSync(absoluteSpec, 'utf-8');
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(parsedUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 20000 });
    const result = await validateBehaviorSource(
      spec,
      absoluteSpec,
      absoluteRoot,
      controls,
      (recipe) => probePageLocator(page, recipe),
    );
    const discoveryHash = hashBehaviorDiscoveryArtifacts(selectorsFile, siteMapFile);
    return { ...result, discoveryHash };
  } catch (error) {
    return {
      valid: false,
      diagnostics: [`Read-only behavior probe failed for ${parsedUrl.toString()}: ${error instanceof Error ? error.message : String(error)}`],
      checkedLocators: 0,
      discoveryHash: hashBehaviorDiscoveryArtifacts(selectorsFile, siteMapFile),
    };
  } finally {
    if (browser) await browser.close();
  }
}
