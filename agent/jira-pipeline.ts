import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { execSync, spawnSync } from 'child_process';
import * as dotenv from 'dotenv';
import {
  buildTestCaseMetadata,
  caseMetadataLabel,
  ExistingTestCaseIssue,
  parseTestCases,
  synchronizeTestCases,
  TestCaseDefinition,
} from './jira-test-case-dedup';
import {
  collectReviewSnapshot,
  JiraArtifactLink,
  ReviewArtifact,
  JiraReviewClient,
  JiraReviewIssuePayload,
  remediationIdentity,
  synchronizeQaReviewIssue,
  synchronizeRemediationIssues,
} from './jira-review-sync';
import {
  executeRemediations,
  RemediationExecutionClient,
  RemediationIssue,
} from './remediation-executor';
import {
  generateUntilValid,
  getMaxGeneratedCodeAttempts,
  validateGeneratedCode,
} from './generated-code-validator';
import {
  GeneratedCodeReviewResult,
  reviewGeneratedCode,
  saveGeneratedCodeReviewReport,
} from './generated-code-review';
import {
  hashBehaviorDiscoveryArtifacts,
  validateGeneratedBehavior,
} from './behavior-validator';
import { transitionParentToDone } from './jira-completion-gate';
import {
  invalidateWorkflowFrom,
  loadWorkflowState,
  logWorkflowResume,
  markWorkflowStage,
  runWorkflowStage,
  saveWorkflowState,
  WorkflowState,
} from './workflow-state';
import {
  beginOrResumeWorkflow,
  completeActiveWorkflow,
  acquireWorkflowOwnershipLock,
  refreshActiveWorkflowStory,
  resumeActiveWorkflow,
  readActiveWorkflow,
  ActiveJiraStory,
} from './jira-workflow-ownership';
import {
  allTestCasesPassed,
  associateTestCaseIssues,
  blockTestCases,
  getTestCaseLifecycle,
  initializeTestCaseLifecycle,
  mapGeneratedTestFile,
  recordPlaywrightLifecycleResults,
  TestCaseLifecycleRecord,
  validateTestCaseDefinitions,
} from './test-case-lifecycle';
import { persistTestCaseTraceabilityProjections } from './test-case-traceability';
import {
  reconcileWorkflowState,
  validateWorkflowStateAccuracy,
  WorkflowStateValidationEvidence,
  writeWorkflowStateAccuracyReport,
} from './workflow-state-accuracy';
import {
  buildQaApprovalResult,
  createQaApprovalIteration,
  QaApprovalIteration,
  saveQaApprovalArtifacts,
  validateQaApproval,
} from './qa-approval-gate';
import { generateTestCaseArtifacts } from './test-case-generation';
import { BEHAVIOR_OBSERVATIONS_FILE } from './behavior-observer';
import { CAPABILITY_RULES, describeCapabilityModel, loadCapabilityModel } from './capability-validator';
import { normalizeUrlsInText, resolveDiscoveryTargetUrl } from './discovery-url';
import { fetchJiraResponse, JiraRequestOptions } from './jira-transport';
import {
  executeJournaledJiraMutation,
  JiraMutationOperationType,
  JiraMutationReconciliation,
  JiraMutationUncertainError,
  listPendingJiraMutations,
  recoverJiraMutation,
} from './jira-mutation-journal';
import {
  archiveSpecBatchManifest,
  archiveStaleSpecBatchManifest,
  BOUNDED_SPEC_STRATEGY,
  PLAYWRIGHT_BEHAVIOR_RULES,
  isBatchReusable,
  invalidateSpecBatch,
  loadOrCreateSpecBatchManifest,
  saveSpecBatchManifest,
  SpecBatchManifest,
  validateBatchCoverage,
  validateBatchSpecCaseIds,
} from './bounded-spec-generation';
import {
  hashTestCaseSourceArtifacts,
  initializeTestCaseArtifactState,
  recordTestCaseArtifactCandidate,
  reconcileTestCaseArtifactState,
  TestCaseArtifactHashes,
  TestCaseCandidateStatus,
} from './test-case-artifact-state';

dotenv.config();

const JIRA_BASE_URL = (process.env.JIRA_BASE_URL || '').replace(/\/+$/, '');
const JIRA_EMAIL = process.env.JIRA_EMAIL || '';
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN || '';
const JIRA_PROJECT_KEY = process.env.JIRA_PROJECT_KEY || 'KAN';
const JIRA_BOARD_ID = process.env.JIRA_BOARD_ID;
const JIRA_TESTCASE_ISSUE_TYPE = process.env.JIRA_TESTCASE_ISSUE_TYPE || 'Test Case';
const JIRA_STORY_ISSUE_TYPE = process.env.JIRA_STORY_ISSUE_TYPE || 'Story';
const JIRA_QA_REVIEW_ISSUE_TYPE = process.env.JIRA_QA_REVIEW_ISSUE_TYPE || 'Task';
const JIRA_REMEDIATION_ISSUE_TYPE = process.env.JIRA_REMEDIATION_ISSUE_TYPE || 'Task';
const MAX_QA_APPROVAL_ITERATIONS = 8;
let activeMutationExecutionId: string | undefined;

class JiraHttpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JiraHttpError';
  }
}

if (!JIRA_BASE_URL || !JIRA_EMAIL || !JIRA_API_TOKEN) {
  console.error('[Jira] Missing JIRA_BASE_URL, JIRA_EMAIL, or JIRA_API_TOKEN in .env');
  process.exit(1);
}

const AUTH_HEADER = 'Basic ' + Buffer.from(`${JIRA_EMAIL}:${JIRA_API_TOKEN}`).toString('base64');

interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    description: any;
    status: { name: string };
    project?: { key: string };
    issuetype?: { name: string };
    issuelinks?: JiraIssueLink[];
    created?: string;
    labels?: string[];
  };
}

interface JiraIssueLink {
  type?: { name?: string };
  inwardIssue?: {
    key: string;
    fields?: { summary?: string; issuetype?: { name?: string } };
  };
  outwardIssue?: {
    key: string;
    fields?: { summary?: string; issuetype?: { name?: string } };
  };
}

async function jiraRequest(endpoint: string, options: JiraRequestOptions = {}) {
  const url = `${JIRA_BASE_URL}/rest/api/3${endpoint}`;
  const res = await fetchJiraResponse(url, {
    ...options,
    headers: {
      Authorization: AUTH_HEADER,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new JiraHttpError(`Jira API error (${res.status}) on ${endpoint}: ${errText}`);
  }

  if (res.status === 204) return null;

  const rawBody = await res.text();
  if (!rawBody.trim()) return null;
  return JSON.parse(rawBody);
}

async function journalJiraMutation<T>(
  operationType: JiraMutationOperationType,
  targetEntity: string,
  stableIdentity: Record<string, string | number>,
  payload: unknown,
  mutate: () => Promise<T>,
  reconcile: () => Promise<JiraMutationReconciliation<T>>,
): Promise<T> {
  if (!activeMutationExecutionId) {
    throw new Error('[Jira Mutation Journal] Cannot mutate Jira without an active execution identifier.');
  }
  return executeJournaledJiraMutation(
    {
      executionId: activeMutationExecutionId,
      operationType,
      targetEntity,
      stableIdentity,
      payload,
    },
    mutate,
    reconcile,
    { verifiedFailure: (error) => error instanceof JiraHttpError },
  );
}

async function recoverPendingJiraMutations(executionId: string): Promise<void> {
  const pending = listPendingJiraMutations(executionId);
  for (const record of pending) {
    const outcome = await recoverJiraMutation<unknown>(executionId, record.operationId, async () => {
      const identity = record.stableIdentity;
      if (record.operationType === 'issue-create') {
        const label = String(identity.stableLabel || '');
        const issueType = String(identity.issueType || '');
        if (!label || !issueType) return { found: false, detail: 'Issue-create identity is incomplete.' };
        const executionLabel = String(identity.executionLabel || '');
        if (executionLabel && label.startsWith('qa-factory-case-')) {
          const cases = await searchTestCasesByExecution(executionId);
          const existing = cases.find((candidate) => candidate.labels?.includes(label));
          if (existing) return { found: true, value: existing.key, result: existing.key };
        }
        const found = await jiraReviewClient.findIssueByLabel(issueType, label);
        if (found) return { found: true, value: found.key, result: found.key };
        return { found: false, detail: `No Jira issue found for stable label ${label}.` };
      }

      if (record.operationType === 'issue-link') {
        const sourceKey = String(identity.sourceKey || '');
        const targetKey = String(identity.targetKey || '');
        const type = String(identity.linkType || '');
        if (!sourceKey || !targetKey || !type) return { found: false, detail: 'Issue-link identity is incomplete.' };
        const source = await jiraRequest(
          `/issue/${encodeURIComponent(sourceKey)}?fields=issuelinks`,
          { operationType: 'read' },
        );
        const found = (source.fields.issuelinks || []).some((link: JiraIssueLink) =>
          link.type?.name?.toLowerCase() === type.toLowerCase() &&
          [link.inwardIssue?.key, link.outwardIssue?.key].includes(targetKey),
        );
        return { found, detail: found ? undefined : 'Exact Jira issue link was not found.' };
      }

      if (record.operationType === 'comment-create') {
        const issueKey = String(identity.issueKey || '');
        const marker = String(identity.marker || '');
        const found = issueKey && marker ? await hasCommentWithMarker(issueKey, marker) : false;
        return { found, detail: found ? undefined : 'Comment marker was not found.' };
      }

      if (record.operationType === 'attachment-upload') {
        const issueKey = String(identity.issueKey || '');
        const filename = String(identity.filename || '');
        const size = Number(identity.size);
        const digest = String(identity.digest || '');
        return findVerifiedAttachment(issueKey, filename, size, digest);
      }

      const issueKey = String(identity.issueKey || '');
      const targetStatus = String(identity.targetStatus || '');
      if (!issueKey || !targetStatus) return { found: false, detail: 'Transition identity is incomplete.' };
      const issue = await jiraRequest(
        `/issue/${encodeURIComponent(issueKey)}?fields=status`,
        { operationType: 'read' },
      );
      const found = issue.fields.status?.name?.toLowerCase() === targetStatus.toLowerCase();
      return { found, detail: found ? undefined : `Jira status has not reached ${targetStatus}.` };
    });
    console.info(
      `[JIRA-MUTATION-RECOVERY] operationId=${record.operationId} ` +
      `type=${record.operationType} result=${outcome.found ? 'reconciled' : 'unresolved'}`,
    );
    if (!outcome.found) {
      throw new JiraMutationUncertainError(record.operationId, record.operationType);
    }
  }
}

async function jiraAgileRequest(endpoint: string): Promise<any> {
  const response = await fetchJiraResponse(`${JIRA_BASE_URL}/rest/agile/1.0${endpoint}`, {
    operationType: 'read',
    headers: { Authorization: AUTH_HEADER, Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Jira Agile API error (${response.status}) on ${endpoint}: ${await response.text()}`);
  return response.json();
}

function extractTextFromADF(node: any): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (node.type === 'text') return node.text || '';
  if (node.type === 'inlineCard' && node.attrs?.url) return node.attrs.url;
  if (Array.isArray(node.content)) {
    return node.content.map(extractTextFromADF).join('\n');
  }
  return '';
}

function toADF(text: string) {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return {
    type: 'doc',
    version: 1,
    content: (lines.length > 0 ? lines : ['No details provided.']).map((line) => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line.slice(0, 32000) }],
    })),
  };
}

function toADFWithLinks(text: string, links: JiraArtifactLink[] = []) {
  const paragraphs: Array<Record<string, unknown>> = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line): Record<string, unknown> => ({
      type: 'paragraph',
      content: [{ type: 'text', text: line.slice(0, 32000) }],
    }));
  for (const link of links) {
    paragraphs.push({
      type: 'paragraph',
      content: [{
        type: 'text',
        text: link.text.slice(0, 32000),
        marks: [{ type: 'link', attrs: { href: link.href } }],
      }],
    });
  }
  return {
    type: 'doc',
    version: 1,
    content: paragraphs.length > 0
      ? paragraphs
      : [{ type: 'paragraph', content: [{ type: 'text', text: 'No details provided.' }] }],
  };
}

async function getTicketByStatus(statusName: string): Promise<JiraIssue | null> {
  const boardId = JIRA_BOARD_ID || (await jiraAgileRequest(
    `/board?projectKeyOrId=${encodeURIComponent(JIRA_PROJECT_KEY)}&maxResults=50`,
  )).values?.[0]?.id;
  if (!boardId) throw new Error(`[Jira] No accessible board is configured for project ${JIRA_PROJECT_KEY}. Set JIRA_BOARD_ID.`);
  const jql = `status = "${statusName}" AND issuetype = "${JIRA_STORY_ISSUE_TYPE}" ORDER BY created ASC`;
  const data = await jiraAgileRequest(
    `/board/${encodeURIComponent(String(boardId))}/issue?jql=${encodeURIComponent(jql)}&maxResults=1&fields=summary,description,status,project,issuetype,issuelinks`,
  );
  return data.issues?.[0] || null;
}

async function getTicketByKey(issueKey: string): Promise<JiraIssue> {
  const ticket = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=summary,description,status,project,issuetype,issuelinks`,
    { operationType: 'read' },
  );
  if (ticket.fields.project?.key !== JIRA_PROJECT_KEY) {
    throw new Error(
      `[Jira] ${issueKey} belongs to project "${ticket.fields.project?.key || 'unknown'}", not "${JIRA_PROJECT_KEY}".`
    );
  }
  if (ticket.fields.issuetype?.name?.toLowerCase() === JIRA_TESTCASE_ISSUE_TYPE.toLowerCase()) {
    throw new Error(`[Jira] ${issueKey} is a Test Case issue, not a parent ticket.`);
  }
  return ticket;
}

function jiraText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  map: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (nextIndex < items.length) {
        const index = nextIndex++;
        results[index] = await map(items[index]);
      }
    }),
  );
  return results;
}

function asExistingTestCase(
  issue: any,
  linkedParentKey?: string,
): ExistingTestCaseIssue | null {
  if (issue.fields.issuetype?.name?.toLowerCase() !== JIRA_TESTCASE_ISSUE_TYPE.toLowerCase()) {
    return null;
  }
  return {
    key: issue.key,
    summary: issue.fields.summary || '',
    description: extractTextFromADF(issue.fields.description),
    labels: issue.fields.labels || [],
    parentKeys: linkedParentKey ? [linkedParentKey] : [],
    createdAt: issue.fields.created,
  };
}

async function searchTestCasesByExecution(executionId: string): Promise<ExistingTestCaseIssue[]> {
  const label = `qa-factory-execution-${executionId.toLowerCase()}`;
  const jql = [
    `project = "${jiraText(JIRA_PROJECT_KEY)}"`,
    `issuetype = "${jiraText(JIRA_TESTCASE_ISSUE_TYPE)}"`,
    `labels = "${jiraText(label)}"`,
  ].join(' AND ');
  let nextPageToken: string | undefined;
  const seenTokens = new Set<string>();
  const results: ExistingTestCaseIssue[] = [];

  do {
    const data = await jiraRequest('/search/jql', {
      method: 'POST',
      operationType: 'read-only-search',
      body: JSON.stringify({
        jql,
        maxResults: 100,
        nextPageToken,
        fields: ['summary', 'description', 'labels', 'issuetype', 'project', 'created'],
      }),
    });
    for (const issue of data.issues || []) {
      if (issue.fields.project?.key !== JIRA_PROJECT_KEY) continue;
      const existing = asExistingTestCase(issue);
      if (existing) results.push(existing);
    }

    nextPageToken = data.nextPageToken;
    if (nextPageToken && seenTokens.has(nextPageToken)) {
      throw new Error('[Jira] Test Case metadata search returned a repeated pagination token.');
    }
    if (nextPageToken) seenTokens.add(nextPageToken);
  } while (nextPageToken);

  return results;
}

