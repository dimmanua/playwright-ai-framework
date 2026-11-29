import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import {
  markWorkflowStage,
  saveWorkflowState,
  WorkflowState,
} from './workflow-state';

export type RemediationExecutionStatus =
  | 'pending'
  | 'qwen_running'
  | 'generated'
  | 'qwen_failed'
  | 'verification_running'
  | 'failed'
  | 'verified'
  | 'escalated'
  | 'closed';

export interface RemediationIssue {
  key: string;
  summary: string;
  description: string;
  status: string;
  statusCategory?: string;
  createdAt: string;
}

export interface RemediationExecutionRecord {
  issueKey: string;
  status: RemediationExecutionStatus;
  currentStatus: RemediationExecutionStatus;
  totalAttempts: number;
  firstAttemptAt?: string;
  lastAttemptAt?: string;
  lastFailureReason?: string;
  escalationReason?: string;
  escalatedAt?: string;
  escalationDisposition?: 'transitioned' | 'labelled';
  playwrightSucceeded?: boolean;
  attempts: number;
  updatedAt: string;
  qwenSucceeded?: boolean;
  qwenOutputFile?: string;
  qwenSummaryFile?: string;
  resultFile?: string;
  resultFilename?: string;
  lastError?: string;
  verifiedAt?: string;
  closedAt?: string;
  attemptHistory?: Array<{
    attempt: number;
    startedAt: string;
    completedAt?: string;
    qwenSucceeded?: boolean;
    playwrightSucceeded?: boolean;
    outcome?: 'failed' | 'verified';
    failureReason?: string;
    resultFile?: string;
  }>;
}

export interface RemediationExecutionClient {
  listIssues(parentKey: string, executionId?: string): Promise<RemediationIssue[]>;
  updateDescription(issueKey: string, description: string): Promise<void>;
  addLabel(issueKey: string, label: string): Promise<void>;
  addComment(issueKey: string, marker: string, comment: string): Promise<void>;
  attachResult(issueKey: string, filePath: string, filename: string): Promise<void>;
  transitionToDone(issueKey: string): Promise<boolean>;
  transitionToEscalated(issueKey: string): Promise<boolean>;
}

export interface RemediationCommandResult {
  ok: boolean;
  output: string;
}

export interface ExecuteRemediationsOptions {
  parentKey: string;
  executionId?: string;
  rootDirectory?: string;
  statePath: string;
  state: WorkflowState;
  client: RemediationExecutionClient;
  runCommand(command: string): Promise<RemediationCommandResult>;
}

const DEFAULT_PLAYWRIGHT_COMMAND = 'npx.cmd playwright test';
export const DEFAULT_MAX_REMEDIATION_ATTEMPTS = 5;
const ISSUE_KEY_PATTERN = /^[A-Z][A-Z0-9_]*-\d+$/i;
const COMPLETED_STATUSES = new Set(['done', 'closed', 'resolved', 'complete', 'completed']);

export function getMaxRemediationAttempts(): number {
  const configured = process.env.MAX_REMEDIATION_ATTEMPTS;
  if (configured === undefined || configured.trim() === '') {
    return DEFAULT_MAX_REMEDIATION_ATTEMPTS;
  }
  const value = Number(configured);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new Error(
      `[REMEDIATION] MAX_REMEDIATION_ATTEMPTS must be a positive integer; received "${configured}".`,
    );
  }
  return value;
}

function assertIssueKey(issueKey: string): void {
  if (!ISSUE_KEY_PATTERN.test(issueKey)) {
    throw new Error(`[REMEDIATION] Invalid Jira issue key: ${issueKey}`);
  }
}

function getExecutionRecords(state: WorkflowState): Record<string, RemediationExecutionRecord> {
  const value = state.data.remediationExecution;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, RemediationExecutionRecord>;
  }
  const records: Record<string, RemediationExecutionRecord> = {};
  state.data.remediationExecution = records;
  return records;
}

