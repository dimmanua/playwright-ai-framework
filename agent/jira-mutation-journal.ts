import * as fs from 'fs';
import * as path from 'path';
import { createHash, randomUUID } from 'crypto';
import { JiraTransportError } from './jira-transport';

export type JiraMutationOperationType =
  | 'issue-create'
  | 'issue-link'
  | 'comment-create'
  | 'attachment-upload'
  | 'workflow-transition';

export type JiraMutationStatus =
  | 'INTENT_RECORDED'
  | 'COMPLETED'
  | 'RECONCILED'
  | 'FAILED';

export interface JiraMutationRecord {
  operationId: string;
  executionId: string;
  operationType: JiraMutationOperationType;
  targetEntity: string;
  createdAt: string;
  status: JiraMutationStatus;
  stableIdentity: Record<string, string | number>;
  payloadFingerprint: string;
  reconciliationResult?: {
    outcome: 'response-received' | 'found' | 'not-found' | 'uncertain' | 'failed';
    observedAt: string;
    result?: string;
    detail?: string;
  };
}

interface JiraMutationJournal {
  version: 1;
  operations: JiraMutationRecord[];
}

export interface JiraMutationIntent {
  executionId: string;
  operationType: JiraMutationOperationType;
  targetEntity: string;
  stableIdentity: Record<string, string | number>;
  payload: unknown;
}

export interface JiraMutationReconciliation<T> {
  found: boolean;
  value?: T;
  result?: string;
  detail?: string;
}

export class JiraMutationUncertainError extends Error {
  constructor(operationId: string, operationType: JiraMutationOperationType) {
    super(
      `[Jira Mutation Journal] ${operationType} ${operationId} has an unresolved prior intent; ` +
      'reconcile it before attempting another mutation.',
    );
    this.name = 'JiraMutationUncertainError';
  }
}

export function jiraMutationJournalPath(executionId: string): string {
  return path.join('artifacts', 'workflows', executionId, 'jira-mutation-journal.json');
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).sort().map((key) =>
      `${JSON.stringify(key)}:${stableJson(object[key])}`,
    ).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function fingerprintMutationPayload(payload: unknown): string {
  return createHash('sha256').update(stableJson(payload)).digest('hex');
}

function readJournal(filePath: string): JiraMutationJournal {
  if (!fs.existsSync(filePath)) return { version: 1, operations: [] };
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as JiraMutationJournal;
  if (
    parsed.version !== 1 ||
    !Array.isArray(parsed.operations) ||
    parsed.operations.some((record) =>
      !record.operationId || !record.executionId || !record.operationType ||
      !record.targetEntity || !record.createdAt || !record.status ||
      !record.stableIdentity || !record.payloadFingerprint,
    )
  ) {
    throw new Error(`[Jira Mutation Journal] Invalid journal format: ${filePath}`);
  }
  return parsed;
}

