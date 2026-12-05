import * as assert from 'assert';
import { validateTestTitles, reviewGeneratedCode } from './generated-code-review';

function main(): void {
  // --- validateTestTitles: valid titles ---
  const validCode = [
    `import { test, expect } from '../../fixtures/step-screenshot-fixture';`,
    `test('[TC-001] Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
    `test('[TC-002] Verify another behavior', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const validFindings = validateTestTitles(validCode, ['TC-001', 'TC-002']);
  assert.strictEqual(validFindings.length, 0, 'Valid titles with TC IDs should produce no findings');

  // --- validateTestTitles: missing brackets (TC- prefix without []) ---
  const missingBracketsCode = [
    `test('TC-001 Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const missingBracketFindings = validateTestTitles(missingBracketsCode, []);
  assert.strictEqual(missingBracketFindings.length, 1, 'Should detect missing brackets');
  assert.strictEqual(missingBracketFindings[0].category, 'title_format');
  assert.ok(missingBracketFindings[0].message.includes('square brackets'), 'Finding should mention square brackets');
  assert.strictEqual(missingBracketFindings[0].testTitle, 'TC-001 Describe the test scenario');

  // --- validateTestTitles: colon variant (TC-001: without brackets) ---
  const colonVariantCode = [
    `test('TC-001: Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const colonFindings = validateTestTitles(colonVariantCode, []);
  assert.strictEqual(colonFindings.length, 1, 'Should detect colon variant');
  assert.strictEqual(colonFindings[0].category, 'title_format');

  // --- validateTestTitles: missing closing bracket ---
  const missingCloseBracketCode = [
    `test('[TC-001 Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const closeBracketFindings = validateTestTitles(missingCloseBracketCode, []);
  assert.strictEqual(closeBracketFindings.length, 1, 'Should detect missing closing bracket');
  assert.strictEqual(closeBracketFindings[0].category, 'title_format');

  // --- validateTestTitles: no TC ID at all ---
  const noTCCode = [
    `test('Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const noTCFindings = validateTestTitles(noTCCode, []);
  assert.strictEqual(noTCFindings.length, 1, 'Should detect missing TC ID');
  assert.strictEqual(noTCFindings[0].category, 'title_format');
  assert.ok(noTCFindings[0].message.includes('TC-###'), 'Finding should mention TC-### format');

  // --- validateTestTitles: TC ID in wrong position ---
  const wrongPositionCode = [
    `test('Scenario TC-001 description', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const wrongPosFindings = validateTestTitles(wrongPositionCode, []);
  assert.strictEqual(wrongPosFindings.length, 1, 'Should detect TC ID in wrong position');
  assert.strictEqual(wrongPosFindings[0].category, 'title_format');
  assert.ok(wrongPosFindings[0].message.includes('TC ID must appear at the very start'), 'Finding should mention TC ID position');

  console.log('First half of tests passed!');
}

// --- Second half: additional tests ---
function main2(): void {
  // --- validateTestTitles: missing testCaseId ---
  const missingTCIdCode = [
    `import { test, expect } from '../../fixtures/step-screenshot-fixture';`,
    `test('[TC-001] Describe the test scenario', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const missingIdFindings = validateTestTitles(missingTCIdCode, ['TC-001', 'TC-002']);
  assert.strictEqual(missingIdFindings.length, 1, 'Should detect missing TC-002');
  assert.strictEqual(missingIdFindings[0].category, 'title_format');
  assert.ok(missingIdFindings[0].message.includes('TC-002'), 'Finding should mention TC-002');

  // --- validateTestTitles: case-insensitive TC ID matching ---
  const validCode = [
    `test('[TC-001] Valid test', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
    `test('[TC-002] Another valid test', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const lowerCaseFindings = validateTestTitles(validCode, ['tc-001', 'tc-002']);
  assert.strictEqual(lowerCaseFindings.length, 0, 'Lowercase TC IDs should match case-insensitively');

  // --- validateTestTitles: empty testCaseIds with valid code ---
  const emptyIdsFindings = validateTestTitles(validCode, []);
  assert.strictEqual(emptyIdsFindings.length, 0, 'Empty testCaseIds with valid code should produce no findings');

  // --- reviewGeneratedCode: testCaseIds parameter works ---
  const validSource = [
    `import { test, expect } from '../../fixtures/step-screenshot-fixture';`,
    `test('[TC-001] Valid test', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const result = reviewGeneratedCode(validSource, 'test.spec.ts', 1, ['TC-001']);
  assert.strictEqual(result.classification, 'APPROVED', 'Valid code should be APPROVED');
  assert.strictEqual(result.findings.length, 0, 'No findings for valid code');

  // --- reviewGeneratedCode: invalid title triggers REQUIRES_REWORK ---
  const invalidSource = [
    `import { test, expect } from '../../fixtures/step-screenshot-fixture';`,
    `test('Missing TC prefix', async ({ page }) => {`,
    `  await expect(page).toHaveTitle(/.+/);`,
    `});`,
  ].join('\n');

  const invalidResult = reviewGeneratedCode(invalidSource, 'test.spec.ts', 1, ['TC-001']);
  assert.strictEqual(invalidResult.classification, 'REQUIRES_REWORK', 'Invalid titles should trigger REQUIRES_REWORK');
  assert.ok(invalidResult.findings.some(f => f.category === 'title_format'), 'Should have title_format finding');

  // --- reviewGeneratedCode: default testCaseIds (empty) ---
  const defaultIdsResult = reviewGeneratedCode(validSource, 'test.spec.ts', 1);
  assert.strictEqual(defaultIdsResult.classification, 'APPROVED', 'Default empty testCaseIds should not break');

  console.log('All generated-code-review tests passed!');
}

main2();
process.exit(0);