function getOrCreateRecord(
  records: Record<string, RemediationExecutionRecord>,
  issue: RemediationIssue,
): RemediationExecutionRecord {
  const existing = records[issue.key];
  if (
    existing &&
    existing.issueKey === issue.key &&
    Number.isInteger(existing.totalAttempts ?? existing.attempts) &&
    (existing.totalAttempts ?? existing.attempts) >= 0
  ) {
    existing.totalAttempts = existing.totalAttempts ?? existing.attempts;
    existing.attempts = existing.totalAttempts;
    existing.status = existing.currentStatus || existing.status;
    existing.currentStatus = existing.status;
    existing.lastFailureReason = existing.lastFailureReason || existing.lastError;
    if (existing.totalAttempts > 0) {
      existing.firstAttemptAt ||= existing.updatedAt;
      existing.lastAttemptAt ||= existing.updatedAt;
    }
    return existing;
  }
  const record: RemediationExecutionRecord = {
    issueKey: issue.key,
    status: 'pending',
    currentStatus: 'pending',
    totalAttempts: 0,
    attempts: 0,
    updatedAt: new Date().toISOString(),
  };
  records[issue.key] = record;
  return record;
}

function persistRecord(
  state: WorkflowState,
  statePath: string,
  record: RemediationExecutionRecord,
): void {
  record.totalAttempts = record.totalAttempts ?? record.attempts;
  record.attempts = record.totalAttempts;
  record.currentStatus = record.status;
  if (record.status === 'closed' || record.status === 'verified') {
    record.lastError = undefined;
  } else if (record.status === 'failed') {
    record.lastError = record.lastFailureReason || record.lastError;
  }
  record.updatedAt = new Date().toISOString();
  saveWorkflowState(statePath, state);
}

function getAttemptHistoryRecord(
  record: RemediationExecutionRecord,
  startedAt = new Date().toISOString(),
): NonNullable<RemediationExecutionRecord['attemptHistory']>[number] {
  record.attemptHistory ||= [];
  let attempt = record.attemptHistory.find((entry) => entry.attempt === record.totalAttempts);
  if (!attempt) {
    attempt = { attempt: record.totalAttempts, startedAt };
    record.attemptHistory.push(attempt);
  }
  return attempt;
}

function isCompleted(issue: RemediationIssue): boolean {
  return COMPLETED_STATUSES.has(issue.status.toLowerCase()) ||
    issue.statusCategory?.toLowerCase() === 'done';
}

function sortOldestFirst(issues: RemediationIssue[]): RemediationIssue[] {
  return [...issues].sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.key.localeCompare(right.key),
  );
}

function quoteArgument(value: string): string {
  return `"${value.replace(/"/g, '\\"')}"`;
}

function getPlaywrightCommand(rootDirectory: string): string {
  const selectedSpec = process.env.REMEDIATION_PLAYWRIGHT_SPEC?.trim();
  if (!selectedSpec) return DEFAULT_PLAYWRIGHT_COMMAND;
  resolveWorkspacePath(rootDirectory, selectedSpec);
  return `${DEFAULT_PLAYWRIGHT_COMMAND} ${quoteArgument(selectedSpec)}`;
}

function relativePath(rootDirectory: string, filePath: string): string {
  return path.relative(rootDirectory, filePath).split(path.sep).join('/');
}

function resolveWorkspacePath(rootDirectory: string, filePath: string): string {
  const absolutePath = path.resolve(rootDirectory, filePath);
  const relative = path.relative(rootDirectory, absolutePath);
  if (
    !relative ||
    relative === '..' ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`[REMEDIATION] Refusing to access a path outside the workspace: ${filePath}`);
  }
  return absolutePath;
}

export function buildQwenRemediationCommand(
  taskFile: string,
  summaryFile: string,
  contextFiles: string[] = [],
): string {
  return [
    'npx.cmd ts-node agent/ask-qwen.ts',
    '--task',
    quoteArgument(taskFile),
    ...(contextFiles.length > 0 ? ['--context', quoteArgument(contextFiles.join(','))] : []),
    '--summary',
    quoteArgument(summaryFile),
  ].join(' ');
}

