import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  buildTestCaseMetadata,
  ExistingTestCaseIssue,
  synchronizeTestCases,
  TestCaseDefinition,
} from './jira-test-case-dedup';
import {
  associateTestCaseIssues,
  getTestCaseLifecycle,
  initializeTestCaseLifecycle,
  validateTestCaseDefinitions,
} from './test-case-lifecycle';
import { persistTestCaseTraceabilityProjections } from './test-case-traceability';
import {
  createWorkflowState,
  loadWorkflowState,
  runWorkflowStage,
  saveWorkflowState,
  WorkflowState,
} from './workflow-state';

const ARCHIVED_EXECUTION_ID = '4d04d2ef-7711-408f-a08c-11e7628759e7';

function createPaths(root: string, parentKey: string) {
  const artifactDir = path.join(root, 'artifacts', parentKey.toLowerCase());
  return {
    parentKey,
    outputRoot: root,
    traceabilityJsonPath: path.join(artifactDir, 'test-plans', 'traceability.json'),
    traceabilityMatrixPath: path.join(artifactDir, 'test-cases', 'traceability-matrix.md'),
    reportPath: path.join(root, 'test-case-traceability-report.md'),
  };
}

function issueKeyMap(state: WorkflowState): Record<string, string> {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) throw new Error('test-case lifecycle must exist');
  const entries = Object.values(lifecycle.cases).map((record) => {
    const issueKey = record.jiraIssueKey;
    if (!issueKey) throw new Error(`${record.testCaseId} must have a Jira issue key`);
    return [record.testCaseId, issueKey] as const;
  });
  return Object.fromEntries(entries);
}

function assertAllMappingsAgree(state: WorkflowState, traceabilityPath: string): void {
  const expected = issueKeyMap(state);
  const syncResults = state.data.caseSyncResults as Array<{ id: string; issueKey: string }>;
  const syncMap = Object.fromEntries(syncResults.map(({ id, issueKey }) => [id, issueKey]));
  const stateMappings = (state.data.testCaseTraceability as {
    mappings: Array<{ testCaseId: string; jiraIssueKey?: string | null }>;
  }).mappings;
  const artifactMappings = JSON.parse(fs.readFileSync(traceabilityPath, 'utf-8')).mappings as Array<{
    testCaseId: string;
    jiraIssueKey?: string | null;
  }>;
  const stateMap = Object.fromEntries(stateMappings.map(({ testCaseId, jiraIssueKey }) => [testCaseId, jiraIssueKey]));
  const artifactMap = Object.fromEntries(
    artifactMappings.map(({ testCaseId, jiraIssueKey }) => [testCaseId, jiraIssueKey]),
  );
  assert.deepStrictEqual(syncMap, expected, 'sync result keys must match lifecycle keys');
  assert.deepStrictEqual(stateMap, expected, 'state traceability keys must match lifecycle keys');
  assert.deepStrictEqual(artifactMap, expected, 'traceability.json keys must match lifecycle keys');
}

async function validateCreatedAndReusedIssues(root: string): Promise<void> {
  const statePath = path.join(root, 'create-reuse', 'workflow-state.json');
  const state = createWorkflowState('KAN-1');
  const testCases: TestCaseDefinition[] = [
    {
      id: 'TC-001',
      title: 'Reuse an existing Jira Test Case',
      description: 'Verify the existing case.',
      sourceReference: 'KAN-1#TC-001',
      sourceFile: 'artifacts/kan-1/test-cases/test-cases.md',
      module: 'kan-1',
      requirementMapping: ['Requirement one'],
    },
    {
      id: 'TC-002',
      title: 'Create a missing Jira Test Case',
      description: 'Verify the new case.',
      sourceReference: 'KAN-1#TC-002',
      sourceFile: 'artifacts/kan-1/test-cases/test-cases.md',
      module: 'kan-1',
      requirementMapping: ['Requirement two'],
    },
  ];
  initializeTestCaseLifecycle(state, 'kan-1', testCases);
  validateTestCaseDefinitions(state);
  const existing: ExistingTestCaseIssue[] = [
    {
      key: 'KAN-100',
      summary: 'TC-001: Reuse an existing Jira Test Case',
      parentKeys: ['KAN-1'],
    },
  ];
  const results = await synchronizeTestCases(
    'KAN-1',
    testCases,
    existing,
    async (testCase) => {
      const metadata = buildTestCaseMetadata('KAN-1', testCase);
      return {
        key: 'KAN-101',
        summary: `${testCase.id}: ${testCase.title}`,
        description: metadata.description,
        labels: metadata.labels,
        parentKeys: ['KAN-1'],
      };
    },
    () => undefined,
    (result) => associateTestCaseIssues(state, [result]),
  );

  assert.strictEqual(results.find(({ id }) => id === 'TC-001')?.created, false);
  assert.strictEqual(results.find(({ id }) => id === 'TC-002')?.created, true);
  state.data.caseSyncResults = results;
  state.stages.JIRA_TEST_CASE_SYNC = {
    status: 'completed',
    updatedAt: new Date().toISOString(),
  };
  persistTestCaseTraceabilityProjections(state, statePath, createPaths(root, 'KAN-1'));

  const persisted = loadWorkflowState(statePath, 'KAN-1');
  assertAllMappingsAgree(persisted, createPaths(root, 'KAN-1').traceabilityJsonPath);
}

