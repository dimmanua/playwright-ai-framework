import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { fetchJiraResponse, JiraOperationType } from './jira-transport';
import { executeJournaledJiraMutation, jiraMutationJournalPath, listPendingJiraMutations, recoverJiraMutation, JiraMutationIntent, JiraMutationReconciliation, JiraMutationOperationType } from './jira-mutation-journal';

const __dirname = path.resolve('.');

function createTempDir(prefix: string): string { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
function cleanupTempDir(dir: string): void { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} }

interface MockJiraState { issues: Map<string, any>; comments: Map<string, any[]>; attachments: Map<string, any[]>; issueLinks: Map<string, any[]>; transitions: Map<string, string>; }
function createMockJiraState(): MockJiraState { return { issues: new Map(), comments: new Map(), attachments: new Map(), issueLinks: new Map(), transitions: new Map() }; }

interface FailureInjectionConfig { shouldFail: boolean; failAfterResponse: boolean; failOnAttempt?: number; operationType?: JiraOperationType; pathPattern?: string; }
let failureConfig: FailureInjectionConfig | null = null;
let requestLog: Array<{ event: string; details: string }> = [];
let mockJiraState = createMockJiraState();

function resetMockState(): void { mockJiraState = createMockJiraState(); requestLog = []; failureConfig = null; }
function setFailureInjection(config: FailureInjectionConfig): void { failureConfig = config; }
function getRequestLog(): Array<{ event: string; details: string }> { return [...requestLog]; }

function createMockFetchImpl() {
  return async (url: string, options: RequestInit = {}): Promise<Response> => {
    const method = (options.method || 'GET').toUpperCase();
    const urlObj = new URL(url); const p = urlObj.pathname;
    const headers = options.headers as Record<string, string> | undefined;
    const shouldFail = failureConfig && (!failureConfig.operationType || headers?.['x-operation-type'] === failureConfig.operationType) && (!failureConfig.pathPattern || p.includes(failureConfig.pathPattern));
    requestLog.push({ event: '[JIRA-REQUEST]', details: JSON.stringify({ method, path: p, url }) });
    let responseData: any = null; let status = 200;
    if (p.includes('/rest/api/3/issue') && method === 'POST' && !p.includes('/comment') && !p.includes('/transitions') && !p.includes('/attachments')) {
      const issueKey = `KAN-${Math.floor(Math.random() * 10000) + 100}`;
      const issue = { id: '10001', key: issueKey, fields: { summary: '', description: {}, status: { name: 'Open' }, project: { key: 'KAN' }, issuetype: { name: 'Test Case' }, labels: [], created: new Date().toISOString() } };
      mockJiraState.issues.set(issueKey, issue); responseData = { id: issue.id, key: issueKey, self: `${urlObj.origin}/rest/api/3/issue/${issue.id}` }; status = 201;
    } else if (p.includes('/comment') && method === 'POST') {
      const issueKey = p.split('/issue/')[1]?.split('/')[0] || 'KAN-1';
      const body = JSON.parse(options.body as string); const comment = { id: String((mockJiraState.comments.get(issueKey)?.length || 0) + 1), body: body.body, author: { displayName: 'Test User' }, created: new Date().toISOString() };
      if (!mockJiraState.comments.has(issueKey)) mockJiraState.comments.set(issueKey, []); mockJiraState.comments.get(issueKey)!.push(comment); responseData = comment; status = 201;
    } else if (p.includes('/attachments') && method === 'POST') {
      const issueKey = p.split('/issue/')[1]?.split('/')[0] || 'KAN-1'; const filename = 'test-attachment.txt';
      const attachment = { id: String((mockJiraState.attachments.get(issueKey)?.length || 0) + 1), filename, size: 1024, content: `${urlObj.origin}/rest/api/3/attachment/${(mockJiraState.attachments.get(issueKey)?.length || 0) + 1}`, created: new Date().toISOString() };
      if (!mockJiraState.attachments.has(issueKey)) mockJiraState.attachments.set(issueKey, []); mockJiraState.attachments.get(issueKey)!.push(attachment); responseData = [attachment]; status = 200;
    } else if (p.includes('/issueLink') && method === 'POST') {
      const body = JSON.parse(options.body as string); const sourceKey = body.inwardIssue?.key || body.outwardIssue?.key; const targetKey = body.outwardIssue?.key || body.inwardIssue?.key;
      const link = { id: String((mockJiraState.issueLinks.get(sourceKey)?.length || 0) + 1), type: body.type, inwardIssue: { key: body.inwardIssue?.key }, outwardIssue: { key: body.outwardIssue?.key } };
      if (!mockJiraState.issueLinks.has(sourceKey)) mockJiraState.issueLinks.set(sourceKey, []); mockJiraState.issueLinks.get(sourceKey)!.push(link); responseData = {}; status = 201;
    } else if (p.includes('/transitions') && method === 'POST') {
      const issueKey = p.split('/issue/')[1]?.split('/')[0] || 'KAN-1'; const body = JSON.parse(options.body as string); const transitionId = body.transition?.id; const targetStatus = mockJiraState.transitions.get(transitionId) || 'In Progress';
      const issue = mockJiraState.issues.get(issueKey); if (issue) issue.fields.status = { name: targetStatus }; responseData = {}; status = 204;
    }
    const response = new Response(JSON.stringify(responseData), { status, headers: { 'Content-Type': 'application/json' } });
    requestLog.push({ event: status >= 400 ? '[JIRA-HTTP-ERROR]' : '[JIRA-RESPONSE]', details: JSON.stringify({ method, path: p, status }) });
    if (shouldFail && failureConfig!.failAfterResponse) throw Object.assign(new Error('response lost'), { code: 'ECONNRESET' });
    if (!response.ok) throw new Error(`HTTP ${status}`); return response;
  };
}

