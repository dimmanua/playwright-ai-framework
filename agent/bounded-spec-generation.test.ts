import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  archiveSpecBatchManifest,
  archiveStaleSpecBatchManifest,
  PLAYWRIGHT_BEHAVIOR_RULES,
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

      // Case 1: Valid title format [TC-001] — no validation errors
      {
        const validSource = "test('[TC-001] Valid title', async () => {});";
        assert.deepEqual(validateBatchSpecCaseIds(validSource, ['TC-001']), []);
      }

      // Case 2: Invalid title format (missing brackets and/or trailing space) — validation error
      {
        const invalidSource1 = "test('TC-001: Invalid title', async () => {});";
        const errors1 = validateBatchSpecCaseIds(invalidSource1, ['TC-001']);
        assert.ok(errors1.some((e) => e.includes('[TC-001]') && e.includes('must begin with')));

        const invalidSource2 = "test('TC-001 Invalid title', async () => {});";
        const errors2 = validateBatchSpecCaseIds(invalidSource2, ['TC-001']);
        assert.ok(errors2.some((e) => e.includes('[TC-001]') && e.includes('must begin with')));

        const invalidSource3 = "test('[TC-001]Invalid title', async () => {});";
        const errors3 = validateBatchSpecCaseIds(invalidSource3, ['TC-001']);
        assert.ok(errors3.some((e) => e.includes('[TC-001]') && e.includes('must begin with')));
      }

      // Case 3: Multiple valid titles — no validation errors
      {
        const multiSource = `test('[TC-001] Valid title', async () => {});\ntest('[TC-002] Another valid title', async () => {});`;
        assert.deepEqual(validateBatchSpecCaseIds(multiSource, ['TC-001', 'TC-002']), []);
      }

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

    // Approved Test Cases revised after spec generation: the stale manifest is archived, never deleted.
    const staleDir = path.join(temp, 'stale');
    const staleManifestPath = path.join(staleDir, 'manifest.json');
    const staleOptions = { executionId: 'exec-1', issueKey: 'kan-1', moduleName: 'kan-1', testCases: cases(9), testCasesHash: 'approved-v1', specRoot: path.join(staleDir, 'specs') };
    assert.equal(archiveStaleSpecBatchManifest(staleManifestPath, { executionId: 'exec-1', issueKey: 'KAN-1', testCasesHash: 'approved-v1' }), undefined, 'no manifest: nothing to archive');
    const staleManifest = loadOrCreateSpecBatchManifest(staleManifestPath, staleOptions);
    staleManifest.batches.forEach((batch) => { batch.status = 'validated'; });
    saveSpecBatchManifest(staleManifestPath, staleManifest);
    assert.equal(archiveStaleSpecBatchManifest(staleManifestPath, { executionId: 'exec-1', issueKey: 'KAN-1', testCasesHash: 'approved-v1' }), undefined, 'current manifest is kept');
    assert.ok(fs.existsSync(staleManifestPath));
    assert.throws(() => loadOrCreateSpecBatchManifest(staleManifestPath, { ...staleOptions, testCasesHash: 'approved-v2' }), /does not match/, 'revised cases are rejected by the persisted manifest');
    const archived = archiveStaleSpecBatchManifest(staleManifestPath, { executionId: 'exec-1', issueKey: 'KAN-1', testCasesHash: 'approved-v2' });
    assert.ok(archived && fs.existsSync(archived), 'stale manifest is archived');
    assert.ok(!fs.existsSync(staleManifestPath), 'stale manifest no longer blocks generation');
    const archivedContent = JSON.parse(fs.readFileSync(archived!, 'utf8'));
    assert.equal(archivedContent.testCasesHash, 'approved-v1');
    assert.match(archivedContent.supersededReason, /approved Test Cases hash approved-v1 != approved-v2/);
    assert.ok(archivedContent.batches.every((batch: { status: string }) => batch.status === 'validated'), 'archive preserves the superseded batch records');
    const fresh = loadOrCreateSpecBatchManifest(staleManifestPath, { ...staleOptions, testCasesHash: 'approved-v2' });
    assert.ok(fresh.batches.every((batch) => batch.status === 'pending'), 'a fresh manifest regenerates every batch');
    const regenerationArchive = archiveSpecBatchManifest(staleManifestPath, 'Regeneration requested (--regenerate-qwen).');
    assert.ok(regenerationArchive && regenerationArchive !== archived && !fs.existsSync(staleManifestPath), 'explicit regeneration archives the current manifest');
    assert.ok(PLAYWRIGHT_BEHAVIOR_RULES.some((rule) => /page\.goto/.test(rule)) && PLAYWRIGHT_BEHAVIOR_RULES.some((rule) => /Disabled controls/.test(rule)));

    console.log('Bounded spec generation fixtures passed: deterministic 15/50 partitioning, coverage, localized invalidation, review failure persistence, resume, and stale-manifest archiving.');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

run();
