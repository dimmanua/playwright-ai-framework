import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';
import { activeWorkflowState, readActiveWorkflow } from './jira-workflow-ownership';

dotenv.config();
const base = (process.env.JIRA_BASE_URL || '').replace(/\/+$/, '');
const email = process.env.JIRA_EMAIL || '';
const token = process.env.JIRA_API_TOKEN || '';

async function main() {
  if (!base || !email || !token) throw new Error('Jira credentials are unavailable.');
  const pointer = readActiveWorkflow();
  if (!pointer || pointer.status !== 'active') throw new Error('No active Jira workflow ownership record exists.');
  const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
  const response = await fetch(
    `${base}/rest/api/3/issue/${encodeURIComponent(pointer.story.key)}?fields=summary,status,project,issuetype`,
    { headers: { Authorization: auth, Accept: 'application/json' } },
  );
  if (!response.ok) throw new Error(`Jira ${response.status}: ${await response.text()}`);
  const issue = await response.json() as any;
  if (issue.id !== pointer.story.id) throw new Error('Active workflow Jira issue ID no longer matches the current Jira issue.');
  const status = issue.fields.status.name;
  if (status.toLowerCase() !== 'in progress') throw new Error(`Owned Story is not In Progress (${status}).`);

  const firstState = activeWorkflowState({
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    status,
  });
  const resumedState = activeWorkflowState({
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    status,
  });
  const historicalReferences = [
    'remediationIssueKeys', 'qaReviewIssueKey', 'validationIssueKey', 'retryIssueKeys',
  ].filter((field) => Object.prototype.hasOwnProperty.call(resumedState.state.data, field));
  const checks = {
    jiraReadSucceeded: response.status === 200,
    selectedIssueIsStory: issue.fields.issuetype.name.toLowerCase() === (process.env.JIRA_STORY_ISSUE_TYPE || 'Story').toLowerCase(),
    jiraStatus: status,
    executionStatePathIsExecutionScoped: firstState.statePath.includes(pointer.executionId) && !firstState.statePath.toLowerCase().includes(pointer.story.key.toLowerCase()),
    preparationStageCompleted: resumedState.state.stages.PREPARATION.status === 'completed',
    resumePreservedExecutionId: firstState.state.executionId === resumedState.state.executionId && resumedState.state.executionId === pointer.executionId,
    historicalReferencesAbsent: historicalReferences.length === 0,
    workflowStatePath: resumedState.statePath,
    executionId: resumedState.state.executionId,
    historicalReferences,
  };
  const passed = checks.jiraReadSucceeded && checks.selectedIssueIsStory &&
    checks.executionStatePathIsExecutionScoped && checks.preparationStageCompleted &&
    checks.resumePreservedExecutionId && checks.historicalReferencesAbsent;
  const outputPath = path.join(path.dirname(resumedState.statePath), 'ownership-live-validation.json');
  fs.writeFileSync(outputPath, `${JSON.stringify({ issueKey: issue.key, summary: issue.fields.summary, status, checkedAt: new Date().toISOString(), decision: passed ? 'PASS' : 'FAIL', checks }, null, 2)}\n`, 'utf-8');
  console.log(JSON.stringify({ issueKey: issue.key, jiraHttpStatus: response.status, status, decision: passed ? 'PASS' : 'FAIL', checks, evidenceFile: outputPath }, null, 2));
  if (!passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