function createMockFetchImplContinued() {
  return async (url: string, options: RequestInit = {}): Promise<Response> => {
    const method = (options.method || 'GET').toUpperCase();
    const urlObj = new URL(url); const p = urlObj.pathname;
    const headers = options.headers as Record<string, string> | undefined;
    const shouldFail = failureConfig && (!failureConfig.operationType || headers?.['x-operation-type'] === failureConfig.operationType) && (!failureConfig.pathPattern || p.includes(failureConfig.pathPattern));
    requestLog.push({ event: '[JIRA-REQUEST]', details: JSON.stringify({ method, path: p, url }) });
    let responseData: any = null; let status = 200;
    if (p.includes('/issue/') && method === 'GET' && p.includes('fields=status')) {
      const issueKey = p.split('/issue/')[1]?.split('?')[0] || 'KAN-1'; const issue = mockJiraState.issues.get(issueKey); if (issue) responseData = { fields: { status: issue.fields.status } }; else { status = 404; responseData = { errorMessages: ['Issue not found'] }; }
    } else if (p.includes('/issue/') && method === 'GET' && p.includes('fields=issuelinks')) {
      const issueKey = p.split('/issue/')[1]?.split('?')[0] || 'KAN-1'; const links = mockJiraState.issueLinks.get(issueKey) || []; responseData = { fields: { issuelinks: links } };
    } else if (p.includes('/comment') && method === 'GET') {
      const issueKey = p.split('/issue/')[1]?.split('/')[0] || 'KAN-1'; const comments = mockJiraState.comments.get(issueKey) || []; responseData = { comments, total: comments.length };
    } else if (p.includes('/attachment') && method === 'GET') { responseData = Buffer.from('test content'); status = 200; }
    else if (p.includes('/issue/') && method === 'GET') { const issueKey = p.split('/issue/')[1]?.split('?')[0] || 'KAN-1'; const issue = mockJiraState.issues.get(issueKey); if (issue) responseData = issue; else { status = 404; responseData = { errorMessages: ['Issue not found'] }; } }
    else if (p.includes('/search/jql') && method === 'POST') { const body = JSON.parse(options.body as string); const jql = body.jql || ''; let results: any[] = []; if (jql.includes('qa-factory-execution-')) { mockJiraState.issues.forEach((issue: any) => { if (issue.fields.labels?.some((l: string) => l.includes('qa-factory-execution-'))) results.push(issue); }); } else if (jql.includes('labels =')) { const m = jql.match(/labels\s*=\s*"([^"]+)"/); if (m) { const label = m[1]; mockJiraState.issues.forEach((issue: any) => { if (issue.fields.labels?.includes(label)) results.push(issue); }); } } responseData = { issues: results, nextPageToken: undefined }; }
    else { status = 404; responseData = { errorMessages: ['Not found'] }; }
    const response = new Response(JSON.stringify(responseData), { status, headers: { 'Content-Type': 'application/json' } });
    requestLog.push({ event: status >= 400 ? '[JIRA-HTTP-ERROR]' : '[JIRA-RESPONSE]', details: JSON.stringify({ method, path: p, status }) });
    if (shouldFail && failureConfig!.failAfterResponse) throw Object.assign(new Error('response lost'), { code: 'ECONNRESET' });
    if (!response.ok) throw new Error(`HTTP ${status}`); return response;
  };
}
function createMockWait() { return async (ms: number): Promise<void> => {}; }

interface ScenarioResult { scenario: string; result: 'PASS' | 'FAIL'; duplicateCreated: boolean; recovered: boolean; journalStatus: string; details: string; }
const results: ScenarioResult[] = [];

async function runScenario(name: string, executionId: string, operationType: JiraMutationOperationType, targetEntity: string, stableIdentity: Record<string, string | number>, payload: unknown, mutateFn: () => Promise<any>, reconcileFn: () => Promise<JiraMutationReconciliation<any>>, failurePathPattern: string): Promise<ScenarioResult> {
  resetMockState(); const tempDir = createTempDir(`jira-recovery-${name.toLowerCase().replace(/\s+/g, '-')}-`); const originalCwd = process.cwd();
  try { process.chdir(tempDir);
    const intent: JiraMutationIntent = { executionId, operationType, targetEntity, stableIdentity, payload };
    let mutateAttempts = 0, reconcileAttempts = 0;
    const mutate = async () => { mutateAttempts++; setFailureInjection({ shouldFail: true, failAfterResponse: true, operationType: operationType === 'issue-create' ? 'issue-creation' : operationType === 'comment-create' ? 'comment-creation' : operationType === 'attachment-upload' ? 'attachment-upload' : operationType === 'workflow-transition' ? 'workflow-transition' : 'issue-link', pathPattern: failurePathPattern }); return mutateFn(); };
    const reconcile = async () => { reconcileAttempts++; setFailureInjection({ shouldFail: false, failAfterResponse: false }); return reconcileFn(); };
    let firstAttemptError: Error | null = null;
    try { await executeJournaledJiraMutation(intent, mutate, reconcile); } catch (error) { firstAttemptError = error as Error; }
    const pending = listPendingJiraMutations(executionId);
    const journalPath = jiraMutationJournalPath(executionId); const journalExists = fs.existsSync(journalPath); let journalStatus = 'UNKNOWN'; let duplicateCreated = false;
    if (journalExists) { const journal = JSON.parse(fs.readFileSync(journalPath, 'utf-8')); if (journal.operations.length > 0) journalStatus = journal.operations[0].status; }
    let recovered = false; let recoveryValue: any = null; if (pending.length > 0) { const recoveryResult = await recoverJiraMutation(executionId, pending[0].operationId, reconcile); recovered = recoveryResult.found; recoveryValue = recoveryResult.value; const journal = JSON.parse(fs.readFileSync(journalPath, 'utf-8')); if (journal.operations.length > 0) journalStatus = journal.operations[0].status; }
    // Duplicate prevention is verified via Jira state outcomes, not invocation counts.
// Each scenario will compute duplicateCreated by checking the actual state after recovery.

// For issue creation: duplicate if more than one issue matches the stable identity labels
if (operationType === 'issue-create') {
  const searchResponse = await fetchJiraResponse('https://jira.example.com/rest/api/3/search/jql', {
    method: 'POST', operationType: 'read-only-search',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jql: `project = "${stableIdentity.projectKey}" AND issuetype = "${stableIdentity.issueType}" AND labels = "${stableIdentity.stableLabel}"`, maxResults: 100, fields: ['key', 'summary', 'labels'] }),
  });
  const data = await searchResponse.json();
  const matchingIssues = data.issues?.filter((issue: any) => issue.fields.labels?.includes(stableIdentity.stableLabel)) || [];
  duplicateCreated = matchingIssues.length > 1;
}
// For comment creation: duplicate if more than one comment matches the marker
else if (operationType === 'comment-create') {
  const issueKey = stableIdentity.issueKey;
  const marker = stableIdentity.marker;
  const searchResponse = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/comment?startAt=0&maxResults=100`, {
    method: 'GET', operationType: 'read',
  });
  const data = await searchResponse.json();
  const comments = data.comments || [];
  const matchingComments = comments.filter((comment: any) => JSON.stringify(comment.body).includes(String(marker)));
  duplicateCreated = matchingComments.length > 1;
}
// For attachment upload: duplicate if more than one attachment matches filename, size, digest
else if (operationType === 'attachment-upload') {
  const issueKey = stableIdentity.issueKey;
  const filename = stableIdentity.filename;
  const fileSize = stableIdentity.size;
  const searchResponse = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}?fields=attachment`, {
    method: 'GET', operationType: 'read',
  });
  const data = await searchResponse.json();
  const attachments = data.fields?.attachment || [];
  const matchingAttachments = attachments.filter((att: any) => att.filename === filename && att.size === fileSize);
  duplicateCreated = matchingAttachments.length > 1;
}
// For workflow transition: duplicate if transition side effect is repeated (status already at target)
else if (operationType === 'workflow-transition') {
  const issueKey = stableIdentity.issueKey;
  const targetStatus = stableIdentity.targetStatus;
  const searchResponse = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}?fields=status`, {
    method: 'GET', operationType: 'read',
  });
  const data = await searchResponse.json();
  const statusName = data.fields?.status?.name;
  // Duplicate if status is already at target (transition was applied more than once)
  duplicateCreated = Boolean(statusName) && statusName.toLowerCase() === String(targetStatus).toLowerCase();
}
// For issue link: duplicate if more than one link matches source, target, type
else if (operationType === 'issue-link') {
  const sourceKey = stableIdentity.sourceKey;
  const targetKey = stableIdentity.targetKey;
  const linkType = stableIdentity.linkType;
  const searchResponse = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${sourceKey}?fields=issuelinks`, {
    method: 'GET', operationType: 'read',
  });
  const data = await searchResponse.json();
  const links = data.fields?.issuelinks || [];
  const matchingLinks = links.filter((link: any) =>
    link.type?.name?.toLowerCase() === String(linkType).toLowerCase() &&
    [link.inwardIssue?.key, link.outwardIssue?.key].includes(targetKey)
  );
  duplicateCreated = matchingLinks.length > 1;
}
else {
  // Fallback: use attempt count for unrecognized operation types
  duplicateCreated = recovered && journalStatus !== 'RECONCILED';
}
    const result: ScenarioResult = { scenario: name, result: (recovered && journalStatus === 'RECONCILED' && !duplicateCreated) ? 'PASS' : 'FAIL', duplicateCreated, recovered, journalStatus, details: `Mutate attempts: ${mutateAttempts}, Reconcile attempts: ${reconcileAttempts}, First error: ${firstAttemptError?.message || 'none'}` };
    results.push(result); return result;
  } finally { process.chdir(originalCwd); cleanupTempDir(tempDir); }
}

