import { WorkflowState } from './workflow-state';
import * as fs from 'fs';
import * as path from 'path';

type RemediationStatus = 'pending' | 'qwen_running' | 'generated' | 'qwen_failed' |
  'verification_running' | 'failed' | 'verified' | 'escalated' | 'closed';

interface RemediationAttempt {
  attempt: number;
  startedAt: string;
  completedAt?: string;
  qwenSucceeded?: boolean;
  playwrightSucceeded?: boolean;
  outcome?: 'failed' | 'verified';
  failureReason?: string;
  resultFile?: string;
}

interface RemediationRecord {
  issueKey: string;
  status: RemediationStatus;
  currentStatus?: RemediationStatus;
  totalAttempts?: number;
  attempts?: number;
  qwenSucceeded?: boolean;
  playwrightSucceeded?: boolean;
  lastFailureReason?: string;
  lastError?: string;
  escalationReason?: string;
  escalatedAt?: string;
  escalationDisposition?: 'transitioned' | 'labelled';
  attemptHistory?: RemediationAttempt[];
  resultFile?: string;
  resultFilename?: string;
  updatedAt?: string;
  verifiedAt?: string;
  closedAt?: string;
  /** Set when the finding behind this remediation was audited as a false positive and closed as not applicable. */
  disposition?: 'NOT_APPLICABLE_FALSE_POSITIVE';
  dispositionReason?: string;
}

/** A closed false-positive remediation never needed a fix, so it carries no Qwen/Playwright success evidence. */
function isFalsePositiveClosure(record: RemediationRecord): boolean {
  return record.status === 'closed' && record.disposition === 'NOT_APPLICABLE_FALSE_POSITIVE';
}

export interface WorkflowStateValidationEvidence {
  parentJiraStatus?: string;
  remediationJiraStatuses?: Record<string, string>;
}

export interface WorkflowStateFinding {
  code: string;
  message: string;
  issueKey?: string;
}

export interface WorkflowStateReconciliation {
  actions: string[];
  detected: WorkflowStateFinding[];
  reconciledAt: string;
}

export interface WorkflowStateValidationResult {
  valid: boolean;
  findings: WorkflowStateFinding[];
  checkedAt: string;
  evidence: WorkflowStateValidationEvidence;
}

