import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { parentMetadataLabel } from './jira-test-case-dedup';

const FINDING_ID = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/i;
const VALID_PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const;

export type FindingPriority = (typeof VALID_PRIORITIES)[number];

export interface ReviewArtifact {
  filePath: string;
  relativePath: string;
  content: string;
}

export interface ReviewFinding {
  id?: string;
  title: string;
  priority?: FindingPriority;
  status?: string;
  disposition?: string;
  details: string;
  sourcePaths: string[];
  taskArtifact?: ReviewArtifact;
}

export interface ReviewSnapshot {
  artifacts: ReviewArtifact[];
  findings: ReviewFinding[];
  summary: string;
  overallStatus: string;
  fingerprint: string;
}

export interface JiraArtifactLink {
  text: string;
  href: string;
}

export interface JiraReviewIssuePayload {
  issueType: string;
  summary: string;
  description: string;
  labels: string[];
  links?: JiraArtifactLink[];
}

export interface JiraReviewClient {
  findIssueByLabel(issueType: string, label: string): Promise<{ key: string } | undefined>;
  createIssue(payload: JiraReviewIssuePayload): Promise<string>;
  updateIssue(issueKey: string, payload: JiraReviewIssuePayload): Promise<void>;
  getIssueLinks(issueKey: string): Promise<Array<{ type: string; inwardKey?: string; outwardKey?: string }>>;
  createRelatesLink(sourceKey: string, targetKey: string): Promise<void>;
  attachArtifact(
    issueKey: string,
    artifact: ReviewArtifact,
    attachmentName: string,
  ): Promise<{ filename: string; size: number; url?: string }>;
}

export interface SyncedRemediation {
  identity: string;
  findingId?: string;
  issueKey: string;
}

export async function ensureRelatesLink(
  client: JiraReviewClient,
  sourceKey: string,
  targetKey: string,
): Promise<void> {
  const links = await client.getIssueLinks(sourceKey);
  const exists = links.some(
    (link) =>
      link.type.toLowerCase() === 'relates' &&
      [link.inwardKey, link.outwardKey].includes(targetKey),
  );
  if (exists) {
    console.log(`[Jira] Link already exists: ${sourceKey} relates to ${targetKey}.`);
    return;
  }
  await client.createRelatesLink(sourceKey, targetKey);
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function cleanMarkdown(value: string): string {
  return value
    .replace(/^\s*`|`\s*$/g, '')
    .replace(/^\s*\*\*|\*\*\s*$/g, '')
    .trim();
}

function relativeArtifactPath(filePath: string): string {
  return path.relative(process.cwd(), filePath).split(path.sep).join('/');
}

function readArtifact(filePath: string): ReviewArtifact {
  return {
    filePath,
    relativePath: relativeArtifactPath(filePath),
    content: fs.readFileSync(filePath, 'utf-8'),
  };
}

function walkMarkdown(directory: string): string[] {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkMarkdown(filePath);
    return entry.isFile() && entry.name.toLowerCase().endsWith('.md') ? [filePath] : [];
  });
}

function isReviewDocument(filePath: string): boolean {
  const name = path.basename(filePath).toLowerCase();
  return !['qwen-summary.md', 'jira-test-case-dedup-report.md', 'workflow-state-report.md'].includes(name);
}

function normalizePriority(value: string | undefined): FindingPriority | undefined {
  const match = VALID_PRIORITIES.find((priority) => priority.toLowerCase() === value?.trim().toLowerCase());
  return match;
}

