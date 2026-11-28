import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { execSync } from 'child_process';
import * as dotenv from 'dotenv';
import {
  buildTestCaseMetadata,
  ExistingTestCaseIssue,
  parentMetadataLabel,
  parseTestCases,
  synchronizeTestCases,
  TestCaseDefinition,
} from './jira-test-case-dedup';
import {
  collectReviewSnapshot,
  JiraArtifactLink,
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
  workflowStatePath,
} from './workflow-state';

dotenv.config();

const JIRA_BASE_URL = (process.env.JIRA_BASE_URL || '').replace(/\/+$/, '');
const JIRA_EMAIL = process.env.JIRA_EMAIL || '';
const JIRA_API_TOKEN = process.env.JIRA_API_TOKEN || '';
const JIRA_PROJECT_KEY = process.env.JIRA_PROJECT_KEY || 'KAN';
const JIRA_TESTCASE_ISSUE_TYPE = process.env.JIRA_TESTCASE_ISSUE_TYPE || 'Test Case';
const JIRA_QA_REVIEW_ISSUE_TYPE = process.env.JIRA_QA_REVIEW_ISSUE_TYPE || 'Task';
const JIRA_REMEDIATION_ISSUE_TYPE = process.env.JIRA_REMEDIATION_ISSUE_TYPE || 'Task';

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

