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

/**
 * Generation rules enforced by Behavior Validation (agent/behavior-validator.ts) and Playwright test
 * isolation. Supplied to every bounded generation and repair task so known defects are not repeated.
 */
export const PLAYWRIGHT_BEHAVIOR_RULES = [
  'Navigation: the first step of every test calls `await page.goto(BASE_URL)`, with BASE_URL declared once at the top of the file as the target URL. Never rely on navigation done by another test.',
  'Isolation: every test creates all state it needs (typed values, clicks) inside itself. Never depend on data, focus, browser state or order of another test.',
  'Static locators: every locator argument is a string literal written in the call. No selector variables, template literals, arrays of selectors, or loops that build locators; write one statement per control instead.',
  'Unique targets: target each control by its discovered id (e.g. `page.locator(\'#controlId\')`). Do not use a broad selector such as `input[type="text"]` with .first()/.nth()/.last() for actions; Behavior Validation checks every control the base selector matches. Broad selectors are allowed only in toHaveCount assertions.',
  'Discovered locators only: never use `text=...`, `role=...` or any locator that does not match a discovered control or a visible result element.',
  'Disabled controls: never call fill, type, press, pressSequentially, clear, click, check or selectOption on them. Assert toBeDisabled(), not.toBeEditable() and toHaveValue(<current value>) instead.',
  'Readonly controls: never call fill, type, press, pressSequentially or clear on them. Assert not.toBeEditable() and toHaveValue(<current value>) instead.',
  'Typing: use pressSequentially(\'text\') or fill(\'text\') to enter characters; press(\'KeyA\') produces lowercase letters.',
  'Assertions: assert only behavior listed in the approved case and the observed application capabilities (exact result texts, values, states). Do not assert focus, cursor position, alerts, dialogs or messages the application is not observed to produce.',
  'No test.skip, test.fixme, test.only, waitForTimeout or hard-coded sleeps; at least one expect per test, inside step(...) blocks.',
];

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

/**
 * Moves a persisted manifest aside (never deletes it) so the next generation creates a fresh one.
 * Returns the archive path, or undefined when no manifest exists.
 */
export function archiveSpecBatchManifest(filePath: string, reason: string): string | undefined {
  if (!fs.existsSync(filePath)) return undefined;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const archivePath = path.join(path.dirname(filePath), `manifest.superseded-${stamp}.json`);
  const saved = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
  fs.writeFileSync(archivePath, `${JSON.stringify({ ...saved, supersededAt: new Date().toISOString(), supersededReason: reason }, null, 2)}\n`, 'utf8');
  fs.unlinkSync(filePath);
  return archivePath;
}

/**
 * Archives the persisted manifest when it was built from different approved Test Cases or another
 * execution. Such a manifest can never be reused (loadOrCreateSpecBatchManifest rejects it), and its
 * "validated" batches describe specs for superseded cases.
 */
export function archiveStaleSpecBatchManifest(
  filePath: string,
  expected: { executionId: string; issueKey: string; testCasesHash: string },
): string | undefined {
  if (!fs.existsSync(filePath)) return undefined;
  let saved: Partial<SpecBatchManifest>;
  try {
    saved = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<SpecBatchManifest>;
  } catch {
    return archiveSpecBatchManifest(filePath, 'Persisted manifest is not valid JSON.');
  }
  const reasons = [
    saved.executionId !== expected.executionId ? `execution ${saved.executionId} != ${expected.executionId}` : '',
    saved.issueKey !== expected.issueKey.toUpperCase() ? `issue ${saved.issueKey} != ${expected.issueKey.toUpperCase()}` : '',
    saved.testCasesHash !== expected.testCasesHash ? `approved Test Cases hash ${saved.testCasesHash} != ${expected.testCasesHash}` : '',
  ].filter(Boolean);
  return reasons.length ? archiveSpecBatchManifest(filePath, `Stale manifest: ${reasons.join('; ')}`) : undefined;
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
    if (!new RegExp(`^\\[${id}\\]\\s+`, 'i').test(match[2])) {
      errors.push(`Test title for ${id} must begin with [${id}] followed by a descriptive title.`);
      counts.set(id, (counts.get(id) || 0) + 1);
      continue;
    }
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  for (const id of expected) {
    const count = counts.get(id) || 0;
    if (count !== 1) errors.push(`Batch must contain exactly one test for ${id}; found ${count}.`);
  }
  return errors;
}

