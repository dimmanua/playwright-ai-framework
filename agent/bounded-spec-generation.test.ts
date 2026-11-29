import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  createSpecBatchManifest,
  invalidateSpecBatch,
  isBatchReusable,
  loadOrCreateSpecBatchManifest,
  partitionTestCases,
  saveSpecBatchManifest,
  sha256,
  validateBatchCoverage,
  validateBatchSpecCaseIds,
} from './bounded-spec-generation';
import { TestCaseDefinition } from './jira-test-case-dedup';

function cases(count: number): TestCaseDefinition[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `TC-${String(index + 1).padStart(3, '0')}`,
    title: `Case ${index + 1}`,
    description: `Expected: result ${index + 1}`,
    sourceReference: `FIX-${index + 1}`,
    sourceFile: 'fixture.md',
  }));
}

function run(): void {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bounded-spec-'));
  try {
    for (const count of [15, 50]) {
      const input = cases(count);
      const groupsA = partitionTestCases(input);
      const groupsB = partitionTestCases(input);
      assert.deepEqual(groupsA.map((group) => [group.batchId, group.cases.map((testCase) => testCase.id)]),
        groupsB.map((group) => [group.batchId, group.cases.map((testCase) => testCase.id)]), 'partition is deterministic');
      assert.equal(groupsA.length, Math.ceil(count / 5));
      assert.ok(groupsA.every((group) => group.cases.length <= 5));

      const manifestPath = path.join(temp, `manifest-${count}.json`);
      const manifest = createSpecBatchManifest({
        executionId: `execution-${count}`,
        issueKey: `FIX-${count}`,
        moduleName: `fixture-${count}`,
        testCases: input,
        testCasesHash: `hash-${count}`,
        specRoot: path.join(temp, `specs-${count}`),
      });
      assert.deepEqual(validateBatchCoverage(manifest, input.map((testCase) => testCase.id)), []);
      const sampleBatch = manifest.batches[0];
      const sampleTitles = sampleBatch.testCaseIds.map((id) => `test('[${id}] does thing', async () => {});`).join('\n');
      assert.deepEqual(validateBatchSpecCaseIds(sampleTitles, sampleBatch.testCaseIds), []);
      assert.ok(validateBatchSpecCaseIds(`${sampleTitles}\ntest('[TC-999] foreign case', async () => {});`, sampleBatch.testCaseIds)
        .some((finding) => finding.includes('Unexpected Test Case TC-999')));

      for (const batch of manifest.batches) {
        fs.mkdirSync(path.dirname(batch.specFile), { recursive: true });
        fs.writeFileSync(batch.specFile, `// original ${batch.batchId}`, 'utf8');
        batch.status = 'validated';
        batch.sourceHash = sha256(fs.readFileSync(batch.specFile, 'utf8'));
        batch.review = { classification: 'APPROVED', findings: [], specHash: batch.sourceHash };
        batch.validation = { valid: true, diagnostics: [], specHash: batch.sourceHash };
      }
      saveSpecBatchManifest(manifestPath, manifest);
      const restored = loadOrCreateSpecBatchManifest(manifestPath, {
        executionId: `execution-${count}`,
        issueKey: `FIX-${count}`,
        moduleName: `fixture-${count}`,
        testCases: input,
        testCasesHash: `hash-${count}`,
        specRoot: path.join(temp, `specs-${count}`),
      });

      const unaffectedIds = restored.batches.slice(1).map((batch) => batch.batchId);
      const first = restored.batches[0];
      assert.ok(isBatchReusable(first, true, first.sourceHash));
      invalidateSpecBatch(first, 'fixture: localized review finding');
      assert.equal(first.status, 'pending');
      assert.ok(!isBatchReusable(first, true, 'changed-hash'));
      assert.ok(unaffectedIds.every((id) => restored.batches.find((batch) => batch.batchId === id)?.status === 'validated'),
        'localized regeneration preserves unaffected batches');
      const unaffectedHashes = new Map(restored.batches.slice(1).map((batch) => [batch.batchId, batch.sourceHash]));
      const regenerated = `// repaired ${first.batchId}`;
      fs.writeFileSync(first.specFile, regenerated, 'utf8');
      first.sourceHash = sha256(regenerated);
      first.review = { classification: 'APPROVED', findings: [], specHash: first.sourceHash };
      first.validation = { valid: true, diagnostics: [], specHash: first.sourceHash };
      first.status = 'validated';
      assert.ok(isBatchReusable(first, true, sha256(regenerated)), 'localized regenerated batch is reusable after its gates pass');
      assert.ok(unaffectedIds.every((id) => restored.batches.find((batch) => batch.batchId === id)?.sourceHash === unaffectedHashes.get(id)),
        'localized regeneration leaves unaffected output hashes unchanged');
      first.status = 'failed';
      first.review = { classification: 'REQUIRES_REWORK', findings: ['missing assertion'], specHash: 'bad' };
      saveSpecBatchManifest(manifestPath, restored);
      const resumed = loadOrCreateSpecBatchManifest(manifestPath, {
        executionId: `execution-${count}`,
        issueKey: `FIX-${count}`,
        moduleName: `fixture-${count}`,
        testCases: input,
        testCasesHash: `hash-${count}`,
        specRoot: path.join(temp, `specs-${count}`),
      });
      assert.equal(resumed.batches[0].status, 'failed', 'localized review failure survives resume');
      assert.ok(unaffectedIds.every((id) => resumed.batches.find((batch) => batch.batchId === id)?.status === 'validated'));
    }
    console.log('Bounded spec generation fixtures passed: deterministic 15/50 partitioning, coverage, localized invalidation, review failure persistence, and resume.');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

run();
