import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';

export const WORKFLOW_STAGES = [
  'PREPARATION',
  'TEST_CASES',
  'JIRA_TEST_CASE_SYNC',
  'QA_APPROVAL_GATE',
  'QWEN_GENERATION',
  'GENERATED_CODE_REVIEW',
  'GENERATED_CODE_VALIDATION',
  'BEHAVIOR_VALIDATION',
  'PLAYWRIGHT_EXECUTION',
  'JIRA_TEST_CASE_RESULT_SYNC',
  'JIRA_SCREENSHOT_SYNC',
  'JIRA_COMMENT_SYNC',
  'QA_REVIEW',
  'REMEDIATION',
  'REMEDIATION_EXECUTION',
  'REMEDIATION_VERIFICATION',
  'REMEDIATION_ESCALATED',
  'JIRA_DONE_TRANSITION',
  'WORKFLOW_STATE_VALIDATION',
] as const;

const VERSION_1_WORKFLOW_STAGES = [
  'PREPARATION',
  'TEST_CASES',
  'QWEN_GENERATION',
  'PLAYWRIGHT_EXECUTION',
  'JIRA_TEST_CASE_SYNC',
  'JIRA_SCREENSHOT_SYNC',
  'JIRA_COMMENT_SYNC',
  'JIRA_DONE_TRANSITION',
] as const;

const VERSION_2_WORKFLOW_STAGES = [
  ...VERSION_1_WORKFLOW_STAGES.slice(0, -1),
  'QA_REVIEW',
  'REMEDIATION',
  'JIRA_DONE_TRANSITION',
] as const;

const VERSION_3_WORKFLOW_STAGES = [
  ...VERSION_2_WORKFLOW_STAGES.slice(0, -1),
  'REMEDIATION_EXECUTION',
  'REMEDIATION_VERIFICATION',
  'JIRA_DONE_TRANSITION',
] as const;

const VERSION_4_WORKFLOW_STAGES = [
  ...VERSION_3_WORKFLOW_STAGES.slice(0, -1),
  'REMEDIATION_ESCALATED',
  'JIRA_DONE_TRANSITION',
] as const;

const VERSION_5_WORKFLOW_STAGES = [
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
] as const;

const VERSION_6_WORKFLOW_STAGES = [
  'PREPARATION', 'TEST_CASES', 'JIRA_TEST_CASE_SYNC', 'QWEN_GENERATION',
  'GENERATED_CODE_VALIDATION', 'BEHAVIOR_VALIDATION', 'PLAYWRIGHT_EXECUTION',
  'JIRA_SCREENSHOT_SYNC', 'JIRA_COMMENT_SYNC', 'QA_REVIEW', 'REMEDIATION',
  'REMEDIATION_EXECUTION', 'REMEDIATION_VERIFICATION', 'REMEDIATION_ESCALATED',
  'JIRA_DONE_TRANSITION',
] as const;

const VERSION_7_WORKFLOW_STAGES = [
  'PREPARATION', 'TEST_CASES', 'QA_APPROVAL_GATE', 'JIRA_TEST_CASE_SYNC',
  'QWEN_GENERATION', 'GENERATED_CODE_VALIDATION', 'BEHAVIOR_VALIDATION',
  'PLAYWRIGHT_EXECUTION', 'JIRA_SCREENSHOT_SYNC', 'JIRA_COMMENT_SYNC', 'QA_REVIEW',
  'REMEDIATION', 'REMEDIATION_EXECUTION', 'REMEDIATION_VERIFICATION',
  'REMEDIATION_ESCALATED', 'JIRA_DONE_TRANSITION',
] as const;

const VERSION_8_WORKFLOW_STAGES = [
  'PREPARATION', 'TEST_CASES', 'QA_APPROVAL_GATE', 'JIRA_TEST_CASE_SYNC',
  'QWEN_GENERATION', 'GENERATED_CODE_REVIEW', 'GENERATED_CODE_VALIDATION',
  'BEHAVIOR_VALIDATION', 'PLAYWRIGHT_EXECUTION', 'JIRA_SCREENSHOT_SYNC',
  'JIRA_COMMENT_SYNC', 'QA_REVIEW', 'REMEDIATION', 'REMEDIATION_EXECUTION',
  'REMEDIATION_VERIFICATION', 'REMEDIATION_ESCALATED', 'JIRA_DONE_TRANSITION',
] as const;