async function searchExistingTestCases(
  parentIssue: JiraIssue,
  testCases: TestCaseDefinition[],
  executionId: string,
): Promise<ExistingTestCaseIssue[]> {
  void parentIssue;
  void testCases;
  const activeExecutionCases = await searchTestCasesByExecution(executionId);
  console.log(`[Jira] Found ${activeExecutionCases.length} Test Case issues for active execution ${executionId}.`);
  return activeExecutionCases;
}

function getIssueKeyArgument(): string | undefined {
  const indexes = process.argv.reduce<number[]>((matches, arg, index) => {
    if (arg === '--issue-key') matches.push(index);
    return matches;
  }, []);
  if (indexes.length === 0) return undefined;
  if (indexes.length > 1) throw new Error('[Jira] Specify --issue-key only once.');

  const issueKey = process.argv[indexes[0] + 1];
  if (!issueKey || issueKey.startsWith('--') || !/^[A-Z][A-Z0-9_]*-\d+$/i.test(issueKey)) {
    throw new Error('[Jira] Expected a valid key after --issue-key.');
  }
  return issueKey.toUpperCase();
}

async function transitionIssue(issueKey: string, targetStatusName: string): Promise<boolean> {
  const currentIssue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=status`,
    { operationType: 'read' },
  );
  if (currentIssue.fields.status?.name?.toLowerCase() === targetStatusName.toLowerCase()) {
    console.log(`[Jira] ${issueKey} is already ${targetStatusName}.`);
    return true;
  }

  const { transitions } = await jiraRequest(`/issue/${issueKey}/transitions`, { operationType: 'read' });
  const match = transitions.find(
    (transition: any) =>
      transition.name?.toLowerCase() === targetStatusName.toLowerCase() ||
      transition.to?.name?.toLowerCase() === targetStatusName.toLowerCase()
  );
  if (!match) {
    console.warn(`[Jira] Transition "${targetStatusName}" not found for ${issueKey}`);
    return false;
  }
  await journalJiraMutation(
    'workflow-transition',
    `issue:${issueKey}`,
    { issueKey, targetStatus: targetStatusName.toLowerCase() },
    { transitionId: String(match.id), targetStatus: targetStatusName },
    async () => jiraRequest(`/issue/${encodeURIComponent(issueKey)}/transitions`, {
        method: 'POST',
        operationType: 'workflow-transition' as const,
        body: JSON.stringify({ transition: { id: match.id } }),
      }),
    async () => {
      const issue = await jiraRequest(
        `/issue/${encodeURIComponent(issueKey)}?fields=status`,
        { operationType: 'read' },
      );
      const found = issue.fields.status?.name?.toLowerCase() === targetStatusName.toLowerCase();
      return { found, detail: found ? undefined : `Jira status has not reached ${targetStatusName}.` };
    },
  );
  const updatedIssue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=status`,
    { operationType: 'read' },
  );
  const resultingStatus = updatedIssue.fields.status?.name;
  if (resultingStatus?.toLowerCase() !== targetStatusName.toLowerCase()) {
    throw new Error(
      `[Jira] ${issueKey} did not reach "${targetStatusName}" after transition (current status: "${resultingStatus || 'unknown'}").`
    );
  }
  console.log(`[Jira] ${issueKey} -> ${targetStatusName}`);
  return true;
}

async function ensureTestCaseLink(
  issueKey: string,
  parentKey: string,
  verifyBeforeCreate = true,
): Promise<void> {
  if (verifyBeforeCreate) {
    const source = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=issuelinks`,
      { operationType: 'read' },
    );
    const exists = (source.fields.issuelinks || []).some((link: JiraIssueLink) =>
      link.type?.name?.toLowerCase() === 'relates' &&
      [link.inwardIssue?.key, link.outwardIssue?.key].includes(parentKey),
    );
    if (exists) return;
  }

  const linkPayload = {
    type: { name: 'Relates' },
    inwardIssue: { key: issueKey },
    outwardIssue: { key: parentKey },
  };
  await journalJiraMutation(
    'issue-link',
    `issue:${issueKey}`,
    { sourceKey: issueKey, targetKey: parentKey, linkType: 'Relates' },
    linkPayload,
    async () => jiraRequest('/issueLink', {
      method: 'POST',
      operationType: 'issue-link',
      body: JSON.stringify(linkPayload),
    }),
    async () => {
      const current = await jiraRequest(
        `/issue/${encodeURIComponent(issueKey)}?fields=issuelinks`,
        { operationType: 'read' },
      );
      const found = (current.fields.issuelinks || []).some((link: JiraIssueLink) =>
        link.type?.name?.toLowerCase() === 'relates' &&
        [link.inwardIssue?.key, link.outwardIssue?.key].includes(parentKey),
      );
      return { found, detail: found ? undefined : 'Exact Jira issue link was not found.' };
    },
  );
}

async function createTestCaseTicket(
  parentKey: string,
  testCase: TestCaseDefinition,
  qaApproval: { classification: string; iterations?: Array<{ iteration: number }> },
  executionId: string,
): Promise<ExistingTestCaseIssue> {
  const metadata = buildTestCaseMetadata(parentKey, testCase, {
    automationStatus: 'VALIDATED',
    qaApprovalStatus: qaApproval.classification,
    qaApprovalIteration: qaApproval.iterations?.length,
    executionId,
  });
  const summary = `${testCase.id}: ${testCase.title}`.slice(0, 250);
  const stableLabel = caseMetadataLabel(testCase.id);
  const executionLabel = `qa-factory-execution-${executionId.toLowerCase()}`;
  const createPayload = {
    fields: {
      project: { key: JIRA_PROJECT_KEY },
      issuetype: { name: JIRA_TESTCASE_ISSUE_TYPE },
      summary,
      description: toADF(metadata.description),
      labels: metadata.labels,
    },
  };
  const createdKey = await journalJiraMutation(
    'issue-create',
    `project:${JIRA_PROJECT_KEY}`,
    { stableLabel, executionLabel, issueType: JIRA_TESTCASE_ISSUE_TYPE },
    createPayload,
    async () => {
      const created = await jiraRequest('/issue', {
        method: 'POST',
        operationType: 'issue-creation',
        body: JSON.stringify(createPayload),
      });
      return created.key as string;
    },
    async () => {
      const existing = (await searchTestCasesByExecution(executionId))
        .find((candidate) => candidate.labels?.includes(stableLabel));
      return existing
        ? { found: true, value: existing.key, result: existing.key }
        : { found: false, detail: `No Test Case issue found for ${stableLabel}.` };
    },
  );

  await ensureTestCaseLink(createdKey, parentKey, false);

  return {
    key: createdKey,
    summary,
    description: metadata.description,
    labels: metadata.labels,
    parentKeys: [parentKey],
    createdAt: new Date().toISOString(),
  };
}

function testCasePlaywrightSummary(record: TestCaseLifecycleRecord): string {
  const result = record.playwrightResult;
  if (!result) return 'Not run';
  const details = [result.status, result.testTitle, result.error].filter(Boolean).join(' — ');
  return details.slice(0, 1200);
}

async function syncTestCaseLifecycleToJira(
  parentKey: string,
  testCases: TestCaseDefinition[],
  existingIssues: ExistingTestCaseIssue[],
  state: WorkflowState,
  statePath: string,
): Promise<void> {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) return;
  const qaApproval = state.data.qaApprovalGate as {
    classification?: string;
    iterations?: Array<{ iteration: number }>;
  } | undefined;
  const testCasesById = new Map(testCases.map((testCase) => [testCase.id, testCase]));
  const existingByKey = new Map(existingIssues.map((existing) => [existing.key, existing]));
  const records = Object.values(lifecycle.cases);

  await mapWithConcurrency(records, 5, async (record) => {
    if (!record.jiraIssueKey) {
      throw new Error(`[Test Case Lifecycle] ${record.testCaseId} has no Jira issue mapping.`);
    }
    const testCase = testCasesById.get(record.testCaseId);
    if (!testCase) throw new Error(`[Test Case Lifecycle] ${record.testCaseId} has no parsed definition.`);
    const metadata = buildTestCaseMetadata(parentKey, testCase, {
      automationStatus: record.automationStatus,
      generatedTestFile: record.generatedTestFile,
      generatedTestTitle: record.generatedTestTitle,
      playwrightResult: testCasePlaywrightSummary(record),
      qaApprovalStatus: qaApproval?.classification || 'PENDING',
      qaApprovalIteration: qaApproval?.iterations?.length,
      executionId: state.executionId,
    });
    const metadataHash = sha256(metadata.description);
    if (record.jiraMetadataHash === metadataHash) return;

    const previousLabels = (existingByKey.get(record.jiraIssueKey)?.labels || [])
      .filter((label) => !label.startsWith('qa-approval-'));
    const labels = [...new Set([...previousLabels, ...metadata.labels])];
    const summary = `${testCase.id}: ${testCase.title}`.slice(0, 250);
    await jiraRequest(`/issue/${encodeURIComponent(record.jiraIssueKey)}`, {
      method: 'PUT',
      operationType: 'field-replacement',
      body: JSON.stringify({ fields: { summary, description: toADF(metadata.description), labels } }),
    });
    record.jiraMetadataHash = metadataHash;
    record.updatedAt = new Date().toISOString();
    lifecycle.updatedAt = record.updatedAt;
    saveWorkflowState(statePath, state);
  });
  persistTestCaseTraceabilityProjections(state, statePath, { parentKey });
}

function testCaseLifecycleCounts(state: WorkflowState): Record<string, number> {
  const counts = { DRAFT: 0, VALIDATED: 0, AUTOMATED: 0, PASSED: 0, FAILED: 0, BLOCKED: 0 };
  const lifecycle = getTestCaseLifecycle(state);
  for (const record of Object.values(lifecycle?.cases || {})) counts[record.automationStatus] += 1;
  return counts;
}

async function addCommentToIssue(issueKey: string, commentText: string) {
  const marker = commentText.match(/(?:QA-FACTORY-[A-Z0-9:-]+|Execution ID:\s*[A-Za-z0-9-]+)/i)?.[0]
    || `qa-comment-${sha256(commentText).slice(0, 20)}`;
  const payload = { body: toADF(commentText) };
  await journalJiraMutation(
    'comment-create',
    `issue:${issueKey}`,
    { issueKey, marker },
    payload,
    async () => jiraRequest(`/issue/${encodeURIComponent(issueKey)}/comment`, {
      method: 'POST',
      operationType: 'comment-creation',
      body: JSON.stringify(payload),
    }),
    async () => {
      const found = await hasCommentWithMarker(issueKey, marker);
      return { found, detail: found ? undefined : `Comment marker was not found: ${marker}.` };
    },
  );
}

async function hasCommentWithMarker(issueKey: string, marker: string): Promise<boolean> {
  let startAt = 0;
  while (true) {
    const data = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}/comment?startAt=${startAt}&maxResults=100`,
      { operationType: 'read' },
    );
    const comments = data.comments || [];
    if (comments.some((comment: any) => extractTextFromADF(comment.body).includes(marker))) {
      return true;
    }
    startAt += comments.length;
    if (startAt >= (data.total || 0) || comments.length === 0) return false;
  }
}

async function uploadJiraAttachment(
  issueKey: string,
  filePath: string,
  filename = path.basename(filePath),
): Promise<{ filename: string; size: number; url?: string }> {
  const fileBuffer = fs.readFileSync(filePath);
  const digest = sha256(fileBuffer);
  const contentType = path.extname(filename).toLowerCase() === '.png'
    ? 'image/png'
    : path.extname(filename).toLowerCase() === '.md'
      ? 'text/markdown'
      : 'application/octet-stream';
  const identity = { issueKey, filename, size: fileBuffer.length, digest };
  return journalJiraMutation<{ filename: string; size: number; url?: string }>(
    'attachment-upload',
    `issue:${issueKey}`,
    identity,
    { filename, size: fileBuffer.length, digest },
    async () => {
      const form = new FormData();
      const blob = new Blob([fileBuffer], { type: contentType });
      form.append('file', blob, filename);
      const response = await fetchJiraResponse(`${JIRA_BASE_URL}/rest/api/3/issue/${encodeURIComponent(issueKey)}/attachments`, {
        method: 'POST',
        operationType: 'attachment-upload',
        headers: {
          Authorization: AUTH_HEADER,
          'X-Atlassian-Token': 'no-check',
        },
        body: form,
      });
      if (!response.ok) {
        throw new JiraHttpError(`[Jira] Failed to attach ${filePath}: ${await response.text()}`);
      }
      const uploaded = await response.json();
      const attachment = Array.isArray(uploaded)
        ? uploaded.find((item: any) => item.filename === filename)
        : undefined;
      const content = attachment?.content || attachment?.self;
      return {
        filename,
        size: typeof attachment?.size === 'number' ? attachment.size : fileBuffer.length,
        url: typeof content === 'string'
          ? content.startsWith('http') ? content : `${JIRA_BASE_URL}${content}`
          : undefined,
      };
    },
    () => findVerifiedAttachment(issueKey, filename, fileBuffer.length, digest),
  );
}

async function attachScreenshot(issueKey: string, filePath: string) {
  return uploadJiraAttachment(issueKey, filePath);
}

interface JiraAttachment {
  filename: string;
  size: number;
  content?: string;
}