async function jiraRequest(endpoint: string, options: RequestInit = {}) {
  const url = `${JIRA_BASE_URL}/rest/api/3${endpoint}`;
  const res = await fetch(url, {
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
    throw new Error(`Jira API error (${res.status}) on ${endpoint}: ${errText}`);
  }

  if (res.status === 204) return null;

  const rawBody = await res.text();
  if (!rawBody.trim()) return null;
  return JSON.parse(rawBody);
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
  const jql = `project = "${JIRA_PROJECT_KEY}" AND status = "${statusName}" AND issuetype != "${JIRA_TESTCASE_ISSUE_TYPE}" ORDER BY created ASC`;
  const data = await jiraRequest('/search/jql', {
    method: 'POST',
    body: JSON.stringify({
      jql,
      maxResults: 1,
      fields: ['summary', 'description', 'status', 'issuelinks'],
    }),
  });
  return data.issues?.[0] || null;
}

async function getTicketByKey(issueKey: string): Promise<JiraIssue> {
  const ticket = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=summary,description,status,project,issuetype,issuelinks`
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

function getLinkedTestCaseLinks(issue: JiraIssue): Array<{ key: string; summary: string }> {
  const linkedIssues = (issue.fields.issuelinks || []).flatMap((link) =>
    [link.inwardIssue, link.outwardIssue].filter(
      (linkedIssue): linkedIssue is NonNullable<typeof linkedIssue> => Boolean(linkedIssue)
    )
  );
  return linkedIssues
    .filter(
      (linkedIssue) =>
        linkedIssue.fields?.issuetype?.name?.toLowerCase() === JIRA_TESTCASE_ISSUE_TYPE.toLowerCase()
    )
    .map((linkedIssue) => ({
      key: linkedIssue.key,
      summary: linkedIssue.fields?.summary || '',
    }));
}

function testCaseIdFromSummary(summary: string): string | undefined {
  return summary.match(/^\s*(TC-\d+)\s*:/i)?.[1].toUpperCase();
}

function testCaseTitleFromSummary(summary: string): string {
  return summary.replace(/^\s*TC-\d+\s*:\s*/i, '').trim();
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

async function searchTestCasesByParentMetadata(parentKey: string): Promise<ExistingTestCaseIssue[]> {
  const label = parentMetadataLabel(parentKey);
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
): Promise<ExistingTestCaseIssue[]> {
  const parentKey = parentIssue.key;
  const targetIds = new Set(testCases.map((testCase) => testCase.id));
  const targetTitles = new Set(testCases.map((testCase) => testCase.title.trim().toLowerCase()));
  const linkedCandidates = getLinkedTestCaseLinks(parentIssue).filter(({ summary }) => {
    const id = testCaseIdFromSummary(summary);
    return id ? targetIds.has(id) : targetTitles.has(testCaseTitleFromSummary(summary).toLowerCase());
  });
  const uniqueLinkedCandidates = Array.from(
    new Map(linkedCandidates.map((candidate) => [candidate.key, candidate])).values(),
  );

  const [linked, metadataMatches] = await Promise.all([
    mapWithConcurrency(uniqueLinkedCandidates, 5, async ({ key }) => {
      const issue = await jiraRequest(
        `/issue/${encodeURIComponent(key)}?fields=summary,description,labels,issuetype,project,created`
      );
      return asExistingTestCase(issue, parentKey);
    }),
    searchTestCasesByParentMetadata(parentKey),
  ]);
  const results = new Map<string, ExistingTestCaseIssue>();
  for (const existing of [...metadataMatches, ...linked]) {
    if (existing) results.set(existing.key, existing);
  }
  console.log(
    `[DEDUP] Searched ${uniqueLinkedCandidates.length} linked and ${metadataMatches.length} metadata-associated Test Case issues for ${parentKey}.`
  );
  return [...results.values()];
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
    throw new Error('[Jira] Expected a Jira key after --issue-key (for example: --issue-key KAN-1).');
  }
  return issueKey.toUpperCase();
}

async function transitionIssue(issueKey: string, targetStatusName: string): Promise<boolean> {
  const currentIssue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=status`
  );
  if (currentIssue.fields.status?.name?.toLowerCase() === targetStatusName.toLowerCase()) {
    console.log(`[Jira] ${issueKey} is already ${targetStatusName}.`);
    return true;
  }

  const { transitions } = await jiraRequest(`/issue/${issueKey}/transitions`);
  const match = transitions.find(
    (transition: any) =>
      transition.name?.toLowerCase() === targetStatusName.toLowerCase() ||
      transition.to?.name?.toLowerCase() === targetStatusName.toLowerCase()
  );
  if (!match) {
    console.warn(`[Jira] Transition "${targetStatusName}" not found for ${issueKey}`);
    return false;
  }
  await jiraRequest(`/issue/${issueKey}/transitions`, {
    method: 'POST',
    body: JSON.stringify({ transition: { id: match.id } }),
  });
  const updatedIssue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=status`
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

async function createTestCaseTicket(
  parentKey: string,
  testCase: TestCaseDefinition,
): Promise<ExistingTestCaseIssue> {
  const metadata = buildTestCaseMetadata(parentKey, testCase);
  const summary = `${testCase.id}: ${testCase.title}`.slice(0, 250);
  const created = await jiraRequest('/issue', {
    method: 'POST',
    body: JSON.stringify({
      fields: {
        project: { key: JIRA_PROJECT_KEY },
        issuetype: { name: JIRA_TESTCASE_ISSUE_TYPE },
        summary,
        description: toADF(metadata.description),
        labels: metadata.labels,
      },
    }),
  });

  await jiraRequest('/issueLink', {
    method: 'POST',
    body: JSON.stringify({
      type: { name: 'Relates' },
      inwardIssue: { key: created.key },
      outwardIssue: { key: parentKey },
    }),
  });

  return {
    key: created.key,
    summary,
    description: metadata.description,
    labels: metadata.labels,
    parentKeys: [parentKey],
    createdAt: new Date().toISOString(),
  };
}

async function addCommentToIssue(issueKey: string, commentText: string) {
  await jiraRequest(`/issue/${issueKey}/comment`, {
    method: 'POST',
    body: JSON.stringify({ body: toADF(commentText) }),
  });
}

async function hasCommentWithMarker(issueKey: string, marker: string): Promise<boolean> {
  let startAt = 0;
  while (true) {
    const data = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}/comment?startAt=${startAt}&maxResults=100`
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
  const form = new FormData();
  const fileBuffer = fs.readFileSync(filePath);
  const contentType = path.extname(filename).toLowerCase() === '.png'
    ? 'image/png'
    : path.extname(filename).toLowerCase() === '.md'
      ? 'text/markdown'
      : 'application/octet-stream';
  const blob = new Blob([fileBuffer], { type: contentType });
  form.append('file', blob, filename);

  const res = await fetch(`${JIRA_BASE_URL}/rest/api/3/issue/${issueKey}/attachments`, {
    method: 'POST',
    headers: {
      Authorization: AUTH_HEADER,
      'X-Atlassian-Token': 'no-check',
    },
    body: form,
  });

  if (!res.ok) {
    throw new Error(`[Jira] Failed to attach ${filePath}: ${await res.text()}`);
  }

  const uploaded = await res.json();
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
}

async function attachScreenshot(issueKey: string, filePath: string) {
  await uploadJiraAttachment(issueKey, filePath);
}

