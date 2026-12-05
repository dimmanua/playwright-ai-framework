import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  generateUntilValid,
  REQUIRED_PLAYWRIGHT_FIXTURE,
  validateGeneratedCode,
  validateGeneratedSpecSource,
} from './generated-code-validator';

async function main(): Promise<void> {
  const projectRoot = process.cwd();
  const specFile = path.join(
    projectRoot,
    'tests',
    'generated',
    'validation-unit',
    'validation-unit.spec.ts',
  );
  const validSource = [
    `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';`,
    '',
    `test('[TC-001] validates visible behavior', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    '});',
  ].join('\n');

  assert.deepStrictEqual(
    validateGeneratedSpecSource(validSource, specFile, projectRoot),
    [],
  );
  assert.ok(
    validateGeneratedSpecSource(
      `${validSource}\nconst broken: = true;`,
      specFile,
      projectRoot,
    ).some((diagnostic) => diagnostic.includes('TS')),
    'syntax errors must be rejected',
  );
  assert.ok(
    validateGeneratedSpecSource(
      `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('no assertion', () => {});`,
      specFile,
      projectRoot,
    ).some((diagnostic) => diagnostic.includes('assertion')),
    'specs without assertions must be rejected',
  );
  assert.ok(
    validateGeneratedSpecSource(
      `import { test, expect } from './missing-fixture';\ntest('unresolved fixture', () => expect(true).toBe(true));`,
      specFile,
      projectRoot,
    ).some((diagnostic) => diagnostic.includes('must import both "test" and "expect"')),
    'specs must use the required Playwright fixture',
  );

  // --- Title contract tests ---

  // PASS: title begins with [TC-001]
  assert.deepStrictEqual(
    validateGeneratedSpecSource(
      `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('[TC-001] Login succeeds', async ({ page }) => { expect(true).toBe(true); });`,
      specFile,
      projectRoot,
    ),
    [],
    'title [TC-001] Login succeeds must be accepted',
  );

  // FAIL: title starts with TC-001: (colon instead of bracket)
  assert.ok(
    validateGeneratedSpecSource(
      `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('TC-001: Login succeeds', async ({ page }) => { expect(true).toBe(true); });`,
      specFile,
      projectRoot,
    ).some((d) => d.includes('[TC-001]')),
    'title TC-001: Login succeeds must be rejected',
  );

  // FAIL: title starts with TC-001 (no brackets)
  assert.ok(
    validateGeneratedSpecSource(
      `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('TC-001 Login succeeds', async ({ page }) => { expect(true).toBe(true); });`,
      specFile,
      projectRoot,
    ).some((d) => d.includes('[TC-001]')),
    'title TC-001 Login succeeds must be rejected',
  );

  // FAIL: title has no TC prefix at all
  assert.ok(
    validateGeneratedSpecSource(
      `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('Login succeeds', async ({ page }) => { expect(true).toBe(true); });`,
      specFile,
      projectRoot,
    ).some((d) => d.includes('[TC-###]')),
    'title Login succeeds must be rejected',
  );

  // FAIL: multiple tests, one with bad title
  const multiResult = validateGeneratedSpecSource(
    `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';\ntest('[TC-001] First', async ({ page }) => { expect(true).toBe(true); });\ntest('Second', async ({ page }) => { expect(true).toBe(true); });`,
    specFile,
    projectRoot,
  );
  assert.ok(
    multiResult.some((d) => d.includes('[TC-###]')),
    'second test without TC prefix must be rejected',
  );

  let generationAttempts = 0;
  const taskFiles: string[] = [];
  const recovered = await generateUntilValid({
    maxAttempts: 3,
    previousAttempts: 0,
    initialTaskFile: 'initial-task.md',
    initialDiagnostics: [],
    createRetryTask: (diagnostics) => {
      assert.deepStrictEqual(diagnostics, ['missing fixture import']);
      return 'retry-task.md';
    },
    onAttempt: () => undefined,
    runGeneration: async (taskFile) => {
      taskFiles.push(taskFile);
      generationAttempts += 1;
      return { ok: true, output: '', wroteExpectedSpec: true };
    },
    validate: () => generationAttempts === 1
      ? { valid: false, diagnostics: ['missing fixture import'] }
      : { valid: true, diagnostics: [] },
    onFailure: () => undefined,
  });
  assert.strictEqual(recovered.attempts, 2);
  assert.deepStrictEqual(taskFiles, ['initial-task.md', 'retry-task.md']);

  let exhaustedAttempts = 0;
  await assert.rejects(
    generateUntilValid({
      maxAttempts: 2,
      previousAttempts: 0,
      initialTaskFile: 'initial-task.md',
      initialDiagnostics: [],
      createRetryTask: () => 'retry-task.md',
      onAttempt: () => undefined,
      runGeneration: async () => {
        exhaustedAttempts += 1;
        return { ok: true, output: '', wroteExpectedSpec: true };
      },
      validate: () => ({ valid: false, diagnostics: ['still invalid'] }),
      onFailure: () => undefined,
    }),
    /after 2\/2 Qwen attempts/,
  );
  assert.strictEqual(exhaustedAttempts, 2, 'generation retries must honor the configured maximum');

  const tempDirectory = fs.mkdtempSync(
    path.join(projectRoot, 'tests', 'generated', 'generated-code-validator-'),
  );
  const tempSpec = path.join(tempDirectory, 'validation.spec.ts');
  try {
    fs.writeFileSync(tempSpec, validSource, 'utf-8');
    const valid = validateGeneratedCode(tempSpec, projectRoot);
    assert.strictEqual(valid.valid, true, valid.diagnostics.join('\n'));

    fs.writeFileSync(
      tempSpec,
      [
        `import { test, expect } from '${REQUIRED_PLAYWRIGHT_FIXTURE}';`,
        `import { missing } from './missing-module';`,
        `test('unresolved import', () => expect(missing).toBe(true));`,
      ].join('\n'),
      'utf-8',
    );
    const unresolved = validateGeneratedCode(tempSpec, projectRoot);
    assert.strictEqual(unresolved.valid, false);
    assert.ok(
      unresolved.diagnostics.some((diagnostic) => diagnostic.includes('TS2307')),
      unresolved.diagnostics.join('\n'),
    );
  } finally {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }

  console.log('Generated-code validator tests passed.');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
