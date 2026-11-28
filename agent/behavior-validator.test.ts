import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  BehaviorLocatorRecipe,
  BehaviorProbe,
  hashBehaviorDiscoveryArtifacts,
  validateGeneratedBehavior,
  validateBehaviorSource,
} from './behavior-validator';

const specFile = `${process.cwd()}/tests/generated/behavior-validation/validation.spec.ts`;
const projectRoot = process.cwd();

async function validate(
  source: string,
  controls: Array<Record<string, unknown>>,
  probe: BehaviorProbe,
) {
  return validateBehaviorSource(source, specFile, projectRoot, controls, probe);
}

function probeWith(
  result: (recipe: BehaviorLocatorRecipe) => { count: number; tagName?: string; disabled?: boolean; readOnly?: boolean },
): BehaviorProbe {
  return async (recipe) => result(recipe);
}

async function main(): Promise<void> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-behavior-hash-'));
  try {
    const selectorsFile = path.join(tempDir, 'selectors.json');
    const siteMapFile = path.join(tempDir, 'site-map.json');
    fs.writeFileSync(selectorsFile, '[{"tag":"button"}]');
    fs.writeFileSync(siteMapFile, '{"buttons":["Save"]}');
    const initialHash = hashBehaviorDiscoveryArtifacts(selectorsFile, siteMapFile);
    assert.strictEqual(
      hashBehaviorDiscoveryArtifacts(selectorsFile, siteMapFile),
      initialHash,
      'unchanged discovery artifacts must have a stable resume hash',
    );
    fs.writeFileSync(selectorsFile, '[{"tag":"button","text":"Save"}]');
    assert.notStrictEqual(
      hashBehaviorDiscoveryArtifacts(selectorsFile, siteMapFile),
      initialHash,
      'changed discovery artifacts must invalidate a prior behavior result',
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }

  const missingInputsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-behavior-inputs-'));
  try {
    const missingInputs = await validateGeneratedBehavior(
      path.join(missingInputsDir, 'missing.spec.ts'),
      missingInputsDir,
      'https://example.test/',
      projectRoot,
    );
    assert.strictEqual(missingInputs.valid, false);
    assert.strictEqual(missingInputs.checkedLocators, 0);
    assert.ok(missingInputs.diagnostics.some((item) => item.includes('Required behavior-validation input is missing')));
  } finally {
    fs.rmSync(missingInputsDir, { recursive: true, force: true });
  }

  const malformedInputsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-behavior-malformed-'));
  try {
    const spec = path.join(malformedInputsDir, 'validation.spec.ts');
    fs.writeFileSync(spec, `test('has locator', async ({ page }) => { await page.getByRole('button', { name: 'Save' }).click(); });`);
    fs.writeFileSync(path.join(malformedInputsDir, 'selectors.json'), '{invalid');
    fs.writeFileSync(path.join(malformedInputsDir, 'site-map.json'), '{}');
    const malformedInputs = await validateGeneratedBehavior(
      spec,
      malformedInputsDir,
      'https://example.test/',
      projectRoot,
    );
    assert.strictEqual(malformedInputs.valid, false);
    assert.ok(malformedInputs.diagnostics.some((item) => item.includes('Unable to read behavior discovery artifacts')));
  } finally {
    fs.rmSync(malformedInputsDir, { recursive: true, force: true });
  }

  const validSource = [
    `import { test, expect } from '@playwright/test';`,
    `test('uses a discovered control', async ({ page }) => {`,
    `  await page.getByRole('button', { name: 'Find my color?' }).click();`,
    `  await expect(page.getByRole('heading', { name: 'Results' })).toBeVisible();`,
    `});`,
  ].join('\n');
  const valid = await validate(
    validSource,
    [
      { tag: 'button', text: 'Find my color?' },
      { tag: 'h1', text: 'Results' },
    ],
    probeWith((recipe) => ({
      count: recipe.steps.some((step) => JSON.stringify(step.args).includes('Find my color?')) ? 1 : 0,
      tagName: 'button',
    })),
  );
  assert.strictEqual(valid.valid, true, valid.diagnostics.join('\n'));
  assert.strictEqual(valid.checkedLocators, 2);

  const multipleSelect = await validate(
    `test('selects from multi-select', async ({ page }) => { await page.getByRole('listbox', { name: 'Topics' }).selectOption('qa'); });`,
    [{ tag: 'select', label: 'Topics', multiple: true }],
    probeWith(() => ({ count: 0, tagName: 'select' })),
  );
  assert.strictEqual(multipleSelect.valid, true, multipleSelect.diagnostics.join('\n'));

  const missingLocator = await validate(
    `test('bad control', async ({ page }) => { await page.getByRole('button', { name: 'Primary' }).click(); });`,
    [{ tag: 'button', text: 'Find Location' }],
    probeWith(() => ({ count: 0 })),
  );
  assert.strictEqual(missingLocator.valid, false);
  assert.ok(missingLocator.diagnostics.some((item) => item.includes('matched no discovered or live control')));

  const unknownCss = await validate(
    `test('unknown CSS selector', async ({ page }) => { await page.locator('[data-testid=\"missing\"]').click(); });`,
    [{ tag: 'button', testId: 'save' }],
    probeWith(() => ({ count: 0 })),
  );
  assert.strictEqual(unknownCss.valid, false);
  assert.ok(unknownCss.diagnostics.some((item) => item.includes('matched no discovered or live control')));

  const disabledAction = await validate(
    `test('disabled action', async ({ page }) => { await page.getByRole('button', { name: 'Save' }).click(); });`,
    [{ tag: 'button', text: 'Save', disabled: true }],
    probeWith(() => ({ count: 1, tagName: 'button', disabled: true })),
  );
  assert.strictEqual(disabledAction.valid, false);
  assert.ok(disabledAction.diagnostics.some((item) => item.includes('targets a disabled control')));

  const readonlyAction = await validate(
    `test('readonly mutation', async ({ page }) => { await page.getByLabel('Email').fill('x@example.test'); });`,
    [{ tag: 'input', label: 'Email', readonly: true }],
    probeWith(() => ({ count: 1, tagName: 'input', readOnly: true })),
  );
  assert.strictEqual(readonlyAction.valid, false);
  assert.ok(readonlyAction.diagnostics.some((item) => item.includes('targets a readonly control')));

  const unresolved = await validate(
    [
      `test('dynamic locator', async ({ page }) => {`,
      `  const name = getControlName();`,
      `  await page.getByRole('button', { name }).click();`,
      `});`,
    ].join('\n'),
    [{ tag: 'button', text: 'Save' }],
    probeWith(() => ({ count: 1, tagName: 'button' })),
  );
  assert.strictEqual(unresolved.valid, false);
  assert.ok(unresolved.diagnostics.some((item) => item.includes('not statically resolvable')));

  const invalidSelector = await validate(
    `test('invalid CSS', async ({ page }) => { await page.locator('[').click(); });`,
    [],
    async () => {
      throw new Error('Invalid selector');
    },
  );
  assert.strictEqual(invalidSelector.valid, false);
  assert.ok(invalidSelector.diagnostics.some((item) => item.includes('Invalid selector')));

  console.log('Behavior validator tests passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