interface JiraAttachment {
  filename: string;
  size: number;
  content?: string;
}

async function getIssueAttachments(issueKey: string): Promise<JiraAttachment[]> {
  const issue = await jiraRequest(
    `/issue/${encodeURIComponent(issueKey)}?fields=attachment`
  );
  return (issue.fields.attachment || []).map((attachment: JiraAttachment) => ({
    filename: attachment.filename,
    size: attachment.size,
    content: attachment.content,
  }));
}

async function searchRemediationIssues(
  parentKey: string,
  includeResolved: boolean,
  linkedIssueKeys: string[] = [],
): Promise<RemediationIssue[]> {
  const associations = [
    `labels = "${jiraText(parentMetadataLabel(parentKey))}"`,
    ...linkedIssueKeys.map((key) => `issue in linkedIssues("${jiraText(key)}")`),
  ];
  const clauses = [
    `project = "${jiraText(JIRA_PROJECT_KEY)}"`,
    `issuetype = "${jiraText(JIRA_REMEDIATION_ISSUE_TYPE)}"`,
    'labels = "qa-remediation"',
    `(${associations.join(' OR ')})`,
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

async function searchOpenRemediationIssues(parentKey: string): Promise<RemediationIssue[]> {
  return searchRemediationIssues(parentKey, false);
}

async function searchAllRemediationIssues(
  parentKey: string,
  linkedIssueKeys: string[],
): Promise<RemediationIssue[]> {
  return searchRemediationIssues(parentKey, true, linkedIssueKeys);
}

const jiraRemediationClient: RemediationExecutionClient = {
  listIssues: searchOpenRemediationIssues,

  async updateDescription(issueKey, description) {
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
      body: JSON.stringify({ fields: { description: toADF(description) } }),
    });
  },

  async addLabel(issueKey, label) {
    const current = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=labels`,
    );
    const labels: string[] = current.fields.labels || [];
    if (labels.includes(label)) return;
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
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
    const created = await jiraRequest('/issue', {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          project: { key: JIRA_PROJECT_KEY },
          issuetype: { name: payload.issueType },
          summary: payload.summary,
          description: toADFWithLinks(payload.description, payload.links),
          labels: payload.labels,
        },
      }),
    });
    return created.key as string;
  },

  async updateIssue(issueKey: string, payload: JiraReviewIssuePayload) {
    const current = await jiraRequest(
      `/issue/${encodeURIComponent(issueKey)}?fields=labels`
    );
    const labels = [...new Set([...(current.fields.labels || []), ...payload.labels])];
    await jiraRequest(`/issue/${encodeURIComponent(issueKey)}`, {
      method: 'PUT',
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
      `/issue/${encodeURIComponent(issueKey)}?fields=issuelinks`
    );
    return (source.fields.issuelinks || []).map((link: JiraIssueLink) => ({
      type: link.type?.name || '',
      inwardKey: link.inwardIssue?.key,
      outwardKey: link.outwardIssue?.key,
    }));
  },

  async createRelatesLink(sourceKey: string, targetKey: string) {
    await jiraRequest('/issueLink', {
      method: 'POST',
      body: JSON.stringify({
        type: { name: 'Relates' },
        inwardIssue: { key: sourceKey },
        outwardIssue: { key: targetKey },
      }),
    });
    console.log(`[Jira] Linked ${sourceKey} relates to ${targetKey}.`);
  },

  async attachArtifact(issueKey, artifact, attachmentName) {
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

/**
 * PHASE 1: Discovery & Brief generation for Copilot (Senior QA Architect)
 */
async function prepareForCopilot(issue: JiraIssue) {
  const statePath = workflowStatePath(issue.key);
  const state = loadWorkflowState(statePath, issue.key);
  if (process.argv.includes('--regenerate-discovery')) {
    invalidateWorkflowFrom(state, statePath, 'PREPARATION');
  }
  logWorkflowResume(state);
  await runWorkflowStage(state, statePath, 'PREPARATION', () => performPreparation(issue));
}

async function performPreparation(issue: JiraIssue) {
  const rawDescription = extractTextFromADF(issue.fields.description);
  const urlMatch = rawDescription.match(/https?:\/\/[^\s)]+/);
  const targetUrl = urlMatch ? urlMatch[0] : '';
  const moduleName = issue.key.toLowerCase();

  console.log(`\n=== [PHASE 1: DISCOVERY] ${issue.key}: ${issue.fields.summary} ===`);
  const transitioned = await transitionIssue(issue.key, 'In Progress');
  if (!transitioned) {
    throw new Error(`[Jira] ${issue.key} could not be transitioned to In Progress.`);
  }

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
  fs.writeFileSync(
    reqFile,
    `# ${issue.key}: ${issue.fields.summary}\n\nTarget URL: ${targetUrl}\n\n## Requirements\n${rawDescription}\n`,
    'utf-8'
  );

  const siteMapArtifact = path.join(artifactDir, 'site-map.json');
  const selectorsArtifact = path.join(artifactDir, 'selectors.json');

  if (targetUrl && fs.existsSync(path.join('agent', 'site-analyzer.ts'))) {
    console.log('[Discovery] Running site-analyzer...');
    const r = runCmd(`npx.cmd ts-node agent/site-analyzer.ts "${targetUrl}"`);
    console.log(r.output.trim());
    if (!r.ok) throw new Error('[Discovery] site-analyzer failed; preparation was not marked complete.');
    if (fs.existsSync('agent/output/site-map.json')) {
      fs.copyFileSync('agent/output/site-map.json', siteMapArtifact);
    }
  }

  if (targetUrl && fs.existsSync(path.join('agent', 'selector-analyzer.ts'))) {
    console.log('[Discovery] Running selector-analyzer...');
    const r = runCmd(`npx.cmd ts-node agent/selector-analyzer.ts "${targetUrl}"`);
    console.log(r.output.trim());
    if (!r.ok) throw new Error('[Discovery] selector-analyzer failed; preparation was not marked complete.');
    if (fs.existsSync('agent/output/selectors.json')) {
      fs.copyFileSync('agent/output/selectors.json', selectorsArtifact);
    }
  }

  const briefFile = path.join(artifactDir, 'COPILOT-QA-BRIEF.md');
  fs.writeFileSync(
    briefFile,
    [
      `# Senior QA Architect Brief for ${issue.key}`,
      '',
      '## Role & Rules',
      '- Follow `prompts/qa-architect.prompt.md`, `prompts/qa-reviewer.prompt.md`, and `prompts/environment-rules.prompt.md`.',
      '- Do NOT write Playwright `.spec.ts` code — Qwen will implement the tests after your test cases are ready.',
      '- Do NOT fetch external URLs or browse the web — rely strictly on local discovery files (`site-map.json`, `selectors.json`, `jira-requirements.md`).',
      '',
      '## Inputs',
      `- Jira Requirements: \`${reqFile}\``,
      `- Target URL: ${targetUrl || 'Not specified'}`,
      `- Site Map JSON: \`${siteMapArtifact}\``,
      `- Selectors JSON: \`${selectorsArtifact}\``,
      '',
      '## Required Deliverables (Written by Copilot)',
      `1. \`${path.join(testPlansDir, 'test-strategy.md')}\``,
      `2. \`${path.join(testPlansDir, 'test-plan.md')}\``,
      `3. \`${path.join(testCasesDir, 'test-cases.md')}\` (Use \`## TC-001: <Title>\` headings so Jira sync parses each test case automatically)`,
      `4. \`${path.join(testCasesDir, 'coverage-matrix.md')}\``,
      `5. \`${path.join(reviewsDir, 'test-case-validation.md')}\``,
      '',
      '## Next Step After Completion',
      `Run \`npm.cmd run jira:execute -- --issue-key ${issue.key}\` to dispatch Playwright test implementation to Qwen, execute tests, create Jira Test Case tickets, and attach screenshots.`,
    ].join('\n'),
    'utf-8'
  );

  console.log(`\n✅ Discovery complete for ${issue.key}.`);
  console.log(`👉 Ask Copilot (Agent Mode): "Read ${briefFile} and generate all Senior QA deliverables including test-cases.md."`);
  console.log(`👉 Then run: npm.cmd run jira:execute -- --issue-key ${issue.key}\n`);
}