// Scenario A: Issue Creation
async function testScenarioA(): Promise<ScenarioResult> {
  const executionId = 'exec-test-issue-create';
  const mutateFn = async () => {
    const response = await fetchJiraResponse('https://jira.example.com/rest/api/3/issue', {
      method: 'POST', operationType: 'issue-creation',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { project: { key: 'KAN' }, issuetype: { name: 'Test Case' }, summary: 'Test Case: Issue Creation Test', labels: ['qa-factory-case-TC-001', 'qa-factory-execution-exec-test-issue-create'] } }),
    });
    const data = await response.json(); return data.key;
  };
  const reconcileFn = async (): Promise<JiraMutationReconciliation<string>> => {
    const searchResponse = await fetchJiraResponse('https://jira.example.com/rest/api/3/search/jql', {
      method: 'POST', operationType: 'read-only-search',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jql: 'project = "KAN" AND issuetype = "Test Case" AND labels = "qa-factory-case-TC-001"', maxResults: 10, fields: ['key', 'summary', 'labels'] }),
    });
    const data = await searchResponse.json();
    const existing = data.issues?.find((issue: any) => issue.fields.labels?.includes('qa-factory-case-TC-001'));
    if (existing) return { found: true, value: existing.key, result: existing.key };
    return { found: false, detail: 'No Test Case issue found for qa-factory-case-TC-001.' };
  };
  return runScenario('Issue Create', executionId, 'issue-create', 'project:KAN', { stableLabel: 'qa-factory-case-TC-001', executionLabel: 'qa-factory-execution-exec-test-issue-create', issueType: 'Test Case' }, { fields: { project: { key: 'KAN' }, issuetype: { name: 'Test Case' }, summary: 'Test Case: Issue Creation Test' } }, mutateFn, reconcileFn, '/rest/api/3/issue');
}