async function getIssueAttachments(issueKey: string): Promise<JiraAttachment[]> {
  const issue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=attachment`,
    { operationType: 'read' },
  );
  return (issue.fields.attachment || []).map((attachment: JiraAttachment) => ({
    filename: attachment.filename,
    size: attachment.size,
    content: attachment.content,
  }));
}

async function findVerifiedAttachment(
  issueKey: string,
  filename: string,
  size: number,
  digest: string,
): Promise<JiraMutationReconciliation<{ filename: string; size: number; url?: string }>> {
  const candidates = (await getIssueAttachments(issueKey))
    .filter((attachment) => attachment.filename === filename && attachment.size === size);
  for (const attachment of candidates) {
    if (!attachment.content) continue;
    const contentUrl = new URL(attachment.content, `${JIRA_BASE_URL}/`);
    if (contentUrl.origin !== new URL(JIRA_BASE_URL).origin) continue;
    const response = await fetchJiraResponse(contentUrl.toString(), {
      operationType: 'read',
      headers: { Authorization: AUTH_HEADER },
    });
    if (!response.ok) continue;
    if (sha256(Buffer.from(await response.arrayBuffer())) === digest) {
      return {
        found: true,
        value: { filename, size, url: contentUrl.toString() },
        result: filename,
      };
    }
  }
  return { found: false, detail: 'No attachment matched filename, size, and content digest.' };
}

interface TestCaseResultSyncRecord {
  testCaseId: string;
  jiraIssueKey?: string;
  result: 'PASSED' | 'FAILED' | 'BLOCKED';
  jiraStatus?: string;
  jiraStatusTransitioned: boolean;
  statusLabelUpdated: boolean;
  commentAdded: boolean;
  screenshotsAttached: string[];
  missingScreenshots: string[];
  error?: string;
  timestamp: string;
}

async function synchronizeTestCaseResults(
  parentKey: string,
  state: WorkflowState,
  statePath: string,
  overallPlaywrightSummary: string,
): Promise<TestCaseResultSyncRecord[]> {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) throw new Error('[Test Case Result Sync] Lifecycle state is missing.');
  const results: TestCaseResultSyncRecord[] = [];

  for (const record of Object.values(lifecycle.cases)) {
    const timestamp = record.playwrightResult?.updatedAt || new Date().toISOString();
    const result = record.playwrightResult?.status ||
      (record.automationStatus === 'FAILED' || record.automationStatus === 'BLOCKED'
        ? record.automationStatus
        : 'BLOCKED');
    const sync: TestCaseResultSyncRecord = {
      testCaseId: record.testCaseId,
      jiraIssueKey: record.jiraIssueKey,
      result,
      jiraStatusTransitioned: false,
      statusLabelUpdated: false,
      commentAdded: false,
      screenshotsAttached: [],
      missingScreenshots: [],
      timestamp,
    };
    try {
      if (!record.jiraIssueKey) throw new Error('No Jira Test Case issue key is mapped.');
      sync.jiraStatusTransitioned = await transitionIssue(record.jiraIssueKey, result);

      const issue = await jiraRequest(
        `/issue/${encodeURIComponent(record.jiraIssueKey)}?fields=status,labels`,
        { operationType: 'read' },
      );
      sync.jiraStatus = issue.fields.status?.name;
      const statusLabel = `test-case-result-${result.toLowerCase()}`;
      const labels = [...new Set([
        ...(issue.fields.labels || []).filter((label: string) => !label.startsWith('test-case-result-')),
        statusLabel,
      ])];
      await jiraRequest(`/issue/${encodeURIComponent(record.jiraIssueKey)}`, {
        method: 'PUT',
        operationType: 'field-replacement',
        body: JSON.stringify({ fields: { labels } }),
      });
      sync.statusLabelUpdated = true;

      const existingAttachments = await getIssueAttachments(record.jiraIssueKey);
      const attachedKeys = new Set(existingAttachments.map(({ filename, size }) => `${filename}:${size}`));
      for (const screenshot of record.playwrightResult?.screenshots || []) {
        if (!fs.existsSync(screenshot)) {
          sync.missingScreenshots.push(screenshot);
          continue;
        }
        const attachmentKey = `${path.basename(screenshot)}:${fs.statSync(screenshot).size}`;
        if (attachedKeys.has(attachmentKey)) {
          sync.screenshotsAttached.push(path.basename(screenshot));
          continue;
        }
        await attachScreenshot(record.jiraIssueKey, screenshot);
        attachedKeys.add(attachmentKey);
        sync.screenshotsAttached.push(path.basename(screenshot));
      }

      const commentFingerprint = sha256(JSON.stringify({
        result,
        title: record.playwrightResult?.testTitle,
        duration: record.playwrightResult?.durationMs,
        error: record.playwrightResult?.error,
        spec: record.generatedTestFile,
        screenshots: sync.screenshotsAttached,
      })).slice(0, 16);
      const marker = `QA-FACTORY-TEST-CASE-RESULT:${state.executionId}:${record.testCaseId}:${commentFingerprint}`;
      if (!(await hasCommentWithMarker(record.jiraIssueKey, marker))) {
        const playwrightResult = record.playwrightResult;
        const summary = [
          playwrightResult?.testTitle ? `Test ${playwrightResult.testTitle}` : '',
          playwrightResult?.durationMs !== undefined ? `${playwrightResult.durationMs} ms` : '',
          playwrightResult?.error || '',
          `Overall run: ${overallPlaywrightSummary}`,
        ].filter(Boolean).join('; ');
        const comment = [
          marker,
          `Execution result: ${result}`,
          `Timestamp: ${timestamp}`,
          `Playwright summary: ${summary}`,
          `Generated spec: ${record.generatedTestFile || 'Unavailable'}`,
          `Screenshots: ${sync.screenshotsAttached.length
            ? sync.screenshotsAttached.join(', ')
            : 'None available'}`,
          ...(sync.missingScreenshots.length
            ? [`Missing screenshot files: ${sync.missingScreenshots.join(', ')}`]
            : []),
          `Jira workflow status: ${sync.jiraStatus || 'Unknown'}${sync.jiraStatusTransitioned ? '' : ` (no ${result} transition available; result label was applied)`}`,
        ].join('\n');
        await addCommentToIssue(record.jiraIssueKey, comment);
      }
      sync.commentAdded = true;
    } catch (error) {
      sync.error = error instanceof Error ? error.message : String(error);
    }
    results.push(sync);
    state.data.testCaseResultSync = results;
    saveWorkflowState(statePath, state);
  }

  const successful = results.filter((item) => !item.error && item.statusLabelUpdated && item.commentAdded).length;
  const report = [
    '# Jira Test Case Result Synchronization Report',
    '',
    `**Parent:** ${parentKey.toUpperCase()}`,
    `**Execution ID:** ${state.executionId}`,
    `**Synchronized at:** ${new Date().toISOString()}`,
    '',
    '| Test Case | Jira Issue | Result | Jira status | Transition | Result label | Comment | Screenshots | Error |',
    '|---|---|---|---|---|---|---|---|---|---|',
    ...results.map((item) =>
      `| ${item.testCaseId} | ${item.jiraIssueKey || 'Missing'} | ${item.result} | ${item.jiraStatus || 'Unknown'} | ${item.jiraStatusTransitioned ? 'Updated' : 'Not available'} | ${item.statusLabelUpdated ? 'Updated' : 'No'} | ${item.commentAdded ? 'Added/already present' : 'No'} | ${item.screenshotsAttached.join(', ') || 'None'} | ${(item.error || '').replace(/\|/g, '\\|')} |`,
    ),
    '',
    `**Issue updates succeeded:** ${successful}/${results.length}`,
  ].join('\n');
  fs.mkdirSync(path.join('artifacts', parentKey.toLowerCase(), 'reviews'), { recursive: true });
  fs.writeFileSync(path.join('artifacts', parentKey.toLowerCase(), 'reviews', 'jira-test-case-result-sync-report.md'), report, 'utf-8');
  fs.writeFileSync('jira-test-case-result-sync-report.md', report, 'utf-8');
  state.data.testCaseResultSyncReport = {
    executionId: state.executionId,
    updatedAt: new Date().toISOString(),
    successCount: successful,
    totalCount: results.length,
    results,
  };
  saveWorkflowState(statePath, state);
  return results;
}

function requireTestCaseResultSyncSuccess(results: TestCaseResultSyncRecord[]): void {
  const failures = results.filter((result) =>
    result.error || !result.statusLabelUpdated || !result.commentAdded,
  );
  if (failures.length > 0) {
    throw new Error(
      `[Test Case Result Sync] ${failures.length}/${results.length} Jira Test Case updates failed: ` +
      failures.map((item) => `${item.testCaseId} (${item.jiraIssueKey || 'no Jira key'}): ${item.error || 'incomplete update'}`).join('; '),
    );
  }
}

async function runTestCaseResultSyncStage(
  parentKey: string,
  state: WorkflowState,
  statePath: string,
  overallPlaywrightSummary: string,
): Promise<void> {
  await runWorkflowStage(state, statePath, 'JIRA_TEST_CASE_RESULT_SYNC', async () => {
    const results = await synchronizeTestCaseResults(
      parentKey,
      state,
      statePath,
      overallPlaywrightSummary,
    );
    requireTestCaseResultSyncSuccess(results);
    return results;
  }, { force: true });
}

async function searchRemediationIssues(
  parentKey: string,
  includeResolved: boolean,
  executionId: string,
): Promise<RemediationIssue[]> {
  const clauses = [
    `project = "${jiraText(JIRA_PROJECT_KEY)}"`,
    `issuetype = "${jiraText(JIRA_REMEDIATION_ISSUE_TYPE)}"`,
    'labels = "qa-remediation"',
    `labels = "qa-factory-execution-${jiraText(executionId.toLowerCase())}"`,
  ];
  if (!includeResolved) {
    clauses.push('(statusCategory != Done OR status = "Escalated")');
  }
  const jql = `${clauses.join(' AND ')} ORDER BY created ASC`;
  const issues: RemediationIssue[] = [];
  let nextPageToken: string | undefined;
  const seenTokens = new Set<string>();

  do {
    const data = await jiraRequest('/search/jql', {
      method: 'POST',
      operationType: 'read-only-search',
      body: JSON.stringify({
        jql,
        maxResults: 100,
        nextPageToken,
        fields: ['summary', 'description', 'status', 'created'],
      }),
    });
    for (const candidate of data.issues || []) {
      const fields = candidate.fields || {};
      issues.push({
        key: candidate.key,
        summary: fields.summary || '',
        description: extractTextFromADF(fields.description),
        status: fields.status?.name || 'Unknown',
        statusCategory: fields.status?.statusCategory?.name,
        createdAt: fields.created || '',
      });
    }

    nextPageToken = data.nextPageToken;
    if (nextPageToken && seenTokens.has(nextPageToken)) {
      throw new Error(`[Jira] Remediation issue search returned a repeated pagination token for ${parentKey}.`);
    }
    if (nextPageToken) seenTokens.add(nextPageToken);
  } while (nextPageToken);

  return issues.sort(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.key.localeCompare(right.key),
  );
}

async function searchOpenRemediationIssues(parentKey: string, executionId = ''): Promise<RemediationIssue[]> {
  if (!executionId) throw new Error('[Jira] Current execution identifier is required for remediation discovery.');
  return searchRemediationIssues(parentKey, false, executionId);
}

async function searchAllRemediationIssues(
  parentKey: string,
  executionId: string,
): Promise<RemediationIssue[]> {
  return searchRemediationIssues(parentKey, true, executionId);
}

const jiraRemediationClient: RemediationExecutionClient = {
  listIssues: searchOpenRemediationIssues,

  async updateDescription(issueKey, description) {
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      operationType: 'field-replacement',
      body: JSON.stringify({ fields: { description: toADF(description) } }),
    });
  },

  async addLabel(issueKey, label) {
    const current = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=labels`,
      { operationType: 'read' },
    );
    const labels: string[] = current.fields.labels || [];
    if (labels.includes(label)) return;
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      operationType: 'field-mutation',
      body: JSON.stringify({ update: { labels: [{ add: label }] } }),
    });
  },

  async addComment(issueKey, marker, comment) {
    if (await hasCommentWithMarker(issueKey, marker)) {
      console.log(`[STATE] Skipping already recorded remediation comment: ${marker}`);
      return;
    }
    await addCommentToIssue(issueKey, comment);
  },

  async attachResult(issueKey, filePath, filename) {
    const size = fs.statSync(filePath).size;
    const attachments = await getIssueAttachments(issueKey);
    if (attachments.some((attachment) => attachment.filename === filename && attachment.size === size)) {
      console.log(`[STATE] Reusing remediation execution attachment: ${filename}`);
      return;
    }
    await uploadJiraAttachment(issueKey, filePath, filename);
  },

  async transitionToDone(issueKey) {
    return transitionIssue(issueKey, 'Done');
  },

  async transitionToEscalated(issueKey) {
    return transitionIssue(issueKey, 'Escalated');
  },
};

const jiraReviewClient: JiraReviewClient = {
  async findIssueByLabel(issueType, label) {
    const matches: Array<{ key: string; created?: string }> = [];
    let nextPageToken: string | undefined;
    const seenTokens = new Set<string>();
    do {
      const jql = [
        `project = "${jiraText(JIRA_PROJECT_KEY)}"`,
        `issuetype = "${jiraText(issueType)}"`,
        `labels = "${jiraText(label)}"`,
      ].join(' AND ');
      const data = await jiraRequest('/search/jql', {
        method: 'POST',
        operationType: 'read-only-search',
        body: JSON.stringify({
          jql,
          maxResults: 100,
          nextPageToken,
          fields: ['created', 'project', 'issuetype'],
        }),
      });
      for (const candidate of data.issues || []) {
        if (candidate.fields.project?.key === JIRA_PROJECT_KEY) {
          matches.push({ key: candidate.key, created: candidate.fields.created });
        }
      }
      nextPageToken = data.nextPageToken;
      if (nextPageToken && seenTokens.has(nextPageToken)) {
        throw new Error(`[Jira] Review issue search returned a repeated pagination token for ${label}.`);
      }
      if (nextPageToken) seenTokens.add(nextPageToken);
    } while (nextPageToken);

    matches.sort((left, right) =>
      (left.created || '').localeCompare(right.created || '') || left.key.localeCompare(right.key),
    );
    if (matches.length > 1) {
      console.warn(`[Jira] Found ${matches.length} issues for ${label}; reusing ${matches[0].key}.`);
    }
    return matches[0] ? { key: matches[0].key } : undefined;
  },

  async createIssue(payload: JiraReviewIssuePayload) {
    const stableLabel = payload.labels.find((label) =>
      label.startsWith('qa-factory-review-') || label.startsWith('qa-factory-remediation-'),
    );
    if (!stableLabel || !activeMutationExecutionId) {
      throw new Error('[Jira Mutation Journal] QA Review/Remediation creation is missing its stable execution identity.');
    }
    const createPayload = {
      fields: {
        project: { key: JIRA_PROJECT_KEY },
        issuetype: { name: payload.issueType },
        summary: payload.summary,
        description: toADFWithLinks(payload.description, payload.links),
        labels: payload.labels,
      },
    };
    return journalJiraMutation(
      'issue-create',
      `project:${JIRA_PROJECT_KEY}`,
      { stableLabel, issueType: payload.issueType },
      createPayload,
      async () => {
        const created = await jiraRequest('/issue', {
          method: 'POST',
          operationType: 'issue-creation',
          body: JSON.stringify(createPayload),
        });
        return created.key as string;
      },
      async () => {
        const existing = await jiraReviewClient.findIssueByLabel(payload.issueType, stableLabel);
        return existing
          ? { found: true, value: existing.key, result: existing.key }
          : { found: false, detail: `No Jira issue found for stable label ${stableLabel}.` };
      },
    );
  },

  async updateIssue(issueKey: string, payload: JiraReviewIssuePayload) {
    const current = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=labels`,
      { operationType: 'read' },
    );
    const labels = [...new Set([...(current.fields.labels || []), ...payload.labels])];
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      operationType: 'field-replacement',
      body: JSON.stringify({
        fields: {
          summary: payload.summary,
          description: toADFWithLinks(payload.description, payload.links),
          labels,
        },
      }),
    });
  },

  async getIssueLinks(issueKey: string) {
    const source = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=issuelinks`,
      { operationType: 'read' },
    );
    return (source.fields.issuelinks || []).map((link: JiraIssueLink) => ({
      type: link.type?.name || '',
      inwardKey: link.inwardIssue?.key,
      outwardKey: link.outwardIssue?.key,
    }));
  },

  async createRelatesLink(sourceKey: string, targetKey: string) {
    const payload = {
      type: { name: 'Relates' },
      inwardIssue: { key: sourceKey },
      outwardIssue: { key: targetKey },
    };
    await journalJiraMutation(
      'issue-link',
      `issue:${sourceKey}`,
      { sourceKey, targetKey, linkType: 'Relates' },
      payload,
      async () => jiraRequest('/issueLink', {
        method: 'POST',
        operationType: 'issue-link',
        body: JSON.stringify(payload),
      }),
      async () => {
        const source = await jiraRequest(
          `/issue/${encodeURIComponent(sourceKey)}?fields=issuelinks`,
          { operationType: 'read' },
        );
        const found = (source.fields.issuelinks || []).some((link: JiraIssueLink) =>
          link.type?.name?.toLowerCase() === 'relates' &&
          [link.inwardIssue?.key, link.outwardIssue?.key].includes(targetKey),
        );
        return { found, detail: found ? undefined : 'Exact Jira issue link was not found.' };
      },
    );
    console.log(`[Jira] Linked ${sourceKey} relates to ${targetKey}.`);
  },

  async attachArtifact(
    issueKey: string,
    artifact: ReviewArtifact,
    attachmentName: string,
  ): Promise<{ filename: string; size: number; url?: string }> {
    const size = fs.statSync(artifact.filePath).size;
    const existing = (await getIssueAttachments(issueKey)).find(
      (attachment) => attachment.filename === attachmentName && attachment.size === size,
    );
    if (existing) {
      console.log(`[Jira] Reusing review attachment: ${attachmentName}`);
      const content = existing.content;
      return {
        filename: existing.filename,
        size: existing.size,
        url: content
          ? content.startsWith('http') ? content : `${JIRA_BASE_URL}${content}`
          : undefined,
      };
    }
    return uploadJiraAttachment(issueKey, artifact.filePath, attachmentName);
  },
};

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function sha256File(filePath: string): string {
  return sha256(fs.readFileSync(filePath));
}

function discoveryFingerprint(artifactDir: string): string | undefined {
  const files = [
    path.join(artifactDir, 'selectors.json'),
    path.join(artifactDir, 'site-map.json'),
  ];
  if (!files.every((file) => fs.existsSync(file))) return undefined;
  return hashBehaviorDiscoveryArtifacts(files[0], files[1]);
}

function findScreenshots(dir: string, sinceMs = 0): string[] {
  if (!fs.existsSync(dir)) return [];
  let results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results = results.concat(findScreenshots(fullPath, sinceMs));
    } else if (entry.name.toLowerCase().endsWith('.png')) {
      const stat = fs.statSync(fullPath);
      if (stat.mtimeMs >= sinceMs - 2000) {
        results.push(fullPath);
      }
    }
  }
  return results;
}

