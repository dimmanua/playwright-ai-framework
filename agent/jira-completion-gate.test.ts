import * as assert from 'assert';
import {
  evaluateParentCompletionGate,
  ParentDoneOverrideAudit,
  transitionParentToDone,
} from './jira-completion-gate';

async function run(): Promise<void> {
  const resolved = evaluateParentCompletionGate('KAN-1', [
    { key: 'KAN-2', status: 'Done', statusCategory: 'Done' },
    { key: 'KAN-3', status: 'Resolved' },
    { key: 'KAN-4', status: 'Closed', statusCategory: 'Done' },
  ], false);
  assert.deepStrictEqual(resolved, { unresolved: [], overridden: false });

  const unresolved = [
    { key: 'KAN-5', status: 'Open', statusCategory: 'To Do' },
    { key: 'KAN-6', status: 'In Progress', statusCategory: 'In Progress' },
    { key: 'KAN-7', status: 'Escalated', statusCategory: 'Done' },
    { key: 'KAN-8', status: 'Waiting for review', statusCategory: 'In Progress' },
  ];
  assert.throws(
    () => evaluateParentCompletionGate('KAN-1', unresolved, false),
    (error: Error) =>
      error.message.includes('KAN-5 (Open)') &&
      error.message.includes('KAN-6 (In Progress)') &&
      error.message.includes('KAN-7 (Escalated)') &&
      error.message.includes('KAN-8 (Waiting for review)') &&
      error.message.includes('--override-unresolved-remediations'),
  );

  assert.deepStrictEqual(
    evaluateParentCompletionGate('KAN-1', unresolved, true),
    { unresolved, overridden: true },
  );

  const blockedEvents: string[] = [];
  await assert.rejects(
    transitionParentToDone('KAN-1', unresolved, false, 'execution-1', {
      async hasAuditComment() { blockedEvents.push('comment-check'); return false; },
      async addAuditComment() { blockedEvents.push('comment'); },
      async recordOverride() { blockedEvents.push('record'); },
      async transitionToDone() { blockedEvents.push('transition'); return true; },
    }),
    /Refusing to transition KAN-1 to Done/,
  );
  assert.deepStrictEqual(blockedEvents, []);

  const overrideEvents: string[] = [];
  let overrideAudit: ParentDoneOverrideAudit | undefined;
  const overridden = await transitionParentToDone(
    'KAN-1',
    unresolved,
    true,
    'execution-2',
    {
      async hasAuditComment(marker) {
        assert.ok(marker.includes('QA-FACTORY-DONE-OVERRIDE:KAN-1:execution-2'));
        overrideEvents.push('comment-check');
        return false;
      },
      async addAuditComment(body) {
        const marker = 'QA-FACTORY-DONE-OVERRIDE:KAN-1:execution-2';
        assert.ok(body.includes(marker));
        assert.ok(body.includes('KAN-7: Escalated'));
        overrideEvents.push('comment');
      },
      async recordOverride(audit) {
        overrideAudit = audit;
        overrideEvents.push('record');
      },
      async transitionToDone() {
        overrideEvents.push('transition');
        return true;
      },
    },
  );
  assert.strictEqual(overridden.overridden, true);
  assert.deepStrictEqual(overrideEvents, ['comment-check', 'comment', 'record', 'transition']);
  assert.deepStrictEqual(overrideAudit?.unresolvedRemediationIssues, unresolved.map(({ key, status }) => ({
    key,
    status,
  })));

  const failedAuditEvents: string[] = [];
  await assert.rejects(
    transitionParentToDone('KAN-1', unresolved, true, 'execution-4', {
      async hasAuditComment() { failedAuditEvents.push('comment-check'); return false; },
      async addAuditComment() {
        failedAuditEvents.push('comment');
        throw new Error('Jira comment failed');
      },
      async recordOverride() { failedAuditEvents.push('record'); },
      async transitionToDone() { failedAuditEvents.push('transition'); return true; },
    }),
    /Jira comment failed/,
  );
  assert.deepStrictEqual(failedAuditEvents, ['comment-check', 'comment']);

  const resolvedEvents: string[] = [];
  await transitionParentToDone('KAN-1', [], false, 'execution-3', {
    async hasAuditComment() { resolvedEvents.push('comment-check'); return false; },
    async addAuditComment() { resolvedEvents.push('comment'); },
    async recordOverride() { resolvedEvents.push('record'); },
    async transitionToDone() { resolvedEvents.push('transition'); return true; },
  });
  assert.deepStrictEqual(resolvedEvents, ['transition']);

  console.log('Jira completion gate tests passed.');
}

void run().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