const VERSION_9_WORKFLOW_STAGES = [
  'PREPARATION', 'TEST_CASES', 'QA_APPROVAL_GATE', 'JIRA_TEST_CASE_SYNC',
  'QWEN_GENERATION', 'GENERATED_CODE_REVIEW', 'GENERATED_CODE_VALIDATION',
  'BEHAVIOR_VALIDATION', 'PLAYWRIGHT_EXECUTION', 'JIRA_TEST_CASE_RESULT_SYNC',
  'JIRA_SCREENSHOT_SYNC', 'JIRA_COMMENT_SYNC', 'QA_REVIEW', 'REMEDIATION',
  'REMEDIATION_EXECUTION', 'REMEDIATION_VERIFICATION', 'REMEDIATION_ESCALATED',
  'JIRA_DONE_TRANSITION',
] as const;

export type WorkflowStage = (typeof WORKFLOW_STAGES)[number];
export type WorkflowStageStatus = 'pending' | 'in_progress' | 'completed' | 'failed';
export type WorkflowOutcome = 'DONE' | 'FAILED' | 'BLOCKED' | 'RETIRED';
export type WorkflowRetirementClassification = 'READINESS_FAIL' | 'ARCHITECTURE_SUPERSEDED';

export interface WorkflowStageRecord {
  status: WorkflowStageStatus;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
}

export interface WorkflowState {
  version: 10;
  issueKey: string;
  executionId: string;
  createdAt: string;
  updatedAt: string;
  outcome?: WorkflowOutcome;
  retiredAt?: string;
  retirementReason?: string;
  retirementClassification?: WorkflowRetirementClassification;
  retirementEvidence?: string;
  stages: Record<WorkflowStage, WorkflowStageRecord>;
  data: Record<string, unknown>;
}

interface LegacyWorkflowState {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  issueKey: string;
  executionId: string;
  createdAt: string;
  updatedAt: string;
  stages: Partial<Record<WorkflowStage, WorkflowStageRecord>>;
  data: Record<string, unknown>;
}

export interface StageRunResult<T> {
  skipped: boolean;
  value?: T;
}

export function executionWorkflowStatePath(executionId: string): string {
  return path.join('artifacts', 'workflows', executionId, 'workflow-state.json');
}

export function createWorkflowState(issueKey: string): WorkflowState {
  const timestamp = new Date().toISOString();
  const stages = Object.fromEntries(
    WORKFLOW_STAGES.map((stage) => [stage, { status: 'pending', updatedAt: timestamp }]),
  ) as Record<WorkflowStage, WorkflowStageRecord>;

  return {
    version: 10,
    issueKey: issueKey.toUpperCase(),
    executionId: randomUUID(),
    createdAt: timestamp,
    updatedAt: timestamp,
    stages,
    data: {},
  };
}

export function saveWorkflowState(filePath: string, state: WorkflowState): void {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(temporaryPath, `${JSON.stringify(state, null, 2)}\n`, 'utf-8');
  try {
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    throw error;
  }
}

