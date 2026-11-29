import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  collectReviewSnapshot,
  JiraReviewClient,
  JiraReviewIssuePayload,
  synchronizeQaReviewIssue,
  synchronizeRemediationIssues,
} from './jira-review-sync';

interface FakeIssue {
  key: string;
  payload: JiraReviewIssuePayload;
}

class FakeJiraReviewClient implements JiraReviewClient {
  readonly issues = new Map<string, FakeIssue>();
  readonly links = new Set<string>();
  linkCreations = 0;
  private readonly issueLinks: Array<{ sourceKey: string; targetKey: string; type: string }> = [];
  readonly attachments = new Map<string, { filename: string; size: number; url: string }>();
  private nextKey = 100;

  async findIssueByLabel(issueType: string, label: string): Promise<{ key: string } | undefined> {
    const found = [...this.issues.values()].find(
      (issue) => issue.payload.issueType === issueType && issue.payload.labels.includes(label),
    );
    return found ? { key: found.key } : undefined;
  }

  async createIssue(payload: JiraReviewIssuePayload): Promise<string> {
    const key = `KAN-${this.nextKey++}`;
    this.issues.set(key, { key, payload });
    return key;
  }

  async updateIssue(issueKey: string, payload: JiraReviewIssuePayload): Promise<void> {
    this.issues.set(issueKey, { key: issueKey, payload });
  }

  async getIssueLinks(issueKey: string): Promise<Array<{ type: string; inwardKey?: string; outwardKey?: string }>> {
    return this.issueLinks
      .filter((link) => link.sourceKey === issueKey || link.targetKey === issueKey)
      .map((link) => ({
        type: link.type,
        inwardKey: link.sourceKey,
        outwardKey: link.targetKey,
      }));
  }

  async createRelatesLink(sourceKey: string, targetKey: string): Promise<void> {
    this.linkCreations += 1;
    this.issueLinks.push({ sourceKey, targetKey, type: 'Relates' });
    this.links.add(`${sourceKey}->${targetKey}`);
  }

  async attachArtifact(
    issueKey: string,
    artifact: { filePath: string; relativePath: string; content: string },
    attachmentName: string,
  ): Promise<{ filename: string; size: number; url?: string }> {
    const key = `${issueKey}:${attachmentName}`;
    const prior = this.attachments.get(key);
    if (prior) return prior;
    const attached = {
      filename: attachmentName,
      size: fs.statSync(artifact.filePath).size,
      url: `https://jira.example/attachments/${encodeURIComponent(attachmentName)}`,
    };
    this.attachments.set(key, attached);
    return attached;
  }
}

async function main() {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-review-sync-'));
  const artifactDirectory = path.join(temporaryDirectory, 'artifacts', 'kan-1');
  const reviewsDirectory = path.join(artifactDirectory, 'reviews');
  const tasksDirectory = path.join(artifactDirectory, 'tasks');
  fs.mkdirSync(reviewsDirectory, { recursive: true });
  fs.mkdirSync(tasksDirectory, { recursive: true });
  fs.writeFileSync(
    path.join(reviewsDirectory, 'review-report.md'),
    [
      '# QA Review',
      '',
      '**Verdict:** FAIL',
      '',
      '## Executive summary',
      '',
      'The review identified a weak assertion that could hide a selection defect.',
      '',
      '## Findings',
      '',
      '### QA-101 — Weak assertion',
      '',
      '**Priority:** High',
      '**Status:** Open',
      '**Finding:** The test does not assert the selected value.',
      '**Impact:** Incorrect behavior could pass.',
      '**Recommendation:** Assert the visible selected value.',
    ].join('\n'),
  );
  fs.writeFileSync(
    path.join(reviewsDirectory, 'remediation-backlog.md'),
    [
      '# Remediation Backlog',
      '',
      '| ID | Priority | Finding | Files |',
      '|---|---|---|---|',
      '| QA-101 | High | Assert the selected value | `tests/example.spec.ts` |',
      '| QA-102 | Medium | Replace the unstable locator | `tests/other.spec.ts` |',
    ].join('\n'),
  );
  fs.writeFileSync(
    path.join(reviewsDirectory, 'external-review.md'),
    '# External Review\n\n## Findings\n\n- **Low:** The review should identify its test evidence.\n',
  );
  fs.writeFileSync(
    path.join(tasksDirectory, 'QA-101.md'),
    '# QA-101 Remediation\n\nAdd an assertion for the selected value.\n',
  );
  fs.writeFileSync(
    path.join(tasksDirectory, 'QA-102.md'),
    '# Task QA-102: Implement generated tests\n\nThis is not a remediation task.\n',
  );

  const snapshot = collectReviewSnapshot(artifactDirectory);
  assert.strictEqual(snapshot.findings.length, 3, 'report and backlog duplicates merge by finding ID');
  assert.strictEqual(snapshot.overallStatus, 'NEEDS_REMEDIATION');
  assert.ok(snapshot.summary.includes('weak assertion'));
  assert.ok(snapshot.findings.find((finding) => finding.id === 'QA-101')?.taskArtifact);
  assert.strictEqual(snapshot.findings.find((finding) => finding.id === 'QA-102')?.taskArtifact, undefined);

  const jira = new FakeJiraReviewClient();
  let reviewIssueKey = await synchronizeQaReviewIssue('KAN-1', snapshot, 'Task', jira);
  assert.notStrictEqual(reviewIssueKey, 'KAN-1');
  const firstRemediations = await synchronizeRemediationIssues(
    'KAN-1',
    reviewIssueKey,
    snapshot.findings,
    'Task',
    jira,
  );
  assert.strictEqual(firstRemediations.length, 3);

  reviewIssueKey = await synchronizeQaReviewIssue('KAN-1', snapshot, 'Task', jira);
  const secondRemediations = await synchronizeRemediationIssues(
    'KAN-1',
    reviewIssueKey,
    snapshot.findings,
    'Task',
    jira,
  );

  assert.strictEqual(jira.issues.size, 4, 'second synchronization must create no duplicate issues');
  assert.strictEqual(jira.links.size, 4, 'story-review and review-remediation links are unique');
  assert.strictEqual(jira.linkCreations, 4, 'second synchronization must not create duplicate links');
  assert.strictEqual(jira.attachments.size, 4, 'review and task attachments are reused');
  assert.strictEqual(firstRemediations[0].issueKey, secondRemediations[0].issueKey);
  assert.ok(jira.links.has(`KAN-1->${reviewIssueKey}`));
  assert.ok(secondRemediations.every((item) => jira.links.has(`${reviewIssueKey}->${item.issueKey}`)));
  const reviewPayload = jira.issues.get(reviewIssueKey)?.payload;
  assert.ok(reviewPayload?.links?.length);
  assert.ok(reviewPayload?.description.includes('weak assertion'));
  assert.ok(reviewPayload?.description.includes('Findings count: 3'));

  const nextExecutionReview = await synchronizeQaReviewIssue('KAN-1', snapshot, 'Task', jira, 'next-execution');
  const nextExecutionRemediations = await synchronizeRemediationIssues(
    'KAN-1', nextExecutionReview, snapshot.findings, 'Task', jira, undefined, 'next-execution',
  );
  assert.notStrictEqual(nextExecutionReview, reviewIssueKey, 'a later execution must not reuse an earlier QA Review');
  assert.ok(nextExecutionRemediations.every((item, index) => item.issueKey !== firstRemediations[index].issueKey),
    'a later execution must create its own Remediation issues');
  assert.strictEqual(jira.issues.size, 8);

  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  console.log('Jira review synchronization tests passed: parsing, deduplication, attachments, and links.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