function runCmd(command: string): { ok: boolean; output: string } {
  try {
    const out = execSync(command, { encoding: 'utf-8', stdio: 'pipe', maxBuffer: 10 * 1024 * 1024 });
    return { ok: true, output: out };
  } catch (err: any) {
    const combined = `${err.stdout || ''}\n${err.stderr || ''}\n${err.message || ''}`.trim();
    return { ok: false, output: combined };
  }
}

function runDiscoveryAnalyzer(scriptPath: string, targetUrl: string): { ok: boolean; output: string } {
  const runnerPath = path.resolve('node_modules', 'ts-node', 'dist', 'bin.js');
  const result = spawnSync(process.execPath, [runnerPath, scriptPath, targetUrl], {
    encoding: 'utf-8',
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
  const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
  return { ok: result.status === 0 && !result.error, output: result.error ? `${output}\n${result.error.message}`.trim() : output };
}

/**
 * Records observed application behavior (control states and action responses) for capability-
 * constrained test-case generation and QA approval. Not part of the discovery fingerprint, so
 * producing it never invalidates completed stages. Failure degrades capability checks to the
 * static selectors.json evidence and is logged, not thrown.
 */
function ensureBehaviorObservations(artifactDir: string, targetUrl: string | undefined, refresh = false): void {
  const observationsFile = path.join(artifactDir, BEHAVIOR_OBSERVATIONS_FILE);
  if (!targetUrl || (!refresh && fs.existsSync(observationsFile))) return;
  console.log('[Discovery] Running behavior-observer...');
  const runnerPath = path.resolve('node_modules', 'ts-node', 'dist', 'bin.js');
  const result = spawnSync(process.execPath, [runnerPath, 'agent/behavior-observer.ts', targetUrl, observationsFile], {
    encoding: 'utf-8',
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
  const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
  if (result.status === 0 && !result.error) {
    console.log(output);
  } else {
    console.warn(`[Discovery] behavior-observer failed; capability checks fall back to selectors.json only. ${(result.error?.message || output).slice(-1500)}`);
  }
}

/**
 * PHASE 1: Discovery & Brief generation for Copilot (Senior QA Architect)
 */
async function prepareForCopilot(issue: JiraIssue) {
  const owned = beginOrResumeWorkflow(toActiveStory(issue));
  const statePath = owned.statePath;
  const state = owned.state;
  activeMutationExecutionId = state.executionId;
  await recoverPendingJiraMutations(state.executionId);
  if (process.argv.includes('--regenerate-discovery')) {
    invalidateWorkflowFrom(state, statePath, 'PREPARATION');
  }
  if (!(await transitionIssue(issue.key, 'In Progress'))) {
    throw new Error(`[Jira] ${issue.key} could not be transitioned to In Progress.`);
  }
  refreshActiveWorkflowStory({ ...toActiveStory(issue), status: 'In Progress' });
  logWorkflowResume(state);
  await runWorkflowStage(state, statePath, 'PREPARATION', () => performPreparation(issue));
}

async function performPreparation(issue: JiraIssue) {
  const rawDescription = extractTextFromADF(issue.fields.description);
  const moduleName = issue.key.toLowerCase();

  console.log(`\n=== [PHASE 1: DISCOVERY] ${issue.key}: ${issue.fields.summary} ===`);
  const artifactDir = path.join('artifacts', moduleName);
  const testPlansDir = path.join(artifactDir, 'test-plans');
  const testCasesDir = path.join(artifactDir, 'test-cases');
  const tasksDir = path.join(artifactDir, 'tasks');
  const reviewsDir = path.join(artifactDir, 'reviews');

  fs.mkdirSync(testPlansDir, { recursive: true });
  fs.mkdirSync(testCasesDir, { recursive: true });
  fs.mkdirSync(tasksDir, { recursive: true });
  fs.mkdirSync(reviewsDir, { recursive: true });

  const reqFile = path.join(artifactDir, 'jira-requirements.md');
  const previousRequirements = fs.existsSync(reqFile) ? fs.readFileSync(reqFile, 'utf8') : '';
  const targetUrl = resolveDiscoveryTargetUrl({
    descriptionText: rawDescription,
    descriptionAdf: issue.fields.description,
    requirementsArtifact: previousRequirements,
    storyMetadata: issue.fields,
  });
  const normalizedDescription = normalizeUrlsInText(rawDescription);
  fs.writeFileSync(
    reqFile,
    `# ${issue.key}: ${issue.fields.summary}\n\nTarget URL: ${targetUrl}\n\n## Requirements\n${normalizedDescription}\n`,
    'utf-8'
  );

  const siteMapArtifact = path.join(artifactDir, 'site-map.json');
  const selectorsArtifact = path.join(artifactDir, 'selectors.json');

  if (targetUrl && fs.existsSync(path.join('agent', 'site-analyzer.ts'))) {
    console.log('[Discovery] Running site-analyzer...');
    const r = runDiscoveryAnalyzer('agent/site-analyzer.ts', targetUrl);
    console.log(r.output.trim());
    if (!r.ok) throw new Error('[Discovery] site-analyzer failed; preparation was not marked complete.');
    if (fs.existsSync('agent/output/site-map.json')) {
      fs.copyFileSync('agent/output/site-map.json', siteMapArtifact);
    }
  }

  if (targetUrl && fs.existsSync(path.join('agent', 'selector-analyzer.ts'))) {
    console.log('[Discovery] Running selector-analyzer...');
    const r = runDiscoveryAnalyzer('agent/selector-analyzer.ts', targetUrl);
    console.log(r.output.trim());
    if (!r.ok) throw new Error('[Discovery] selector-analyzer failed; preparation was not marked complete.');
    if (fs.existsSync('agent/output/selectors.json')) {
      fs.copyFileSync('agent/output/selectors.json', selectorsArtifact);
    }
  }
  ensureBehaviorObservations(artifactDir, targetUrl, true);

  const siteMapData = fs.existsSync(siteMapArtifact)
    ? JSON.parse(fs.readFileSync(siteMapArtifact, 'utf8')) as { requestedUrl?: string; finalUrl?: string; httpStatus?: number; title?: string; headings?: string[] }
    : undefined;
  const selectorData = fs.existsSync(selectorsArtifact)
    ? JSON.parse(fs.readFileSync(selectorsArtifact, 'utf8')) as Array<{ tag?: string; type?: string }>
    : [];
  const radioCheckboxCount = selectorData.filter((element) =>
    element.tag === 'input' && ['radio', 'checkbox'].includes((element.type || '').toLowerCase()),
  ).length;

  const briefFile = path.join(artifactDir, 'DISCOVERY-REPORT.md');
  fs.writeFileSync(
    briefFile,
    [
      `# Discovery Report for ${issue.key}`,
      '',
      '## Autonomous QA Pipeline',
      '- Automated QA analysis uses the repository QA rules and discovery evidence.',
      '- The workflow generates Test Cases autonomously; no manual authoring is needed.',
      '- Generated cases use the Jira requirements and local discovery artifacts as their evidence.',
      '',
      '## Inputs',
      `- Jira Requirements: \`${reqFile}\``,
      `- Target URL: ${targetUrl || 'Not specified'}`,
      `- Normalized URL: ${targetUrl || 'Not specified'}`,
      `- Discovery HTTP status: ${siteMapData?.httpStatus ?? 'Not recorded'}`,
      `- Discovery final URL: ${siteMapData?.finalUrl ?? 'Not recorded'}`,
      `- Discovered page title: ${siteMapData?.title ?? 'Not recorded'}`,
      `- Radio/checkbox selectors: ${radioCheckboxCount}`,
      `- Site Map JSON: \`${siteMapArtifact}\``,
      `- Selectors JSON: \`${selectorsArtifact}\``,
      '',
      '- Test Cases, the coverage matrix, and validation documentation are generated by the workflow; no manual authoring is required.',
      '',
      '## Generated Artifacts',
      `- \`${path.join(testPlansDir, 'traceability.json')}\``,
      `- \`${path.join(testCasesDir, 'test-cases.md')}\``,
      `- \`${path.join(testCasesDir, 'coverage-matrix.md')}\``,
      `- \`${path.join(reviewsDir, 'test-case-validation.md')}\``,
      '',
      '## Autonomous Next Step',
      'Run `npm.cmd run jira:execute` to generate artifacts and synchronize Jira Test Cases under the active execution before QA Approval.',
    ].join('\n'),
    'utf-8'
  );

  console.log(`\n✅ Discovery complete for ${issue.key}.`);
  if (siteMapData?.requestedUrl && siteMapData.requestedUrl !== targetUrl) {
    throw new Error(`[Discovery] Analyzer requested URL ${siteMapData.requestedUrl}, expected normalized URL ${targetUrl}.`);
  }
  if (siteMapData?.httpStatus !== undefined && (siteMapData.httpStatus < 200 || siteMapData.httpStatus >= 300)) {
    throw new Error(`[Discovery] Normalized target returned HTTP ${siteMapData.httpStatus}; Discovery artifacts were retained for diagnosis.`);
  }
  console.log('Run npm.cmd run jira:execute to continue autonomous Test Case generation.');
}

/**
 * PHASE 2: Qwen Playwright Implementation -> Execution -> Jira Test Cases & Report
 */
async function executeFromCopilotCases(issue: JiraIssue) {
  const owned = resumeActiveWorkflow();
  if (owned.pointer.story.id !== issue.id || owned.pointer.story.key !== issue.key) {
    throw new Error(
      `[Ownership] Refusing to execute ${issue.key}; active execution ${owned.pointer.executionId} owns ${owned.pointer.story.key}.`,
    );
  }
  const statePath = owned.statePath;
  const state = owned.state;
  activeMutationExecutionId = state.executionId;
  await recoverPendingJiraMutations(state.executionId);
  const regenerateQwen = process.argv.includes('--regenerate-qwen');
  const rerunPlaywright = process.argv.includes('--rerun-playwright');
  if (regenerateQwen && process.argv.includes('--skip-qwen')) {
    throw new Error('[STATE] --regenerate-qwen cannot be combined with --skip-qwen.');
  }

  if (regenerateQwen) {
    invalidateWorkflowFrom(state, statePath, 'QWEN_GENERATION');
    console.log('[STATE] Regeneration requested; restarting from QWEN_GENERATION.');
  } else if (rerunPlaywright) {
    invalidateWorkflowFrom(state, statePath, 'PLAYWRIGHT_EXECUTION');
    console.log('[STATE] Rerun requested; restarting from PLAYWRIGHT_EXECUTION.');
  }

  logWorkflowResume(state);
  await performExecution(issue, state, statePath);
}

async function performExecution(issue: JiraIssue, state: WorkflowState, statePath: string) {
  const skipTestCaseCreation = process.argv.includes('--skip-test-case-creation');
  const rawDescription = extractTextFromADF(issue.fields.description);
  const moduleName = issue.key.toLowerCase();

  const artifactDir = path.join('artifacts', moduleName);
  const requirementsArtifact = fs.existsSync(path.join(artifactDir, 'jira-requirements.md'))
    ? fs.readFileSync(path.join(artifactDir, 'jira-requirements.md'), 'utf8')
    : '';
  const targetUrl = resolveDiscoveryTargetUrl({
    descriptionText: rawDescription,
    descriptionAdf: issue.fields.description,
    requirementsArtifact,
    storyMetadata: issue.fields,
  });
  const testCasesFile = path.join(artifactDir, 'test-cases', 'test-cases.md');
  const coverageMatrixFile = path.join(artifactDir, 'test-cases', 'coverage-matrix.md');

  const hadArtifactState = Boolean(state.data.testCaseArtifactState);
  const currentHashes: TestCaseArtifactHashes | undefined =
    fs.existsSync(testCasesFile) && fs.existsSync(coverageMatrixFile)
      ? { testCasesHash: sha256File(testCasesFile), coverageHash: sha256File(coverageMatrixFile) }
      : undefined;
  const sourceHashes = hashTestCaseSourceArtifacts(artifactDir);
  const currentGenerationIsValid = currentHashes !== undefined &&
    reconcileTestCaseArtifactState(state, currentHashes, sourceHashes);
  if (
    currentGenerationIsValid &&
    (!hadArtifactState || state.data.testCasesHash !== currentHashes.testCasesHash)
  ) {
    saveWorkflowState(statePath, state);
  }
  if (!currentGenerationIsValid) {
    if (state.stages.TEST_CASES.status === 'completed') {
      console.log('[STATE] Test Case artifacts are absent, stale, or belong to another execution; regenerating.');
      invalidateWorkflowFrom(state, statePath, 'TEST_CASES');
    }
    await runWorkflowStage(state, statePath, 'TEST_CASES', async () => {
      ensureBehaviorObservations(artifactDir, targetUrl);
      const generated = await generateTestCaseArtifacts({
        issueKey: issue.key,
        executionId: state.executionId,
        artifactDirectory: artifactDir,
      });
      const generatedCases = fs.readFileSync(testCasesFile, 'utf-8');
      const parsed = parseTestCases(generatedCases, issue.key, `artifacts/${moduleName}/test-cases/test-cases.md`);
      initializeTestCaseLifecycle(state, moduleName, parsed);
      validateTestCaseDefinitions(state);
      const generatedHashes = {
        testCasesHash: sha256(generatedCases),
        coverageHash: sha256File(coverageMatrixFile),
      };
      state.data.testCasesHash = generatedHashes.testCasesHash;
      state.data.testCaseGeneration = {
        executionId: state.executionId,
        generatedAt: new Date().toISOString(),
        model: process.env.QA_FACTORY_QA_MODEL || 'qwen3.6:35b-a3b-coding-mtp-q4_K_M',
        testCasesHash: generatedHashes.testCasesHash,
        coverageHash: generatedHashes.coverageHash,
        testCaseCount: generated.testCaseCount,
        caseIds: generated.caseIds,
        scenarioCount: generated.scenarioCount,
        forensicEvidence: generated.forensicPath,
        artifacts: {
          testCases: `artifacts/${moduleName}/test-cases/test-cases.md`,
          coverageMatrix: `artifacts/${moduleName}/test-cases/coverage-matrix.md`,
          validationReport: `artifacts/${moduleName}/reviews/test-case-validation.md`,
        },
      };
      initializeTestCaseArtifactState(state, hashTestCaseSourceArtifacts(artifactDir));
      persistTestCaseTraceabilityProjections(state, statePath, { parentKey: issue.key });
      console.log(`[TEST CASE GENERATION] Generated ${generated.testCaseCount} cases and ${generated.scenarioCount} scenarios for ${issue.key}.`);
      return parsed;
    });
  }

  if (!fs.existsSync(testCasesFile)) {
    console.error(`❌ Missing ${testCasesFile}.`);
    throw new Error(`[TEST CASE GENERATION] Required generated artifact is still missing: ${testCasesFile}`);
  }
  const sourceFile = `artifacts/${moduleName}/test-cases/test-cases.md`;
  let testCasesContent = fs.readFileSync(testCasesFile, 'utf-8');
  let testCasesHash = sha256(testCasesContent);
  if (
    typeof state.data.testCasesHash === 'string' &&
    state.data.testCasesHash !== testCasesHash
  ) {
    console.log('[STATE] Test Cases changed; invalidating TEST_CASES and downstream stages.');
    invalidateWorkflowFrom(state, statePath, 'TEST_CASES');
  }
  const testCaseStage = await runWorkflowStage(state, statePath, 'TEST_CASES', async () => {
    const parsedTestCases = parseTestCases(testCasesContent, issue.key, sourceFile);
    initializeTestCaseLifecycle(state, moduleName, parsedTestCases);
    validateTestCaseDefinitions(state);
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
    return parsedTestCases;
  });
  let testCases = testCaseStage.skipped
    ? parseTestCases(testCasesContent, issue.key, sourceFile)
    : testCaseStage.value;
  if (!testCases) {
    throw new Error('[STATE] Test Case stage completed without parsed cases.');
  }
  const generatedTestCases = testCases;

  if (process.argv.includes('--stop-after-test-cases')) {
    console.log('[STATE] TEST_CASES completed; stopping at the requested stage boundary before Jira synchronization.');
    return;
  }

  const preApprovalTestCases = await searchExistingTestCases(issue, generatedTestCases, state.executionId);
  if (process.argv.includes('--skip-test-case-creation') && preApprovalTestCases.length === 0) {
    throw new Error(`[Jira] Cannot skip Test Case creation for ${issue.key}: no execution-owned Test Cases exist.`);
  }
  const preApprovalSync = await runWorkflowStage(state, statePath, 'JIRA_TEST_CASE_SYNC', async () => {
    const results = await synchronizeTestCases(
      issue.key,
      generatedTestCases,
      preApprovalTestCases,
      (testCase) => createTestCaseTicket(issue.key, testCase, { classification: 'PENDING' }, state.executionId),
      undefined,
      (result) => {
        associateTestCaseIssues(state, [result]);
        saveWorkflowState(statePath, state);
      },
    );
    state.data.caseSyncResults = results;
    associateTestCaseIssues(state, results);
    saveWorkflowState(statePath, state);
    return results;
  });
  if (!preApprovalSync.skipped) {
    console.log(`[Jira] Synchronized ${state.data.caseSyncResults instanceof Array ? state.data.caseSyncResults.length : 0} Test Cases before QA Approval.`);
  }
  persistTestCaseTraceabilityProjections(state, statePath, { parentKey: issue.key });

  if (!fs.existsSync(coverageMatrixFile)) {
    throw new Error(`[QA Approval Gate] Coverage matrix is required: ${coverageMatrixFile}`);
  }
  let coverageMatrix = fs.readFileSync(coverageMatrixFile, 'utf-8');
  const coverageHash = sha256(coverageMatrix);
  if (state.data.qaApprovalCoverageHash !== coverageHash) {
    invalidateWorkflowFrom(state, statePath, 'QA_APPROVAL_GATE');
    state.data.qaApprovalCoverageHash = coverageHash;
    saveWorkflowState(statePath, state);
  }
  const qaApprovalReportFile = path.join(artifactDir, 'reviews', 'qa-approval-gate-report.md');
  const qaRevisionTaskFile = path.join(artifactDir, 'tasks', 'qa-approval-revision.md');
  const qaRevisionSummaryFile = path.join(artifactDir, 'reviews', 'qa-approval-qwen-summary.md');
  const originalCaseMapping = new Map(testCases.map((testCase) => [
    testCase.id,
    (testCase.requirementMapping || [testCase.sourceReference]).join('|'),
  ]));
  const approvalStage = await runWorkflowStage(state, statePath, 'QA_APPROVAL_GATE', async () => {
    const savedApproval = state.data.qaApprovalGate as { iterations?: QaApprovalIteration[] } | undefined;
    const iterations: QaApprovalIteration[] = Array.isArray(savedApproval?.iterations)
      ? [...savedApproval.iterations]
      : [];
    let iteration = Math.max(0, ...iterations.map((record) => record.iteration)) + 1;
    ensureBehaviorObservations(artifactDir, targetUrl);
    const capabilityModel = loadCapabilityModel(artifactDir);
    console.log(`[QA APPROVAL] Capability evidence: ${capabilityModel ? `${capabilityModel.source} (${capabilityModel.controls.length} controls, ${capabilityModel.actions.length} observed actions)` : 'none'}.`);
    while (true) {
      testCasesContent = fs.readFileSync(testCasesFile, 'utf-8');
      testCasesHash = sha256(testCasesContent);
      const findings = validateQaApproval(testCasesContent, coverageMatrix, issue.key, sourceFile, capabilityModel);
      let revisedCases: TestCaseDefinition[] = [];
      try {
        revisedCases = parseTestCases(testCasesContent, issue.key, sourceFile);
      } catch {
        // The validator already returns a parse finding and Qwen receives it for correction.
      }
      const revisedIds = new Set(revisedCases.map(({ id }) => id));
      const changedIds = [...new Set([
        ...[...originalCaseMapping.keys()].filter((id) => !revisedIds.has(id)),
        ...[...revisedIds].filter((id) => !originalCaseMapping.has(id)),
      ])];
      const changedMappings = revisedCases
        .filter((testCase) => originalCaseMapping.has(testCase.id))
        .filter((testCase) => (testCase.requirementMapping || [testCase.sourceReference]).join('|') !== originalCaseMapping.get(testCase.id))
        .map(({ id }) => id);
      if (changedIds.length || changedMappings.length) {
        findings.push({
          category: 'coverage',
          message: [
            changedIds.length ? `Test Case IDs changed during revision: ${changedIds.join(', ')}` : '',
            changedMappings.length ? `Requirement mappings changed during revision: ${changedMappings.join(', ')}` : '',
          ].filter(Boolean).join('; '),
          testCaseIds: [...new Set([...changedIds, ...changedMappings])],
        });
      }
      const record = createQaApprovalIteration(iteration, testCasesContent, findings);
      iterations.push(record);
      const result = buildQaApprovalResult(iterations);
      state.data.qaApprovalGate = result;
      const candidateStatus: TestCaseCandidateStatus = record.classification === 'APPROVED'
        ? 'APPROVED'
        : 'REQUIRES_REWORK';
      recordTestCaseArtifactCandidate(state, {
        testCasesHash: record.contentHash,
        coverageHash: sha256(coverageMatrix),
      }, candidateStatus, record.iteration);
      saveQaApprovalArtifacts(qaApprovalReportFile, result);
      saveQaApprovalArtifacts('qa-approval-gate-report.md', result);
      saveWorkflowState(statePath, state);
      console.log(`[QA APPROVAL] Iteration ${iteration}: ${record.classification}; findings=${findings.length}.`);
      if (record.classification === 'APPROVED') return result;
      if (iterations.length >= MAX_QA_APPROVAL_ITERATIONS) {
        throw new Error(
          `[QA Approval Gate] Blocked after ${iterations.length}/${MAX_QA_APPROVAL_ITERATIONS} persisted iterations. ` +
          `Unresolved findings: ${findings.map((finding) => `${finding.category}: ${finding.message}`).join(' | ')}`,
        );
      }

      const task = [
        `# QA Test Case Rework for ${issue.key}`,
        '',
        'Revise the approved test case Markdown document only. This is QA authoring/review, not Playwright code generation.',
        `- Output the complete revised test case file to \`${testCasesFile.replace(/\\/g, '/')}\` using the required ===FILE:...=== protocol.`,
        `- If coverage-matrix mapping is a finding, also update the complete matrix at \`${coverageMatrixFile.replace(/\\/g, '/')}\` and output it with a separate file block.`,
        '- Preserve every existing TC identifier and requirement mapping.',
        '- Do not invent requirements, UI behavior, selectors, or scenarios. Use only the Jira requirements, discovery artifacts, current test cases, and coverage matrix in context.',
        '- Correct every listed finding. Make each case unambiguous with an observable Expected assertion; ensure the coverage matrix maps every scenario and case; include a valid negative/no-op case when supported by the provided requirement/discovery evidence.',
        '- Keep Markdown headings in the exact `## TC-###: Title` format.',
        '- Resolve every Capability Mismatch by rewriting the affected Preconditions, Steps and Expected result to match the observed application behavior below, while keeping the case ID, title intent where possible, and requirement mapping.',
        '',
        '## Capability Rules',
        ...CAPABILITY_RULES.map((rule, index) => `${index + 1}. ${rule}`),
        '',
        '## Observed Application Capabilities (authoritative)',
        describeCapabilityModel(capabilityModel).slice(0, 8000),
        '',
        '## QA Approval Findings',
        ...findings.map((finding) => `- [${finding.category}] ${finding.message}`),
      ].join('\n');
      fs.mkdirSync(path.dirname(qaRevisionTaskFile), { recursive: true });
      fs.writeFileSync(qaRevisionTaskFile, task, 'utf-8');
      const priorHash = record.contentHash;
      const priorCoverageHash = sha256(coverageMatrix);
      const contextFiles = [
        testCasesFile,
        coverageMatrixFile,
        path.join(artifactDir, 'jira-requirements.md'),
        path.join(artifactDir, 'site-map.json'),
        path.join(artifactDir, 'selectors.json'),
      ].filter((file) => fs.existsSync(file));
      const qwenCommand = [
        'npx.cmd ts-node agent/ask-qwen.ts',
        '--task', `"${qaRevisionTaskFile}"`,
        '--context', `"${contextFiles.join(',')}"`,
        '--summary', `"${qaRevisionSummaryFile}"`,
      ].join(' ');
      const revision = runCmd(qwenCommand);
      if (!revision.ok) {
        throw new Error(`[QA Approval Gate] Automatic test-case revision failed; code generation is blocked. ${revision.output.slice(-2000)}`);
      }
      const revisedContent = fs.readFileSync(testCasesFile, 'utf-8');
      coverageMatrix = fs.readFileSync(coverageMatrixFile, 'utf-8');
      if (sha256(revisedContent) === priorHash && sha256(coverageMatrix) === priorCoverageHash) {
        throw new Error('[QA Approval Gate] Qwen returned without changing the test-case document; code generation is blocked pending a substantive revision.');
      }
      iteration += 1;
      recordTestCaseArtifactCandidate(state, {
        testCasesHash: sha256(revisedContent),
        coverageHash: sha256(coverageMatrix),
      }, 'PENDING_REVIEW', iteration);
      saveWorkflowState(statePath, state);
    }
  });
  const persistedApproval = state.data.qaApprovalGate as ReturnType<typeof buildQaApprovalResult> | undefined;
  if (!approvalStage.skipped && persistedApproval?.classification !== 'APPROVED') {
    throw new Error('[QA Approval Gate] Qwen generation is blocked because test cases are not approved.');
  }
  if (approvalStage.skipped && persistedApproval?.classification !== 'APPROVED') {
    throw new Error('[QA Approval Gate] Saved gate state is not APPROVED; refusing Qwen generation.');
  }
  testCasesContent = fs.readFileSync(testCasesFile, 'utf-8');
  coverageMatrix = fs.readFileSync(coverageMatrixFile, 'utf-8');
  state.data.qaApprovalCoverageHash = sha256(coverageMatrix);
  testCasesHash = sha256(testCasesContent);
  testCases = parseTestCases(testCasesContent, issue.key, sourceFile);
  const approvedTestCases = testCases;
  state.data.testCasesHash = testCasesHash;
  initializeTestCaseLifecycle(state, moduleName, testCases);
  validateTestCaseDefinitions(state);
  if (state.data.testCasesHash !== testCasesHash) {
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
  }
  saveWorkflowState(statePath, state);
  const existingTestCases = await searchExistingTestCases(issue, testCases, state.executionId);
  if (skipTestCaseCreation && existingTestCases.length === 0) {
    throw new Error(
      `[Jira] Cannot skip Test Case creation for ${issue.key}: no associated Test Case issues were found.`
    );
  }
  const onTestCaseMapped = (result: { id: string; issueKey: string }) => {
    associateTestCaseIssues(state, [result]);
    saveWorkflowState(statePath, state);
  };

  const caseStage = await runWorkflowStage(state, statePath, 'JIRA_TEST_CASE_SYNC', async () => {
    let results: Awaited<ReturnType<typeof synchronizeTestCases>>;
    if (skipTestCaseCreation) {
      console.log(`[Jira] Skipping Test Case creation; ${existingTestCases.length} associated issues were found.`);
      results = await synchronizeTestCases(
        issue.key,
        testCases,
        existingTestCases,
        async (testCase) => {
          throw new Error(
            `[Jira] Cannot skip Test Case creation: no existing issue matches ${testCase.id}.`
          );
        },
        undefined,
        onTestCaseMapped,
      );
    } else {
      results = await synchronizeTestCases(
        issue.key,
        testCases,
        existingTestCases,
        (testCase) => createTestCaseTicket(issue.key, testCase, {
          classification: persistedApproval?.classification || 'PENDING',
          iterations: persistedApproval?.iterations,
        }, state.executionId),
        undefined,
        onTestCaseMapped,
      );
    }
    for (const result of results) {
      if (!result.created) await ensureTestCaseLink(result.issueKey, issue.key);
    }
    state.data.caseSyncResults = results;
    associateTestCaseIssues(state, results);
    saveWorkflowState(statePath, state);
    await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
    return results;
  });
  const caseSyncResults = state.data.caseSyncResults as Awaited<
    ReturnType<typeof synchronizeTestCases>
  > | undefined;
  if (!caseSyncResults) {
    throw new Error('[STATE] Jira Test Case synchronization has no saved result.');
  }
  associateTestCaseIssues(state, caseSyncResults);
  if (process.argv.includes('--stop-after-qa-approval')) {
    saveWorkflowState(statePath, state);
    // Push approved Test Case content to the existing Jira issues (hash-gated PUT; never creates issues).
    await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
    console.log('[Pipeline] Requested stop after QA_APPROVAL_GATE and Jira Test Case synchronization; QWEN_GENERATION and later stages were not started.');
    return;
  }
  await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);

  console.log(`\n=== [PHASE 2: QWEN IMPLEMENTATION, VALIDATION & RUN] ${issue.key}: ${issue.fields.summary} ===`);

  const specDir = path.join('tests', 'generated', moduleName);
  const specFile = path.join(specDir, `${moduleName}.spec.ts`);
  const taskFile = path.join(artifactDir, 'tasks', 'QA-001.md');
  const summaryFile = path.join(artifactDir, 'reviews', 'qwen-summary.md');
  const generatedCodeReviewReportFile = path.join(artifactDir, 'reviews', 'generated-code-review-report.md');
  const boundedGeneration = state.data.generatedSpecStrategy === BOUNDED_SPEC_STRATEGY;
  const batchManifestPath = path.join('artifacts', 'workflows', state.executionId, 'generated-specs', 'manifest.json');

  const compactSelectorsFile = path.join(artifactDir, 'qwen-selectors-compact.json');
  const rawSelectorsPath = path.join(artifactDir, 'selectors.json');
  const validationRetryTaskFile = path.join(artifactDir, 'tasks', 'QA-001-validation-retry.md');
  const skipQwen = process.argv.includes('--skip-qwen');
  if (boundedGeneration) {
    // A manifest built from superseded approved Test Cases (or an explicit regeneration request)
    // must not be reused: archive it and restart code generation from QWEN_GENERATION.
    const archivedManifest = process.argv.includes('--regenerate-qwen')
      ? archiveSpecBatchManifest(batchManifestPath, 'Regeneration requested (--regenerate-qwen).')
      : archiveStaleSpecBatchManifest(batchManifestPath, { executionId: state.executionId, issueKey: issue.key, testCasesHash });
    if (archivedManifest) {
      console.log(`[STATE] Spec batch manifest superseded; archived to ${archivedManifest}. Restarting from QWEN_GENERATION.`);
      if (skipQwen) {
        throw new Error('[STATE] Approved Test Cases changed since spec generation, but --skip-qwen prevents regeneration.');
      }
      invalidateWorkflowFrom(state, statePath, 'QWEN_GENERATION');
      delete state.data.generatedSpecBatchManifestHash;
      delete state.data.specHashes;
      state.data.generatedCodeBatchReviews = {};
      saveWorkflowState(statePath, state);
    }
  }
  if (!boundedGeneration && state.stages.QWEN_GENERATION.status === 'completed' && !fs.existsSync(specFile)) {
    throw new Error(`[STATE] QWEN_GENERATION is marked completed but its spec is missing: ${specFile}`);
  }

  function getGeneratedCodeAttempts(): number {
    const attempts = state.data.generatedCodeAttempts;
    if (attempts === undefined) return 0;
    if (typeof attempts !== 'number' || !Number.isSafeInteger(attempts) || attempts < 0) {
      throw new Error('[STATE] Invalid generatedCodeAttempts value in workflow state.');
    }
    return attempts;
  }

  function getSavedValidationDiagnostics(): string[] {
    const validation = state.data.generatedCodeValidation;
    if (
      validation &&
      typeof validation === 'object' &&
      !Array.isArray(validation) &&
      Array.isArray((validation as { diagnostics?: unknown }).diagnostics)
    ) {
      return (validation as { diagnostics: unknown[] }).diagnostics
        .filter((diagnostic): diagnostic is string => typeof diagnostic === 'string');
    }
    return [];
  }

  function saveGeneratedCodeValidation(
    status: 'generating' | 'failed' | 'passed',
    diagnostics: string[],
  ): void {
    state.data.generatedCodeValidation = {
      status,
      attempts: getGeneratedCodeAttempts(),
      diagnostics: diagnostics.slice(0, 40).map((diagnostic) => diagnostic.slice(0, 1000)),
      specHash: fs.existsSync(specFile) ? sha256File(specFile) : undefined,
      updatedAt: new Date().toISOString(),
    };
    saveWorkflowState(statePath, state);
  }

  function getQwenContextFiles(): string[] {
    return [
      testCasesFile,
      compactSelectorsFile,
      path.join('tests', 'fixtures', 'step-screenshot-fixture.ts'),
    ].filter((file) => fs.existsSync(file));
  }

  async function reviewGeneratedSpec(): Promise<GeneratedCodeReviewResult> {
    const currentHistory = state.data.generatedCodeReviewHistory;
    const history: GeneratedCodeReviewResult[] = Array.isArray(currentHistory)
      ? currentHistory as GeneratedCodeReviewResult[]
      : [];
    const result = await runWorkflowStage(state, statePath, 'GENERATED_CODE_REVIEW', async () => {
      if (!fs.existsSync(specFile)) {
        throw new Error(`[Code Review] Generated spec is missing: ${specFile}`);
      }
      const source = fs.readFileSync(specFile, 'utf-8');
      const review = reviewGeneratedCode(source, specFile, history.length + 1);
      history.push(review);
      state.data.generatedCodeReviewHistory = history;
      state.data.generatedCodeReview = review;
      saveGeneratedCodeReviewReport(generatedCodeReviewReportFile, history);
      saveGeneratedCodeReviewReport('generated-code-review-report.md', history);
      saveWorkflowState(statePath, state);
      return review;
    }, { force: true });
    const review = result.value;
    if (!review) throw new Error('[Code Review] Review stage completed without a decision.');
    if (review.classification === 'REQUIRES_REWORK') {
      markWorkflowStage(
        state,
        statePath,
        'GENERATED_CODE_REVIEW',
        'failed',
        review.findings.map((finding) => `${finding.category}: ${finding.message}`).join(' | ').slice(0, 3000),
      );
    }
    return review;
  }

  function qwenWroteExpectedSpec(output: string): boolean {
    const expectedPath = path.relative(process.cwd(), specFile).split(path.sep).join('/');
    return output.split(/\r?\n/).some((line) => {
      const written = line.match(/Written:\s*(.+)$/)?.[1].trim().replace(/\\/g, '/');
      return written === expectedPath;
    });
  }

  function getBatchManifest(): SpecBatchManifest {
    return loadOrCreateSpecBatchManifest(batchManifestPath, {
      executionId: state.executionId,
      issueKey: issue.key,
      moduleName,
      testCases: approvedTestCases,
      testCasesHash,
    });
  }

  function batchCaseMarkdown(batch: SpecBatchManifest['batches'][number]): string {
    const selected = new Set(batch.testCaseIds);
    const blocks = testCasesContent.split(/(?=^#{2,3}\s+TC-\d+:\s+)/m)
      .filter((block) => {
        const id = block.trim().match(/^#{2,3}\s+(TC-\d+):/i)?.[1]?.toUpperCase();
        return !!id && selected.has(id);
      });
    if (blocks.length !== batch.testCaseIds.length) {
      throw new Error(`[Batch ${batch.batchId}] Could not materialize all approved Test Cases from persisted input.`);
    }
    return blocks.join('\n').trim() + '\n';
  }

  async function generateBoundedSpecs(): Promise<void> {
    const manifest = getBatchManifest();
    const coverageErrors = validateBatchCoverage(manifest, approvedTestCases.map((item) => item.id));
    if (coverageErrors.length) throw new Error(`[Batch manifest] ${coverageErrors.join(' ')}`);
    manifest.aggregateStatus = 'in_progress';
    saveSpecBatchManifest(batchManifestPath, manifest);
    const behaviorGuidance = [
      '',
      '## Mandatory generation rules (enforced by Behavior Validation before Playwright runs)',
      ...PLAYWRIGHT_BEHAVIOR_RULES.map((rule, index) => `${index + 1}. ${rule}`),
      '',
      '## Observed application capabilities (authoritative: control states, initial values, action responses)',
      describeCapabilityModel(loadCapabilityModel(artifactDir)).slice(0, 6000),
    ];
    for (const batch of manifest.batches) {
      const batchPath = path.resolve(batch.specFile);
      const previousBatchHash = batch.sourceHash;
      const batchCasesFile = path.join(artifactDir, 'test-cases', `${batch.batchId}.md`);
      const batchTaskFile = path.join(artifactDir, 'tasks', `QA-001-${batch.batchId}.md`);
      const batchReviewHistory = state.data.generatedCodeBatchReviews as Record<string, unknown> || {};
      fs.mkdirSync(path.dirname(batchPath), { recursive: true });
      fs.writeFileSync(batchCasesFile, batchCaseMarkdown(batch), 'utf8');
      fs.writeFileSync(batchTaskFile, [
        `# Task QA-001 ${batch.batchId}: Implement bounded Playwright tests (${issue.key})`,
        '',
        `- **Target URL:** ${targetUrl || 'See jira-requirements.md'}`,
        `- **Approved Test Cases:** ${batchCasesFile}`,
        `- **Target Output File:** ${batch.specFile}`,
        `- Implement exactly one active test for each listed case and no other cases.`,
        `- Every title begins with its single case ID, such as [${batch.testCaseIds[0]}] descriptive title.`,
        `- Import { test, expect } from ../../fixtures/step-screenshot-fixture.`,
        `- Use discovered selectors from ${compactSelectorsFile}.`,
        `- Include meaningful assertions for every test. Do not skip/fixme any approved case.`,
        `- Output the complete file using ===FILE: ${batch.specFile.replace(/\\/g, '/')}=== ... ===END_FILE===.`,
        ...behaviorGuidance,
      ].join('\n'), 'utf8');

      if (isBatchReusable(batch, fs.existsSync(batchPath), fs.existsSync(batchPath) ? sha256File(batchPath) : undefined)) continue;
      invalidateSpecBatch(batch, 'Batch output absent, stale, or not fully reviewed and validated.');
      batch.attempts = 0;
      saveSpecBatchManifest(batchManifestPath, manifest);
      try {
        const maxAttempts = getMaxGeneratedCodeAttempts();
        let diagnostics: string[] = [];
        while (batch.attempts < maxAttempts) {
          batch.attempts += 1;
          saveSpecBatchManifest(batchManifestPath, manifest);
          const retryTask = batch.attempts === 1
            ? batchTaskFile
            : path.join(artifactDir, 'tasks', `QA-001-${batch.batchId}-retry.md`);
          if (batch.attempts > 1) {
            fs.writeFileSync(retryTask, [
              `# Repair ${batch.batchId} for ${issue.key}`,
              `Target output: ${batch.specFile}`,
              'Return the complete spec for this batch only. Do not modify cases outside its manifest membership.',
              ...batch.testCaseIds.map((id) => `- Approved case: ${id}`),
              'Diagnostics:', ...diagnostics.map((item) => `- ${item}`),
              `Use exact file block: ===FILE: ${batch.specFile.replace(/\\/g, '/')}=== ... ===END_FILE===`,
              ...behaviorGuidance,
            ].join('\n'), 'utf8');
          }
          const command = `npx.cmd ts-node agent/ask-qwen.ts --task "${retryTask}" --context "${batchCasesFile},${compactSelectorsFile},tests/fixtures/step-screenshot-fixture.ts" --summary "${summaryFile}"`;
          const qwen = runCmd(command);
          const wrote = qwen.output.split(/\r?\n/).some((line) =>
            line.match(/Written:\s*(.+)$/)?.[1].trim().replace(/\\/g, '/') === batch.specFile.replace(/\\/g, '/'));
          if (!qwen.ok || !wrote || !fs.existsSync(batchPath)) {
            diagnostics = [qwen.output.slice(-3000) || `Qwen did not write ${batch.specFile}.`];
            continue;
          }
          const source = fs.readFileSync(batchPath, 'utf8');
          const review = reviewGeneratedCode(source, batch.specFile, batch.attempts);
        const membershipErrors = validateBatchSpecCaseIds(source, batch.testCaseIds);
          batch.review = { classification: review.classification, findings: review.findings.map((f) => `${f.category}: ${f.message}`), specHash: review.specHash };
          batch.sourceHash = review.specHash;
          const validation = validateGeneratedCode(batch.specFile, process.cwd());
          batch.validation = { valid: validation.valid, diagnostics: validation.diagnostics, specHash: review.specHash };
          if (review.classification === 'APPROVED' && validation.valid && membershipErrors.length === 0) {
            batch.status = 'validated';
            batch.updatedAt = new Date().toISOString();
            batchReviewHistory[batch.batchId] = review;
            state.data.generatedCodeBatchReviews = batchReviewHistory;
            saveWorkflowState(statePath, state);
            saveSpecBatchManifest(batchManifestPath, manifest);
            if (previousBatchHash && previousBatchHash !== batch.sourceHash) {
              invalidateWorkflowFrom(state, statePath, 'GENERATED_CODE_REVIEW');
            }
            break;
          }
          diagnostics = [...batch.review.findings, ...validation.diagnostics, ...membershipErrors];
          saveSpecBatchManifest(batchManifestPath, manifest);
        }
        if (batch.status !== 'validated') throw new Error(`Batch exhausted ${batch.attempts}/${maxAttempts} attempts: ${diagnostics.join(' | ')}`);
      } catch (error) {
        batch.status = 'failed';
        batch.error = error instanceof Error ? error.message : String(error);
        batch.updatedAt = new Date().toISOString();
        manifest.aggregateStatus = 'failed';
        saveSpecBatchManifest(batchManifestPath, manifest);
        throw new Error(`[Batch ${batch.batchId}] ${batch.error}`);
      }
    }
    manifest.aggregateStatus = manifest.batches.every((batch) => batch.status === 'validated') ? 'completed' : 'failed';
    saveSpecBatchManifest(batchManifestPath, manifest);
    if (manifest.aggregateStatus !== 'completed') throw new Error('[Batch generation] Aggregate generation incomplete.');
    state.data.generatedSpecBatchManifest = path.resolve(batchManifestPath);
    state.data.generatedSpecBatchManifestHash = sha256File(batchManifestPath);
    state.data.specHashes = Object.fromEntries(manifest.batches.map((batch) => [batch.batchId, batch.sourceHash]));
    saveWorkflowState(statePath, state);
  }

  function createValidationRetryTask(diagnostics: string[]): string {
    const originalTask = fs.readFileSync(taskFile, 'utf-8');
    const feedback = diagnostics.length > 40
      ? [...diagnostics.slice(0, 40), `Additional diagnostics omitted: ${diagnostics.length - 40}.`]
      : diagnostics;
    fs.writeFileSync(
      validationRetryTaskFile,
      [
        `# Repair Generated Playwright Spec for ${issue.key}`,
        '',
        'The previous generated spec failed code review or structural validation. Correct every listed issue and output the complete expected file.',
        `- **Target output:** ${specFile}`,
        '',
        '## Original approved task',
        originalTask,
        '',
        '## Validation diagnostics',
        ...feedback.map((diagnostic) => `- ${diagnostic.replace(/\s+/g, ' ')}`),
        '',
        'Do not change the approved test cases. Keep the required fixture import, active tests, and assertions.',
      ].join('\n'),
      'utf-8',
    );
    return validationRetryTaskFile;
  }

  async function generateAndValidateSpec(initialDiagnostics: string[]): Promise<void> {
    const maximumAttempts = getMaxGeneratedCodeAttempts();
    let latestDiagnostics = initialDiagnostics;
    const result = await generateUntilValid({
      maxAttempts: maximumAttempts,
      previousAttempts: getGeneratedCodeAttempts(),
      initialTaskFile: taskFile,
      initialDiagnostics,
      createRetryTask: createValidationRetryTask,
      onAttempt: (attempt) => {
        state.data.generatedCodeAttempts = attempt;
        saveGeneratedCodeValidation('generating', latestDiagnostics);
        console.log(`[VALIDATION] Qwen generation attempt ${attempt}/${maximumAttempts}`);
      },
      runGeneration: async (taskPath) => {
        const qwenRes = runCmd(
          `npx.cmd ts-node agent/ask-qwen.ts --task "${taskPath}" --context "${getQwenContextFiles().join(',')}" --summary "${summaryFile}"`,
        );
        console.log(qwenRes.output);
        return {
          ok: qwenRes.ok,
          output: qwenRes.output,
          wroteExpectedSpec: qwenWroteExpectedSpec(qwenRes.output),
        };
      },
      validate: async () => {
        const review = await reviewGeneratedSpec();
        if (review.classification !== 'APPROVED') {
          return {
            valid: false,
            diagnostics: review.findings.map((finding) =>
              `[${finding.category}]${finding.testTitle ? ` ${finding.testTitle}:` : ''} ${finding.message}`,
            ),
          };
        }
        return validateGeneratedCode(specFile, process.cwd());
      },
      onFailure: (attempt, diagnostics) => {
        latestDiagnostics = diagnostics;
        saveGeneratedCodeValidation('failed', diagnostics);
        console.warn(
          `[VALIDATION] Generated code rejected after attempt ${attempt}/${maximumAttempts}: ` +
          diagnostics.slice(0, 8).join(' | '),
        );
      },
    });
    state.data.generatedCodeAttempts = result.attempts;
    state.data.specHash = sha256File(specFile);
    state.data.testCasesHash = testCasesHash;
    saveGeneratedCodeValidation('passed', []);
    console.log(`[VALIDATION] Generated code passed after attempt ${result.attempts}/${maximumAttempts}.`);
  }

  let qwenResult: Awaited<ReturnType<typeof runWorkflowStage<void>>>;
  const boundedNeedsWork = boundedGeneration && getBatchManifest().batches.some((batch) =>
    !isBatchReusable(batch, fs.existsSync(batch.specFile), fs.existsSync(batch.specFile) ? sha256File(batch.specFile) : undefined));
  try {
    qwenResult = await runWorkflowStage(state, statePath, 'QWEN_GENERATION', async () => {
    fs.mkdirSync(specDir, { recursive: true });
    fs.mkdirSync(path.dirname(taskFile), { recursive: true });
    fs.mkdirSync(path.dirname(summaryFile), { recursive: true });

    fs.writeFileSync(
      taskFile,
      [
        `# Task QA-001: Implement Playwright Tests from Approved Test Cases (${issue.key})`,
        '',
        `- **Role:** Playwright Test Engineer (implement ONLY the provided test cases; do NOT invent new test cases).`,
        `- **Target URL:** ${targetUrl || 'See jira-requirements.md'}`,
        `- **Approved Test Cases:** ${testCasesFile}`,
        `- **Target Output File:** ${specFile}`,
        '',
        '## Strict Output Requirements',
        `- Implement exactly one active Playwright test for each approved Jira Test Case in \`${testCasesFile}\`, inside \`${specFile}\`.`,
        '- Every test title must begin with its single Jira Test Case ID in brackets, for example `[TC-001] Opens the information dialog`.',
        '- Never combine multiple Test Case IDs in one test title; never omit an approved Test Case.',
        '- Import `{ test, expect }` from `../../fixtures/step-screenshot-fixture` (relative to the generated spec in `tests/generated/<module>/`).',
        '- Include at least one active `test()` declaration and at least one `expect()` assertion.',
        '- Use real selectors from `qwen-selectors-compact.json` and the project step-screenshot fixture.',
        '- Output the file using exact `===FILE: ...===` ... `===END_FILE===` blocks.',
      ].join('\n'),
      'utf-8'
    );

    if (fs.existsSync(rawSelectorsPath)) {
      const parsed: unknown = JSON.parse(fs.readFileSync(rawSelectorsPath, 'utf-8'));
      const slim = Array.isArray(parsed)
        ? parsed
            .filter(
              (el): el is Record<string, unknown> =>
                el !== null && typeof el === 'object' && !Array.isArray(el)
            )
            .filter(
              (el) =>
                ['select', 'button', 'input', 'textarea'].includes(
                  typeof el.tag === 'string' ? el.tag.toLowerCase() : ''
                ) ||
                (typeof el.role === 'string' && el.role.length > 0)
            )
            .slice(0, 35)
            .map((el) => ({
              tag: typeof el.tag === 'string' ? el.tag : undefined,
              selector: typeof el.selector === 'string' ? el.selector : undefined,
              id: typeof el.id === 'string' ? el.id : undefined,
              name: typeof el.name === 'string' ? el.name : undefined,
              role: typeof el.role === 'string' ? el.role : undefined,
              label: typeof el.label === 'string' ? el.label.slice(0, 60) : undefined,
              ariaLabel: typeof el.ariaLabel === 'string' ? el.ariaLabel.slice(0, 60) : undefined,
              text: typeof el.text === 'string' ? el.text.slice(0, 60) || undefined : undefined,
            }))
        : parsed;
      fs.writeFileSync(compactSelectorsFile, JSON.stringify(slim, null, 2), 'utf-8');
    }

    if (boundedGeneration) {
      if (skipQwen) throw new Error('[Batch generation] --skip-qwen is not supported for a new bounded-strategy execution.');
      await generateBoundedSpecs();
    } else if (skipQwen) {
      if (!fs.existsSync(specFile)) {
        throw new Error(`[Pipeline] Cannot skip Qwen: expected generated spec not found at ${specFile}.`);
      }
      console.log(`[Pipeline] Skipping Qwen; validating existing spec ${specFile}.`);
    } else {
      console.log('[Pipeline] Dispatching Playwright code generation to Qwen...');
      let diagnostics = getSavedValidationDiagnostics();
      const attempts = getGeneratedCodeAttempts();
      if (attempts > 0 && fs.existsSync(specFile)) {
        const existingValidation = validateGeneratedCode(specFile, process.cwd());
        if (existingValidation.valid) {
          state.data.specHash = sha256File(specFile);
          state.data.testCasesHash = testCasesHash;
          saveGeneratedCodeValidation('passed', []);
          return;
        }
        diagnostics = existingValidation.diagnostics;
      }
      await generateAndValidateSpec(diagnostics);
    }

    if (!boundedGeneration && !fs.existsSync(specFile)) {
      throw new Error(`[Pipeline] Qwen did not create the expected spec ${specFile}.`);
    }
    if (!boundedGeneration) state.data.specHash = sha256File(specFile);
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
    }, { force: boundedNeedsWork });
  } catch (error) {
    const reason = `Qwen generation did not complete: ${error instanceof Error ? error.message : String(error)}`;
    if (boundedGeneration && fs.existsSync(batchManifestPath)) {
      const manifest = getBatchManifest();
      const failedCases = manifest.batches.filter((batch) => batch.status === 'failed').flatMap((batch) => batch.testCaseIds);
      blockTestCases(state, reason, failedCases.length ? failedCases : undefined);
    } else {
      blockTestCases(state, reason);
    }
    saveWorkflowState(statePath, state);
    await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
    throw error;
  }

  if (qwenResult.skipped && !boundedGeneration) {
    console.log(`[STATE] Reusing completed Qwen output: ${specFile}`);
  }
  if (boundedGeneration) {
    await runWorkflowStage(state, statePath, 'GENERATED_CODE_REVIEW', async () => {
      const manifest = getBatchManifest();
      for (const batch of manifest.batches) {
        if (batch.status !== 'validated' || !fs.existsSync(batch.specFile) || batch.sourceHash !== sha256File(batch.specFile)) {
          throw new Error(`[Batch ${batch.batchId}] Missing, stale, or unvalidated generated spec.`);
        }
        const review = reviewGeneratedCode(fs.readFileSync(batch.specFile, 'utf8'), batch.specFile, batch.attempts);
        batch.review = { classification: review.classification, findings: review.findings.map((finding) => `${finding.category}: ${finding.message}`), specHash: review.specHash };
        if (review.classification !== 'APPROVED') throw new Error(`[Batch ${batch.batchId}] Review failed: ${batch.review.findings.join(' | ')}`);
      }
      saveSpecBatchManifest(batchManifestPath, manifest);
      state.data.generatedCodeBatchReviews = Object.fromEntries(manifest.batches.map((batch) => [batch.batchId, batch.review]));
      const batchReviewReport = [
        `# Generated Code Batch Review — ${issue.key}`,
        '',
        `Execution ID: ${state.executionId}`,
        `Manifest: ${batchManifestPath}`,
        '',
        ...manifest.batches.flatMap((batch) => [
          `## ${batch.batchId}: ${batch.review?.classification || 'NOT REVIEWED'}`,
          `- Test Cases: ${batch.testCaseIds.join(', ')}`,
          `- Spec: ${batch.specFile}`,
          `- SHA-256: ${batch.sourceHash || 'N/A'}`,
          ...(batch.review?.findings.length ? batch.review.findings.map((finding) => `- ${finding}`) : ['- No findings.']),
          '',
        ]),
      ].join('\n');
      const batchReviewPath = path.join(artifactDir, 'reviews', 'generated-code-batch-review-report.md');
      fs.mkdirSync(path.dirname(batchReviewPath), { recursive: true });
      fs.writeFileSync(batchReviewPath, batchReviewReport, 'utf8');
      saveWorkflowState(statePath, state);
    }, { force: true });
  }
  const currentSpecHashForReview = fs.existsSync(specFile) ? sha256File(specFile) : '';
  const savedCodeReview = state.data.generatedCodeReview as GeneratedCodeReviewResult | undefined;
  if (!boundedGeneration && (
    !savedCodeReview ||
    savedCodeReview.classification !== 'APPROVED' ||
    savedCodeReview.specHash !== currentSpecHashForReview ||
    state.stages.GENERATED_CODE_REVIEW.status !== 'completed'
  )) {
    const review = await reviewGeneratedSpec();
    if (review.classification === 'REQUIRES_REWORK') {
      if (skipQwen) {
        throw new Error(
          `[Code Review] REQUIRES_REWORK blocks validation because --skip-qwen prevents repair. ` +
          review.findings.slice(0, 8).map((finding) => finding.message).join(' | '),
        );
      }
      state.data.generatedCodeAttempts = 0;
      saveWorkflowState(statePath, state);
      await generateAndValidateSpec(review.findings.map((finding) =>
        `[${finding.category}]${finding.testTitle ? ` ${finding.testTitle}:` : ''} ${finding.message}`,
      ));
    }
  }
  if (!boundedGeneration && fs.existsSync(specFile)) {
    const currentSpecHash = sha256File(specFile);
    if (typeof state.data.specHash === 'string' && state.data.specHash !== currentSpecHash) {
      console.log('[STATE] Generated spec changed; invalidating GENERATED_CODE_VALIDATION and downstream stages.');
      invalidateWorkflowFrom(state, statePath, 'GENERATED_CODE_VALIDATION');
      state.data.testCasesHash = testCasesHash;
    }
    state.data.specHash = currentSpecHash;
    saveWorkflowState(statePath, state);
  }

  try {
    await runWorkflowStage(state, statePath, 'GENERATED_CODE_VALIDATION', async () => {
    if (boundedGeneration) {
      const manifest = getBatchManifest();
      const errors = validateBatchCoverage(manifest, testCases.map((item) => item.id));
      for (const batch of manifest.batches) {
        if (!fs.existsSync(batch.specFile) || batch.status !== 'validated' || batch.sourceHash !== sha256File(batch.specFile)) {
          errors.push(`${batch.batchId} is missing, stale, or not batch-validated.`);
          continue;
        }
        const result = validateGeneratedCode(batch.specFile, process.cwd());
        batch.validation = { valid: result.valid, diagnostics: result.diagnostics, specHash: sha256File(batch.specFile) };
        if (!result.valid) errors.push(...result.diagnostics.map((diagnostic) => `${batch.batchId}: ${diagnostic}`));
        errors.push(...validateBatchSpecCaseIds(fs.readFileSync(batch.specFile, 'utf8'), batch.testCaseIds).map((error) => `${batch.batchId}: ${error}`));
      }
      if (errors.length) throw new Error(`[Batch aggregate validation] ${errors.join(' | ')}`);
      manifest.aggregateStatus = 'completed';
      saveSpecBatchManifest(batchManifestPath, manifest);
      state.data.generatedSpecBatchManifestHash = sha256File(batchManifestPath);
      state.data.generatedCodeValidation = { status: 'passed', diagnostics: [], batchCount: manifest.batches.length, testCaseCount: testCases.length, updatedAt: new Date().toISOString() };
      saveWorkflowState(statePath, state);
      return;
    }
    let validation = validateGeneratedCode(specFile, process.cwd());
    const previousSpecHash = fs.existsSync(specFile) ? sha256File(specFile) : undefined;
    if (!validation.valid) {
      saveGeneratedCodeValidation('failed', validation.diagnostics);
      if (skipQwen) {
        throw new Error(
          `[VALIDATION] Existing generated code is invalid and --skip-qwen prevents regeneration. ` +
          `Rerun without --skip-qwen to allow up to ${getMaxGeneratedCodeAttempts()} Qwen attempts. ` +
          validation.diagnostics.slice(0, 8).join(' | '),
        );
      }
      await generateAndValidateSpec(validation.diagnostics);
      validation = validateGeneratedCode(specFile, process.cwd());
    }
    if (!validation.valid) {
      throw new Error(
        `[VALIDATION] Generated code remained invalid after recovery. No Playwright tests were run. ` +
        validation.diagnostics.slice(0, 8).join(' | '),
      );
    }

    const validatedSpecHash = sha256File(specFile);
    if (previousSpecHash && previousSpecHash !== validatedSpecHash) {
      console.log('[STATE] Regenerated spec; invalidating Playwright execution and downstream stages.');
      invalidateWorkflowFrom(state, statePath, 'PLAYWRIGHT_EXECUTION');
    }
    state.data.specHash = validatedSpecHash;
    state.data.testCasesHash = testCasesHash;
    saveGeneratedCodeValidation('passed', []);
    console.log('[VALIDATION] TypeScript, imports, fixture usage, and test structure passed.');
    }, { force: true });
  } catch (error) {
    const reason = `Generated Code Validation blocked execution: ${error instanceof Error ? error.message : String(error)}`;
    if (boundedGeneration && fs.existsSync(batchManifestPath)) {
      const failedIds = getBatchManifest().batches.filter((batch) => batch.status === 'failed' || batch.validation?.valid === false)
        .flatMap((batch) => batch.testCaseIds);
      blockTestCases(state, reason, failedIds.length ? failedIds : undefined);
    } else {
      blockTestCases(state, reason);
    }
    saveWorkflowState(statePath, state);
    await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
    throw error;
  }

  let automationMapping: ReturnType<typeof mapGeneratedTestFile>;
  if (boundedGeneration) {
    const manifest = getBatchManifest();
    const mapped = manifest.batches.map((batch) => mapGeneratedTestFile(
      state, batch.specFile, fs.readFileSync(batch.specFile, 'utf8'), batch.testCaseIds,
    ));
    automationMapping = {
      automated: mapped.flatMap((entry) => entry.automated),
      blocked: mapped.flatMap((entry) => entry.blocked),
      mappings: mapped.flatMap((entry) => entry.mappings),
    };
    const duplicates = automationMapping.mappings.map((entry) => entry.testCaseId).filter((id, index, all) => all.indexOf(id) !== index);
    const expected = new Set(testCases.map((item) => item.id.toUpperCase()));
    const actual = new Set(automationMapping.mappings.map((entry) => entry.testCaseId));
    for (const id of expected) if (!actual.has(id)) automationMapping.blocked.push(id);
    for (const id of duplicates) automationMapping.blocked.push(`${id} (duplicate across batches)`);
    state.data.testCaseBatchTraceability = automationMapping.mappings.map((entry) => ({ ...entry, batchId: manifest.batches.find((batch) => batch.specFile === entry.specFile)?.batchId, executionId: state.executionId, specHash: manifest.batches.find((batch) => batch.specFile === entry.specFile)?.sourceHash }));
  } else {
    const generatedSpecSource = fs.readFileSync(specFile, 'utf8');
    automationMapping = mapGeneratedTestFile(state, specFile, generatedSpecSource);
  }
  state.data.testCaseAutomationMapping = automationMapping;
  saveWorkflowState(statePath, state);
  await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
  if (automationMapping.blocked.length > 0) {
    throw new Error(
      `[Traceability] Generated code must contain exactly one Jira-linked test per approved case with title prefix [TC-###]. Blocked: ${automationMapping.blocked.join(', ')}.`,
    );
  }
  if (process.argv.includes('--stop-after-code-validation')) {
    console.log('[Pipeline] Requested stop after GENERATED_CODE_VALIDATION and traceability; BEHAVIOR_VALIDATION and Playwright were not started.');
    return;
  }

  const currentBehaviorSpecHash = boundedGeneration ? sha256(JSON.stringify(getBatchManifest().batches.map((batch) => batch.sourceHash))) : sha256File(specFile);
  const currentDiscoveryHash = discoveryFingerprint(artifactDir);
  const savedBehaviorValidation = state.data.behaviorValidation as {
    status?: unknown;
    specHash?: unknown;
    discoveryHash?: unknown;
  } | undefined;
  if (
    state.stages.BEHAVIOR_VALIDATION.status === 'completed' &&
    (
      savedBehaviorValidation?.status !== 'passed' ||
      savedBehaviorValidation.specHash !== currentBehaviorSpecHash ||
      savedBehaviorValidation.discoveryHash !== currentDiscoveryHash
    )
  ) {
    console.log('[STATE] Generated spec or discovery changed; invalidating BEHAVIOR_VALIDATION and downstream stages.');
    invalidateWorkflowFrom(state, statePath, 'BEHAVIOR_VALIDATION');
  }

  await runWorkflowStage(state, statePath, 'BEHAVIOR_VALIDATION', async () => {
    const behaviorFiles = boundedGeneration ? getBatchManifest().batches.map((batch) => batch.specFile) : [specFile];
    const results = [];
    for (const behaviorFile of behaviorFiles) {
      results.push(await validateGeneratedBehavior(behaviorFile, artifactDir, targetUrl, process.cwd()));
    }
    const result = {
      valid: results.every((entry) => entry.valid),
      diagnostics: results.flatMap((entry, index) => entry.diagnostics.map((diagnostic) => `${behaviorFiles[index]}: ${diagnostic}`)),
      checkedLocators: results.reduce((total, entry) => total + entry.checkedLocators, 0),
      discoveryHash: results[0]?.discoveryHash || '',
    };
    state.data.behaviorValidation = {
      status: result.valid ? 'passed' : 'failed',
      diagnostics: result.diagnostics.slice(0, 40).map((diagnostic) => diagnostic.slice(0, 1000)),
      checkedLocators: result.checkedLocators,
      specHash: currentBehaviorSpecHash,
      discoveryHash: result.discoveryHash,
      updatedAt: new Date().toISOString(),
    };
    saveWorkflowState(statePath, state);

    if (!result.valid) {
      invalidateWorkflowFrom(state, statePath, 'PLAYWRIGHT_EXECUTION');
      blockTestCases(
        state,
        'Behavior Validation blocked Playwright execution; see persisted behaviorValidation diagnostics.',
      );
      saveWorkflowState(statePath, state);
      await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
      const marker = `[QA-FACTORY-BEHAVIOR-VALIDATION:${issue.key}:${currentBehaviorSpecHash}]`;
      if (!(await hasCommentWithMarker(issue.key, marker))) {
        await addCommentToIssue(
          issue.key,
          [
            marker,
            'Result: BLOCKED',
            'Playwright execution: not started',
            `Generated spec: ${specFile}`,
            'Diagnostics:',
            ...result.diagnostics.slice(0, 8).map((diagnostic) => `- ${diagnostic.slice(0, 500)}`),
          ].join('\n'),
        );
      }
      console.error('[BEHAVIOR] Generated behavior validation failed:');
      for (const diagnostic of result.diagnostics) console.error(`[BEHAVIOR] ${diagnostic}`);
      throw new Error(
        `[BEHAVIOR] Generated behavior validation failed. No Playwright tests were run. ` +
        result.diagnostics.slice(0, 8).join(' | '),
      );
    }
    console.log(`[BEHAVIOR] Passed; checked ${result.checkedLocators} locator(s) against discovery and live UI.`);
  });
  const persistedBehaviorValidation = state.data.behaviorValidation as { status?: unknown } | undefined;
  if (persistedBehaviorValidation?.status !== 'passed') {
    throw new Error('[STATE] Behavior validation is not recorded as passed; refusing Playwright execution.');
  }
  if (process.argv.includes('--stop-after-behavior-validation')) {
    console.log('[Pipeline] Requested stop after BEHAVIOR_VALIDATION; Playwright was not started.');
    return;
  }

  interface PlaywrightResult {
    testStatus: string;
    testSummaryOutput: string;
    screenshots: string[];
    testCaseResultFile?: string;
  }

  const playwrightJsonReportFile = path.resolve(artifactDir, 'playwright-results.json');
  process.env.QA_FACTORY_PLAYWRIGHT_JSON_REPORT = playwrightJsonReportFile;
  const playwrightStage = await runWorkflowStage(state, statePath, 'PLAYWRIGHT_EXECUTION', async () => {
    const executionStartedAt = Date.now();
    let testStatus = 'PASSED';
    let testSummaryOutput = '';

    const executionSpecFiles = boundedGeneration ? getBatchManifest().batches.map((batch) => batch.specFile) : [specFile];
    if (executionSpecFiles.length > 0 && executionSpecFiles.every((file) => fs.existsSync(file))) {
      console.log(`[Pipeline] Running Playwright tests in ${executionSpecFiles.length} generated spec file(s)...`);
      const playwrightTestPaths = executionSpecFiles.map((file) => `"${path.relative(process.cwd(), file).split(path.sep).join('/')}"`).join(' ');
      const result = runCmd(`npx.cmd playwright test ${playwrightTestPaths}`);
      testStatus = result.ok ? 'PASSED' : 'FAILED';
      testSummaryOutput = result.output;
      console.log(testSummaryOutput);
    } else {
      testStatus = 'FAILED (Qwen wrote 0 spec files)';
      testSummaryOutput = `No spec files created in ${specDir}. Check ${summaryFile} and ask-qwen.ts ===FILE:=== output.`;
      console.warn(`⚠️ ${testSummaryOutput}`);
    }

    const screenshots = [
      ...findScreenshots(path.join('artifacts', 'screenshots'), executionStartedAt),
      ...findScreenshots('test-results', executionStartedAt),
    ];
    const result: PlaywrightResult = {
      testStatus,
      testSummaryOutput,
      screenshots,
      testCaseResultFile: playwrightJsonReportFile,
    };
    state.data.playwrightResult = result;
    saveWorkflowState(statePath, state);
    return result;
  });
  const playwrightData = state.data.playwrightResult as PlaywrightResult | undefined;
  if (!playwrightData) {
    throw new Error('[STATE] Playwright stage has no saved result; refusing to continue Jira synchronization.');
  }
  const { testStatus, testSummaryOutput, screenshots } = playwrightData;
  const testCasePlaywrightResults = recordPlaywrightLifecycleResults(
    state,
    playwrightJsonReportFile,
    state.executionId,
  );
  state.data.testCasePlaywrightResults = testCasePlaywrightResults;
  saveWorkflowState(statePath, state);
  await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
  await runTestCaseResultSyncStage(
    issue.key,
    state,
    statePath,
    `${testStatus}; ${testSummaryOutput.slice(-800)}`,
  );

  const createdCaseKeys = caseSyncResults
    .filter((result) => result.created)
    .map((result) => result.issueKey);
  const reusedCaseKeys = caseSyncResults
    .filter((result) => !result.created)
    .map((result) => result.issueKey);

  const screenshotStage = await runWorkflowStage(state, statePath, 'JIRA_SCREENSHOT_SYNC', async () => {
    const attached = await getIssueAttachments(issue.key);
    const attachedFiles = new Set(attached.map(({ filename, size }) => `${filename}:${size}`));
    for (const shot of screenshots) {
      if (!fs.existsSync(shot)) {
        throw new Error(`[Jira] Screenshot selected for synchronization no longer exists: ${shot}`);
      }
      const filename = path.basename(shot);
      const size = fs.statSync(shot).size;
      const attachmentKey = `${filename}:${size}`;
      if (attachedFiles.has(attachmentKey)) {
        console.log(`[STATE] Skipping already attached screenshot: ${filename}`);
        continue;
      }
      await attachScreenshot(issue.key, shot);
      attachedFiles.add(attachmentKey);
    }
  });

  const finalComment = [
    'AI QA Factory Execution Summary',
    `Execution ID: ${state.executionId}`,
    `Status: ${testStatus}`,
    `Target URL: ${targetUrl || 'N/A'}`,
    `Test Cases: created=${createdCaseKeys.length} [${createdCaseKeys.join(', ') || 'none'}]; reused=${reusedCaseKeys.length} [${reusedCaseKeys.join(', ') || 'none'}]`,
    `Test Case Lifecycle: ${JSON.stringify(testCaseLifecycleCounts(state))}`,
    `Screenshots Attached: ${screenshots.length}`,
    '',
    'Run Output:',
    testSummaryOutput.slice(-1500),
  ].join('\n');

  const commentStage = await runWorkflowStage(state, statePath, 'JIRA_COMMENT_SYNC', async () => {
    const marker = `Execution ID: ${state.executionId}`;
    if (await hasCommentWithMarker(issue.key, marker)) {
      console.log(`[STATE] Skipping already synchronized Jira comment: ${marker}`);
      return;
    }
    await addCommentToIssue(issue.key, finalComment);
  });

  const reviewSnapshot = collectReviewSnapshot(artifactDir);
  if (
    state.stages.QA_REVIEW.status === 'completed' &&
    state.data.reviewFingerprint !== reviewSnapshot.fingerprint
  ) {
    console.log('[STATE] Review artifacts changed; invalidating QA_REVIEW and REMEDIATION.');
    invalidateWorkflowFrom(state, statePath, 'QA_REVIEW');
  }

  await runWorkflowStage(state, statePath, 'QA_REVIEW', async () => {
    const reviewIssueKey = await synchronizeQaReviewIssue(
      issue.key,
      reviewSnapshot,
      JIRA_QA_REVIEW_ISSUE_TYPE,
      jiraReviewClient,
      state.executionId,
    );
    state.data.qaReviewIssueKey = reviewIssueKey;
    state.data.reviewFingerprint = reviewSnapshot.fingerprint;
    state.data.reviewStatus = reviewSnapshot.overallStatus;
    state.data.reviewFindingCount = reviewSnapshot.findings.length;
    saveWorkflowState(statePath, state);
  });
  const reviewIssueKey = state.data.qaReviewIssueKey;
  if (typeof reviewIssueKey !== 'string') {
    throw new Error('[STATE] QA_REVIEW completed without a saved Jira issue key.');
  }

  await runWorkflowStage(state, statePath, 'REMEDIATION', async () => {
    const remediationIssueKeys =
      typeof state.data.remediationIssueKeys === 'object' &&
      state.data.remediationIssueKeys !== null
        ? state.data.remediationIssueKeys as Record<string, string>
        : {};
    state.data.remediationIssueKeys = remediationIssueKeys;
    await synchronizeRemediationIssues(
      issue.key,
      reviewIssueKey,
      reviewSnapshot.findings,
      JIRA_REMEDIATION_ISSUE_TYPE,
      jiraReviewClient,
      (identity, remediationIssueKey) => {
        remediationIssueKeys[identity] = remediationIssueKey;
        saveWorkflowState(statePath, state);
      },
      state.executionId,
    );
    saveWorkflowState(statePath, state);
  });

  try {
    await executeRemediations({
      parentKey: issue.key,
      executionId: state.executionId,
      statePath,
      state,
      client: jiraRemediationClient,
      runCommand: async (command) => runCmd(command),
    });
  } catch (error) {
    const remediatedResults = recordPlaywrightLifecycleResults(
      state,
      playwrightJsonReportFile,
      state.executionId,
    );
    state.data.testCasePlaywrightResults = remediatedResults;
    saveWorkflowState(statePath, state);
    await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
    await runTestCaseResultSyncStage(
      issue.key,
      state,
      statePath,
      `${testStatus}; remediation verification failed`,
    );
    throw error;
  }
  const remediatedResults = recordPlaywrightLifecycleResults(
    state,
    playwrightJsonReportFile,
    state.executionId,
  );
  state.data.testCasePlaywrightResults = remediatedResults;
  saveWorkflowState(statePath, state);
  await syncTestCaseLifecycleToJira(issue.key, testCases, existingTestCases, state, statePath);
  await runTestCaseResultSyncStage(
    issue.key,
    state,
    statePath,
    `${testStatus}; remediation verification completed`,
  );

  if (testStatus === 'PASSED') {
    await runWorkflowStage(state, statePath, 'JIRA_DONE_TRANSITION', async () => {
      if (!allTestCasesPassed(state)) {
        const lifecycle = getTestCaseLifecycle(state);
        const unresolved = Object.values(lifecycle?.cases || {})
          .filter((record) => record.automationStatus !== 'PASSED')
          .map((record) => `${record.testCaseId}:${record.automationStatus}`);
        throw new Error(
          `[Jira] Done blocked; not every Test Case passed: ${unresolved.join(', ') || 'lifecycle data missing'}.`,
        );
      }
      const reviewIssueKey = state.data.qaReviewIssueKey;
      const remediationIssues = await searchAllRemediationIssues(issue.key, state.executionId);
      const overrideProvided = process.argv.includes('--override-unresolved-remediations');
      const completionGate = await transitionParentToDone(
        issue.key,
        remediationIssues,
        overrideProvided,
        state.executionId,
        {
          hasAuditComment: (marker) => hasCommentWithMarker(issue.key, marker),
          addAuditComment: (body) => addCommentToIssue(issue.key, body),
          recordOverride: async (audit) => {
            state.data.parentDoneOverride = audit;
            saveWorkflowState(statePath, state);
          },
          transitionToDone: () => transitionIssue(issue.key, 'Done'),
        },
      );
      if (completionGate.overridden) {
        console.warn(
          `[Jira] Audited Done override for ${issue.key}; unresolved Remediation issues: ` +
          completionGate.unresolved.map(({ key }) => key).join(', '),
        );
      }
    });
  } else {
    markWorkflowStage(
      state,
      statePath,
      'JIRA_DONE_TRANSITION',
      'failed',
      `Tests did not pass; ${issue.key} remains In Progress.`,
    );
    console.error(`[Jira] Tests did not pass; ${issue.key} will remain In Progress.`);
    process.exitCode = 1;
  }

  await runWorkflowStage(state, statePath, 'WORKFLOW_STATE_VALIDATION', async () => {
    const reviewIssueKey = state.data.qaReviewIssueKey;
    const remediationIssues = await searchAllRemediationIssues(issue.key, state.executionId);
    const parentStatus = await jiraRequest(
      `/issue/${encodeURIComponent(issue.key)}?fields=status`,
      { operationType: 'read' },
    );
    const evidence: WorkflowStateValidationEvidence = {
      parentJiraStatus: parentStatus.fields.status?.name,
      remediationJiraStatuses: Object.fromEntries(remediationIssues.map((item) => [item.key, item.status])),
    };
    const reconciliation = reconcileWorkflowState(state, evidence);
    const validation = validateWorkflowStateAccuracy(state, evidence);
    state.data.workflowStateValidation = {
      ...validation,
      reconciliation,
      updatedAt: new Date().toISOString(),
    };
    writeWorkflowStateAccuracyReport(issue.key, state, validation, reconciliation);
    saveWorkflowState(statePath, state);
    if (!validation.valid) {
      throw new Error(
        `[Workflow State Validation] ${validation.findings.length} inconsistency(ies): ` +
        validation.findings.map((item) => `${item.code}: ${item.message}`).join('; '),
      );
    }
  }, { force: true });

  if (
    playwrightStage.skipped ||
    caseStage.skipped ||
    screenshotStage.skipped ||
    commentStage.skipped
  ) {
    console.log('[STATE] Reused previously completed workflow results where safe.');
  }
  console.log(`=== Finished ${issue.key} (${testStatus}) ===\n`);
}

async function runPipeline() {
  const mode = process.argv.includes('--execute') ? 'execute' : 'prepare';
  const requestedIssueKey = getIssueKeyArgument();
  if (mode === 'prepare' && requestedIssueKey) {
    throw new Error('[Ownership] Preparation selects the next To Do Story from Jira; --issue-key is not accepted at workflow start.');
  }
  if (mode === 'execute' && requestedIssueKey) {
    const active = resumeActiveWorkflow();
    if (requestedIssueKey.toUpperCase() !== active.pointer.story.key.toUpperCase()) {
      throw new Error(
        `[Ownership] --issue-key ${requestedIssueKey} does not match active execution ${active.pointer.executionId} Story ${active.pointer.story.key}.`,
      );
    }
  }

  if (mode === 'prepare') {
    const existing = readActiveWorkflow();
    const selectedTicket = existing
      ? await getTicketByKey(existing.story.key)
      : await getTicketByStatus('To Do');
    if (!selectedTicket) {
      console.log('[Jira] No "To Do" tickets found.');
      return;
    }
    if (existing && selectedTicket.id !== existing.story.id) {
      throw new Error(
        `[Ownership] Jira Story ID ${selectedTicket.id} does not match active execution ${existing.executionId} Story ID ${existing.story.id}.`,
      );
    }
    await prepareForCopilot(selectedTicket);
  } else {
    const owned = resumeActiveWorkflow();
    const selectedTicket = await getTicketByKey(owned.pointer.story.key);
    if (selectedTicket.id !== owned.pointer.story.id) {
      throw new Error(
        `[Ownership] Jira Story ID ${selectedTicket.id} does not match active execution ${owned.pointer.executionId} Story ID ${owned.pointer.story.id}.`,
      );
    }
    const jiraStatus = selectedTicket.fields.status.name.toLowerCase();
    if (jiraStatus !== 'in progress') {
      const statePath = owned.statePath;
      const mayResumeAfterDone =
        jiraStatus === 'done' &&
        fs.existsSync(statePath) &&
        !process.argv.includes('--regenerate-qwen') &&
        !process.argv.includes('--rerun-playwright');
      if (mayResumeAfterDone) {
        const state = owned.state;
        const playwrightResult = state.data.playwrightResult as { testStatus?: unknown } | undefined;
        if (
          state.stages.JIRA_TEST_CASE_SYNC.status === 'completed' &&
          state.stages.JIRA_SCREENSHOT_SYNC.status === 'completed' &&
          state.stages.JIRA_COMMENT_SYNC.status === 'completed' &&
          playwrightResult?.testStatus === 'PASSED'
        ) {
          console.log(`[STATE] ${selectedTicket.key} is Done; resuming saved final-stage verification.`);
        } else {
          throw new Error(
            `[Jira] Refusing to resume ${selectedTicket.key} in Done: saved workflow state is not at safe finalization.`
          );
        }
      } else {
        throw new Error(
          `[Jira] Refusing to execute ${selectedTicket.key}: expected status "In Progress", found "${selectedTicket.fields.status.name}".`
        );
      }
    }
    await executeFromCopilotCases(selectedTicket);
    const completed = resumeActiveWorkflow();
    if (completed.state.stages.WORKFLOW_STATE_VALIDATION.status === 'completed') {
      completeActiveWorkflow(completed.state.executionId);
    }
  }
}

function toActiveStory(issue: JiraIssue): ActiveJiraStory {
  return {
    id: issue.id,
    key: issue.key,
    summary: issue.fields.summary,
    status: issue.fields.status?.name || 'Unknown',
  };
}

async function main() {
  const releaseOwnership = acquireWorkflowOwnershipLock();
  try {
    await runPipeline();
  } finally {
    releaseOwnership();
  }
}

main();