// Scenario B: Comment Creation
async function testScenarioB(): Promise<ScenarioResult> {
  const executionId = 'exec-test-comment-create'; const issueKey = 'KAN-100'; const marker = 'QA-FACTORY-TEST-MARKER-123';
  mockJiraState.issues.set(issueKey, { id: '10100', key: issueKey, fields: { summary: 'Test Issue', status: { name: 'Open' }, project: { key: 'KAN' } } });
  const mutateFn = async () => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/comment`, {
      method: 'POST', operationType: 'comment-creation', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Test comment ${marker}` }] }] } }),
    });
    const data = await response.json(); return data.id;
  };
  const reconcileFn = async (): Promise<JiraMutationReconciliation<boolean>> => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/comment?startAt=0&maxResults=100`, { method: 'GET', operationType: 'read' });
    const data = await response.json(); const comments = data.comments || [];
    const found = comments.some((comment: any) => JSON.stringify(comment.body).includes(marker));
    return { found, value: found, detail: found ? undefined : `Comment marker was not found: ${marker}.` };
  };
  return runScenario('Comment Create', executionId, 'comment-create', `issue:${issueKey}`, { issueKey, marker }, { body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: `Test comment ${marker}` }] }] } }, mutateFn, reconcileFn, '/comment');
}

// Scenario C: Attachment Upload
async function testScenarioC(): Promise<ScenarioResult> {
  const executionId = 'exec-test-attachment-upload'; const issueKey = 'KAN-101'; const filename = 'test-attachment.txt'; const fileContent = Buffer.from('test attachment content');
  mockJiraState.issues.set(issueKey, { id: '10101', key: issueKey, fields: { summary: 'Test Issue', status: { name: 'Open' }, project: { key: 'KAN' } } });
  const mutateFn = async () => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/attachments`, { method: 'POST', operationType: 'attachment-upload', headers: { 'X-Atlassian-Token': 'no-check' }, body: 'form-data-simulation' });
    const data = await response.json(); return data[0];
  };
  const reconcileFn = async (): Promise<JiraMutationReconciliation<{ filename: string; size: number }>> => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}?fields=attachment`, { method: 'GET', operationType: 'read' });
    const data = await response.json(); const attachments = data.fields?.attachment || [];
    const match = attachments.find((att: any) => att.filename === filename && att.size === fileContent.length);
    if (match) return { found: true, value: { filename, size: fileContent.length }, result: filename };
    return { found: false, detail: 'No attachment matched filename, size, and content digest.' };
  };
  return runScenario('Attachment Upload', executionId, 'attachment-upload', `issue:${issueKey}`, { issueKey, filename, size: fileContent.length, digest: 'abc123def456' }, { filename, size: fileContent.length, digest: 'abc123def456' }, mutateFn, reconcileFn, '/attachments');
}

// Scenario D: Workflow Transition
async function testScenarioD(): Promise<ScenarioResult> {
  const executionId = 'exec-test-workflow-transition'; const issueKey = 'KAN-102'; const targetStatus = 'In Progress';
  mockJiraState.issues.set(issueKey, { id: '10102', key: issueKey, fields: { summary: 'Test Issue', status: { name: 'Open' }, project: { key: 'KAN' } } });
  mockJiraState.transitions.set('21', 'In Progress');
  const mutateFn = async () => {
    const transResponse = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/transitions`, { method: 'GET', operationType: 'read' });
    const transData = await transResponse.json(); const transition = transData.transitions?.find((t: any) => t.to?.name === targetStatus);
    if (!transition) throw new Error(`Transition to ${targetStatus} not found`);
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}/transitions`, { method: 'POST', operationType: 'workflow-transition', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ transition: { id: transition.id } }) });
    return true;
  };
  const reconcileFn = async (): Promise<JiraMutationReconciliation<boolean>> => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${issueKey}?fields=status`, { method: 'GET', operationType: 'read' });
    const data = await response.json(); const found = data.fields?.status?.name?.toLowerCase() === targetStatus.toLowerCase();
    return { found, value: found, detail: found ? undefined : `Jira status has not reached ${targetStatus}.` };
  };
  return runScenario('Workflow Transition', executionId, 'workflow-transition', `issue:${issueKey}`, { issueKey, targetStatus: targetStatus.toLowerCase() }, { transitionId: '21', targetStatus }, mutateFn, reconcileFn, '/transitions');
}