function findingId(value: string): string | undefined {
  const match = value.match(/[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+/i);
  return match && FINDING_ID.test(match[0]) ? match[0].toUpperCase() : undefined;
}

function fieldValue(block: string, names: string[]): string | undefined {
  const label = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const match = block.match(new RegExp(`^\\s*\\*\\*?(?:${label})\\*?\\*?\\s*:\\s*(.+)$`, 'im'));
  return match ? cleanMarkdown(match[1]) : undefined;
}

function addFinding(
  findings: Map<string, ReviewFinding>,
  next: ReviewFinding,
): void {
  const identity = next.id ? `id:${next.id.toLowerCase()}` : `title:${next.title.toLowerCase().replace(/\W+/g, ' ').trim()}`;
  const current = findings.get(identity);
  if (!current) {
    findings.set(identity, next);
    return;
  }
  current.priority ||= next.priority;
  current.status ||= next.status;
  current.disposition ||= next.disposition;
  if (next.title.length > current.title.length) current.title = next.title;
  if (next.details && !current.details.includes(next.details)) {
    current.details = [current.details, next.details].filter(Boolean).join('\n\n');
  }
  current.sourcePaths = [...new Set([...current.sourcePaths, ...next.sourcePaths])];
  if (!current.taskArtifact && next.taskArtifact) current.taskArtifact = next.taskArtifact;
}

function parseTableFindings(
  artifact: ReviewArtifact,
  findings: Map<string, ReviewFinding>,
): void {
  const lines = artifact.content.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (!lines[index].trim().startsWith('|')) continue;
    const headers = lines[index]
      .split('|')
      .slice(1, -1)
      .map((cell) => cleanMarkdown(cell).toLowerCase());
    const idIndex = headers.findIndex((header) => header === 'id' || header.includes('finding id'));
    const titleIndex = headers.findIndex((header) =>
      ['finding', 'title', 'issue'].some((term) => header.includes(term)),
    );
    if (idIndex < 0 || titleIndex < 0) continue;

    for (let rowIndex = index + 1; rowIndex < lines.length && lines[rowIndex].trim().startsWith('|'); rowIndex += 1) {
      if (/^\s*\|[\s:|-]+\|\s*$/.test(lines[rowIndex])) continue;
      const cells = lines[rowIndex].split('|').slice(1, -1).map(cleanMarkdown);
      const id = findingId(cells[idIndex] || '');
      const title = cells[titleIndex] || '';
      if (!id || !title) continue;
      const priorityIndex = headers.findIndex((header) => header.includes('priority') || header.includes('severity'));
      const statusIndex = headers.findIndex((header) => header === 'status');
      const dispositionIndex = headers.findIndex((header) => header.includes('disposition'));
      addFinding(findings, {
        id,
        title,
        priority: priorityIndex >= 0 ? normalizePriority(cells[priorityIndex]) : undefined,
        status: statusIndex >= 0 ? cells[statusIndex] : undefined,
        disposition: dispositionIndex >= 0 ? cells[dispositionIndex] : undefined,
        details: cells[titleIndex],
        sourcePaths: [artifact.relativePath],
      });
    }
  }
}

function parseHeadingFindings(
  artifact: ReviewArtifact,
  findings: Map<string, ReviewFinding>,
): void {
  const lines = artifact.content.split(/\r?\n/);
  const headingPattern = /^(#{2,4})\s+([A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+)(?:\s*(?:[—–:]\s*|\s+-\s+)(.*))?$/i;
  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(headingPattern);
    if (!heading) continue;
    let end = index + 1;
    while (end < lines.length && !/^#{1,4}\s+/.test(lines[end])) end += 1;
    const block = lines.slice(index + 1, end).join('\n');
    const title = cleanMarkdown(heading[3] || fieldValue(block, ['Title']) || '');
    const detail = fieldValue(block, ['Finding', 'Description']);
    if (!title && !detail) continue;
    addFinding(findings, {
      id: findingId(heading[2]),
      title: title || detail || heading[2],
      priority: normalizePriority(fieldValue(block, ['Priority', 'Severity'])),
      status: fieldValue(block, ['Status']),
      disposition: fieldValue(block, ['Disposition']),
      details: block.trim(),
      sourcePaths: [artifact.relativePath],
    });
  }
}

function parseUnnumberedFindingBullets(
  artifact: ReviewArtifact,
  findings: Map<string, ReviewFinding>,
): void {
  let insideFindings = false;
  for (const line of artifact.content.split(/\r?\n/)) {
    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      insideFindings = /^findings?\b/i.test(cleanMarkdown(heading[2]));
      continue;
    }
    if (!insideFindings) continue;
    const bullet = line.match(/^\s*[-*]\s+\*\*(Critical|High|Medium|Low)\s*:\*\*\s*(.+)$/i);
    if (!bullet) continue;
    const title = cleanMarkdown(bullet[2]);
    if (!title) continue;
    addFinding(findings, {
      title,
      priority: normalizePriority(bullet[1]),
      details: title,
      sourcePaths: [artifact.relativePath],
    });
  }
}