export function writeWorkflowStateAccuracyReport(
  parentKey: string,
  state: WorkflowState,
  validation: WorkflowStateValidationResult,
  reconciliation: WorkflowStateReconciliation,
  resumeEvidence: string[] = [],
): void {
  const statuses = validation.evidence.remediationJiraStatuses || {};
  const issueDirectory = path.join('artifacts', parentKey.toLowerCase());
  fs.mkdirSync(path.join(issueDirectory, 'reviews'), { recursive: true });
  const report = [
    '# Workflow State Accuracy Validation Report',
    '',
    `**Validation:** ${validation.valid ? 'PASS' : 'FAIL'}`,
    `**Issue:** ${parentKey.toUpperCase()}`,
    `**Execution ID:** ${state.executionId}`,
    `**Checked:** ${validation.checkedAt}`,
    `**Latest workflow result:** ${(state.data.workflowSummary as { latestExecutionResult?: string } | undefined)?.latestExecutionResult || 'Unknown'}`,
    '',
    '## Identified Inconsistencies',
    '',
    ...(reconciliation.detected.length
      ? reconciliation.detected.map((item) => `- [${item.code}]${item.issueKey ? ` ${item.issueKey}:` : ''} ${item.message}`)
      : ['- No stale or contradictory metadata was detected.']),
    '',
    '## Implemented Reconciliation Fixes',
    '',
    ...(reconciliation.actions.length
      ? reconciliation.actions.map((action) => `- ${action}`)
      : ['- No changes were required.']),
    '',
    '## Reconciliation Rules',
    '',
    '- Keep failed attempts in `attemptHistory`; clear active failure fields only after successful Qwen and Playwright verification.',
    '- Clear escalation fields unless the remediation record remains actively escalated.',
    '- Normalize `currentStatus`, `status`, `attempts`, and `totalAttempts` before validating final state.',
    '- Reconcile local closure with Jira: a verified but Jira-open issue remains retryable; a Jira-done and locally verified issue is recorded closed.',
    '- Recompute escalation, remediation, execution, and workflow summaries from current records; retain earlier failures only as explicitly resolved history.',
    '',
    '## Validation Logic',
    '',
    'Checks stale failure/escalation fields, retry counter and status contradictions, closed/verified evidence, orphan Jira remediation references, Jira/local status disagreements, stale escalation summaries, and invalid parent Done combinations.',
    '',
    '### Findings',
    '',
    ...(validation.findings.length
      ? validation.findings.map((item) => `- [${item.code}]${item.issueKey ? ` ${item.issueKey}:` : ''} ${item.message}`)
      : ['- No remaining validation findings.']),
    '',
    '## Jira Evidence',
    '',
    `- Parent Jira status: ${validation.evidence.parentJiraStatus || 'Not queried'}`,
    ...Object.entries(statuses).map(([key, status]) => `- Remediation ${key}: Jira status ${status}`),
    '',
    '## Resume Behavior Analysis',
    '',
    ...(resumeEvidence.length ? resumeEvidence.map((line) => `- ${line}`) : [
      '- Resume validation was not separately recorded in this run.',
      '- On resume, completed stages are reused; failed/in-progress stages are eligible for retry, and reconciliation refreshes summaries from persisted attempts and current Jira evidence.',
    ]),
    '',
    '## Remaining Risks',
    '',
    '- A workflow-state file cannot prove Jira state without a current Jira status query; the production pipeline now queries Jira before final validation.',
    '- A process crash during a Jira mutation can leave the external mutation complete before the local checkpoint; comments, attachments, transitions, and stage retries must remain idempotent.',
    '- Historical state files created before attempt history was persisted can be reconciled from execution artifacts, but may not contain every per-attempt detail.',
    '',
  ].join('\n');
  fs.writeFileSync('workflow-state-accuracy-report.md', report, 'utf-8');
  fs.writeFileSync(path.join(issueDirectory, 'reviews', 'workflow-state-accuracy-report.md'), report, 'utf-8');
}

function getRemediationRecords(state: WorkflowState): Record<string, RemediationRecord> {
  const value = state.data.remediationExecution;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return value as Record<string, RemediationRecord>;
}

function jiraStatusIsDone(status: string | undefined): boolean {
  return Boolean(status && ['done', 'closed', 'resolved', 'complete', 'completed'].includes(status.toLowerCase()));
}

function finding(code: string, message: string, issueKey?: string): WorkflowStateFinding {
  return { code, message, issueKey };
}