async function validateArchivedKan99AndResume(root: string): Promise<void> {
  const repositoryRoot = path.resolve(__dirname, '..');
  const archivedStatePath = path.join(
    repositoryRoot,
    'artifacts',
    'workflows',
    ARCHIVED_EXECUTION_ID,
    'workflow-state.json',
  );
  const archivedTraceabilityPath = path.join(
    repositoryRoot,
    'artifacts',
    'kan-99',
    'test-plans',
    'traceability.json',
  );
  const archivedState = JSON.parse(fs.readFileSync(archivedStatePath, 'utf-8')) as WorkflowState;
  const staleArtifact = fs.readFileSync(archivedTraceabilityPath, 'utf-8');
  const statePath = path.join(root, 'kan-99', 'workflow-state.json');
  const paths = createPaths(path.join(root, 'kan-99'), 'KAN-99');
  const copiedState = JSON.parse(JSON.stringify(archivedState)) as WorkflowState;

  assert.strictEqual(copiedState.stages.JIRA_TEST_CASE_SYNC.status, 'completed');
  assert.strictEqual(
    (copiedState.data.testCaseTraceability as { mappings: Array<{ jiraIssueKey: string | null }> })
      .mappings.every(({ jiraIssueKey }) => jiraIssueKey === null),
    true,
    'the archived KAN-99 state must retain the original stale projection as the regression input',
  );

  saveWorkflowState(statePath, copiedState);
  fs.mkdirSync(path.dirname(paths.traceabilityJsonPath), { recursive: true });
  fs.writeFileSync(paths.traceabilityJsonPath, staleArtifact, 'utf-8');

  let state = loadWorkflowState(statePath, 'KAN-99');
  const firstResume = await runWorkflowStage(
    state,
    statePath,
    'JIRA_TEST_CASE_SYNC',
    async () => {
      throw new Error('A completed Jira sync must not execute again on resume.');
    },
  );
  assert.strictEqual(firstResume.skipped, true);
  persistTestCaseTraceabilityProjections(state, statePath, paths);
  state = loadWorkflowState(statePath, 'KAN-99');
  assertAllMappingsAgree(state, paths.traceabilityJsonPath);
  assert.ok(
    fs.readFileSync(paths.traceabilityMatrixPath, 'utf-8').includes('KAN-100'),
    'the Markdown traceability matrix must be regenerated from lifecycle mappings',
  );
  assert.ok(
    fs.readFileSync(paths.reportPath, 'utf-8').includes('KAN-107'),
    'the traceability report must be regenerated from lifecycle mappings',
  );

  fs.writeFileSync(paths.traceabilityJsonPath, staleArtifact, 'utf-8');
  state = loadWorkflowState(statePath, 'KAN-99');
  const secondResume = await runWorkflowStage(
    state,
    statePath,
    'JIRA_TEST_CASE_SYNC',
    async () => {
      throw new Error('A completed Jira sync must remain skipped on repeated resume.');
    },
  );
  assert.strictEqual(secondResume.skipped, true);
  persistTestCaseTraceabilityProjections(state, statePath, paths);
  state = loadWorkflowState(statePath, 'KAN-99');
  assertAllMappingsAgree(state, paths.traceabilityJsonPath);
}

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-traceability-'));
  try {
    await validateCreatedAndReusedIssues(tempDir);
    await validateArchivedKan99AndResume(tempDir);
    console.log(
      'Traceability projection tests passed: create/reuse mappings, archived KAN-99 repair, completed-sync resume, and projection regeneration.',
    );
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