function getRemediationContextFiles(description: string, rootDirectory: string): string[] {
  const candidates = description.match(/(?:[A-Za-z0-9_.-]+[\\/])+[A-Za-z0-9_.-]+\.(?:ts|tsx|js|jsx|html|css)/g) || [];
  const seen = new Set<string>();
  const contextFiles: string[] = [];
  for (const candidate of candidates) {
    const normalized = candidate.replace(/\\/g, '/');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    try {
      const resolved = resolveWorkspacePath(rootDirectory, normalized);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) contextFiles.push(normalized);
    } catch {
      // Ignore prose that resembles a path but is outside the repository.
    }
    if (contextFiles.length >= 8) break;
  }
  return contextFiles;
}

function makeAttemptDirectory(
  rootDirectory: string,
  parentKey: string,
  issueKey: string,
  attempt: number,
): string {
  assertIssueKey(parentKey);
  assertIssueKey(issueKey);
  return path.join(
    rootDirectory,
    'artifacts',
    parentKey.toLowerCase(),
    'remediation-execution',
    issueKey.toLowerCase(),
    `attempt-${String(attempt).padStart(3, '0')}`,
  );
}

function readPriorFailure(record: RemediationExecutionRecord, rootDirectory: string): string {
  if (!record.resultFile) return '';
  const filePath = resolveWorkspacePath(rootDirectory, record.resultFile);
  if (!fs.existsSync(filePath)) return '';
  return fs.readFileSync(filePath, 'utf-8').slice(-4000);
}

function readQwenSummary(record: RemediationExecutionRecord, rootDirectory: string): string {
  if (!record.qwenSummaryFile) return '';
  const filePath = resolveWorkspacePath(rootDirectory, record.qwenSummaryFile);
  if (!fs.existsSync(filePath)) return '';
  return fs.readFileSync(filePath, 'utf-8').slice(-4000);
}

function buildTaskContent(issue: RemediationIssue, parentKey: string, previousFailure: string): string {
  return [
    '# Jira Remediation Implementation Task',
    '',
    `Parent Jira issue: ${parentKey}`,
    `Remediation Jira issue: ${issue.key}`,
    `Remediation title: ${issue.summary}`,
    '',
    '## Implementation objective',
    '',
    issue.description.trim() || issue.summary,
    '',
    'Implement this remediation in the repository using the existing project patterns. Keep the change limited to this finding, add or update focused tests where appropriate, and do not claim verification; the pipeline runs Playwright separately.',
    ...(previousFailure
      ? ['', '## Previous attempt output to address', '', previousFailure]
      : []),
    '',
  ].join('\n');
}

function commandOutput(result: RemediationCommandResult): string {
  return result.output || (result.ok ? '(no command output)' : '(command returned a failure without output)');
}

function failureSummary(record: RemediationExecutionRecord): string {
  const qwenResult = record.qwenSucceeded ? 'succeeded' : 'failed';
  const playwrightResult = record.playwrightSucceeded ? 'passed' : 'failed';
  return `Qwen ${qwenResult}; Playwright ${playwrightResult}. ${record.lastFailureReason || ''}`.trim();
}

function appendDescriptionEntry(
  description: string,
  marker: string,
  heading: string,
  body: string,
): string {
  if (description.includes(marker)) return description;
  return `${description.trim()}\n\n## ${heading}\n${marker}\n${body}`.trim();
}

