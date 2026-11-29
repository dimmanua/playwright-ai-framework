import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { activeWorkflowState, readActiveWorkflow } from './jira-workflow-ownership';
import {
  loadWorkflowState,
  runWorkflowStage,
  saveWorkflowState,
} from './workflow-state';
import {
  reconcileWorkflowState,
  validateWorkflowStateAccuracy,
  WorkflowStateValidationEvidence,
} from './workflow-state-accuracy';

dotenv.config();
const base = (process.env.JIRA_BASE_URL || '').replace(/\/+$/, '');
const email = process.env.JIRA_EMAIL || '';
const token = process.env.JIRA_API_TOKEN || '';

async function request(endpoint: string): Promise<any> {
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const response = await fetch(`${base}/rest/api/3${endpoint}`, {
    headers: { Authorization: auth, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Jira ${response.status} ${endpoint}: ${await response.text()}`);
  return response.json();
}

async function main() {
  if (!base || !email || !token) throw new Error('Jira credentials are unavailable.');
  const pointer = readActiveWorkflow();
  if (!pointer) throw new Error('No currently active Jira workflow is owned.');
  const parent = await request(`/issue/${encodeURIComponent(pointer.story.key)}?fields=summary,status,issuetype`);
  const active = activeWorkflowState({
    id: parent.id,
    key: parent.key,
    summary: parent.fields.summary,
    status: parent.fields.status.name,
  });
  const state = active.state;
  const executionLabel = `qa-factory-execution-${state.executionId.toLowerCase()}`;
  const jql = `project = "${process.env.JIRA_PROJECT_KEY || 'KAN'}" AND labels = "${executionLabel}" AND labels = "qa-remediation" ORDER BY created ASC`;
  const childrenResponse = await request(`/search/jql?jql=${encodeURIComponent(jql)}&maxResults=100&fields=status,summary`);
  const childStatuses: Record<string, string> = Object.fromEntries(
    (childrenResponse.issues || []).map((issue: any) => [issue.key, issue.fields.status.name]),
  );
  const evidence: WorkflowStateValidationEvidence = {
    parentJiraStatus: parent.fields.status.name,
    remediationJiraStatuses: childStatuses,
  };
  const stage = await runWorkflowStage(state, pointer.statePath, 'WORKFLOW_STATE_VALIDATION', async () => {
    const reconciliation = reconcileWorkflowState(state, evidence);
    const validation = validateWorkflowStateAccuracy(state, evidence);
    state.data.workflowStateValidation = { ...validation, reconciliation, updatedAt: new Date().toISOString() };
    saveWorkflowState(pointer.statePath, state);
    if (!validation.valid) throw new Error(validation.findings.map((entry) => entry.message).join('; '));
    return { validation, reconciliation };
  }, { force: true });

  const resumed = loadWorkflowState(pointer.statePath, pointer.story.key);
  const resumeValidation = validateWorkflowStateAccuracy(resumed, evidence);
  const sameExecution = resumed.executionId === pointer.executionId;
  const stageCompleted = resumed.stages.WORKFLOW_STATE_VALIDATION.status === 'completed';
  const passed = stageCompleted && sameExecution && resumeValidation.valid && Boolean(stage.value?.validation.valid);
  const report = [
    '# Workflow State Live Validation Report', '',
    `**Decision:** ${passed ? 'PASS' : 'FAIL'}`,
    `**Jira issue queried:** ${parent.key} (HTTP 200)`,
    `**Jira status:** ${parent.fields.status.name}`,
    `**Execution ID:** ${state.executionId}`,
    `**Validation stage:** ${resumed.stages.WORKFLOW_STATE_VALIDATION.status}`,
    `**Resume validation:** ${resumeValidation.valid ? 'PASS' : 'FAIL'}; execution ID stable: ${sameExecution}`,
    '', '## Findings', '',
    ...(stage.value?.validation.findings.length ? stage.value.validation.findings.map((item: any) => `- ${item.code}: ${item.message}`) : ['- No validation findings.']),
    '', '## Reconciliation', '',
    ...(stage.value?.reconciliation.actions.length ? stage.value.reconciliation.actions.map((item: string) => `- ${item}`) : ['- No reconciliation changes were needed.']),
    '', '## Final workflow state', '',
    `- Current Story: ${parent.key} (${parent.fields.issuetype.name})` ,
    `- Latest execution: ${((resumed.data.workflowSummary as any)?.latestExecutionResult) || 'NOT_RUN'}`,
    `- Workflow state: ${pointer.statePath}`,
    `- Current execution child keys: ${Object.keys(childStatuses).join(', ') || 'none'}`,
    `- State persisted and reloaded after validation: ${stageCompleted}`,
    '',
  ].join('\n');
  fs.writeFileSync('workflow-state-live-validation-report.md', report, 'utf-8');
  console.log(JSON.stringify({ issueKey: parent.key, jiraStatus: parent.fields.status.name, decision: passed ? 'PASS' : 'FAIL', validationStage: resumed.stages.WORKFLOW_STATE_VALIDATION.status, sameExecution, report: 'workflow-state-live-validation-report.md' }, null, 2));
  if (!passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