function isRemediationTask(filePath: string, expectedId: string): boolean {
  const firstHeading = fs.readFileSync(filePath, 'utf-8').split(/\r?\n/, 1)[0] || '';
  const escapedId = expectedId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^#\\s+(?!Task\\b)${escapedId}(?:\\b|\\s|:|-|$)`, 'i').test(firstHeading);
}

function resolveTaskArtifact(tasksDirectory: string, id: string | undefined): ReviewArtifact | undefined {
  if (!id || !fs.existsSync(tasksDirectory)) return undefined;
  const candidate = walkMarkdown(tasksDirectory).find(
    (filePath) => path.basename(filePath, '.md').toLowerCase() === id.toLowerCase(),
  );
  return candidate && isRemediationTask(candidate, id) ? readArtifact(candidate) : undefined;
}

function determineOverallStatus(artifacts: ReviewArtifact[], findings: ReviewFinding[]): string {
  const content = artifacts.map((artifact) => artifact.content).join('\n');
  if (/\b(?:FAIL|FAILED|NEEDS REMEDIATION|NOT ACCEPTABLE)\b/i.test(content)) {
    return 'NEEDS_REMEDIATION';
  }
  if (findings.some((finding) => /\b(?:OPEN|UNRESOLVED|ACTION REQUIRED)\b/i.test(finding.status || ''))) {
    return 'NEEDS_REMEDIATION';
  }
  if (/\b(?:VERDICT|OVERALL STATUS|OVERALL VERDICT|FINAL VERDICT)\s*:\s*(?:\*\*)?\s*PASS\b/i.test(content)) {
    return 'PASS';
  }
  return artifacts.length > 0 ? 'REVIEWED' : 'NOT_AVAILABLE';
}