function writeExecutionReport(
  rootDirectory: string,
  reportFile: string,
  issue: RemediationIssue,
  attempt: number,
  qwenSucceeded: boolean,
  qwenOutput: string,
  qwenSummary: string,
  playwrightResult: RemediationCommandResult,
): void {
  const report = [
    `# Remediation Execution - ${issue.key}`,
    '',
    `- **Attempt:** ${attempt}`,
    `- **Qwen command:** \`npx.cmd ts-node agent/ask-qwen.ts\``,
    `- **Qwen result:** ${qwenSucceeded ? 'SUCCEEDED' : 'FAILED'}`,
    `- **Playwright command:** \`${getPlaywrightCommand(rootDirectory)}\``,
    `- **Playwright result:** ${playwrightResult.ok ? 'PASSED' : 'FAILED'}`,
    '',
    '## Qwen output',
    '',
    qwenOutput.slice(-100000) || '(no output)',
    '',
    '## Qwen file summary',
    '',
    qwenSummary || '(summary artifact unavailable)',
    '',
    '## Playwright output',
    '',
    commandOutput(playwrightResult).slice(-100000),
    '',
  ].join('\n');
  const absolutePath = path.resolve(rootDirectory, reportFile);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, report, 'utf-8');
}

function processIsRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function readLockOwner(lockPath: string): { pid?: number; token?: string } {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(lockPath, 'utf-8'));
    if (!parsed || typeof parsed !== 'object') return {};
    const owner = parsed as { pid?: unknown; token?: unknown };
    return {
      pid: typeof owner.pid === 'number' ? owner.pid : undefined,
      token: typeof owner.token === 'string' ? owner.token : undefined,
    };
  } catch {
    return {};
  }
}

function acquireExecutionLock(rootDirectory: string, parentKey: string): () => void {
  assertIssueKey(parentKey);
  const lockPath = path.join(rootDirectory, 'artifacts', 'remediation-execution.lock');
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });

  let descriptor: number;
  try {
    descriptor = fs.openSync(lockPath, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const owner = readLockOwner(lockPath);
    if (!owner.pid || processIsRunning(owner.pid)) {
      throw new Error(
        `[REMEDIATION] Another remediation execution is active for ${parentKey} (PID ${owner.pid || 'unknown'}).`,
      );
    }
    fs.unlinkSync(lockPath);
    try {
      descriptor = fs.openSync(lockPath, 'wx');
    } catch (retryError) {
      if ((retryError as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error(`[REMEDIATION] Another process acquired the execution lock for ${parentKey}.`);
      }
      throw retryError;
    }
  }

  const token = randomUUID();
  fs.writeFileSync(
    descriptor,
    `${JSON.stringify({ pid: process.pid, token, startedAt: new Date().toISOString() })}\n`,
    'utf-8',
  );
  fs.closeSync(descriptor);

  return () => {
    const owner = readLockOwner(lockPath);
    if (owner.token === token) fs.unlinkSync(lockPath);
  };
}

async function syncAttemptResult(
  client: RemediationExecutionClient,
  issue: RemediationIssue,
  record: RemediationExecutionRecord,
  rootDirectory: string,
  passed: boolean,
): Promise<void> {
  if (!record.resultFile || !record.resultFilename) return;
  const absolutePath = resolveWorkspacePath(rootDirectory, record.resultFile);
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`[REMEDIATION] Execution report is missing for ${issue.key}: ${record.resultFile}`);
  }
  await client.attachResult(issue.key, absolutePath, record.resultFilename);

  const marker = passed
    ? `QA-FACTORY-REMEDIATION-VERIFIED:${issue.key}:ATTEMPT:${record.totalAttempts}`
    : `QA-FACTORY-REMEDIATION-FAILED:${issue.key}:ATTEMPT:${record.totalAttempts}`;
  const qwenSummary = readQwenSummary(record, rootDirectory);
  const implementationSummary = qwenSummary
    ? `\n\nQwen implementation summary:\n${qwenSummary}`
    : '';
  const comment = passed
    ? `${marker}\nImplementation generated through local Qwen and verified by ${getPlaywrightCommand(rootDirectory)}. The issue is ready to transition to Done.${implementationSummary}`
    : `${marker}\nAutomated remediation did not pass its verification gate. The issue remains open. See ${record.resultFilename}.`;
  await client.addComment(issue.key, marker, comment);

  const entry = passed
    ? `Implementation passed Playwright verification on attempt ${record.totalAttempts}. Execution output: ${record.resultFilename}.${implementationSummary}`
    : `Attempt ${record.totalAttempts} did not pass. Qwen success: ${record.qwenSucceeded ? 'yes' : 'no'}. Playwright result is recorded in ${record.resultFilename}.`;
  const descriptionMarker = `<!-- ${marker} -->`;
  const nextDescription = appendDescriptionEntry(
    issue.description,
    descriptionMarker,
    passed ? 'Automated remediation verified' : `Automated remediation attempt ${record.totalAttempts}`,
    `${descriptionMarker}\n${entry}`,
  );
  if (nextDescription !== issue.description) {
    await client.updateDescription(issue.key, nextDescription);
    issue.description = nextDescription;
  }
}

