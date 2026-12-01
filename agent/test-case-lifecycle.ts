import * as fs from 'fs';
import * as path from 'path';
import { WorkflowState } from './workflow-state';
import { TestCaseDefinition } from './jira-test-case-dedup';

export const TEST_CASE_LIFECYCLE_STATUSES = [
  'DRAFT',
  'VALIDATED',
  'AUTOMATED',
  'PASSED',
  'FAILED',
  'BLOCKED',
] as const;

export type TestCaseLifecycleStatus = (typeof TEST_CASE_LIFECYCLE_STATUSES)[number];
export type TestCasePlaywrightStatus = 'PASSED' | 'FAILED' | 'BLOCKED';

export interface TestCasePlaywrightResult {
  status: TestCasePlaywrightStatus;
  testTitle?: string;
  durationMs?: number;
  error?: string;
  screenshots?: string[];
  executionId: string;
  updatedAt: string;
}

export interface TestCaseLifecycleRecord {
  testCaseId: string;
  title: string;
  module: string;
  requirementMapping: string[];
  automationStatus: TestCaseLifecycleStatus;
  jiraIssueKey?: string;
  jiraMetadataHash?: string;
  generatedTestFile?: string;
  generatedTestTitle?: string;
  playwrightResult?: TestCasePlaywrightResult;
  blockedReason?: string;
  updatedAt: string;
}

export interface TestCaseLifecycleData {
  version: 1;
  module: string;
  updatedAt: string;
  cases: Record<string, TestCaseLifecycleRecord>;
}

interface PlaywrightJsonResult {
  status?: string;
  duration?: number;
  error?: { message?: string };
  errors?: Array<{ message?: string }>;
  attachments?: Array<{ name?: string; contentType?: string; path?: string }>;
}

interface PlaywrightJsonTest {
  title?: string;
  results?: PlaywrightJsonResult[];
}

interface PlaywrightJsonSpec {
  title?: string;
  tests?: PlaywrightJsonTest[];
}

interface PlaywrightJsonSuite {
  title?: string;
  specs?: PlaywrightJsonSpec[];
  suites?: PlaywrightJsonSuite[];
}

const ALLOWED_TRANSITIONS: Record<TestCaseLifecycleStatus, ReadonlySet<TestCaseLifecycleStatus>> = {
  DRAFT: new Set(['VALIDATED', 'BLOCKED']),
  VALIDATED: new Set(['AUTOMATED', 'BLOCKED']),
  AUTOMATED: new Set(['PASSED', 'FAILED', 'BLOCKED']),
  PASSED: new Set(['AUTOMATED', 'BLOCKED']),
  FAILED: new Set(['AUTOMATED', 'BLOCKED']),
  BLOCKED: new Set(['VALIDATED', 'AUTOMATED', 'FAILED', 'PASSED']),
};

function readLifecycleData(state: WorkflowState, module: string): TestCaseLifecycleData {
  const saved = state.data.testCaseLifecycle as TestCaseLifecycleData | undefined;
  if (
    saved && saved.version === 1 && saved.module === module &&
    saved.cases && typeof saved.cases === 'object' && !Array.isArray(saved.cases)
  ) return saved;

  const lifecycle: TestCaseLifecycleData = {
    version: 1,
    module,
    updatedAt: new Date().toISOString(),
    cases: {},
  };
  state.data.testCaseLifecycle = lifecycle;
  return lifecycle;
}

function touch(record: TestCaseLifecycleRecord): void {
  record.updatedAt = new Date().toISOString();
}

export function getTestCaseLifecycle(state: WorkflowState): TestCaseLifecycleData | undefined {
  const saved = state.data.testCaseLifecycle as TestCaseLifecycleData | undefined;
  if (!saved || saved.version !== 1 || !saved.cases || typeof saved.cases !== 'object') return undefined;
  return saved;
}