function extractReviewSummary(artifacts: ReviewArtifact[]): string {
  const summaries: string[] = [];
  for (const artifact of artifacts) {
    let collecting = false;
    const lines: string[] = [];
    for (const line of artifact.content.split(/\r?\n/)) {
      const heading = line.match(/^#{1,4}\s+(.+)$/);
      if (heading) {
        if (collecting) break;
        collecting = /^(?:executive\s+summary|review\s+summary|summary)\b/i.test(
          cleanMarkdown(heading[1]),
        );
        continue;
      }
      if (collecting && line.trim()) lines.push(line.trim());
    }
    if (lines.length > 0) {
      summaries.push(`${artifact.relativePath}: ${lines.join(' ').slice(0, 1200)}`);
    }
  }
  return summaries.length > 0
    ? summaries.join('\n')
    : 'No explicit review summary was recorded in the available artifacts.';
}

export function collectReviewSnapshot(artifactDirectory: string): ReviewSnapshot {
  const reviewDirectory = path.join(artifactDirectory, 'reviews');
  const taskDirectory = path.join(artifactDirectory, 'tasks');
  const reviewPaths = walkMarkdown(reviewDirectory).filter(isReviewDocument);
  const artifactPaths = new Set(reviewPaths);

  const rootBacklog = path.join(artifactDirectory, 'remediation-backlog.md');
  if (fs.existsSync(rootBacklog)) artifactPaths.add(rootBacklog);

  const taskIndex = path.join(taskDirectory, 'index.md');
  if (fs.existsSync(taskIndex) && /remediation task index/i.test(fs.readFileSync(taskIndex, 'utf-8'))) {
    artifactPaths.add(taskIndex);
  }

  const artifacts = [...artifactPaths].sort().map(readArtifact);
  const findingMap = new Map<string, ReviewFinding>();
  for (const artifact of artifacts) {
    parseTableFindings(artifact, findingMap);
    parseHeadingFindings(artifact, findingMap);
    parseUnnumberedFindingBullets(artifact, findingMap);
  }

  const findings = [...findingMap.values()].sort((left, right) =>
    (left.id || left.title).localeCompare(right.id || right.title),
  );
  for (const finding of findings) {
    if (finding.id) finding.taskArtifact = resolveTaskArtifact(taskDirectory, finding.id);
  }

  const fingerprintInput = [
    ...artifacts.map((artifact) => `${artifact.relativePath}\0${artifact.content}`),
    ...findings
      .filter((finding) => finding.taskArtifact)
      .map((finding) => `${finding.taskArtifact!.relativePath}\0${finding.taskArtifact!.content}`),
  ].join('\0');
  return {
    artifacts,
    findings,
    summary: extractReviewSummary(artifacts),
    overallStatus: determineOverallStatus(artifacts, findings),
    fingerprint: hash(fingerprintInput),
  };
}

export function remediationIdentity(finding: ReviewFinding): string {
  return finding.id
    ? `id:${finding.id.toUpperCase()}`
    : `title:${hash(finding.title.toLowerCase().replace(/\W+/g, ' ').trim()).slice(0, 20)}`;
}

function labelsForParent(parentKey: string): string[] {
  return ['qa-factory', parentMetadataLabel(parentKey)];
}

function executionLabel(executionId: string): string {
  return `qa-factory-execution-${executionId.toLowerCase()}`;
}

function reviewLabel(parentKey: string, executionId: string): string {
  return `qa-factory-review-${parentKey.toLowerCase()}-${executionId.toLowerCase()}`;
}

function remediationLabel(parentKey: string, finding: ReviewFinding, executionId: string): string {
  return `qa-factory-remediation-${hash(`${parentKey.toUpperCase()}:${executionId}:${remediationIdentity(finding)}`).slice(0, 20)}`;
}

function buildReviewDescription(
  parentKey: string,
  snapshot: ReviewSnapshot,
  artifactLinks: JiraArtifactLink[],
): string {
  const priorityCounts = VALID_PRIORITIES.map((priority) => {
    const count = snapshot.findings.filter((finding) => finding.priority === priority).length;
    return `${priority}: ${count}`;
  });
  const artifactPaths = snapshot.artifacts.map((artifact) => `- ${artifact.relativePath}`);
  return [
    'QA Factory Metadata',
    `Parent Jira: ${parentKey}`,
    'Issue role: QA Review',
    '',
    `QA Review for ${parentKey}.`,
    `Review summary: ${snapshot.summary}`,
    `Overall status: ${snapshot.overallStatus}`,
    `Findings count: ${snapshot.findings.length}`,
    `Priority breakdown: ${priorityCounts.join(', ')}`,
    '',
    'Review artifacts (attached to this issue):',
    ...(artifactPaths.length > 0 ? artifactPaths : ['- No review artifacts were available at synchronization time.']),
    '',
    'Jira attachment links:',
    ...(artifactLinks.length > 0 ? artifactLinks.map((link) => `- ${link.text}`) : ['- No review artifact attachments.']),
    '',
    'Remediation issues are linked from this QA Review issue. No remediation code was executed by this synchronization.',
  ].join('\n');
}

function buildFindingDescription(
  parentKey: string,
  reviewIssueKey: string,
  finding: ReviewFinding,
  taskLink?: JiraArtifactLink,
): string {
  return [
    'QA Factory Metadata',
    `Parent Jira: ${parentKey}`,
    `QA Review: ${reviewIssueKey}`,
    `Finding ID: ${finding.id || remediationIdentity(finding)}`,
    `Priority: ${finding.priority || 'Unspecified'}`,
    `Review status: ${finding.status || 'Unspecified'}`,
    `Disposition: ${finding.disposition || 'Not recorded'}`,
    '',
    'Finding:',
    finding.title,
    '',
    'Review details:',
    finding.details || finding.title,
    '',
    'Source review artifacts:',
    ...finding.sourcePaths.map((sourcePath) => `- ${sourcePath}`),
    ...(finding.taskArtifact
      ? [
          '',
          'Local remediation task:',
          `- ${finding.taskArtifact.relativePath}`,
          '',
          'Task instructions:',
          finding.taskArtifact.content.slice(0, 12000),
        ]
      : []),
    ...(taskLink ? ['', 'Attached task artifact link:', `- ${taskLink.text}`] : []),
    '',
    'This issue tracks remediation only. The Jira integration does not execute the remediation.',
  ].join('\n');
}

async function upsertIssue(
  client: JiraReviewClient,
  payload: JiraReviewIssuePayload,
  stableLabel: string,
): Promise<string> {
  const existing = await client.findIssueByLabel(payload.issueType, stableLabel);
  if (existing) {
    console.log(`[Jira] Reusing ${payload.summary}: ${existing.key}`);
    await client.updateIssue(existing.key, payload);
    return existing.key;
  }
  const issueKey = await client.createIssue(payload);
  console.log(`[Jira] Created ${payload.summary}: ${issueKey}`);
  return issueKey;
}

function artifactAttachmentName(artifact: ReviewArtifact): string {
  const safePath = artifact.relativePath.replace(/[\\/]/g, '-').replace(/[^a-zA-Z0-9._-]/g, '-');
  return `qa-${hash(artifact.content).slice(0, 10)}-${safePath}`.slice(-240);
}

export async function synchronizeQaReviewIssue(
  parentKey: string,
  snapshot: ReviewSnapshot,
  issueType: string,
  client: JiraReviewClient,
  executionId = 'local',
): Promise<string> {
  const stableLabel = reviewLabel(parentKey, executionId);
  const labels = [...labelsForParent(parentKey), 'qa-review', executionLabel(executionId), stableLabel];
  const issueKey = await upsertIssue(
    client,
    {
      issueType,
      summary: `QA Review - ${parentKey}`,
      description: buildReviewDescription(parentKey, snapshot, []),
      labels,
    },
    stableLabel,
  );
  await ensureRelatesLink(client, parentKey, issueKey);

  const links: JiraArtifactLink[] = [];
  for (const artifact of snapshot.artifacts) {
    const attachment = await client.attachArtifact(issueKey, artifact, artifactAttachmentName(artifact));
    if (attachment.url) {
      links.push({ text: artifact.relativePath, href: attachment.url });
    }
  }
  await client.updateIssue(issueKey, {
    issueType,
    summary: `QA Review - ${parentKey}`,
    description: buildReviewDescription(parentKey, snapshot, links),
    labels,
    links,
  });
  return issueKey;
}

export async function synchronizeRemediationIssues(
  parentKey: string,
  reviewIssueKey: string,
  findings: ReviewFinding[],
  issueType: string,
  client: JiraReviewClient,
  onSynced?: (identity: string, issueKey: string) => void,
  executionId = 'local',
): Promise<SyncedRemediation[]> {
  const synced: SyncedRemediation[] = [];
  for (const finding of findings) {
    const identity = remediationIdentity(finding);
    const stableLabel = remediationLabel(parentKey, finding, executionId);
    const labels = [...labelsForParent(parentKey), 'qa-remediation', executionLabel(executionId), stableLabel];
    const summaryTitle = `${finding.id ? `${finding.id} - ` : ''}${finding.title}`;
    const summary = `Remediation - ${summaryTitle}`.slice(0, 250);
    const existing = await client.findIssueByLabel(issueType, stableLabel);
    const issueKey = existing?.key || await client.createIssue({
      issueType,
      summary,
      description: buildFindingDescription(parentKey, reviewIssueKey, finding),
      labels,
    });

    if (existing) {
      console.log(`[Jira] Reusing remediation for ${identity}: ${issueKey}`);
      await client.updateIssue(issueKey, {
        issueType,
        summary,
        description: buildFindingDescription(parentKey, reviewIssueKey, finding),
        labels,
      });
    } else {
      console.log(`[Jira] Created remediation for ${identity}: ${issueKey}`);
    }

    await ensureRelatesLink(client, reviewIssueKey, issueKey);
    let taskLink: JiraArtifactLink | undefined;
    if (finding.taskArtifact) {
      const attachment = await client.attachArtifact(
        issueKey,
        finding.taskArtifact,
        artifactAttachmentName(finding.taskArtifact),
      );
      if (attachment.url) {
        taskLink = { text: finding.taskArtifact.relativePath, href: attachment.url };
      }
      await client.updateIssue(issueKey, {
        issueType,
        summary,
        description: buildFindingDescription(parentKey, reviewIssueKey, finding, taskLink),
        labels,
        links: taskLink ? [taskLink] : [],
      });
    }

    synced.push({ identity, findingId: finding.id, issueKey });
    onSynced?.(identity, issueKey);
  }
  return synced;
}