export function reconcileWorkflowState(
  state: WorkflowState,
  evidence: WorkflowStateValidationEvidence = {},
): WorkflowStateReconciliation {
  const actions: string[] = [];
  const detected: WorkflowStateFinding[] = [];
  const records = getRemediationRecords(state);
  const remIssueKeys = state.data.remediationIssueKeys;
  const remIssueMap = remIssueKeys && typeof remIssueKeys === 'object' && !Array.isArray(remIssueKeys)
    ? remIssueKeys as Record<string, string>
    : undefined;

  // Jira's execution-scoped query is authoritative for which child issues are
  // still active. A missing child is treated as deleted/removed, not as a
  // workflow failure or a dependency on historical Jira data.
  if (evidence.remediationJiraStatuses) {
    for (const key of Object.keys(records)) {
      if (!Object.prototype.hasOwnProperty.call(evidence.remediationJiraStatuses, key)) {
        delete records[key];
        detected.push(finding('MISSING_CURRENT_EXECUTION_ISSUE_REMOVED', 'Removed state for a Jira child that is no longer present in the active execution hierarchy.', key));
        actions.push(`${key}: removed missing child issue and its execution reference`);
        if (remIssueMap) {
          for (const [identity, mappedKey] of Object.entries(remIssueMap)) {
            if (mappedKey === key) delete remIssueMap[identity];
          }
        }
      }
    }
    if (remIssueMap) {
      for (const [identity, key] of Object.entries(remIssueMap)) {
        if (!Object.prototype.hasOwnProperty.call(evidence.remediationJiraStatuses, key)) delete remIssueMap[identity];
      }
    }
  }
  const referencedKeys = remIssueMap ? Object.values(remIssueMap) : [];

  for (const [key, record] of Object.entries(records)) {
    const count = Number.isInteger(record.totalAttempts) ? record.totalAttempts! : record.attempts || 0;
    if (record.totalAttempts !== count || record.attempts !== count) {
      detected.push(finding('RETRY_COUNT_MISMATCH', `Attempt counters disagreed; normalized both to ${count}.`, key));
      record.totalAttempts = count;
      record.attempts = count;
      actions.push(`${key}: normalized retry counters to ${count}`);
    }
    if (record.currentStatus !== record.status) {
      detected.push(finding('STATUS_MISMATCH', `Current status disagreed with status (${record.currentStatus || 'missing'} vs ${record.status}); normalized.`, key));
      record.currentStatus = record.status;
      actions.push(`${key}: synchronized currentStatus with final status ${record.status}`);
    }
    if (!Array.isArray(record.attemptHistory)) {
      record.attemptHistory = [];
      if (count > 0) actions.push(`${key}: initialized attempt history; earlier attempt details remain in execution artifacts`);
    }
    const historyAttempts = new Set(record.attemptHistory.map((attempt) => attempt.attempt));
    if (count > 0 && record.attemptHistory.length > 0 && !historyAttempts.has(count)) {
      detected.push(finding('MISSING_LATEST_ATTEMPT', `Attempt history does not contain latest attempt ${count}.`, key));
    }

    const resolved = record.status === 'verified' || record.status === 'closed';
    if (resolved && record.qwenSucceeded === true && record.playwrightSucceeded === true) {
      for (const field of ['lastFailureReason', 'lastError', 'escalationReason', 'escalatedAt', 'escalationDisposition'] as const) {
        if (record[field] !== undefined) {
          detected.push(finding('STALE_RESOLVED_METADATA', `Resolved remediation retained stale ${field}; cleared while keeping failed-attempt history.`, key));
          delete record[field];
          actions.push(`${key}: cleared stale ${field} from verified remediation`);
        }
      }
      record.verifiedAt ||= record.updatedAt || new Date().toISOString();
      if (record.status === 'closed') record.closedAt ||= record.updatedAt || record.verifiedAt;
    } else if (record.status !== 'escalated') {
      for (const field of ['escalationReason', 'escalatedAt', 'escalationDisposition'] as const) {
        if (record[field] !== undefined) {
          detected.push(finding('STALE_ESCALATION', `Non-escalated remediation retained ${field}; cleared.`, key));
          delete record[field];
          actions.push(`${key}: cleared inapplicable ${field}`);
        }
      }
    }

    const jiraStatus = evidence.remediationJiraStatuses?.[key];
    if (record.status === 'closed' && jiraStatus && !jiraStatusIsDone(jiraStatus) &&
      record.qwenSucceeded === true && record.playwrightSucceeded === true) {
      record.status = 'verified';
      record.currentStatus = 'verified';
      record.closedAt = undefined;
      detected.push(finding('LOCAL_CLOSURE_AHEAD_OF_JIRA', `Jira remains ${jiraStatus}; reopened local record at verified so closure can be retried.`, key));
      actions.push(`${key}: changed closed to verified because Jira has not reached a done status`);
    }
    if (record.status === 'verified' && jiraStatus && jiraStatusIsDone(jiraStatus) &&
      record.qwenSucceeded === true && record.playwrightSucceeded === true) {
      record.status = 'closed';
      record.currentStatus = 'closed';
      record.closedAt ||= new Date().toISOString();
      detected.push(finding('JIRA_CLOSURE_NOT_RECORDED', `Jira is ${jiraStatus}; reconciled locally verified record to closed.`, key));
      actions.push(`${key}: synchronized local closed state with Jira ${jiraStatus}`);
    }
    if (record.status === 'closed' && jiraStatus && !jiraStatusIsDone(jiraStatus)) {
      detected.push(finding('JIRA_STATE_CONTRADICTION', `Local remediation is closed but Jira status is ${jiraStatus}.`, key));
    }
    if (record.status === 'escalated' && jiraStatus && jiraStatusIsDone(jiraStatus)) {
      detected.push(finding('JIRA_STATE_CONTRADICTION', `Local remediation is escalated but Jira status is ${jiraStatus}.`, key));
    }
  }

  const recordKeys = new Set(Object.keys(records));
  for (const key of referencedKeys) {
    if (!recordKeys.has(key)) detected.push(finding('ORPHAN_REMEDIATION_REFERENCE', `Jira remediation mapping ${key} has no local execution record.`, key));
  }

  const activeEscalations = Object.values(records)
    .filter((record) => record.status === 'escalated')
    .map((record) => record.issueKey);
  state.data.remediationEscalationSummary = {
    status: activeEscalations.length ? 'active' : 'none',
    issueKeys: activeEscalations,
    updatedAt: new Date().toISOString(),
  };

  const hasSuccessfulVerification = Object.values(records).length > 0 &&
    Object.values(records).every((record) =>
      ['verified', 'closed'].includes(record.status) && record.qwenSucceeded === true && record.playwrightSucceeded === true,
    );
  const hasUnresolvedFailure = Object.values(records).some((record) => ['failed', 'qwen_failed'].includes(record.status));
  const hasActiveEscalation = activeEscalations.length > 0;
  const initialPlaywright = state.data.playwrightResult as { testStatus?: unknown } | undefined;
  const hasUnresolvedWork = Object.values(records).some((record) => !['verified', 'closed'].includes(record.status));
  const latestExecutionResult = hasSuccessfulVerification
    ? 'PASSED'
    : hasActiveEscalation
      ? 'BLOCKED'
      : hasUnresolvedFailure
        ? 'FAILED'
        : hasUnresolvedWork
          ? 'BLOCKED'
        : typeof initialPlaywright?.testStatus === 'string'
          ? initialPlaywright.testStatus
          : 'NOT_RUN';
  const priorHistory = Array.isArray(state.data.executionHistory)
    ? state.data.executionHistory as Array<Record<string, unknown>>
    : [];
  const currentExecutionId = state.executionId;
  const historical = priorHistory.filter((entry) => entry.executionId !== currentExecutionId);
  const latestVerifiedRecord = Object.values(records)
    .filter((record) => ['verified', 'closed'].includes(record.status) && record.playwrightSucceeded === true)
    .sort((left, right) => (right.verifiedAt || right.updatedAt || '').localeCompare(left.verifiedAt || left.updatedAt || ''))[0];
  const initialFailure = initialPlaywright?.testStatus === 'FAILED'
    ? [{
        stage: 'PLAYWRIGHT_EXECUTION',
        result: 'FAILED',
        resolved: hasSuccessfulVerification,
        resolvedBy: hasSuccessfulVerification ? latestVerifiedRecord?.issueKey : undefined,
        evidence: initialPlaywright,
      }]
    : [];
  const remediationAttempts = Object.values(records).flatMap((record) => record.attemptHistory || []);
  const failureHistory = remediationAttempts
    .filter((attempt) => attempt.outcome === 'failed')
    .map((attempt) => ({
      stage: 'REMEDIATION_VERIFICATION', result: 'FAILED', attempt: attempt.attempt,
      issueKey: Object.values(records).find((record) => record.attemptHistory?.includes(attempt))?.issueKey,
      resolved: hasSuccessfulVerification,
      resolvedBy: hasSuccessfulVerification ? latestVerifiedRecord?.issueKey : undefined,
      evidence: attempt.failureReason,
    }));
  const successHistory = remediationAttempts
    .filter((attempt) => attempt.outcome === 'verified')
    .map((attempt) => ({ stage: 'REMEDIATION_VERIFICATION', result: 'PASSED', attempt: attempt.attempt, issueKey: Object.values(records).find((record) => record.attemptHistory?.includes(attempt))?.issueKey }));
  state.data.executionHistory = [
    ...historical,
    ...initialFailure.map((entry) => ({ ...entry, executionId: currentExecutionId })),
    ...failureHistory.map((entry) => ({ ...entry, executionId: currentExecutionId })),
    ...successHistory.map((entry) => ({ ...entry, executionId: currentExecutionId })),
  ];
  state.data.remediationSummary = {
    status: hasSuccessfulVerification
      ? (Object.values(records).some((record) => record.status === 'verified') ? 'verified_pending_jira' : 'verified')
      : hasActiveEscalation ? 'escalated' : hasUnresolvedFailure ? 'failed' : 'pending_or_none',
    latestExecutionResult,
    issueKeys: Object.keys(records),
    attemptCount: remediationAttempts.length,
    resolvedFailureCount: failureHistory.length,
    updatedAt: new Date().toISOString(),
  };
  state.data.workflowSummary = {
    executionId: currentExecutionId,
    latestExecutionResult,
    initialPlaywrightResult: initialPlaywright?.testStatus || 'NOT_RUN',
    remediationStatus: (state.data.remediationSummary as { status: string }).status,
    activeEscalationIssueKeys: activeEscalations,
    updatedAt: new Date().toISOString(),
  };

  const reconciliation: WorkflowStateReconciliation = { actions, detected, reconciledAt: new Date().toISOString() };
  state.data.workflowStateReconciliation = reconciliation;
  return reconciliation;
}

