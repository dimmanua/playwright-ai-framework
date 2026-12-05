import { randomUUID } from 'crypto';

export interface JiraRequestOptions extends RequestInit {
  operationType?: JiraOperationType;
}

export type JiraOperationType =
  | 'read'
  | 'read-only-search'
  | 'field-replacement'
  | 'field-mutation'
  | 'issue-creation'
  | 'issue-link'
  | 'comment-creation'
  | 'attachment-upload'
  | 'workflow-transition'
  | 'llm-generation';

export interface JiraTransportDependencies {
  fetchImpl?: typeof fetch;
  wait?: (milliseconds: number) => Promise<void>;
}

const RETRYABLE_TRANSPORT_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'UND_ERR_SOCKET',
]);
const MAX_ATTEMPTS = 4;
const RETRYABLE_OPERATIONS: ReadonlySet<JiraOperationType> = new Set([
  'read',
  'read-only-search',
  'field-replacement',
]);

export class JiraTransportError extends Error {
  readonly requestId: string;
  readonly method: string;
  readonly path: string;
  readonly attempt: number;
  readonly durationMs: number;
  readonly code?: string;

  constructor(details: {
    requestId: string;
    method: string;
    path: string;
    attempt: number;
    durationMs: number;
    code?: string;
    cause: unknown;
  }) {
    super(
      `Jira transport failure: requestId=${details.requestId} ${details.method} ${details.path} ` +
      `attempt=${details.attempt} code=${details.code || 'unknown'} duration=${details.durationMs}ms`,
      { cause: details.cause },
    );
    this.name = 'JiraTransportError';
    this.requestId = details.requestId;
    this.method = details.method;
    this.path = details.path;
    this.attempt = details.attempt;
    this.durationMs = details.durationMs;
    this.code = details.code;
  }
}

function getErrorDetails(error: unknown): {
  name: string;
  code?: string;
  message: string;
  syscall?: string;
} {
  const outer = typeof error === 'object' && error !== null
    ? error as {
      name?: string;
      code?: string;
      message?: string;
      syscall?: string;
      cause?: { code?: string; syscall?: string };
    }
    : undefined;
  const message = outer?.message || String(error);
  return {
    name: outer?.name || 'Error',
    code: outer?.code || outer?.cause?.code,
    message: redactSensitiveErrorText(message),
    syscall: outer?.syscall || outer?.cause?.syscall,
  };
}

function redactSensitiveErrorText(message: string): string {
  return message
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/\?[^\s"'<>]*/g, '?[redacted]')
    .replace(/\b(authorization|cookie|token|api[_-]?key|password|secret)\s*[:=]\s*[^\r\n,;]+/gi, '$1=[redacted]');
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function fetchJiraResponse(
  url: string,
  options: JiraRequestOptions = {},
  dependencies: JiraTransportDependencies = {},
): Promise<Response> {
  const { operationType, ...fetchOptions } = options;
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const requestId = randomUUID();
  const path = new URL(url).pathname;
  const canRetry = operationType !== undefined && RETRYABLE_OPERATIONS.has(operationType);
  const fetchImpl = dependencies.fetchImpl || globalThis.fetch;
  const wait = dependencies.wait || delay;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const startedAt = new Date();
    const startedAtMs = Date.now();
    console.info('[JIRA-REQUEST]', JSON.stringify({
      requestId,
      method,
      path,
      attempt,
      startedAt: startedAt.toISOString(),
    }));

    try {
      const response = await fetchImpl(url, fetchOptions);
      const durationMs = Date.now() - startedAtMs;
      const event = response.ok ? '[JIRA-RESPONSE]' : '[JIRA-HTTP-ERROR]';
      const details: Record<string, string | number> = {
        requestId,
        method,
        path,
        attempt,
        status: response.status,
        durationMs,
      };
      console.info(event, JSON.stringify(details));
      return response;
    } catch (error) {
      const durationMs = Date.now() - startedAtMs;
      const errorDetails = getErrorDetails(error);
      console.error('[JIRA-TRANSPORT-ERROR]', JSON.stringify({
        requestId,
        method,
        path,
        attempt,
        durationMs,
        errorName: errorDetails.name,
        errorCode: errorDetails.code,
        errorMessage: errorDetails.message,
        syscall: errorDetails.syscall,
      }));

      const shouldRetry = canRetry &&
        RETRYABLE_TRANSPORT_CODES.has(errorDetails.code || '') &&
        attempt < MAX_ATTEMPTS;
      if (shouldRetry) {
        await wait(attempt * 2000 - 1000);
        continue;
      }

      throw new JiraTransportError({
        requestId,
        method,
        path,
        attempt,
        durationMs,
        code: errorDetails.code,
        cause: error,
      });
    }
  }

  throw new Error('Unreachable Jira transport retry state.');
}