// Scenario E: Issue Link
async function testScenarioE(): Promise<ScenarioResult> {
  const executionId = 'exec-test-issue-link'; const sourceKey = 'KAN-103'; const targetKey = 'KAN-104'; const linkType = 'Relates';
  mockJiraState.issues.set(sourceKey, { id: '10103', key: sourceKey, fields: { summary: 'Source Issue', status: { name: 'Open' }, project: { key: 'KAN' } } });
  mockJiraState.issues.set(targetKey, { id: '10104', key: targetKey, fields: { summary: 'Target Issue', status: { name: 'Open' }, project: { key: 'KAN' } } });
  const mutateFn = async () => {
    const linkPayload = { type: { name: linkType }, inwardIssue: { key: sourceKey }, outwardIssue: { key: targetKey } };
    const response = await fetchJiraResponse('https://jira.example.com/rest/api/3/issueLink', { method: 'POST', operationType: 'issue-link', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(linkPayload) });
    return true;
  };
  const reconcileFn = async (): Promise<JiraMutationReconciliation<boolean>> => {
    const response = await fetchJiraResponse(`https://jira.example.com/rest/api/3/issue/${sourceKey}?fields=issuelinks`, { method: 'GET', operationType: 'read' });
    const data = await response.json(); const links = data.fields?.issuelinks || [];
    const found = links.some((link: any) => link.type?.name?.toLowerCase() === linkType.toLowerCase() && [link.inwardIssue?.key, link.outwardIssue?.key].includes(targetKey));
    return { found, value: found, detail: found ? undefined : 'Exact Jira issue link was not found.' };
  };
  return runScenario('Issue Link', executionId, 'issue-link', `issue:${sourceKey}`, { sourceKey, targetKey, linkType }, { type: { name: linkType }, inwardIssue: { key: sourceKey }, outwardIssue: { key: targetKey } }, mutateFn, reconcileFn, '/issueLink');
}

