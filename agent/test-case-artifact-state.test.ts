import * as assert from 'assert';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { createHash } from 'crypto';
import {
  hashTestCaseSourceArtifacts,
  initializeTestCaseArtifactState,
  recordTestCaseArtifactCandidate,
  reconcileTestCaseArtifactState,
  TestCaseArtifactHashes,
  TestCaseSourceHashes,
} from './test-case-artifact-state';
import {
  createWorkflowState,
  invalidateWorkflowFrom,
  loadWorkflowState,
  saveWorkflowState,
  WorkflowState,
} from './workflow-state';

function hashFile(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

const artifactDirectory = path.resolve(__dirname, '..', 'artifacts', 'kan-99', 'test-cases');
const currentHashes: TestCaseArtifactHashes = {
  testCasesHash: hashFile(path.join(artifactDirectory, 'test-cases.md')),
  coverageHash: hashFile(path.join(artifactDirectory, 'coverage-matrix.md')),
};
const sourceHashes: TestCaseSourceHashes = {
  requirements: 'archived-requirements',
  siteMap: 'archived-site-map',
  selectors: 'archived-selectors',
};

const sourceDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-source-hashes-'));
try {
  fs.writeFileSync(path.join(sourceDirectory, 'jira-requirements.md'), 'requirement v1');
  fs.writeFileSync(path.join(sourceDirectory, 'site-map.json'), '{"page":"v1"}');
  fs.writeFileSync(path.join(sourceDirectory, 'selectors.json'), '{"selector":"v1"}');
  const firstSourceHashes = hashTestCaseSourceArtifacts(sourceDirectory);
  fs.writeFileSync(path.join(sourceDirectory, 'jira-requirements.md'), 'requirement v2');
  const changedSourceHashes = hashTestCaseSourceArtifacts(sourceDirectory);
  assert.notStrictEqual(firstSourceHashes.requirements, changedSourceHashes.requirements);
  assert.strictEqual(firstSourceHashes.siteMap, changedSourceHashes.siteMap);
} finally {
  fs.rmSync(sourceDirectory, { recursive: true, force: true });
}

function persistAndReload(stateToPersist: WorkflowState): WorkflowState {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-artifact-resume-'));
  try {
    const statePath = path.join(tempDirectory, 'workflow-state.json');
    saveWorkflowState(statePath, stateToPersist);
    return loadWorkflowState(statePath, stateToPersist.issueKey);
  } finally {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
}

const state = createWorkflowState('KAN-99');
state.executionId = '4d04d2ef-7711-408f-a08c-11e7628759e7';
state.stages.TEST_CASES.status = 'completed';
state.stages.JIRA_TEST_CASE_SYNC.status = 'completed';
state.stages.QA_APPROVAL_GATE.status = 'failed';
const generation = {
  executionId: state.executionId,
  testCasesHash: '1a221cf155d98c60a7d704769eee59c3dd94d77cfd448ebc08203ec1eb0bbbee',
  coverageHash: currentHashes.coverageHash,
};
state.data.testCaseGeneration = generation;
state.data.testCasesHash = generation.testCasesHash;
state.data.qaApprovalCoverageHash = currentHashes.coverageHash;
state.data.qaApprovalGate = {
  classification: 'REQUIRES_REWORK',
  contentHash: currentHashes.testCasesHash,
  iterations: fs.readFileSync(
    path.resolve(__dirname, '..', 'artifacts', 'kan-99', 'reviews', 'qa-approval-gate-report.md'),
    'utf8',
  ).split(/^## Iteration /m).slice(1).map((iterationBlock) => {
    const match = iterationBlock.match(/^(\d+): (REQUIRES_REWORK|APPROVED)[\s\S]*?Content SHA-256: `([a-f0-9]+)`/);
    assert.ok(match, 'archived QA report should contain iteration classification and hash');
    return {
      iteration: Number(match![1]),
      classification: match![2],
      contentHash: match![3],
    };
  }),
};
state.data.testCaseLifecycle = {
  version: 1,
  module: 'kan-99',
  updatedAt: new Date().toISOString(),
  cases: { 'TC-005': { testCaseId: 'TC-005', jiraIssueKey: 'KAN-104' } },
};
state.data.caseSyncResults = [{ id: 'TC-005', issueKey: 'KAN-104' }];

const persistedLegacyState = persistAndReload(state);
assert.strictEqual(
  reconcileTestCaseArtifactState(persistedLegacyState, currentHashes, sourceHashes),
  true,
  'a persisted KAN-99 QA candidate should remain current even when it differs from generation provenance',
);
assert.strictEqual(persistedLegacyState.stages.TEST_CASES.status, 'completed', 'resume must not invalidate TEST_CASES');
assert.strictEqual(persistedLegacyState.stages.JIRA_TEST_CASE_SYNC.status, 'completed', 'resume must preserve completed Jira sync');
assert.strictEqual((persistedLegacyState.data.qaApprovalGate as { iterations: unknown[] }).iterations.length, 8);
assert.strictEqual((persistedLegacyState.data.testCaseLifecycle as { cases: Record<string, unknown> }).cases['TC-005'] !== undefined, true);
assert.deepStrictEqual(persistedLegacyState.data.caseSyncResults, [{ id: 'TC-005', issueKey: 'KAN-104' }]);
assert.strictEqual(persistedLegacyState.data.testCasesHash, currentHashes.testCasesHash);
assert.strictEqual(
  (persistedLegacyState.data.testCaseArtifactState as { currentCandidate: { testCasesHash: string } }).currentCandidate.testCasesHash,
  currentHashes.testCasesHash,
  'legacy state should migrate the latest QA candidate hash without rewriting generation provenance',
);

function createGeneratedState(): WorkflowState {
  const generatedState = createWorkflowState('KAN-99');
  const generatedHashes = { testCasesHash: 'generated-test-cases', coverageHash: 'generated-coverage' };
  generatedState.data.testCaseGeneration = {
    executionId: generatedState.executionId,
    ...generatedHashes,
  };
  initializeTestCaseArtifactState(generatedState, sourceHashes);
  generatedState.stages.TEST_CASES.status = 'completed';
  generatedState.stages.JIRA_TEST_CASE_SYNC.status = 'completed';
  generatedState.data.testCaseLifecycle = { cases: { 'TC-005': { jiraIssueKey: 'KAN-104' } } };
  generatedState.data.caseSyncResults = [{ id: 'TC-005', issueKey: 'KAN-104' }];
  return generatedState;
}

function addQaEvidence(
  target: WorkflowState,
  hashes: TestCaseArtifactHashes,
  classification: 'APPROVED' | 'REQUIRES_REWORK',
  iteration: number,
): void {
  const iterations = Array.from({ length: iteration }, (_, index) => ({
    iteration: index + 1,
    classification: index + 1 === iteration ? classification : 'REQUIRES_REWORK',
    contentHash: index + 1 === iteration ? hashes.testCasesHash : `prior-${index + 1}`,
  }));
  target.data.qaApprovalGate = {
    classification,
    contentHash: hashes.testCasesHash,
    iterations,
  };
  target.stages.QA_APPROVAL_GATE.status = classification === 'APPROVED' ? 'completed' : 'failed';
}

const revisedHashes = { testCasesHash: 'revised-test-cases', coverageHash: 'revised-coverage' };
const revisedState = createGeneratedState();
recordTestCaseArtifactCandidate(revisedState, revisedHashes, 'REQUIRES_REWORK', 1);
addQaEvidence(revisedState, revisedHashes, 'REQUIRES_REWORK', 1);
const persistedRevisedState = persistAndReload(revisedState);
assert.strictEqual(
  reconcileTestCaseArtifactState(persistedRevisedState, revisedHashes, sourceHashes),
  true,
  'failed QA candidate hashes should remain current on resume',
);
assert.strictEqual(persistedRevisedState.data.testCasesHash, revisedHashes.testCasesHash);
assert.deepStrictEqual(persistedRevisedState.data.caseSyncResults, [{ id: 'TC-005', issueKey: 'KAN-104' }]);
assert.deepStrictEqual(
  (persistedRevisedState.data.testCaseLifecycle as { cases: Record<string, unknown> }).cases,
  { 'TC-005': { jiraIssueKey: 'KAN-104' } },
);
assert.strictEqual(
  (persistedRevisedState.data.testCaseArtifactState as { generationProvenance: TestCaseArtifactHashes })
    .generationProvenance.testCasesHash,
  'generated-test-cases',
  'QA revision must not overwrite immutable generation provenance',
);

const pendingState = createGeneratedState();
pendingState.stages.QA_APPROVAL_GATE.status = 'in_progress';
pendingState.data.qaApprovalGate = {
  classification: 'REQUIRES_REWORK',
  contentHash: 'previous-review',
  iterations: [{ iteration: 1, classification: 'REQUIRES_REWORK', contentHash: 'previous-review' }],
};
recordTestCaseArtifactCandidate(pendingState, revisedHashes, 'PENDING_REVIEW', 2);
assert.strictEqual(
  reconcileTestCaseArtifactState(pendingState, revisedHashes, sourceHashes),
  true,
  'a revision saved before its next QA iteration should remain resumable',
);

const approvedHashes = { testCasesHash: 'approved-test-cases', coverageHash: 'approved-coverage' };
const approvedState = createGeneratedState();
recordTestCaseArtifactCandidate(approvedState, approvedHashes, 'APPROVED', 2);
addQaEvidence(approvedState, approvedHashes, 'APPROVED', 2);
const persistedApprovedState = persistAndReload(approvedState);
assert.strictEqual(
  reconcileTestCaseArtifactState(persistedApprovedState, approvedHashes, sourceHashes),
  true,
  'the approved artifact should remain current on resume',
);
const persistedApproval = (persistedApprovedState.data.testCaseArtifactState as {
  approved: TestCaseArtifactHashes & { iteration: number };
}).approved;
assert.strictEqual(persistedApproval.testCasesHash, approvedHashes.testCasesHash);
assert.strictEqual(persistedApproval.coverageHash, approvedHashes.coverageHash);
assert.strictEqual(persistedApproval.iteration, 2);

function assertInvalidated(
  invalidState: WorkflowState,
  observedHashes: TestCaseArtifactHashes,
  observedSources: TestCaseSourceHashes,
  reason: string,
): void {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-artifact-state-'));
  try {
    const isCurrent = reconcileTestCaseArtifactState(invalidState, observedHashes, observedSources);
    assert.strictEqual(isCurrent, false, reason);
    if (!isCurrent) {
      invalidateWorkflowFrom(invalidState, path.join(tempDirectory, 'workflow-state.json'), 'TEST_CASES');
    }
    assert.strictEqual(invalidState.stages.TEST_CASES.status, 'pending');
    assert.strictEqual(invalidState.data.testCaseLifecycle, undefined);
    assert.strictEqual(invalidState.data.caseSyncResults, undefined);
    assert.strictEqual(invalidState.data.testCaseArtifactState, undefined);
  } finally {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
  }
}

const externallyModifiedState = JSON.parse(JSON.stringify(revisedState)) as WorkflowState;
assertInvalidated(
  externallyModifiedState,
  { ...revisedHashes, testCasesHash: 'externally-modified-test-cases' },
  sourceHashes,
  'external Test Case edits must not be accepted as the persisted QA candidate',
);

const changedSourceState = JSON.parse(JSON.stringify(revisedState)) as WorkflowState;
assertInvalidated(
  changedSourceState,
  revisedHashes,
  { ...sourceHashes, requirements: 'changed-requirements' },
  'source changes must invalidate a QA candidate even when its output hashes are unchanged',
);
