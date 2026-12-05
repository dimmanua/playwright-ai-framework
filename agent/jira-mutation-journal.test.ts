import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  executeJournaledJiraMutation,
  jiraMutationJournalPath,
  listPendingJiraMutations,
  recoverJiraMutation,
} from './jira-mutation-journal';

async function main(): Promise<void> {
  const originalDirectory = process.cwd();
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-mutation-journal-'));
  process.chdir(temporaryDirectory);
  try {
    const operationTypes = [
      'issue-create',
      'comment-create',
      'attachment-upload',
      'workflow-transition',
      'issue-link',
    ] as const;

    for (const [index, operationType] of operationTypes.entries()) {
      const executionId = `execution-${index}`;
      const remoteEffects = new Set<string>();
      const identity = { stableKey: `${operationType}-${index}` };
      let mutationAttempts = 0;
      const intent = {
        executionId,
        operationType,
        targetEntity: `target-${index}`,
        stableIdentity: identity,
        payload: { identity, value: 'non-secret payload' },
      };
      const mutate = async (): Promise<string> => {
        mutationAttempts += 1;
        remoteEffects.add(identity.stableKey);
        throw Object.assign(new Error('response lost'), { code: 'ECONNRESET' });
      };
      const reconcile = async () => ({
        found: remoteEffects.has(identity.stableKey),
        value: identity.stableKey,
        result: identity.stableKey,
      });

      await assert.rejects(executeJournaledJiraMutation(intent, mutate, reconcile), /response lost/);
      const [pending] = listPendingJiraMutations(executionId);
      assert.ok(pending, `${operationType} intent persists after an ambiguous response`);
      assert.strictEqual(pending.operationType, operationType);
      assert.strictEqual(pending.status, 'INTENT_RECORDED');
      assert.strictEqual(
        JSON.stringify(fs.readFileSync(jiraMutationJournalPath(executionId), 'utf-8')).includes('non-secret payload'),
        false,
        'journal stores the payload fingerprint rather than payload contents',
      );

      const recovered = await recoverJiraMutation(executionId, pending.operationId, reconcile);
      assert.strictEqual(recovered.found, true, `${operationType} remote effect is reconciled`);

      const resumedValue = await executeJournaledJiraMutation(intent, mutate, reconcile);
      assert.strictEqual(resumedValue, identity.stableKey);
      assert.strictEqual(mutationAttempts, 1, `${operationType} is not replayed after lost response`);
      const journal = JSON.parse(fs.readFileSync(jiraMutationJournalPath(executionId), 'utf-8'));
      assert.strictEqual(journal.operations[0].status, 'RECONCILED');
      assert.strictEqual(journal.operations[0].reconciliationResult.outcome, 'found');
    }

    const unresolvedIntent = {
      executionId: 'unresolved-execution',
      operationType: 'comment-create' as const,
      targetEntity: 'issue:KAN-1',
      stableIdentity: { issueKey: 'KAN-1', marker: 'stable-comment-marker' },
      payload: { body: 'comment' },
    };
    let unresolvedMutationAttempts = 0;
    await assert.rejects(
      executeJournaledJiraMutation(
        unresolvedIntent,
        async () => {
          unresolvedMutationAttempts += 1;
          throw new Error('connection reset');
        },
        async () => ({ found: false }),
      ),
      /connection reset/,
    );
    await assert.rejects(
      executeJournaledJiraMutation(
        unresolvedIntent,
        async () => {
          unresolvedMutationAttempts += 1;
          return undefined;
        },
        async () => ({ found: false }),
      ),
      /unresolved prior intent/,
    );
    assert.strictEqual(unresolvedMutationAttempts, 1, 'an unresolved intent blocks automatic replay');
  } finally {
    process.chdir(originalDirectory);
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
  console.log('Jira mutation journal tests passed: intent durability, recovery, and replay prevention.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