export function loadWorkflowState(filePath: string, issueKey: string): WorkflowState {
  if (!fs.existsSync(filePath)) {
    const state = createWorkflowState(issueKey);
    saveWorkflowState(filePath, state);
    return state;
  }

  const parsed: unknown = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  if (isWorkflowState(parsed) && parsed.issueKey === issueKey.toUpperCase()) {
    return parsed;
  }
  if (isLegacyWorkflowState(parsed) && parsed.issueKey === issueKey.toUpperCase()) {
    const migrated = parsed;
    const timestamp = new Date().toISOString();
    const stages = {} as Record<WorkflowStage, WorkflowStageRecord>;
    for (const stage of WORKFLOW_STAGES) {
      stages[stage] = migrated.stages[stage] || { status: 'pending', updatedAt: timestamp };
    }
    const state: WorkflowState = { ...migrated, version: 10, stages };
    saveWorkflowState(filePath, state);
    console.log('[STATE] Migrated saved workflow state to version 10.');
    return state;
  }
  throw new Error(`[STATE] Invalid or mismatched workflow state at ${filePath}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isWorkflowState(value: unknown): value is WorkflowState {
  if (
    !isRecord(value) ||
    value.version !== 10 ||
    typeof value.issueKey !== 'string' ||
    typeof value.executionId !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    (value.outcome !== undefined && !['DONE', 'FAILED', 'BLOCKED', 'RETIRED'].includes(String(value.outcome))) ||
    (value.retiredAt !== undefined && typeof value.retiredAt !== 'string') ||
    (value.retirementReason !== undefined && typeof value.retirementReason !== 'string') ||
    (value.retirementClassification !== undefined && !['READINESS_FAIL', 'ARCHITECTURE_SUPERSEDED'].includes(String(value.retirementClassification))) ||
    (value.retirementEvidence !== undefined && typeof value.retirementEvidence !== 'string') ||
    !isRecord(value.stages) ||
    !isRecord(value.data)
  ) {
    return false;
  }

  const stages = value.stages;
  if (!isRecord(stages)) return false;
  const validStatuses: WorkflowStageStatus[] = ['pending', 'in_progress', 'completed', 'failed'];
  return WORKFLOW_STAGES.every((stage) => {
    const record = stages[stage];
    return isWorkflowStageRecord(record, validStatuses);
  });
}

function isLegacyWorkflowState(value: unknown): value is LegacyWorkflowState {
  if (
    !isRecord(value) ||
    (value.version !== 1 && value.version !== 2 && value.version !== 3 &&
      value.version !== 4 && value.version !== 5 && value.version !== 6 && value.version !== 7 && value.version !== 8 && value.version !== 9) ||
    typeof value.issueKey !== 'string' ||
    typeof value.executionId !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    !isRecord(value.stages) ||
    !isRecord(value.data)
  ) {
    return false;
  }
  const stages = value.stages;
  const validStatuses: WorkflowStageStatus[] = ['pending', 'in_progress', 'completed', 'failed'];
  const legacyStages = value.version === 1
    ? VERSION_1_WORKFLOW_STAGES
    : value.version === 2
      ? VERSION_2_WORKFLOW_STAGES
      : value.version === 3
        ? VERSION_3_WORKFLOW_STAGES
        : value.version === 4
          ? VERSION_4_WORKFLOW_STAGES
          : value.version === 5
            ? VERSION_5_WORKFLOW_STAGES
          : value.version === 6
            ? VERSION_6_WORKFLOW_STAGES
            : value.version === 7
              ? VERSION_7_WORKFLOW_STAGES
              : value.version === 8
                ? VERSION_8_WORKFLOW_STAGES
                : VERSION_9_WORKFLOW_STAGES;
  return legacyStages.every((stage) =>
    isWorkflowStageRecord(stages[stage], validStatuses),
  );
}

function isWorkflowStageRecord(
  value: unknown,
  validStatuses: WorkflowStageStatus[],
): value is WorkflowStageRecord {
  return (
    isRecord(value) &&
    validStatuses.some((status) => status === value.status) &&
    typeof value.updatedAt === 'string' &&
    (value.startedAt === undefined || typeof value.startedAt === 'string') &&
    (value.completedAt === undefined || typeof value.completedAt === 'string') &&
    (value.error === undefined || typeof value.error === 'string')
  );
}
export function invalidateWorkflowFrom(
  state: WorkflowState,
  filePath: string,
  stage: WorkflowStage,
): void {
  const firstInvalidStage = WORKFLOW_STAGES.indexOf(stage);
  const timestamp = new Date().toISOString();
  for (const downstreamStage of WORKFLOW_STAGES.slice(firstInvalidStage)) {
    state.stages[downstreamStage] = { status: 'pending', updatedAt: timestamp };
  }
  const dataToClear: Partial<Record<WorkflowStage, string[]>> = {
    PREPARATION: ['testCasesHash', 'testCaseGeneration', 'testCaseArtifactState', 'testCaseTraceability', 'qaApprovalGate', 'qaApprovalCoverageHash', 'specHash', 'generatedCodeAttempts', 'generatedCodeReview', 'generatedCodeReviewHistory', 'generatedCodeValidation', 'behaviorValidation', 'playwrightResult', 'caseSyncResults', 'testCaseLifecycle', 'workflowStateValidation'],
    TEST_CASES: ['testCasesHash', 'testCaseGeneration', 'testCaseArtifactState', 'testCaseTraceability', 'qaApprovalGate', 'qaApprovalCoverageHash', 'specHash', 'generatedCodeAttempts', 'generatedCodeReview', 'generatedCodeReviewHistory', 'generatedCodeValidation', 'behaviorValidation', 'playwrightResult', 'caseSyncResults', 'testCaseLifecycle', 'workflowStateValidation'],
    QA_APPROVAL_GATE: ['qaApprovalGate'],
    QWEN_GENERATION: ['specHash', 'generatedCodeAttempts', 'generatedCodeReview', 'generatedCodeReviewHistory', 'generatedCodeValidation', 'behaviorValidation', 'playwrightResult'],
    GENERATED_CODE_REVIEW: ['generatedCodeReview'],
    GENERATED_CODE_VALIDATION: ['generatedCodeValidation', 'behaviorValidation', 'playwrightResult'],
    BEHAVIOR_VALIDATION: ['behaviorValidation', 'playwrightResult'],
    PLAYWRIGHT_EXECUTION: ['playwrightResult', 'testCasePlaywrightResults', 'testCaseResultSync', 'testCaseResultSyncReport'],
    JIRA_TEST_CASE_RESULT_SYNC: ['testCaseResultSync', 'testCaseResultSyncReport'],
    JIRA_TEST_CASE_SYNC: ['caseSyncResults'],
    QA_REVIEW: ['reviewFingerprint', 'reviewStatus', 'reviewFindingCount', 'remediationIssueKeys'],
    REMEDIATION: ['remediationIssueKeys'],
    WORKFLOW_STATE_VALIDATION: ['workflowStateValidation'],
  };
  for (const key of dataToClear[stage] || []) delete state.data[key];
  // An execution identifier is stable across process resumes. A new execution
  // gets a new identifier when Jira ownership is acquired.
  saveWorkflowState(filePath, state);
}

export function logWorkflowResume(state: WorkflowState): WorkflowStage {
  const currentIndex = WORKFLOW_STAGES.findIndex(
    (stage) => state.stages[stage].status !== 'completed',
  );
  if (currentIndex === -1) {
    console.log('[STATE] Workflow complete.');
    return WORKFLOW_STAGES[WORKFLOW_STAGES.length - 1];
  }
  const currentStage = WORKFLOW_STAGES[currentIndex];
  console.log(`[STATE] Current stage: ${currentStage}`);
  if (currentIndex > 0) console.log(`[STATE] Resuming from ${currentStage}`);
  return currentStage;
}

export function markWorkflowStage(
  state: WorkflowState,
  filePath: string,
  stage: WorkflowStage,
  status: WorkflowStageStatus,
  error?: string,
): void {
  const updatedAt = new Date().toISOString();
  const previous = state.stages[stage];
  state.stages[stage] = {
    status,
    updatedAt,
    startedAt: status === 'in_progress' ? updatedAt : previous.startedAt,
    completedAt: status === 'completed' ? updatedAt : undefined,
    error,
  };
  saveWorkflowState(filePath, state);
}

export async function runWorkflowStage<T>(
  state: WorkflowState,
  filePath: string,
  stage: WorkflowStage,
  action: () => Promise<T>,
  options: { force?: boolean } = {},
): Promise<StageRunResult<T>> {
  if (state.stages[stage].status === 'completed' && !options.force) {
    console.log(`[STATE] Skipping completed stage: ${stage}`);
    return { skipped: true };
  }

  const startedAt = new Date().toISOString();
  state.stages[stage] = { status: 'in_progress', startedAt, updatedAt: startedAt };
  saveWorkflowState(filePath, state);
  console.log(`[STATE] Current stage: ${stage}`);

  try {
    const value = await action();
    const completedAt = new Date().toISOString();
    state.stages[stage] = { status: 'completed', startedAt, completedAt, updatedAt: completedAt };
    saveWorkflowState(filePath, state);
    return { skipped: false, value };
  } catch (error) {
    const updatedAt = new Date().toISOString();
    state.stages[stage] = {
      status: 'failed',
      startedAt,
      updatedAt,
      error: error instanceof Error ? error.message : String(error),
    };
    saveWorkflowState(filePath, state);
    throw error;
  }
}