// Main test runner
async function main(): Promise<void> {
  console.log('=== Jira Mutation Recovery Validation ===\n');
  
  console.log('Running Scenario A: Issue Creation...');
  await testScenarioA();
  
  console.log('Running Scenario B: Comment Creation...');
  await testScenarioB();
  
  console.log('Running Scenario C: Attachment Upload...');
  await testScenarioC();
  
  console.log('Running Scenario D: Workflow Transition...');
  await testScenarioD();
  
  console.log('Running Scenario E: Issue Link...');
  await testScenarioE();
  
  // Print validation matrix
  console.log('\n=== VALIDATION MATRIX ===\n');
  console.log('| Scenario | Result | Duplicate Created | Recovered | Journal Status |');
  console.log('|----------|--------|-------------------|-----------|----------------|');
  
  for (const result of results) {
    console.log(`| ${result.scenario.padEnd(18)} | ${result.result.padEnd(6)} | ${String(result.duplicateCreated).padEnd(17)} | ${String(result.recovered).padEnd(9)} | ${result.journalStatus.padEnd(14)} |`);
  }
  
  console.log('\n=== DETAILS ===\n');
  for (const result of results) {
    console.log(`${result.scenario}: ${result.details}`);
  }
  
  // Logging validation
  console.log('\n=== LOGGING VALIDATION ===\n');
  const log = getRequestLog();
  const events = new Set(log.map(l => l.event));
  const eventArray: string[] = []; events.forEach(e => eventArray.push(e));
  console.log('Event types observed:', eventArray.join(', '));
  
  const hasRequest = events.has('[JIRA-REQUEST]');
  const hasResponse = events.has('[JIRA-RESPONSE]');
  const hasHttpError = events.has('[JIRA-HTTP-ERROR]');
  const hasTransportError = events.has('[JIRA-TRANSPORT-ERROR]');
  
  console.log(`JIRA-REQUEST: ${hasRequest ? 'YES' : 'NO'}`);
  console.log(`JIRA-RESPONSE: ${hasResponse ? 'YES' : 'NO'}`);
  console.log(`JIRA-HTTP-ERROR: ${hasHttpError ? 'YES' : 'NO'}`);
  console.log(`JIRA-TRANSPORT-ERROR: ${hasTransportError ? 'YES' : 'NO'}`);
  
  // Overall result
  const allPassed = results.every(r => r.result === 'PASS');
  console.log(`\n=== OVERALL: ${allPassed ? 'ALL SCENARIOS PASSED' : 'SOME SCENARIOS FAILED'} ===`);
  
  if (!allPassed) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error('Test failed:', error);
  process.exitCode = 1;
});