export function initializeTestCaseLifecycle(
  state: WorkflowState,
  module: string,
  testCases: TestCaseDefinition[],
): TestCaseLifecycleData {
  const lifecycle = readLifecycleData(state, module);
  const activeIds = new Set(testCases.map((testCase) => testCase.id));
  for (const id of Object.keys(lifecycle.cases)) {
    if (!activeIds.has(id)) delete lifecycle.cases[id];
  }

  for (const testCase of testCases) {
    const existing = lifecycle.cases[testCase.id];
    if (existing) {
      existing.title = testCase.title;
      existing.requirementMapping = testCase.requirementMapping || [testCase.sourceReference];
      existing.module = testCase.module || module;
      touch(existing);
      continue;
    }
    lifecycle.cases[testCase.id] = {
      testCaseId: testCase.id,
      title: testCase.title,
      module: testCase.module || module,
      requirementMapping: testCase.requirementMapping || [testCase.sourceReference],
      automationStatus: 'DRAFT',
      updatedAt: new Date().toISOString(),
    };
  }
  lifecycle.updatedAt = new Date().toISOString();
  return lifecycle;
}

export function transitionTestCaseLifecycle(
  state: WorkflowState,
  testCaseId: string,
  nextStatus: TestCaseLifecycleStatus,
  details: { blockedReason?: string } = {},
): TestCaseLifecycleRecord {
  const lifecycle = getTestCaseLifecycle(state);
  const record = lifecycle?.cases[testCaseId];
  if (!record) throw new Error(`[Test Case Lifecycle] Unknown test case ${testCaseId}.`);
  if (record.automationStatus !== nextStatus && !ALLOWED_TRANSITIONS[record.automationStatus].has(nextStatus)) {
    throw new Error(
      `[Test Case Lifecycle] Invalid transition for ${testCaseId}: ${record.automationStatus} -> ${nextStatus}.`,
    );
  }
  record.automationStatus = nextStatus;
  record.blockedReason = nextStatus === 'BLOCKED' ? details.blockedReason : undefined;
  if (nextStatus === 'AUTOMATED' || nextStatus === 'BLOCKED') record.playwrightResult = undefined;
  touch(record);
  lifecycle!.updatedAt = record.updatedAt;
  return record;
}

export function validateTestCaseDefinitions(state: WorkflowState): string[] {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) return [];
  const validated: string[] = [];
  for (const record of Object.values(lifecycle.cases)) {
    if (record.automationStatus === 'DRAFT') {
      transitionTestCaseLifecycle(state, record.testCaseId, 'VALIDATED');
    }
    if (record.automationStatus === 'VALIDATED') validated.push(record.testCaseId);
  }
  lifecycle.updatedAt = new Date().toISOString();
  return validated;
}

export function associateTestCaseIssues(
  state: WorkflowState,
  results: Array<{ id: string; issueKey: string }>,
): void {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) throw new Error('[Test Case Lifecycle] Cannot associate Jira issues before initialization.');
  for (const result of results) {
    const record = lifecycle.cases[result.id];
    if (!record) throw new Error(`[Test Case Lifecycle] Missing lifecycle record for ${result.id}.`);
    record.jiraIssueKey = result.issueKey;
    touch(record);
  }
  lifecycle.updatedAt = new Date().toISOString();
}