async function escalateIssue(
  client: RemediationExecutionClient,
  state: WorkflowState,
  statePath: string,
  issue: RemediationIssue,
  record: RemediationExecutionRecord,
  maximumAttempts: number,
): Promise<void> {
  const marker = `QA-FACTORY-REMEDIATION-ESCALATED:${issue.key}`;
  const descriptionMarker = `<!-- ${marker} -->`;
  record.status = 'escalated';
  record.escalationReason ||= `Maximum remediation attempts (${maximumAttempts}) reached; automatic retries are paused pending manual review.`;
  record.escalatedAt ||= new Date().toISOString();
  persistRecord(state, statePath, record);
  markWorkflowStage(state, statePath, 'REMEDIATION_ESCALATED', 'in_progress');
  console.log('[REMEDIATION] Escalation threshold reached');

  await client.addLabel(issue.key, 'qa-remediation-escalated');
  const details = [
    `Attempts: ${record.totalAttempts}/${maximumAttempts}`,
    `Failure summary: ${record.lastFailureReason || 'Remediation verification failed.'}`,
    `Last execution result: ${failureSummary(record)}; attached report: ${record.resultFilename || 'unavailable'}.`,
    `Escalation reason: ${record.escalationReason}`,
  ].join('\n');
  const description = appendDescriptionEntry(
    issue.description,
    descriptionMarker,
    'Remediation escalated',
    `${descriptionMarker}\n${details}`,
  );
  if (description !== issue.description) {
    await client.updateDescription(issue.key, description);
    issue.description = description;
  }
  await client.addComment(
    issue.key,
    marker,
    `${marker}\n${details}\nThe issue remains open for manual review; no more automatic Qwen or Playwright attempts will run.`,
  );

  if (record.escalationDisposition === undefined) {
    const transitioned = await client.transitionToEscalated(issue.key);
    record.escalationDisposition = transitioned ? 'transitioned' : 'labelled';
    if (!transitioned) {
      console.log(`[REMEDIATION] No Escalated workflow transition for ${issue.key}; leaving it open with the escalation label.`);
    }
  }
  persistRecord(state, statePath, record);
  markWorkflowStage(state, statePath, 'REMEDIATION_ESCALATED', 'completed');
  console.log(`[REMEDIATION] Issue escalated: ${issue.key}`);
}

async function finalizeVerifiedIssue(
  client: RemediationExecutionClient,
  issue: RemediationIssue,
  record: RemediationExecutionRecord,
  rootDirectory: string,
): Promise<void> {
  await syncAttemptResult(client, issue, record, rootDirectory, true);
  const transitioned = await client.transitionToDone(issue.key);
  if (!transitioned) {
    throw new Error(`[REMEDIATION] ${issue.key} could not be transitioned to Done.`);
  }
  record.status = 'closed';
  record.verifiedAt ||= new Date().toISOString();
  record.closedAt = new Date().toISOString();
  record.lastFailureReason = undefined;
  record.lastError = undefined;
  record.escalationReason = undefined;
  record.escalatedAt = undefined;
  record.escalationDisposition = undefined;
  const latestAttempt = record.attemptHistory?.find((attempt) => attempt.attempt === record.totalAttempts);
  if (latestAttempt) {
    latestAttempt.outcome = 'verified';
    latestAttempt.completedAt = record.closedAt;
  }
}

