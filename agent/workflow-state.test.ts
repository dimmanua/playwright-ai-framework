import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  invalidateWorkflowFrom,
  loadWorkflowState,
  runWorkflowStage,
  saveWorkflowState,
} from './workflow-state';

async function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-workflow-state-'));
  const statePath = path.join(tempDir, 'workflow-state.json');
  let state = loadWorkflowState(statePath, 'KAN-1');
  let qwenRuns = 0;
  let generatedCodeValidations = 0;
  let behaviorValidations = 0;
  let playwrightRuns = 0;
  let jiraCaseCreations = 0;
  let screenshotUploads = 0;
  let jiraComments = 0;
  let qaReviewIssues = 0;
  let remediationIssues = 0;
  let jiraTransitions = 0;
  let stateValidations = 0;

  const stages = async () => {
    await runWorkflowStage(state, statePath, 'PREPARATION', async () => undefined);
    await runWorkflowStage(state, statePath, 'TEST_CASES', async () => undefined);
    await runWorkflowStage(state, statePath, 'QWEN_GENERATION', async () => {
      qwenRuns += 1;
      fs.writeFileSync(path.join(tempDir, 'generated.spec.ts'), 'generated');
    });
    await runWorkflowStage(state, statePath, 'GENERATED_CODE_VALIDATION', async () => {
      generatedCodeValidations += 1;
    });
    await runWorkflowStage(state, statePath, 'BEHAVIOR_VALIDATION', async () => {
      behaviorValidations += 1;
    });
    await runWorkflowStage(state, statePath, 'PLAYWRIGHT_EXECUTION', async () => {
      playwrightRuns += 1;
    });
    await runWorkflowStage(state, statePath, 'JIRA_TEST_CASE_SYNC', async () => {
      jiraCaseCreations += 1;
    });
    await runWorkflowStage(state, statePath, 'JIRA_SCREENSHOT_SYNC', async () => {
      screenshotUploads += 1;
    });
    await runWorkflowStage(state, statePath, 'JIRA_COMMENT_SYNC', async () => {
      jiraComments += 1;
    });
    await runWorkflowStage(state, statePath, 'QA_REVIEW', async () => {
      qaReviewIssues += 1;
    });
    await runWorkflowStage(state, statePath, 'REMEDIATION', async () => {
      remediationIssues += 1;
    });
    await runWorkflowStage(state, statePath, 'REMEDIATION_EXECUTION', async () => undefined);
    await runWorkflowStage(state, statePath, 'REMEDIATION_VERIFICATION', async () => undefined);
    await runWorkflowStage(state, statePath, 'REMEDIATION_ESCALATED', async () => undefined);
    await runWorkflowStage(state, statePath, 'JIRA_DONE_TRANSITION', async () => {
      jiraTransitions += 1;
    });
    await runWorkflowStage(state, statePath, 'WORKFLOW_STATE_VALIDATION', async () => {
      stateValidations += 1;
    });
  };

  await runWorkflowStage(state, statePath, 'PREPARATION', async () => undefined);
  await runWorkflowStage(state, statePath, 'TEST_CASES', async () => undefined);
  await runWorkflowStage(state, statePath, 'QWEN_GENERATION', async () => {
    qwenRuns += 1;
    fs.writeFileSync(path.join(tempDir, 'generated.spec.ts'), 'generated');
  });

  // Simulate process restart after Qwen, before Playwright and Jira synchronization.
  state = loadWorkflowState(statePath, 'KAN-1');
  await stages();

  state = loadWorkflowState(statePath, 'KAN-1');
  await stages();

  assert.strictEqual(qwenRuns, 1, 'completed Qwen generation must not run again');
  assert.strictEqual(generatedCodeValidations, 1, 'completed generated-code validation must not repeat');
  assert.strictEqual(behaviorValidations, 1, 'completed behavior validation must not repeat');
  assert.strictEqual(playwrightRuns, 1, 'completed Playwright execution must not run again');
  assert.strictEqual(jiraCaseCreations, 1, 'completed Jira synchronization must not repeat');
  assert.strictEqual(screenshotUploads, 1, 'completed screenshot synchronization must not repeat');
  assert.strictEqual(jiraComments, 1, 'completed Jira comment must not repeat');
  assert.strictEqual(qaReviewIssues, 1, 'completed QA Review synchronization must not repeat');
  assert.strictEqual(remediationIssues, 1, 'completed remediation synchronization must not repeat');
  assert.strictEqual(jiraTransitions, 1, 'completed Jira transition must not repeat');
  assert.strictEqual(stateValidations, 1, 'completed workflow-state validation must not repeat on resume');
  assert.ok(fs.existsSync(path.join(tempDir, 'generated.spec.ts')));

  state.data.testCasesHash = 'test-cases-hash';
  state.data.specHash = 'generated-spec-hash';
  state.data.behaviorValidation = { status: 'passed' };
  state.data.playwrightResult = { testStatus: 'PASSED' };
  saveWorkflowState(statePath, state);
  invalidateWorkflowFrom(state, statePath, 'BEHAVIOR_VALIDATION');
  assert.strictEqual(state.data.specHash, 'generated-spec-hash');
  assert.strictEqual(state.data.behaviorValidation, undefined);
  assert.strictEqual(state.stages.BEHAVIOR_VALIDATION.status, 'pending');
  assert.strictEqual(state.stages.PLAYWRIGHT_EXECUTION.status, 'pending');

  state.stages.BEHAVIOR_VALIDATION = {
    status: 'failed',
    updatedAt: new Date().toISOString(),
    error: 'invalid locator',
  };
  state.data.behaviorValidation = { status: 'failed', diagnostics: ['invalid locator'] };
  state.stages.PLAYWRIGHT_EXECUTION = {
    status: 'completed',
    updatedAt: new Date().toISOString(),
  };
  state.data.playwrightResult = { testStatus: 'PASSED' };
  invalidateWorkflowFrom(state, statePath, 'PLAYWRIGHT_EXECUTION');
  assert.strictEqual(state.stages.BEHAVIOR_VALIDATION.status, 'failed');
  assert.strictEqual(state.stages.PLAYWRIGHT_EXECUTION.status, 'pending');
  assert.strictEqual(state.data.playwrightResult, undefined);
  assert.deepStrictEqual(state.data.behaviorValidation, {
    status: 'failed',
    diagnostics: ['invalid locator'],
  });

  assert.strictEqual(state.data.testCasesHash, 'test-cases-hash');
  assert.strictEqual(state.data.specHash, 'generated-spec-hash');
  assert.strictEqual(state.data.playwrightResult, undefined);

  invalidateWorkflowFrom(state, statePath, 'QWEN_GENERATION');
  state = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(state.stages.QWEN_GENERATION.status, 'pending');
  assert.strictEqual(state.stages.GENERATED_CODE_VALIDATION.status, 'pending');
  assert.strictEqual(state.stages.PLAYWRIGHT_EXECUTION.status, 'pending');

  const legacyStageNames = [
    'PREPARATION',
    'TEST_CASES',
    'QWEN_GENERATION',
    'PLAYWRIGHT_EXECUTION',
    'JIRA_TEST_CASE_SYNC',
    'JIRA_SCREENSHOT_SYNC',
    'JIRA_COMMENT_SYNC',
    'JIRA_DONE_TRANSITION',
  ];
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      ...state,
      version: 1,
      stages: Object.fromEntries(legacyStageNames.map((stage) => [stage, state.stages[stage as keyof typeof state.stages]])),
    }),
  );
  const migrated = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(migrated.version, 10);
  assert.strictEqual(migrated.stages.QA_REVIEW.status, 'pending');
  assert.strictEqual(migrated.stages.GENERATED_CODE_VALIDATION.status, 'pending');
  assert.strictEqual(migrated.stages.BEHAVIOR_VALIDATION.status, 'pending');
  assert.strictEqual(migrated.stages.PREPARATION.status, 'completed');

  const version2StageNames = [
    ...legacyStageNames.slice(0, -1),
    'QA_REVIEW',
    'REMEDIATION',
    'JIRA_DONE_TRANSITION',
  ];
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      ...migrated,
      version: 2,
      stages: Object.fromEntries(
        version2StageNames.map((stage) => [
          stage,
          stage === 'QA_REVIEW'
            ? { status: 'completed', updatedAt: new Date().toISOString() }
            : migrated.stages[stage as keyof typeof migrated.stages],
        ]),
      ),
    }),
  );
  const migratedVersion2 = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(migratedVersion2.version, 10);
  assert.strictEqual(migratedVersion2.stages.QA_REVIEW.status, 'completed');
  assert.strictEqual(migratedVersion2.stages.REMEDIATION_EXECUTION.status, 'pending');

  const version3StageNames = [
    ...version2StageNames.slice(0, -1),
    'REMEDIATION_EXECUTION',
    'REMEDIATION_VERIFICATION',
    'JIRA_DONE_TRANSITION',
  ];
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      ...migratedVersion2,
      version: 3,
      stages: Object.fromEntries(
        version3StageNames.map((stage) => [
          stage,
          stage === 'REMEDIATION_EXECUTION'
            ? { status: 'completed', updatedAt: new Date().toISOString() }
            : migratedVersion2.stages[stage as keyof typeof migratedVersion2.stages],
        ]),
      ),
    }),
  );
  const migratedVersion3 = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(migratedVersion3.version, 10);
  assert.strictEqual(migratedVersion3.stages.REMEDIATION_EXECUTION.status, 'completed');
  assert.strictEqual(migratedVersion3.stages.REMEDIATION_ESCALATED.status, 'pending');

  const version4StageNames = [
    ...version3StageNames.slice(0, -1),
    'REMEDIATION_ESCALATED',
    'JIRA_DONE_TRANSITION',
  ];
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      ...migratedVersion3,
      version: 4,
      stages: Object.fromEntries(
        version4StageNames.map((stage) => [
          stage,
          migratedVersion3.stages[stage as keyof typeof migratedVersion3.stages],
        ]),
      ),
    }),
  );
  const migratedVersion4 = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(migratedVersion4.version, 10);
  assert.strictEqual(migratedVersion4.stages.GENERATED_CODE_VALIDATION.status, 'pending');
  assert.strictEqual(migratedVersion4.stages.BEHAVIOR_VALIDATION.status, 'pending');

  const version5StageNames = [
    'PREPARATION',
    'TEST_CASES',
    'QWEN_GENERATION',
    'GENERATED_CODE_VALIDATION',
    'PLAYWRIGHT_EXECUTION',
    'JIRA_TEST_CASE_SYNC',
    'JIRA_SCREENSHOT_SYNC',
    'JIRA_COMMENT_SYNC',
    'QA_REVIEW',
    'REMEDIATION',
    'REMEDIATION_EXECUTION',
    'REMEDIATION_VERIFICATION',
    'REMEDIATION_ESCALATED',
    'JIRA_DONE_TRANSITION',
  ];
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      ...migratedVersion4,
      version: 5,
      stages: Object.fromEntries(
        version5StageNames.map((stage) => [
          stage,
          stage === 'GENERATED_CODE_VALIDATION'
            ? { status: 'completed', updatedAt: new Date().toISOString() }
            : migratedVersion4.stages[stage as keyof typeof migratedVersion4.stages],
        ]),
      ),
    }),
  );
  const migratedVersion5 = loadWorkflowState(statePath, 'KAN-1');
  assert.strictEqual(migratedVersion5.version, 10);
  assert.strictEqual(migratedVersion5.stages.GENERATED_CODE_VALIDATION.status, 'completed');
  assert.strictEqual(migratedVersion5.stages.BEHAVIOR_VALIDATION.status, 'pending');

  fs.rmSync(tempDir, { recursive: true, force: true });
  console.log('Workflow state persistence and resume tests passed.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