export function mapGeneratedTestFile(
  state: WorkflowState,
  generatedTestFile: string,
  specSource: string,
  scopedTestCaseIds?: string[],
): {
  automated: string[];
  blocked: string[];
  mappings: Array<{ testCaseId: string; jiraIssueKey?: string; specFile: string; testTitle: string }>;
} {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) throw new Error('[Test Case Lifecycle] Cannot map generated tests before initialization.');
  const declarations = new Map<string, string[]>();
  const ambiguousIds = new Set<string>();
  const invalidTitleIds = new Set<string>();
  const testTitlePattern = /\b(?:test|it)(?:\.only|\.skip|\.fixme)?\s*\(\s*(['"`])([^'"`\r\n]+)\1/g;
  let match: RegExpExecArray | null;
  while ((match = testTitlePattern.exec(specSource)) !== null) {
    const ids = [...new Set((match[2].match(/\bTC-\d+\b/gi) || []).map((id) => id.toUpperCase()))];
    if (ids.length > 1) {
      for (const id of ids) ambiguousIds.add(id);
      continue;
    }
    if (ids.length === 1) {
      const id = ids[0];
      if (!new RegExp(`^\\s*\\[${id}\\]\\s+`, 'i').test(match[2])) invalidTitleIds.add(id);
      const titles = declarations.get(id) || [];
      titles.push(match[2]);
      declarations.set(id, titles);
    }
  }

  const automated: string[] = [];
  const blocked: string[] = [];
  const mappings: Array<{ testCaseId: string; jiraIssueKey?: string; specFile: string; testTitle: string }> = [];
  const scopedIds = scopedTestCaseIds ? new Set(scopedTestCaseIds.map((id) => id.toUpperCase())) : undefined;
  for (const record of Object.values(lifecycle.cases)) {
    if (scopedIds && !scopedIds.has(record.testCaseId.toUpperCase())) continue;
    const titles = declarations.get(record.testCaseId) || [];
    if (titles.length === 1 && !ambiguousIds.has(record.testCaseId) &&
      !invalidTitleIds.has(record.testCaseId) && record.jiraIssueKey) {
      record.generatedTestFile = generatedTestFile.replace(/\\/g, '/');
      record.generatedTestTitle = titles[0];
      record.playwrightResult = undefined;
      record.blockedReason = undefined;
      if (record.automationStatus !== 'AUTOMATED') {
        transitionTestCaseLifecycle(state, record.testCaseId, 'AUTOMATED');
      } else {
        touch(record);
      }
      automated.push(record.testCaseId);
      mappings.push({
        testCaseId: record.testCaseId,
        jiraIssueKey: record.jiraIssueKey,
        specFile: record.generatedTestFile,
        testTitle: record.generatedTestTitle,
      });
    } else {
      record.generatedTestFile = undefined;
      record.generatedTestTitle = undefined;
      const reason = ambiguousIds.has(record.testCaseId)
        ? `Generated test title for ${record.testCaseId} also names another Test Case.`
        : invalidTitleIds.has(record.testCaseId)
          ? `Generated test title must begin with [${record.testCaseId}] followed by a descriptive title.`
        : titles.length > 1
          ? `Generated code contains ${titles.length} tests for ${record.testCaseId}; expected exactly one.`
          : !record.jiraIssueKey
            ? `No approved Jira Test Case issue is mapped for ${record.testCaseId}.`
            : `No unique generated test title containing ${record.testCaseId} was found.`;
      transitionTestCaseLifecycle(state, record.testCaseId, 'BLOCKED', {
        blockedReason: reason,
      });
      blocked.push(record.testCaseId);
    }
  }
  lifecycle.updatedAt = new Date().toISOString();
  return { automated, blocked, mappings };
}

export function getTestCaseTraceability(state: WorkflowState): Array<{
  testCaseId: string;
  sourceReferences: string[];
  testCaseFile: string;
  jiraIssueKey: string | null;
  specFile: string | null;
  testTitle: string | null;
  playwrightResult: TestCasePlaywrightResult | null;
  playwrightStatus: TestCasePlaywrightStatus | TestCaseLifecycleStatus | null;
  executionId: string | null;
}> {
  const lifecycle = getTestCaseLifecycle(state);
  return Object.values(lifecycle?.cases || {}).map((record) => ({
    testCaseId: record.testCaseId,
    sourceReferences: [...record.requirementMapping],
    testCaseFile: `artifacts/${record.module}/test-cases/test-cases.md`,
    jiraIssueKey: record.jiraIssueKey || null,
    specFile: record.generatedTestFile || null,
    testTitle: record.generatedTestTitle || record.playwrightResult?.testTitle || null,
    playwrightResult: record.playwrightResult || null,
    playwrightStatus: record.playwrightResult?.status ||
      (record.automationStatus === 'BLOCKED' || record.automationStatus === 'FAILED'
        ? record.automationStatus
        : null),
    executionId: record.playwrightResult?.executionId || null,
  }));
}

export function blockTestCases(state: WorkflowState, reason: string, testCaseIds?: string[]): void {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) return;
  const selected = testCaseIds ? new Set(testCaseIds.map((id) => id.toUpperCase())) : undefined;
  for (const record of Object.values(lifecycle.cases)) {
    if (selected && !selected.has(record.testCaseId.toUpperCase())) continue;
    if (record.automationStatus !== 'BLOCKED') {
      transitionTestCaseLifecycle(state, record.testCaseId, 'BLOCKED', { blockedReason: reason });
    } else {
      record.blockedReason = reason;
      touch(record);
    }
  }
  lifecycle.updatedAt = new Date().toISOString();
}

function collectPlaywrightTests(
  suites: PlaywrightJsonSuite[] | undefined,
  parentTitles: string[] = [],
  output: Array<{ title: string; result: PlaywrightJsonResult }> = [],
): Array<{ title: string; result: PlaywrightJsonResult }> {
  for (const suite of suites || []) {
    const suiteTitles = suite.title ? [...parentTitles, suite.title] : parentTitles;
    for (const spec of suite.specs || []) {
      const specTitles = spec.title ? [...suiteTitles, spec.title] : suiteTitles;
      for (const test of spec.tests || []) {
        const fullTitle = [...specTitles, test.title || ''].filter(Boolean).join(' › ');
        const finalResult = test.results?.[test.results.length - 1];
        if (finalResult) output.push({ title: fullTitle, result: finalResult });
      }
    }
    collectPlaywrightTests(suite.suites, suiteTitles, output);
  }
  return output;
}

export function recordPlaywrightLifecycleResults(
  state: WorkflowState,
  resultFile: string,
  executionId: string,
): { passed: string[]; failed: string[]; blocked: string[] } {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) return { passed: [], failed: [], blocked: [] };
  if (!fs.existsSync(resultFile)) {
    blockTestCases(state, `Playwright JSON result file is missing: ${path.relative(process.cwd(), resultFile)}.`);
    return { passed: [], failed: [], blocked: Object.keys(lifecycle.cases) };
  }

  let report: { suites?: PlaywrightJsonSuite[] };
  try {
    report = JSON.parse(fs.readFileSync(resultFile, 'utf8')) as { suites?: PlaywrightJsonSuite[] };
  } catch (error) {
    blockTestCases(state, `Playwright JSON result could not be parsed: ${error instanceof Error ? error.message : String(error)}.`);
    return { passed: [], failed: [], blocked: Object.keys(lifecycle.cases) };
  }

  const tests = collectPlaywrightTests(report.suites);
  const resultsById = new Map<string, Array<{ title: string; result: PlaywrightJsonResult }>>();
  for (const test of tests) {
    const ids = test.title.match(/\bTC-\d+\b/gi) || [];
    for (const id of ids) {
      const key = id.toUpperCase();
      const existing = resultsById.get(key) || [];
      existing.push(test);
      resultsById.set(key, existing);
    }
  }

  const summary = { passed: [] as string[], failed: [] as string[], blocked: [] as string[] };
  for (const record of Object.values(lifecycle.cases)) {
    const matches = resultsById.get(record.testCaseId) || [];
    if (matches.length === 0) {
      transitionTestCaseLifecycle(state, record.testCaseId, 'BLOCKED', {
        blockedReason: `No Playwright result containing ${record.testCaseId} was found.`,
      });
      record.playwrightResult = {
        status: 'BLOCKED', executionId, updatedAt: new Date().toISOString(),
        error: `No Playwright result containing ${record.testCaseId} was found.`,
      };
      summary.blocked.push(record.testCaseId);
      continue;
    }

    const failedMatch = matches.find(({ result }) => ['failed', 'timedOut', 'interrupted'].includes(result.status || ''));
    const selected = failedMatch || matches[matches.length - 1];
    const rawStatus = selected.result.status || 'skipped';
    const status: TestCasePlaywrightStatus = rawStatus === 'passed'
      ? 'PASSED'
      : ['failed', 'timedOut', 'interrupted'].includes(rawStatus)
        ? 'FAILED'
        : 'BLOCKED';
    transitionTestCaseLifecycle(state, record.testCaseId, status, {
      blockedReason: status === 'BLOCKED' ? `Playwright result status: ${rawStatus}.` : undefined,
    });
    const errorMessage = selected.result.error?.message || selected.result.errors?.[0]?.message;
    record.playwrightResult = {
      status,
      testTitle: selected.title,
      durationMs: selected.result.duration,
      error: errorMessage?.slice(0, 1200),
      screenshots: (selected.result.attachments || [])
        .filter((attachment) => attachment.path && (
          attachment.contentType?.startsWith('image/') || /screenshot/i.test(attachment.name || '')
        ))
        .map((attachment) => path.resolve(attachment.path!)),
      executionId,
      updatedAt: new Date().toISOString(),
    };
    if (status === 'PASSED') summary.passed.push(record.testCaseId);
    else if (status === 'FAILED') summary.failed.push(record.testCaseId);
    else summary.blocked.push(record.testCaseId);
    touch(record);
  }
  lifecycle.updatedAt = new Date().toISOString();
  return summary;
}

export function allTestCasesPassed(state: WorkflowState): boolean {
  const lifecycle = getTestCaseLifecycle(state);
  return Boolean(lifecycle && Object.keys(lifecycle.cases).length > 0 &&
    Object.values(lifecycle.cases).every((record) => record.automationStatus === 'PASSED'));
}