function writeJournal(filePath: string, journal: JiraMutationJournal): void {
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(journal, null, 2)}\n`, 'utf-8');
  try {
    fs.renameSync(temporaryPath, filePath);
  } catch (error) {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
    throw error;
  }
}

function saveRecord(filePath: string, updatedRecord: JiraMutationRecord): void {
  const journal = readJournal(filePath);
  const index = journal.operations.findIndex((record) => record.operationId === updatedRecord.operationId);
  if (index < 0) {
    throw new Error(`[Jira Mutation Journal] Operation disappeared before update: ${updatedRecord.operationId}`);
  }
  journal.operations[index] = updatedRecord;
  writeJournal(filePath, journal);
}

function sameIdentity(
  left: Record<string, string | number>,
  right: Record<string, string | number>,
): boolean {
  return stableJson(left) === stableJson(right);
}

function matchingRecord(
  journal: JiraMutationJournal,
  intent: JiraMutationIntent,
): JiraMutationRecord | undefined {
  return journal.operations.find((record) =>
    record.executionId === intent.executionId &&
    record.operationType === intent.operationType &&
    record.targetEntity === intent.targetEntity &&
    sameIdentity(record.stableIdentity, intent.stableIdentity),
  );
}

export function listPendingJiraMutations(executionId: string): JiraMutationRecord[] {
  const journal = readJournal(jiraMutationJournalPath(executionId));
  return journal.operations.filter((record) =>
    record.executionId === executionId && record.status === 'INTENT_RECORDED',
  );
}

export async function recoverJiraMutation<T>(
  executionId: string,
  operationId: string,
  reconcile: () => Promise<JiraMutationReconciliation<T>>,
): Promise<{ found: boolean; value?: T }> {
  const filePath = jiraMutationJournalPath(executionId);
  const journal = readJournal(filePath);
  const record = journal.operations.find((item) => item.operationId === operationId);
  if (!record) throw new Error(`[Jira Mutation Journal] Unknown operation: ${operationId}`);
  if (record.status === 'FAILED') return { found: false };

  const result = await reconcile();
  record.reconciliationResult = {
    outcome: result.found ? 'found' : 'not-found',
    observedAt: new Date().toISOString(),
    ...(result.result ? { result: result.result } : {}),
    ...(result.detail ? { detail: result.detail } : {}),
  };
  if (result.found) record.status = 'RECONCILED';
  saveRecord(filePath, record);
  return { found: result.found, value: result.value };
}

export async function executeJournaledJiraMutation<T>(
  intent: JiraMutationIntent,
  mutate: () => Promise<T>,
  reconcile: () => Promise<JiraMutationReconciliation<T>>,
  options: { verifiedFailure?: (error: unknown) => boolean } = {},
): Promise<T> {
  const filePath = jiraMutationJournalPath(intent.executionId);
  const journal = readJournal(filePath);
  const fingerprint = fingerprintMutationPayload(intent.payload);
  const prior = matchingRecord(journal, intent);

  if (prior) {
    if (prior.payloadFingerprint !== fingerprint) {
      throw new Error(
        `[Jira Mutation Journal] Stable identity collision for ${prior.operationId}; payload fingerprint changed.`,
      );
    }
    if (prior.status === 'FAILED') {
      throw new Error(
        `[Jira Mutation Journal] ${prior.operationType} ${prior.operationId} previously failed; ` +
        'a new stable identity is required for a new attempt.',
      );
    }
    const recovered = await reconcile();
    prior.reconciliationResult = {
      outcome: recovered.found ? 'found' : 'not-found',
      observedAt: new Date().toISOString(),
      ...(recovered.result ? { result: recovered.result } : {}),
      ...(recovered.detail ? { detail: recovered.detail } : {}),
    };
    if (recovered.found) prior.status = 'RECONCILED';
    saveRecord(filePath, prior);
    if (recovered.found) return recovered.value as T;
    throw new JiraMutationUncertainError(prior.operationId, prior.operationType);
  }

  const record: JiraMutationRecord = {
    operationId: randomUUID(),
    executionId: intent.executionId,
    operationType: intent.operationType,
    targetEntity: intent.targetEntity,
    createdAt: new Date().toISOString(),
    status: 'INTENT_RECORDED',
    stableIdentity: intent.stableIdentity,
    payloadFingerprint: fingerprint,
  };
  journal.operations.push(record);
  writeJournal(filePath, journal);

  try {
    const value = await mutate();
    record.status = 'COMPLETED';
    record.reconciliationResult = {
      outcome: 'response-received',
      observedAt: new Date().toISOString(),
      ...(typeof value === 'string' ? { result: value } : {}),
    };
    saveRecord(filePath, record);
    return value;
  } catch (error) {
    if (options.verifiedFailure?.(error)) {
      record.status = 'FAILED';
      record.reconciliationResult = {
        outcome: 'failed',
        observedAt: new Date().toISOString(),
        detail: 'Mutation returned a verified Jira failure response.',
      };
    } else {
      record.reconciliationResult = {
        outcome: 'uncertain',
        observedAt: new Date().toISOString(),
        detail: error instanceof JiraTransportError
          ? `${error.code || 'transport-error'} requestId=${error.requestId}`
          : error instanceof Error ? error.name : 'Unknown error',
      };
    }
    saveRecord(filePath, record);
    throw error;
  }
}