/**
 * PHASE 2: Qwen Playwright Implementation -> Execution -> Jira Test Cases & Report
 */
async function executeFromCopilotCases(issue: JiraIssue) {
  const statePath = workflowStatePath(issue.key);
  const state = loadWorkflowState(statePath, issue.key);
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
  const urlMatch = rawDescription.match(/https?:\/\/[^\s)]+/);
  const targetUrl = urlMatch ? urlMatch[0] : '';
  const moduleName = issue.key.toLowerCase();

  const artifactDir = path.join('artifacts', moduleName);
  const testCasesFile = path.join(artifactDir, 'test-cases', 'test-cases.md');

  if (!fs.existsSync(testCasesFile)) {
    console.error(`❌ Missing ${testCasesFile}.`);
    console.error(`Copilot (Senior QA) must generate test-cases.md first using artifacts/${moduleName}/COPILOT-QA-BRIEF.md.`);
    process.exit(1);
  }
  const sourceFile = `artifacts/${moduleName}/test-cases/test-cases.md`;
  const testCasesContent = fs.readFileSync(testCasesFile, 'utf-8');
  const testCasesHash = sha256(testCasesContent);
  if (
    typeof state.data.testCasesHash === 'string' &&
    state.data.testCasesHash !== testCasesHash
  ) {
    console.log('[STATE] Test Cases changed; invalidating TEST_CASES and downstream stages.');
    invalidateWorkflowFrom(state, statePath, 'TEST_CASES');
  }
  const testCaseStage = await runWorkflowStage(state, statePath, 'TEST_CASES', async () => {
    const parsedTestCases = parseTestCases(testCasesContent, issue.key, sourceFile);
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
    return parsedTestCases;
  });
  const testCases = testCaseStage.skipped
    ? parseTestCases(testCasesContent, issue.key, sourceFile)
    : testCaseStage.value;
  if (!testCases) {
    throw new Error('[STATE] Test Case stage completed without parsed cases.');
  }
  if (state.data.testCasesHash !== testCasesHash) {
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
  }
  const existingTestCases = await searchExistingTestCases(issue, testCases);
  if (skipTestCaseCreation && existingTestCases.length === 0) {
    throw new Error(
      `[Jira] Cannot skip Test Case creation for ${issue.key}: no associated Test Case issues were found.`
    );
  }

  console.log(`\n=== [PHASE 2: QWEN IMPLEMENTATION, VALIDATION & RUN] ${issue.key}: ${issue.fields.summary} ===`);

  const specDir = path.join('tests', 'generated', moduleName);
  const specFile = path.join(specDir, `${moduleName}.spec.ts`);
  const taskFile = path.join(artifactDir, 'tasks', 'QA-001.md');
  const summaryFile = path.join(artifactDir, 'reviews', 'qwen-summary.md');

  const compactSelectorsFile = path.join(artifactDir, 'qwen-selectors-compact.json');
  const rawSelectorsPath = path.join(artifactDir, 'selectors.json');
  const validationRetryTaskFile = path.join(artifactDir, 'tasks', 'QA-001-validation-retry.md');
  const skipQwen = process.argv.includes('--skip-qwen');
  if (state.stages.QWEN_GENERATION.status === 'completed' && !fs.existsSync(specFile)) {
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

  function qwenWroteExpectedSpec(output: string): boolean {
    const expectedPath = path.relative(process.cwd(), specFile).split(path.sep).join('/');
    return output.split(/\r?\n/).some((line) => {
      const written = line.match(/Written:\s*(.+)$/)?.[1].trim().replace(/\\/g, '/');
      return written === expectedPath;
    });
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
        'The previous generated spec failed validation. Correct every listed issue and output the complete expected file.',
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
      validate: () => validateGeneratedCode(specFile, process.cwd()),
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

  const qwenResult = await runWorkflowStage(state, statePath, 'QWEN_GENERATION', async () => {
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
        `- Implement every TC-XXX defined in \`${testCasesFile}\` inside \`${specFile}\`.`,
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

    if (skipQwen) {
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

    if (!fs.existsSync(specFile)) {
      throw new Error(`[Pipeline] Qwen did not create the expected spec ${specFile}.`);
    }
    state.data.specHash = sha256File(specFile);
    state.data.testCasesHash = testCasesHash;
    saveWorkflowState(statePath, state);
  });

  if (qwenResult.skipped) {
    console.log(`[STATE] Reusing completed Qwen output: ${specFile}`);
  }
  if (fs.existsSync(specFile)) {
    const currentSpecHash = sha256File(specFile);
    if (typeof state.data.specHash === 'string' && state.data.specHash !== currentSpecHash) {
      console.log('[STATE] Generated spec changed; invalidating GENERATED_CODE_VALIDATION and downstream stages.');
      invalidateWorkflowFrom(state, statePath, 'GENERATED_CODE_VALIDATION');
      state.data.testCasesHash = testCasesHash;
    }
    state.data.specHash = currentSpecHash;
    saveWorkflowState(statePath, state);
  }

  await runWorkflowStage(state, statePath, 'GENERATED_CODE_VALIDATION', async () => {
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

  const currentBehaviorSpecHash = sha256File(specFile);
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
    const result = await validateGeneratedBehavior(
      specFile,
      artifactDir,
      targetUrl,
      process.cwd(),
    );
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

  interface PlaywrightResult {
    testStatus: string;
    testSummaryOutput: string;
    screenshots: string[];
  }

  const playwrightStage = await runWorkflowStage(state, statePath, 'PLAYWRIGHT_EXECUTION', async () => {
    const executionStartedAt = Date.now();
    let testStatus = 'PASSED';
    let testSummaryOutput = '';

    if (fs.existsSync(specFile)) {
      console.log(`[Pipeline] Running Playwright tests in ${specDir}...`);
      const playwrightTestPath = path.relative(process.cwd(), specFile).split(path.sep).join('/');
      const result = runCmd(`npx.cmd playwright test "${playwrightTestPath}"`);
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
    const result: PlaywrightResult = { testStatus, testSummaryOutput, screenshots };
    state.data.playwrightResult = result;
    saveWorkflowState(statePath, state);
    return result;
  });
  const playwrightData = state.data.playwrightResult as PlaywrightResult | undefined;
  if (!playwrightData) {
    throw new Error('[STATE] Playwright stage has no saved result; refusing to continue Jira synchronization.');
  }
  const { testStatus, testSummaryOutput, screenshots } = playwrightData;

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
      );
    } else {
      results = await synchronizeTestCases(
        issue.key,
        testCases,
        existingTestCases,
        (testCase) => createTestCaseTicket(issue.key, testCase),
      );
    }
    state.data.caseSyncResults = results;
    saveWorkflowState(statePath, state);
    return results;
  });
  const caseSyncResults = state.data.caseSyncResults as Awaited<
    ReturnType<typeof synchronizeTestCases>
  > | undefined;
  if (!caseSyncResults) {
    throw new Error('[STATE] Jira Test Case synchronization has no saved result.');
  }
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
    );
    saveWorkflowState(statePath, state);
  });

  await executeRemediations({
    parentKey: issue.key,
    statePath,
    state,
    client: jiraRemediationClient,
    runCommand: async (command) => runCmd(command),
  });

  if (testStatus === 'PASSED') {
    await runWorkflowStage(state, statePath, 'JIRA_DONE_TRANSITION', async () => {
      const reviewIssueKey = state.data.qaReviewIssueKey;
      const linkedIssueKeys = [
        issue.key,
        ...(typeof reviewIssueKey === 'string' ? [reviewIssueKey] : []),
      ];
      const remediationIssues = await searchAllRemediationIssues(issue.key, linkedIssueKeys);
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

async function main() {
  const mode = process.argv.includes('--execute') ? 'execute' : 'prepare';
  const requestedIssueKey = getIssueKeyArgument();
  const ticket = requestedIssueKey
    ? await getTicketByKey(requestedIssueKey)
    : null;

  if (mode === 'prepare') {
    const selectedTicket = ticket || await getTicketByStatus('To Do');
    if (!selectedTicket) {
      console.log('[Jira] No "To Do" tickets found.');
      return;
    }
    await prepareForCopilot(selectedTicket);
  } else {
    const selectedTicket = ticket || await getTicketByStatus('In Progress');
    if (!selectedTicket) {
      console.log('[Jira] No "In Progress" tickets found. Run `npm.cmd run jira:prepare` first.');
      return;
    }
    const jiraStatus = selectedTicket.fields.status.name.toLowerCase();
    if (jiraStatus !== 'in progress') {
      const statePath = workflowStatePath(selectedTicket.key);
      const mayResumeAfterDone =
        jiraStatus === 'done' &&
        fs.existsSync(statePath) &&
        !process.argv.includes('--regenerate-qwen') &&
        !process.argv.includes('--rerun-playwright');
      if (mayResumeAfterDone) {
        const state = loadWorkflowState(statePath, selectedTicket.key);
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
  }
}

main();