export function validateWorkflowStateAccuracy(
  state: WorkflowState,
  evidence: WorkflowStateValidationEvidence = {},
): WorkflowStateValidationResult {
  const findings: WorkflowStateFinding[] = [];
  const records = getRemediationRecords(state);
  const refs = state.data.remediationIssueKeys;
  const referencedKeys = refs && typeof refs === 'object' && !Array.isArray(refs)
    ? Object.values(refs as Record<string, unknown>).filter((key): key is string => typeof key === 'string')
    : [];
  const statuses = Object.values(records);

  for (const record of statuses) {
    if (record.currentStatus !== record.status) findings.push(finding('STATUS_MISMATCH', `currentStatus ${record.currentStatus || 'missing'} differs from ${record.status}.`, record.issueKey));
    if (!Number.isInteger(record.totalAttempts) || record.totalAttempts !== record.attempts) findings.push(finding('RETRY_COUNT_MISMATCH', 'totalAttempts and attempts are not equal valid integers.', record.issueKey));
    if (record.status === 'closed') {
      if (!isFalsePositiveClosure(record) && (record.qwenSucceeded !== true || record.playwrightSucceeded !== true)) findings.push(finding('INVALID_CLOSED_STATE', 'Closed remediation lacks successful Qwen and Playwright evidence.', record.issueKey));
      if (record.lastFailureReason || record.lastError || record.escalationReason || record.escalatedAt || record.escalationDisposition) findings.push(finding('STALE_RESOLVED_METADATA', 'Closed remediation retains active failure/escalation metadata.', record.issueKey));
    }
    if (record.status === 'verified' && record.playwrightSucceeded !== true) findings.push(finding('INVALID_VERIFIED_STATE', 'Verified remediation has no successful Playwright result.', record.issueKey));
    if (record.status === 'escalated' && (!record.escalationReason || !record.escalatedAt)) findings.push(finding('INCOMPLETE_ESCALATION', 'Escalated remediation is missing reason or timestamp.', record.issueKey));
    if (record.status !== 'escalated' && (record.escalationReason || record.escalatedAt || record.escalationDisposition)) findings.push(finding('STALE_ESCALATION', 'Non-escalated remediation contains escalation metadata.', record.issueKey));
    const jiraStatus = evidence.remediationJiraStatuses?.[record.issueKey];
    if (record.status === 'closed' && jiraStatus && !jiraStatusIsDone(jiraStatus)) findings.push(finding('JIRA_STATE_CONTRADICTION', `Local closed remediation conflicts with Jira ${jiraStatus}.`, record.issueKey));
    if (record.status === 'escalated' && jiraStatus && jiraStatusIsDone(jiraStatus)) findings.push(finding('JIRA_STATE_CONTRADICTION', `Escalation conflicts with Jira ${jiraStatus}.`, record.issueKey));
  }
  const recordKeys = new Set(Object.keys(records));
  for (const key of referencedKeys) if (!recordKeys.has(key)) findings.push(finding('ORPHAN_REMEDIATION_REFERENCE', `${key} has a Jira mapping but no local execution record.`, key));

  const activeEscalations = statuses.filter((record) => record.status === 'escalated').map((record) => record.issueKey);
  const escalationSummary = state.data.remediationEscalationSummary as { status?: unknown; issueKeys?: unknown } | undefined;
  if (activeEscalations.length === 0 && escalationSummary?.status !== 'none') findings.push(finding('STALE_ESCALATION_SUMMARY', 'Escalation summary is not clear while no remediation is escalated.'));
  if (activeEscalations.length > 0 && escalationSummary?.status !== 'active') findings.push(finding('MISSING_ESCALATION_SUMMARY', 'Active escalation is not reflected in summary.'));
  const workflowSummary = state.data.workflowSummary as { latestExecutionResult?: unknown } | undefined;
  if (!workflowSummary?.latestExecutionResult) findings.push(finding('MISSING_WORKFLOW_SUMMARY', 'Latest execution result summary is missing.'));
  if (workflowSummary?.latestExecutionResult === 'PASSED' && activeEscalations.length > 0) findings.push(finding('CONTRADICTORY_FINAL_RESULT', 'Workflow is summarized as passed while escalations remain active.'));
  if (workflowSummary?.latestExecutionResult === 'PASSED' && statuses.some((record) => !isFalsePositiveClosure(record) && (
    !['verified', 'closed'].includes(record.status) || record.qwenSucceeded !== true || record.playwrightSucceeded !== true),
  )) findings.push(finding('CONTRADICTORY_FINAL_RESULT', 'Workflow is summarized as passed while remediation work is unresolved or unverified.'));
  if (evidence.parentJiraStatus && jiraStatusIsDone(evidence.parentJiraStatus)) {
    const liveStatuses = statuses.filter((record) => Object.prototype.hasOwnProperty.call(evidence.remediationJiraStatuses || {}, record.issueKey));
    const unfinished = liveStatuses.filter((record) => record.status !== 'closed');
    if (unfinished.length) findings.push(finding('INVALID_FINAL_STATE', `Parent Jira is Done while remediation remains unresolved: ${unfinished.map((record) => record.issueKey).join(', ')}.`));
    const notDoneInJira = liveStatuses.filter((record) => !jiraStatusIsDone(evidence.remediationJiraStatuses?.[record.issueKey]));
    if (notDoneInJira.length) findings.push(finding('INVALID_FINAL_STATE', `Parent Jira is Done while Jira remediation issues are not Done: ${notDoneInJira.map((record) => `${record.issueKey}=${evidence.remediationJiraStatuses?.[record.issueKey] || 'unknown'}`).join(', ')}.`));
  }
  return { valid: findings.length === 0, findings, checkedAt: new Date().toISOString(), evidence };
}
