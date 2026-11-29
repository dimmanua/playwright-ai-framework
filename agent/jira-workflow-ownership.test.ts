import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  activeWorkflowState,
  beginOrResumeWorkflow,
  completeActiveWorkflow,
  readActiveWorkflow,
  retireActiveWorkflow,
  resumeActiveWorkflow,
} from './jira-workflow-ownership';
import { saveWorkflowState } from './workflow-state';

const originalDirectory = process.cwd();
const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-workflow-ownership-'));
process.chdir(tempDirectory);

try {
  const story = { id: '10001', key: 'TEST-101', summary: 'Fresh story', status: 'In Progress' };
  const first = beginOrResumeWorkflow(story);
  assert.strictEqual(first.resumed, false);
  assert.ok(first.statePath.includes(first.state.executionId));
  assert.ok(!first.statePath.toLowerCase().includes(story.key.toLowerCase()));
  assert.deepStrictEqual(first.state.data.activeJiraStory, story);

  const resumed = activeWorkflowState(story);
  assert.strictEqual(resumed.resumed, true);
  assert.strictEqual(resumed.state.executionId, first.state.executionId);
  const strictResume = resumeActiveWorkflow();
  assert.strictEqual(strictResume.pointer.story.key, story.key);
  assert.strictEqual(strictResume.state.executionId, first.state.executionId);

  const otherStory = { id: '10099', key: 'TEST-999', summary: 'Must not steal ownership', status: 'In Progress' };
  assert.throws(() => beginOrResumeWorkflow(otherStory), /active execution .* owns TEST-101/);
  assert.throws(() => activeWorkflowState(otherStory), /does not match active execution/);
  assert.strictEqual(readActiveWorkflow()?.executionId, first.state.executionId);
  assert.strictEqual(readActiveWorkflow()?.story.key, story.key);

  completeActiveWorkflow(first.state.executionId);
  assert.strictEqual(readActiveWorkflow(), undefined, 'completed execution is removed from the active pointer');
  const afterCompletion = beginOrResumeWorkflow(story);
  assert.notStrictEqual(afterCompletion.state.executionId, first.state.executionId);
  completeActiveWorkflow(afterCompletion.state.executionId);

  const nextStory = { id: '10002', key: 'TEST-102', summary: 'Next story', status: 'In Progress' };
  const next = beginOrResumeWorkflow(nextStory);
  assert.notStrictEqual(next.state.executionId, afterCompletion.state.executionId);
  assert.ok(next.statePath.includes(next.state.executionId));
  completeActiveWorkflow(next.state.executionId);
  const readinessStory = { id: '10003', key: 'TEST-103', summary: 'Not executable', status: 'In Progress' };
  const readinessExecution = beginOrResumeWorkflow(readinessStory);
  const readinessEvidence = path.join(tempDirectory, 'readiness-report.md');
  fs.writeFileSync(readinessEvidence, `# Readiness\nStory ${readinessStory.key}\nExecution ${readinessExecution.state.executionId}\nReadiness decision: FAIL\n`);
  const retired = retireActiveWorkflow(readinessExecution.state.executionId, 'No executable target or acceptance criteria.', readinessEvidence);
  assert.strictEqual(readActiveWorkflow(), undefined, 'retirement releases active ownership');
  assert.ok(fs.existsSync(retired.statePath), 'retirement preserves workflow state');
  assert.ok(fs.existsSync(retired.retirementRecordPath), 'retirement preserves an audit record');
  const retiredState = JSON.parse(fs.readFileSync(retired.statePath, 'utf-8'));
  assert.strictEqual(retiredState.outcome, 'RETIRED');
  assert.strictEqual(retiredState.executionId, readinessExecution.state.executionId);
  const afterRetirement = beginOrResumeWorkflow({ id: '10004', key: 'TEST-104', summary: 'Next story', status: 'In Progress' });
  assert.notStrictEqual(afterRetirement.state.executionId, readinessExecution.state.executionId);
  completeActiveWorkflow(afterRetirement.state.executionId);

  const supersededStory = { id: '10083', key: 'TEST-183', summary: 'Legacy generation validation', status: 'In Progress' };
  const supersededExecution = beginOrResumeWorkflow(supersededStory);
  supersededExecution.state.data.testCaseTraceability = [{ testCaseId: 'TC-001', jiraIssueKey: 'TEST-184' }];
  saveWorkflowState(supersededExecution.statePath, supersededExecution.state);
  const retainedReport = path.join(tempDirectory, 'legacy-validation-report.md');
  fs.writeFileSync(retainedReport, `Retained evidence for ${supersededStory.key} ${supersededExecution.state.executionId}`);
  const supersessionEvidence = path.join(tempDirectory, 'architecture-supersession.md');
  fs.writeFileSync(supersessionEvidence, [
    `Story: ${supersededStory.key}`,
    `executionId: ${supersededExecution.state.executionId}`,
    'Retirement classification: ARCHITECTURE_SUPERSEDED',
    'Superseded by: bounded-v1',
    'Supersession rationale: legacy single-spec generation is replaced by bounded batches.',
  ].join('\n'));
  const wrongEvidence = path.join(tempDirectory, 'wrong-architecture-evidence.md');
  fs.writeFileSync(wrongEvidence, supersessionEvidence.replace(supersededExecution.state.executionId, 'different-execution'));
  assert.throws(() => retireActiveWorkflow(supersededExecution.state.executionId, 'Superseded.', wrongEvidence, 'ARCHITECTURE_SUPERSEDED'), /identify the active Story and executionId/);
  const architectureRetired = retireActiveWorkflow(
    supersededExecution.state.executionId,
    'Legacy monolithic generation is superseded by bounded-v1.',
    supersessionEvidence,
    'ARCHITECTURE_SUPERSEDED',
  );
  assert.strictEqual(readActiveWorkflow(), undefined, 'architecture retirement releases active ownership');
  assert.ok(fs.existsSync(architectureRetired.statePath));
  assert.ok(fs.existsSync(architectureRetired.retirementRecordPath));
  assert.ok(fs.existsSync(retainedReport), 'pre-existing report artifacts remain present');
  const architectureState = JSON.parse(fs.readFileSync(architectureRetired.statePath, 'utf8'));
  const architectureAudit = JSON.parse(fs.readFileSync(architectureRetired.retirementRecordPath, 'utf8'));
  assert.strictEqual(architectureState.outcome, 'RETIRED');
  assert.strictEqual(architectureState.retirementClassification, 'ARCHITECTURE_SUPERSEDED');
  assert.deepStrictEqual(architectureState.data.testCaseTraceability, [{ testCaseId: 'TC-001', jiraIssueKey: 'TEST-184' }]);
  assert.strictEqual(architectureAudit.classification, 'ARCHITECTURE_SUPERSEDED');
  assert.ok(architectureAudit.reason.includes('bounded-v1'));
  const releasedStory = beginOrResumeWorkflow({ id: '10100', key: 'TEST-200', summary: 'Bounded-v1 fresh validation', status: 'In Progress' });
  assert.notStrictEqual(releasedStory.state.executionId, supersededExecution.state.executionId, 'ownership can be acquired after retirement');
  console.log('Jira workflow ownership tests passed: execution-scoped resume, retirement, and ownership release.');
} finally {
  process.chdir(originalDirectory);
  fs.rmSync(tempDirectory, { recursive: true, force: true });
}
