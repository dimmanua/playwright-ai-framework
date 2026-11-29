import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { loadWorkflowState, runWorkflowStage, saveWorkflowState } from './workflow-state';
import { reconcileWorkflowState, validateWorkflowStateAccuracy } from './workflow-state-accuracy';

async function main() {
  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-workflow-accuracy-'));
  const statePath = path.join(tempDirectory, 'workflow-state.json');
  const state = loadWorkflowState(statePath, 'PARENT-1');
  state.data.playwrightResult = { testStatus: 'FAILED', evidence: 'Expected 80; received 20.' };
  state.data.remediationIssueKeys = { 'finding:REM-001': 'REMEDIATION-1' };
  state.data.remediationExecution = {
    'REMEDIATION-1': {
      issueKey: 'REMEDIATION-1',
      status: 'closed',
      currentStatus: 'failed',
      attempts: 2,
      totalAttempts: 3,
      qwenSucceeded: true,
      playwrightSucceeded: true,
      lastFailureReason: 'Attempt 2 Playwright verification failed.',
      lastError: 'Attempt 2 Playwright verification failed.',
      escalationReason: 'Old escalation',
      escalatedAt: '2026-01-01T00:00:00.000Z',
      escalationDisposition: 'labelled',
      updatedAt: '2026-01-02T00:00:00.000Z',
      attemptHistory: [
        { attempt: 1, startedAt: '2026-01-01T00:00:00.000Z', completedAt: '2026-01-01T00:01:00.000Z', outcome: 'failed', qwenSucceeded: true, playwrightSucceeded: false, failureReason: 'Playwright failed.' },
        { attempt: 2, startedAt: '2026-01-01T00:02:00.000Z', completedAt: '2026-01-01T00:03:00.000Z', outcome: 'failed', qwenSucceeded: true, playwrightSucceeded: false, failureReason: 'Playwright failed.' },
        { attempt: 3, startedAt: '2026-01-01T00:04:00.000Z', completedAt: '2026-01-01T00:05:00.000Z', outcome: 'verified', qwenSucceeded: true, playwrightSucceeded: true },
      ],
    },
  };
  saveWorkflowState(statePath, state);

  const evidence = {
    parentJiraStatus: 'In Progress',
    remediationJiraStatuses: { 'REMEDIATION-1': 'Done' },
  };
  const reconciliation = reconcileWorkflowState(state, evidence);
  const validation = validateWorkflowStateAccuracy(state, evidence);
  assert.ok(reconciliation.detected.some((entry) => entry.code === 'STALE_RESOLVED_METADATA'));
  assert.ok(reconciliation.actions.some((entry) => entry.includes('normalized retry counters')));
  assert.strictEqual(validation.valid, true, validation.findings.map((entry) => entry.message).join('; '));
  assert.strictEqual((state.data.workflowSummary as { latestExecutionResult: string }).latestExecutionResult, 'PASSED');
  assert.strictEqual((state.data.remediationEscalationSummary as { status: string }).status, 'none');
  const remediation = (state.data.remediationExecution as Record<string, { lastFailureReason?: string; escalationReason?: string; attempts: number; totalAttempts: number; status: string; currentStatus: string }>)['REMEDIATION-1'];
  assert.strictEqual(remediation.lastFailureReason, undefined);
  assert.strictEqual(remediation.escalationReason, undefined);
  assert.strictEqual(remediation.status, 'closed');
  assert.strictEqual(remediation.currentStatus, 'closed');
  assert.strictEqual(remediation.attempts, 3);
  assert.strictEqual(remediation.totalAttempts, 3);

  state.data.remediationIssueKeys = { orphan: 'MISSING-CHILD' };
  state.data.remediationExecution = {
    ...(state.data.remediationExecution as Record<string, unknown>),
    'MISSING-CHILD': {
      issueKey: 'MISSING-CHILD', status: 'failed', currentStatus: 'failed',
      attempts: 1, totalAttempts: 1,
    },
  };
  const deletedChildReconciliation = reconcileWorkflowState(state, evidence);
  assert.ok(deletedChildReconciliation.actions.some((entry) => entry.includes('removed missing child issue')));
  assert.strictEqual(validateWorkflowStateAccuracy(state, evidence).findings.some((entry) => entry.code === 'ORPHAN_REMEDIATION_REFERENCE'), false);
  state.data.remediationIssueKeys = { 'finding:REM-001': 'REMEDIATION-1' };

  await runWorkflowStage(state, statePath, 'WORKFLOW_STATE_VALIDATION', async () => undefined);
  const resumed = loadWorkflowState(statePath, 'PARENT-1');
  assert.strictEqual(resumed.stages.WORKFLOW_STATE_VALIDATION.status, 'completed');
  assert.strictEqual((resumed.data.workflowSummary as { latestExecutionResult: string }).latestExecutionResult, 'PASSED');

  fs.rmSync(tempDirectory, { recursive: true, force: true });
  console.log('Workflow state accuracy validation tests passed.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
