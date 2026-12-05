import * as assert from 'assert';
import { fetchJiraResponse, JiraOperationType, JiraTransportError } from './jira-transport';

async function main(): Promise<void> {
  const originalInfo = console.info;
  const originalError = console.error;
  const starts: string[] = [];
  const responses: string[] = [];
  const httpErrors: string[] = [];
  const transportErrors: string[] = [];
  console.info = (event: string, details: string) => {
    if (event === '[JIRA-REQUEST]') starts.push(details);
    if (event === '[JIRA-RESPONSE]') responses.push(details);
    if (event === '[JIRA-HTTP-ERROR]') httpErrors.push(details);
  };
  console.error = (event: string, details: string) => {
    if (event === '[JIRA-TRANSPORT-ERROR]') transportErrors.push(details);
  };

  try {
    let safeAttempts = 0;
    const waits: number[] = [];
    const response = await fetchJiraResponse(
      'https://jira-user:password@jira.example/rest/api/3/issue/KAN-104?token=secret',
      {
        method: 'PUT',
        operationType: 'field-replacement',
        headers: { Authorization: 'secret' },
        body: '{"sensitive":"body"}',
      },
      {
        fetchImpl: async () => {
          safeAttempts += 1;
          if (safeAttempts === 1) {
            throw Object.assign(new TypeError(
              'fetch failed at https://jira-user:password@jira.example/path?token=secret Authorization: Bearer secret',
            ), {
              cause: Object.assign(new Error('socket reset'), { code: 'ECONNRESET', syscall: 'read' }),
            });
          }
          return new Response(null, { status: 204 });
        },
        wait: async (milliseconds) => { waits.push(milliseconds); },
      },
    );
    assert.strictEqual(response.status, 204);
    assert.strictEqual(safeAttempts, 2);
    assert.deepStrictEqual(waits, [1000]);
    assert.strictEqual(starts.length, 2, 'one start record is emitted per attempt');
    assert.strictEqual(responses.length, 1, 'successful response is logged once');
    assert.strictEqual(transportErrors.length, 1, 'the failed attempt is logged once');
    assert.match(starts[0], /"method":"PUT"/);
    assert.match(starts[0], /"path":"\/rest\/api\/3\/issue\/KAN-104"/);
    assert.match(starts[0], /"attempt":1/);
    assert.match(starts[0], /"startedAt":/);
    assert.doesNotMatch(starts[0], /password|token|secret|sensitive/);
    const requestId = JSON.parse(starts[0]).requestId;
    assert.strictEqual(JSON.parse(starts[1]).requestId, requestId);
    assert.strictEqual(JSON.parse(responses[0]).requestId, requestId);
    assert.strictEqual(JSON.parse(transportErrors[0]).requestId, requestId);
    assert.strictEqual(JSON.parse(responses[0]).attempt, 2);
    assert.strictEqual(JSON.parse(responses[0]).status, 204);
    assert.ok(JSON.parse(responses[0]).durationMs >= 0);
    const transportFailure = JSON.parse(transportErrors[0]);
    assert.strictEqual(transportFailure.attempt, 1);
    assert.strictEqual(transportFailure.errorName, 'TypeError');
    assert.strictEqual(transportFailure.errorCode, 'ECONNRESET');
    assert.strictEqual(transportFailure.syscall, 'read');
    assert.ok(transportFailure.durationMs >= 0);
    assert.doesNotMatch(transportErrors[0], /password|token|secret/);
    for (const log of [...starts, ...responses, ...httpErrors, ...transportErrors]) {
      assert.doesNotMatch(log, /password|token|secret|sensitive/);
    }

    let unsafeAttempts = 0;
    await assert.rejects(
      fetchJiraResponse(
        'https://jira.example/rest/api/3/issue',
        { method: 'POST', body: '{"sensitive":"body"}' },
        {
          fetchImpl: async () => {
            unsafeAttempts += 1;
            throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
          },
          wait: async () => { throw new Error('unsafe request must not retry'); },
        },
      ),
      (error: unknown) => {
        assert.ok(error instanceof JiraTransportError);
        assert.strictEqual(error.attempt, 1);
        assert.strictEqual(error.code, 'ECONNRESET');
        assert.strictEqual((error as Error & { cause: unknown }).cause instanceof Error, true);
        return true;
      },
    );
    assert.strictEqual(unsafeAttempts, 1, 'non-idempotent POST is not retried by default');

    let unclassifiedPutAttempts = 0;
    await assert.rejects(
      fetchJiraResponse(
        'https://jira.example/rest/api/3/issue/KAN-104',
        { method: 'PUT' },
        {
          fetchImpl: async () => {
            unclassifiedPutAttempts += 1;
            throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
          },
          wait: async () => { throw new Error('unclassified PUT must not retry'); },
        },
      ),
      (error: unknown) => {
        assert.ok(error instanceof JiraTransportError);
        assert.strictEqual(error.attempt, 1);
        return true;
      },
    );
    assert.strictEqual(unclassifiedPutAttempts, 1, 'PUT is not retried without an allowlisted operation type');

    let unclassifiedGetAttempts = 0;
    await assert.rejects(
      fetchJiraResponse(
        'https://jira.example/rest/api/3/issue/KAN-104',
        {},
        {
          fetchImpl: async () => {
            unclassifiedGetAttempts += 1;
            throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
          },
          wait: async () => { throw new Error('unclassified GET must not retry'); },
        },
      ),
      (error: unknown) => error instanceof JiraTransportError && error.attempt === 1,
    );
    assert.strictEqual(unclassifiedGetAttempts, 1, 'GET is not retried without an explicit read classification');

    let searchAttempts = 0;
    const searchWaits: number[] = [];
    const searchResponse = await fetchJiraResponse(
      'https://jira.example/rest/api/3/search/jql',
      { method: 'POST', operationType: 'read-only-search', body: '{"jql":"project = KAN"}' },
      {
        fetchImpl: async () => {
          searchAttempts += 1;
          if (searchAttempts === 1) {
            throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
          }
          return new Response(null, { status: 200 });
        },
        wait: async (milliseconds) => { searchWaits.push(milliseconds); },
      },
    );
    assert.strictEqual(searchResponse.status, 200);
    assert.strictEqual(searchAttempts, 2, 'read-only search is explicitly retryable');
    assert.deepStrictEqual(searchWaits, [1000]);

    const retryableOperations: Array<{
      method: string;
      operationType: JiraOperationType;
      path: string;
      body?: string;
    }> = [
      { method: 'GET', operationType: 'read', path: '/issue/KAN-104' },
      { method: 'GET', operationType: 'read', path: '/issue/KAN-104/comment' },
      { method: 'POST', operationType: 'read-only-search', path: '/search/jql' },
      {
        method: 'PUT',
        operationType: 'field-replacement',
        path: '/issue/KAN-104',
        body: JSON.stringify({
          fields: {
            summary: 'TC-001: Deterministic metadata',
            description: { type: 'doc', version: 1, content: [] },
            labels: ['qa-factory-execution-test'],
          },
        }),
      },
    ];
    for (const operation of retryableOperations) {
      for (const code of ['ECONNRESET', 'ETIMEDOUT', 'UND_ERR_SOCKET']) {
        let attempts = 0;
        const response = await fetchJiraResponse(
          `https://jira.example/rest/api/3${operation.path}`,
          {
            method: operation.method,
            operationType: operation.operationType,
            body: operation.body || (operation.method === 'GET' ? undefined : '{}'),
          },
          {
            fetchImpl: async () => {
              attempts += 1;
              if (attempts === 1) {
                throw Object.assign(new Error('transient transport error'), { code });
              }
              return new Response(null, { status: 200 });
            },
            wait: async () => undefined,
          },
        );
        assert.strictEqual(response.status, 200);
        assert.strictEqual(attempts, 2, `${operation.operationType} retries ${code}`);
      }
    }

    const nonRetryableOperations: Array<{
      method: string;
      operationType: JiraOperationType;
      path: string;
    }> = [
      { method: 'POST', operationType: 'issue-creation', path: '/issue' },
      { method: 'POST', operationType: 'issue-link', path: '/issueLink' },
      { method: 'POST', operationType: 'comment-creation', path: '/issue/KAN-104/comment' },
      { method: 'POST', operationType: 'attachment-upload', path: '/issue/KAN-104/attachments' },
      { method: 'POST', operationType: 'workflow-transition', path: '/issue/KAN-104/transitions' },
      { method: 'PUT', operationType: 'field-mutation', path: '/issue/KAN-104' },
      { method: 'POST', operationType: 'llm-generation', path: '/api/chat' },
    ];
    for (const operation of nonRetryableOperations) {
      let attempts = 0;
      await assert.rejects(
        fetchJiraResponse(
          `https://jira.example${operation.path}`,
          {
            method: operation.method,
            operationType: operation.operationType,
            body: '{}',
          },
          {
            fetchImpl: async () => {
              attempts += 1;
              throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' });
            },
            wait: async () => { throw new Error(`${operation.operationType} must not retry`); },
          },
        ),
        (error: unknown) => error instanceof JiraTransportError && error.attempt === 1,
      );
      assert.strictEqual(attempts, 1, `${operation.operationType} must not retry`);
    }

    let httpAttempts = 0;
    const startsBeforeHttp = starts.length;
    const responsesBeforeHttp = responses.length;
    const httpResponse = await fetchJiraResponse(
      'https://jira.example/rest/api/3/issue/KAN-104',
      {},
      {
        fetchImpl: async () => {
          httpAttempts += 1;
          return new Response(null, { status: 500 });
        },
      },
    );
    assert.strictEqual(httpResponse.status, 500);
    assert.strictEqual(httpAttempts, 1, 'HTTP errors are returned without transport retries');
    assert.strictEqual(httpErrors.length, 1, 'HTTP failure response is logged once');
    assert.strictEqual(responses.length, responsesBeforeHttp, 'HTTP failure is not logged as a success');
    const httpFailure = JSON.parse(httpErrors[0]);
    assert.strictEqual(httpFailure.status, 500);
    assert.strictEqual(httpFailure.method, 'GET');
    assert.strictEqual(httpFailure.path, '/rest/api/3/issue/KAN-104');
    assert.ok(httpFailure.durationMs >= 0);
    assert.strictEqual(httpFailure.requestId, JSON.parse(starts[startsBeforeHttp]).requestId);

    const retrySchedule: number[] = [];
    let exhaustedAttempts = 0;
    await assert.rejects(
      fetchJiraResponse(
        'https://jira.example/rest/api/3/issue/KAN-104',
        { operationType: 'read' },
        {
          fetchImpl: async () => {
            exhaustedAttempts += 1;
            throw Object.assign(new Error('socket timeout'), { code: 'ETIMEDOUT' });
          },
          wait: async (milliseconds) => { retrySchedule.push(milliseconds); },
        },
      ),
      (error: unknown) => {
        assert.ok(error instanceof JiraTransportError);
        assert.strictEqual(error.attempt, 4);
        assert.strictEqual(error.code, 'ETIMEDOUT');
        assert.match(error.message, /GET \/rest\/api\/3\/issue\/KAN-104 attempt=4/);
        return true;
      },
    );
    assert.strictEqual(exhaustedAttempts, 4, 'transport retries are capped at four attempts');
    assert.deepStrictEqual(retrySchedule, [1000, 3000, 5000]);
  } finally {
    console.info = originalInfo;
    console.error = originalError;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
