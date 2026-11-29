import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { TestCaseDefinition } from './jira-test-case-dedup';

export const BOUNDED_SPEC_STRATEGY = 'bounded-v1';
export const DEFAULT_SPEC_BATCH_SIZE = 5;

export interface SpecBatch {
  batchId: string;
  testCaseIds: string[];
  specFile: string;
  status: 'pending' | 'generated' | 'reviewed' | 'validated' | 'failed';
  attempts: number;
  sourceHash?: string;
  review?: { classification: 'APPROVED' | 'REQUIRES_REWORK'; findings: string[]; specHash: string };
  validation?: { valid: boolean; diagnostics: string[]; specHash: string };
  error?: string;
  updatedAt: string;
}

export interface SpecBatchManifest {
  version: 1;
  strategy: typeof BOUNDED_SPEC_STRATEGY;
  executionId: string;
  issueKey: string;
  testCasesHash: string;
  groupingVersion: 1;
  batchSize: number;
  aggregateStatus: 'pending' | 'in_progress' | 'completed' | 'failed';
  batches: SpecBatch[];
  updatedAt: string;
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function partitionTestCases(
  cases: TestCaseDefinition[],
  batchSize = DEFAULT_SPEC_BATCH_SIZE,
): Array<{ batchId: string; cases: TestCaseDefinition[] }> {
  if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error('batchSize must be a positive integer.');
  const ids = new Set<string>();
  for (const item of cases) {
    const id = item.id.toUpperCase();
    if (ids.has(id)) throw new Error(`Duplicate Test Case ID: ${id}`);
    ids.add(id);
  }
  const groups: Array<{ batchId: string; cases: TestCaseDefinition[] }> = [];
  for (let i = 0; i < cases.length; i += batchSize) {
    const ordinal = String(groups.length + 1).padStart(3, '0');
    groups.push({ batchId: `batch-${ordinal}`, cases: cases.slice(i, i + batchSize) });
  }
  return groups;
}

export function createSpecBatchManifest(options: {
  executionId: string;
  issueKey: string;
  moduleName: string;
  testCases: TestCaseDefinition[];
  testCasesHash: string;
  batchSize?: number;
  specRoot?: string;
}): SpecBatchManifest {
  const batchSize = options.batchSize ?? DEFAULT_SPEC_BATCH_SIZE;
  // Keep the existing spec directory so the required fixture import remains ../../fixtures/...
  const specRoot = options.specRoot ?? path.join('tests', 'generated', options.moduleName);
  const batches = partitionTestCases(options.testCases, batchSize).map(({ batchId, cases }) => ({
    batchId,
    testCaseIds: cases.map((item) => item.id.toUpperCase()),
    specFile: path.join(specRoot, `${options.moduleName}.${batchId}.spec.ts`).replace(/\\/g, '/'),
    status: 'pending' as const,
    attempts: 0,
    updatedAt: new Date().toISOString(),
  }));
  return {
    version: 1,
    strategy: BOUNDED_SPEC_STRATEGY,
    executionId: options.executionId,
    issueKey: options.issueKey.toUpperCase(),
    testCasesHash: options.testCasesHash,
    groupingVersion: 1,
    batchSize,
    aggregateStatus: 'pending',
    batches,
    updatedAt: new Date().toISOString(),
  };
}

export function loadOrCreateSpecBatchManifest(
  filePath: string,
  options: Parameters<typeof createSpecBatchManifest>[0],
): SpecBatchManifest {
  if (fs.existsSync(filePath)) {
    const saved = JSON.parse(fs.readFileSync(filePath, 'utf8')) as SpecBatchManifest;
    if (saved.version !== 1 || saved.strategy !== BOUNDED_SPEC_STRATEGY ||
      saved.executionId !== options.executionId || saved.issueKey !== options.issueKey.toUpperCase() ||
      saved.testCasesHash !== options.testCasesHash) {
      throw new Error('Persisted spec batch manifest does not match the active execution or approved Test Cases.');
    }
    const expected = createSpecBatchManifest(options);
    if (JSON.stringify(saved.batches.map((batch) => [batch.batchId, batch.testCaseIds, batch.specFile])) !==
      JSON.stringify(expected.batches.map((batch) => [batch.batchId, batch.testCaseIds, batch.specFile]))) {
      throw new Error('Persisted spec batch membership differs from deterministic partitioning.');
    }
    return saved;
  }
  const manifest = createSpecBatchManifest(options);
  saveSpecBatchManifest(filePath, manifest);
  return manifest;
}

export function saveSpecBatchManifest(filePath: string, manifest: SpecBatchManifest): void {
  manifest.updatedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, filePath);
}

export function markBatchFailure(manifest: SpecBatchManifest, batchId: string, error: string): void {
  const batch = manifest.batches.find((entry) => entry.batchId === batchId);
  if (!batch) throw new Error(`Unknown spec batch ${batchId}.`);
  batch.status = 'failed';
  batch.error = error;
  batch.updatedAt = new Date().toISOString();
  manifest.aggregateStatus = 'failed';
}

export function isBatchReusable(batch: SpecBatch, specExists: boolean, currentHash?: string): boolean {
  return batch.status === 'validated' && specExists && !!batch.sourceHash && batch.sourceHash === currentHash &&
    batch.review?.classification === 'APPROVED' && batch.validation?.valid === true &&
    batch.review.specHash === currentHash && batch.validation.specHash === currentHash;
}

export function invalidateSpecBatch(batch: SpecBatch, reason: string): void {
  batch.status = 'pending';
  batch.error = reason;
  batch.review = undefined;
  batch.validation = undefined;
  batch.sourceHash = undefined;
  batch.updatedAt = new Date().toISOString();
}

export function validateBatchCoverage(manifest: SpecBatchManifest, testCaseIds: string[]): string[] {
  const expected = new Set(testCaseIds.map((id) => id.toUpperCase()));
  const observed = new Set<string>();
  const errors: string[] = [];
  for (const batch of manifest.batches) {
    for (const id of batch.testCaseIds) {
      if (observed.has(id)) errors.push(`Test Case ${id} appears in multiple batches.`);
      observed.add(id);
    }
  }
  for (const id of expected) if (!observed.has(id)) errors.push(`Test Case ${id} is absent from the manifest.`);
  for (const id of observed) if (!expected.has(id)) errors.push(`Unexpected Test Case ${id} appears in the manifest.`);
  return errors;
}

export function validateBatchSpecCaseIds(source: string, expectedIds: string[]): string[] {
  const expected = new Set(expectedIds.map((id) => id.toUpperCase()));
  const counts = new Map<string, number>();
  const errors: string[] = [];
  const titlePattern = /\b(?:test|it)(?:\.only|\.skip|\.fixme)?\s*\(\s*(['"`])([^'"`\r\n]+)\1/g;
  for (const match of source.matchAll(titlePattern)) {
    const ids = [...new Set((match[2].match(/\bTC-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
    if (ids.length !== 1) {
      errors.push(`Test title must identify exactly one Test Case; found ${ids.length}: ${match[2]}`);
      continue;
    }
    const [id] = ids;
    if (!expected.has(id)) errors.push(`Unexpected Test Case ${id} appears in this batch.`);
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  for (const id of expected) {
    const count = counts.get(id) || 0;
    if (count !== 1) errors.push(`Batch must contain exactly one test for ${id}; found ${count}.`);
  }
  return errors;
}

