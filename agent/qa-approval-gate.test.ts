import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import { validateQaApproval } from './qa-approval-gate';

const artifactDirectory = path.resolve(__dirname, '..', 'artifacts', 'kan-99');
const testCasesPath = path.join(artifactDirectory, 'test-cases', 'test-cases.md');
const coverageMatrixPath = path.join(artifactDirectory, 'test-cases', 'coverage-matrix.md');
const testCases = fs.readFileSync(testCasesPath, 'utf-8');
const coverageMatrix = fs.readFileSync(coverageMatrixPath, 'utf-8');

function hasAmbiguityFinding(markdown: string, testCaseId: string): boolean {
  return validateQaApproval(
    markdown,
    coverageMatrix,
    'KAN-99',
    'artifacts/kan-99/test-cases/test-cases.md',
  ).some((finding) =>
    finding.category === 'ambiguity' && finding.testCaseIds?.includes(testCaseId),
  );
}

function updateTestCase(markdown: string, testCaseId: string, update: (block: string) => string): string {
  let updated = false;
  const blocks = markdown.split(/(?=^## TC-\d+:\s+)/m).map((block) => {
    if (!block.startsWith(`## ${testCaseId}:`)) return block;
    updated = true;
    return update(block);
  });
  if (!updated) throw new Error(`Missing archived ${testCaseId} case.`);
  return blocks.join('');
}

assert.strictEqual(
  hasAmbiguityFinding(testCases, 'TC-005'),
  false,
  'Archived TC-005 must not fail ambiguity review because its title and preserved mapping say "correctly".',
);

const vagueTc005 = updateTestCase(testCases, 'TC-005', (block) => {
  const updated = block.replace(/^Expected:.*$/m, 'Expected: The input works as expected.');
  if (updated === block) throw new Error('Could not replace the archived TC-005 Expected field.');
  return updated;
});

assert.strictEqual(
  hasAmbiguityFinding(vagueTc005, 'TC-005'),
  true,
  'Behavioral text that says only "works as expected" must remain ambiguous.',
);

console.log('QA Approval gate tests passed: archived TC-005 mapping is excluded while vague Expected text is rejected.');