export async function executeRemediations(
  options: ExecuteRemediationsOptions,
): Promise<string[]> {
  const maximumAttempts = getMaxRemediationAttempts();
  const rootDirectory = path.resolve(options.rootDirectory || process.cwd());
  const releaseLock = acquireExecutionLock(rootDirectory, options.parentKey);
  const records = getExecutionRecords(options.state);
  const processedIssueKeys: string[] = [];
  let activeStage:
    | 'REMEDIATION_EXECUTION'
    | 'REMEDIATION_VERIFICATION'
    | 'REMEDIATION_ESCALATED' = 'REMEDIATION_EXECUTION';

  try {
    markWorkflowStage(
      options.state,
      options.statePath,
      'REMEDIATION_EXECUTION',
      'in_progress',
    );
    let issues: RemediationIssue[];
    try {
      issues = sortOldestFirst(await options.client.listIssues(options.parentKey, options.executionId || options.state.executionId))
        .filter((issue) => {
          const record = records[issue.key];
          return !isCompleted(issue) ||
            (record?.status === 'escalated' && issue.status.toLowerCase() === 'escalated');
        });
    } catch (error) {
      markWorkflowStage(
        options.state,
        options.statePath,
        'REMEDIATION_EXECUTION',
        'failed',
        error instanceof Error ? error.message : String(error),
      );
      throw error;
    }

    if (issues.length === 0) {
      markWorkflowStage(options.state, options.statePath, 'REMEDIATION_EXECUTION', 'completed');
      markWorkflowStage(options.state, options.statePath, 'REMEDIATION_VERIFICATION', 'completed');
      markWorkflowStage(options.state, options.statePath, 'REMEDIATION_ESCALATED', 'completed');
      return processedIssueKeys;
    }

    for (const issue of issues) {
      assertIssueKey(issue.key);
      const record = getOrCreateRecord(records, issue);
      if (record.status === 'closed') {
        record.status = 'verified';
        record.currentStatus = 'verified';
        record.closedAt = undefined;
        persistRecord(options.state, options.statePath, record);
      }

      if (record.status === 'escalated') {
        console.log(`[REMEDIATION] Skipping escalated issue: ${issue.key}`);
        activeStage = 'REMEDIATION_ESCALATED';
        await escalateIssue(
          options.client,
          options.state,
          options.statePath,
          issue,
          record,
          maximumAttempts,
        );
        break;
      }

      activeStage = 'REMEDIATION_EXECUTION';
      markWorkflowStage(options.state, options.statePath, activeStage, 'in_progress');

      if (record.status === 'verified') {
        activeStage = 'REMEDIATION_VERIFICATION';
        markWorkflowStage(options.state, options.statePath, activeStage, 'in_progress');
        await finalizeVerifiedIssue(options.client, issue, record, rootDirectory);
        persistRecord(options.state, options.statePath, record);
        markWorkflowStage(options.state, options.statePath, activeStage, 'completed');
        processedIssueKeys.push(issue.key);
        continue;
      }

      if (record.status === 'failed' && record.totalAttempts >= maximumAttempts) {
        activeStage = 'REMEDIATION_ESCALATED';
        await syncAttemptResult(options.client, issue, record, rootDirectory, false);
        await escalateIssue(
          options.client,
          options.state,
          options.statePath,
          issue,
          record,
          maximumAttempts,
        );
        markWorkflowStage(
          options.state,
          options.statePath,
          'REMEDIATION_VERIFICATION',
          'completed',
        );
        break;
      }

      if (record.status === 'qwen_running') {
        const summaryExists = record.qwenSummaryFile
          ? fs.existsSync(resolveWorkspacePath(rootDirectory, record.qwenSummaryFile))
          : false;
        if (summaryExists) {
          record.qwenSucceeded = true;
          record.status = 'generated';
          persistRecord(options.state, options.statePath, record);
        } else if (record.totalAttempts >= maximumAttempts) {
          record.qwenSucceeded = false;
          record.status = 'qwen_failed';
          record.lastFailureReason = 'The final Qwen attempt was interrupted before producing its summary.';
          persistRecord(options.state, options.statePath, record);
        }
      }

      if (record.status === 'failed') {
        await syncAttemptResult(options.client, issue, record, rootDirectory, false);
      }

      const canResumeVerification = [
        'generated',
        'qwen_failed',
        'verification_running',
      ].includes(record.status);
      if (!canResumeVerification) {
        const resumingQwen = record.status === 'qwen_running';
        if (!resumingQwen) {
          const attemptStartedAt = new Date().toISOString();
          record.totalAttempts += 1;
          record.firstAttemptAt ||= attemptStartedAt;
          record.lastAttemptAt = attemptStartedAt;
          record.status = 'qwen_running';
          record.lastError = undefined;
          record.escalationReason = undefined;
          record.escalatedAt = undefined;
          record.escalationDisposition = undefined;
          getAttemptHistoryRecord(record, attemptStartedAt);
          persistRecord(options.state, options.statePath, record);
        } else {
          console.log(`[STATE] Resuming ${issue.key} from Qwen without incrementing its attempt count.`);
        }
        console.log(`[REMEDIATION] Attempt ${record.totalAttempts}/${maximumAttempts}`);

        const attemptDirectory = makeAttemptDirectory(
          rootDirectory,
          options.parentKey,
          issue.key,
          record.totalAttempts,
        );
        fs.mkdirSync(attemptDirectory, { recursive: true });
        const taskFile = path.join(attemptDirectory, 'task.md');
        const qwenOutputFile = path.join(attemptDirectory, 'qwen-output.txt');
        const qwenSummaryFile = path.join(attemptDirectory, 'qwen-summary.md');
        fs.writeFileSync(
          taskFile,
          buildTaskContent(issue, options.parentKey, readPriorFailure(record, rootDirectory)),
          'utf-8',
        );
        record.qwenOutputFile = relativePath(rootDirectory, qwenOutputFile);
        record.qwenSummaryFile = relativePath(rootDirectory, qwenSummaryFile);
        persistRecord(options.state, options.statePath, record);

        let qwenResult: RemediationCommandResult;
        try {
          qwenResult = await options.runCommand(
            buildQwenRemediationCommand(
              relativePath(rootDirectory, taskFile),
              relativePath(rootDirectory, qwenSummaryFile),
              getRemediationContextFiles(issue.description, rootDirectory),
            ),
          );
        } catch (error) {
          qwenResult = {
            ok: false,
            output: error instanceof Error ? error.stack || error.message : String(error),
          };
        }

        fs.writeFileSync(qwenOutputFile, commandOutput(qwenResult), 'utf-8');
        record.qwenSucceeded = qwenResult.ok && fs.existsSync(qwenSummaryFile);
        record.status = record.qwenSucceeded ? 'generated' : 'qwen_failed';
        getAttemptHistoryRecord(record).qwenSucceeded = record.qwenSucceeded;
        if (!record.qwenSucceeded) {
          record.lastError = 'Qwen did not complete successfully or produced no execution summary.';
        }
        persistRecord(options.state, options.statePath, record);
      } else {
        console.log(`[STATE] Resuming ${issue.key} from verification; Qwen will not be rerun.`);
      }

      markWorkflowStage(options.state, options.statePath, activeStage, 'completed');
      activeStage = 'REMEDIATION_VERIFICATION';
      markWorkflowStage(options.state, options.statePath, activeStage, 'in_progress');
      record.status = 'verification_running';
      persistRecord(options.state, options.statePath, record);

      let playwrightResult: RemediationCommandResult;
      try {
        playwrightResult = await options.runCommand(getPlaywrightCommand(rootDirectory));
      } catch (error) {
        playwrightResult = {
          ok: false,
          output: error instanceof Error ? error.stack || error.message : String(error),
        };
      }

      const qwenOutputPath = record.qwenOutputFile
        ? resolveWorkspacePath(rootDirectory, record.qwenOutputFile)
        : '';
      const qwenOutput = qwenOutputPath && fs.existsSync(qwenOutputPath)
        ? fs.readFileSync(qwenOutputPath, 'utf-8')
        : '';
      const qwenSummary = readQwenSummary(record, rootDirectory);
      const verified = record.qwenSucceeded === true && playwrightResult.ok;
      const attemptDirectory = makeAttemptDirectory(
        rootDirectory,
        options.parentKey,
        issue.key,
        record.totalAttempts,
      );
      const resultFile = path.join(attemptDirectory, 'execution-result.md');
      const resultFilename = `remediation-${issue.key}-attempt-${record.totalAttempts}.md`;
      record.playwrightSucceeded = playwrightResult.ok;
      const attemptEvidence = getAttemptHistoryRecord(record);
      attemptEvidence.qwenSucceeded = record.qwenSucceeded === true;
      attemptEvidence.playwrightSucceeded = playwrightResult.ok;
      attemptEvidence.completedAt = new Date().toISOString();
      writeExecutionReport(
        rootDirectory,
        relativePath(rootDirectory, resultFile),
        issue,
        record.totalAttempts,
        record.qwenSucceeded === true,
        qwenOutput,
        qwenSummary,
        playwrightResult,
      );
      record.resultFile = relativePath(rootDirectory, resultFile);
      record.resultFilename = resultFilename;
      attemptEvidence.resultFile = record.resultFile;

      if (!verified) {
        record.status = 'failed';
        record.lastFailureReason = [
          !record.qwenSucceeded ? 'Qwen generation failed.' : '',
          !playwrightResult.ok ? 'Playwright verification failed.' : '',
        ].filter(Boolean).join(' ');
        attemptEvidence.outcome = 'failed';
        attemptEvidence.failureReason = record.lastFailureReason;
        record.lastError = record.lastFailureReason;
        persistRecord(options.state, options.statePath, record);
        await syncAttemptResult(options.client, issue, record, rootDirectory, false);
        if (record.totalAttempts >= maximumAttempts) {
          activeStage = 'REMEDIATION_ESCALATED';
          await escalateIssue(
            options.client,
            options.state,
            options.statePath,
            issue,
            record,
            maximumAttempts,
          );
          markWorkflowStage(
            options.state,
            options.statePath,
            'REMEDIATION_VERIFICATION',
            'completed',
          );
          break;
        }
        throw new Error(
          `[REMEDIATION] ${issue.key} failed verification; it remains open and later remediation issues are blocked.`,
        );
      }

      record.status = 'verified';
      record.lastError = undefined;
      record.lastFailureReason = undefined;
      record.escalationReason = undefined;
      record.escalatedAt = undefined;
      record.escalationDisposition = undefined;
      record.verifiedAt = new Date().toISOString();
      attemptEvidence.outcome = 'verified';
      attemptEvidence.failureReason = undefined;
      attemptEvidence.completedAt = record.verifiedAt;
      persistRecord(options.state, options.statePath, record);
      await finalizeVerifiedIssue(options.client, issue, record, rootDirectory);
      persistRecord(options.state, options.statePath, record);
      markWorkflowStage(options.state, options.statePath, activeStage, 'completed');
      processedIssueKeys.push(issue.key);
    }

    markWorkflowStage(options.state, options.statePath, 'REMEDIATION_EXECUTION', 'completed');
    markWorkflowStage(options.state, options.statePath, 'REMEDIATION_VERIFICATION', 'completed');
    markWorkflowStage(options.state, options.statePath, 'REMEDIATION_ESCALATED', 'completed');
    return processedIssueKeys;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const stage = options.state.stages[activeStage];
    if (stage.status !== 'failed') {
      markWorkflowStage(options.state, options.statePath, activeStage, 'failed', message);
    }
    throw error;
  } finally {
    releaseLock();
  }
}

export const REMEDIATION_PLAYWRIGHT_COMMAND = DEFAULT_PLAYWRIGHT_COMMAND;
