import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  DEFAULT_MAX_REMEDIATION_ATTEMPTS,
  executeRemediations,
  getMaxRemediationAttempts,
  RemediationExecutionClient,
  RemediationIssue,
} from './remediation-executor';
import { loadWorkflowState, saveWorkflowState } from './workflow-state';

class FakeRemediationClient implements RemediationExecutionClient {
  readonly issues: RemediationIssue[];
  readonly events: string[] = [];
  readonly comments = new Set<string>();
  readonly commentBodies = new Map<string, string>();
  readonly attachments = new Set<string>();
  readonly labels = new Map<string, Set<string>>();
  transitionFailuresRemaining = 0;
  escalationTransitionAvailable = true;

  constructor(issues: RemediationIssue[]) {
    this.issues = issues.map((issue) => ({ ...issue }));
  }

  async listIssues(): Promise<RemediationIssue[]> {
    return this.issues
      .map((issue) => ({ ...issue }));
  }

  async updateDescription(issueKey: string, description: string): Promise<void> {
    const issue = this.issues.find((candidate) => candidate.key === issueKey);
    assert.ok(issue);
    issue.description = description;
    this.events.push(`update:${issueKey}`);
  }

  async addComment(issueKey: string, marker: string, comment: string): Promise<void> {
    if (this.comments.has(marker)) return;
    this.comments.add(marker);
    this.commentBodies.set(marker, comment);
    this.events.push(`comment:${issueKey}`);
  }

  async addLabel(issueKey: string, label: string): Promise<void> {
    const labels = this.labels.get(issueKey) || new Set<string>();
    labels.add(label);
    this.labels.set(issueKey, labels);
    this.events.push(`label:${issueKey}:${label}`);
  }

  async attachResult(issueKey: string, filePath: string, filename: string): Promise<void> {
    assert.ok(fs.existsSync(filePath));
    const identity = `${issueKey}:${filename}`;
    if (this.attachments.has(identity)) return;
    this.attachments.add(identity);
    this.events.push(`attach:${issueKey}`);
  }

  async transitionToDone(issueKey: string): Promise<boolean> {
    if (this.transitionFailuresRemaining > 0) {
      this.transitionFailuresRemaining -= 1;
      this.events.push(`transition-failed:${issueKey}`);
      return false;
    }
    const issue = this.issues.find((candidate) => candidate.key === issueKey);
    assert.ok(issue);
    issue.status = 'Done';
    issue.statusCategory = 'Done';
    this.events.push(`done:${issueKey}`);
    return true;
  }

  async transitionToEscalated(issueKey: string): Promise<boolean> {
    this.events.push(`escalate-transition:${issueKey}`);
    if (!this.escalationTransitionAvailable) return false;
    const issue = this.issues.find((candidate) => candidate.key === issueKey);
    assert.ok(issue);
    issue.status = 'Escalated';
    issue.statusCategory = 'In Progress';
    return true;
  }
}

function makeIssue(key: string, createdAt: string): RemediationIssue {
  return {
    key,
    summary: `Remediation - ${key}`,
    description: `Implement the fix for ${key}.`,
    status: 'Open',
    statusCategory: 'To Do',
    createdAt,
  };
}

function makeCommandRunner(
  rootDirectory: string,
  events: string[],
  outcomes: { playwright?: boolean; playwrightFails?: number; qwen?: boolean } = {},
): (command: string) => Promise<{ ok: boolean; output: string }> {
  let playwrightRuns = 0;
  return async (command) => {
    if (command.startsWith('npx.cmd ts-node agent/ask-qwen.ts ')) {
      const taskMatch = command.match(/--task "([^"]+)"/);
      const summaryMatch = command.match(/--summary "([^"]+)"/);
      assert.ok(taskMatch);
      assert.ok(summaryMatch);
      const taskFile = path.resolve(rootDirectory, taskMatch[1].replace(/\//g, path.sep));
      const task = fs.readFileSync(taskFile, 'utf-8');
      assert.ok(task.includes('Implement the fix for'));
      events.push(`qwen:${task.match(/Remediation Jira issue: (.+)/)?.[1]}`);
      if (outcomes.qwen !== false) {
        const summaryFile = path.resolve(rootDirectory, summaryMatch[1].replace(/\//g, path.sep));
        fs.mkdirSync(path.dirname(summaryFile), { recursive: true });
        fs.writeFileSync(
          summaryFile,
          '# Qwen Execution Report\n\n## Files Written\n- `tests/example.spec.ts`\n',
          'utf-8',
        );
      }
      return { ok: outcomes.qwen !== false, output: 'Qwen invocation output' };
    }

    assert.strictEqual(command, 'npx.cmd playwright test');
    const issue = events.filter((event) => event.startsWith('qwen:')).slice(-1)[0].slice(5);
    events.push(`playwright:${issue}`);
    playwrightRuns += 1;
    return {
      ok: outcomes.playwrightFails === undefined
        ? outcomes.playwright !== false
        : playwrightRuns > outcomes.playwrightFails,
      output: outcomes.playwright === false ||
        (outcomes.playwrightFails !== undefined && playwrightRuns <= outcomes.playwrightFails)
        ? 'Playwright failed'
        : 'Playwright passed',
    };
  };
}

async function runThreeIssueSequence(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-1', 'workflow-state.json');
  const state = loadWorkflowState(statePath, 'KAN-1');
  const client = new FakeRemediationClient([
    makeIssue('RM-003', '2026-03-03T00:00:00.000Z'),
    makeIssue('RM-001', '2026-03-01T00:00:00.000Z'),
    makeIssue('RM-002', '2026-03-02T00:00:00.000Z'),
  ]);
  const commandEvents: string[] = [];
  const commandRunner = makeCommandRunner(rootDirectory, commandEvents);

  const processed = await executeRemediations({
    parentKey: 'KAN-1',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: commandRunner,
  });

  assert.deepStrictEqual(processed, ['RM-001', 'RM-002', 'RM-003']);
  assert.deepStrictEqual(commandEvents, [
    'qwen:RM-001',
    'playwright:RM-001',
    'qwen:RM-002',
    'playwright:RM-002',
    'qwen:RM-003',
    'playwright:RM-003',
  ]);
  assert.deepStrictEqual(
    client.events.filter((event) => event.startsWith('done:')),
    ['done:RM-001', 'done:RM-002', 'done:RM-003'],
  );
  assert.strictEqual(state.stages.REMEDIATION_EXECUTION.status, 'completed');
  assert.strictEqual(state.stages.REMEDIATION_VERIFICATION.status, 'completed');
  assert.strictEqual(state.stages.REMEDIATION_ESCALATED.status, 'completed');

  await executeRemediations({
    parentKey: 'KAN-1',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: commandRunner,
  });
  assert.strictEqual(commandEvents.length, 6, 'closed remediation issues must not be generated or verified again');
}

async function runFailureBlocksLaterIssues(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-2', 'workflow-state.json');
  let state = loadWorkflowState(statePath, 'KAN-2');
  const client = new FakeRemediationClient([
    makeIssue('RM-011', '2026-03-01T00:00:00.000Z'),
    makeIssue('RM-012', '2026-03-02T00:00:00.000Z'),
  ]);
  const commandEvents: string[] = [];
  const failedRunner = makeCommandRunner(rootDirectory, commandEvents, { playwright: false });

  await assert.rejects(
    executeRemediations({
      parentKey: 'KAN-2',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: failedRunner,
    }),
    /failed verification/,
  );
  assert.deepStrictEqual(commandEvents, ['qwen:RM-011', 'playwright:RM-011']);
  assert.strictEqual(client.issues[0].status, 'Open');
  assert.strictEqual(client.issues[1].status, 'Open');
  assert.ok(client.attachments.has('RM-011:remediation-RM-011-attempt-1.md'));
  assert.strictEqual(state.stages.REMEDIATION_VERIFICATION.status, 'failed');

  state = loadWorkflowState(statePath, 'KAN-2');
  assert.strictEqual(
    (state.data.remediationExecution as Record<string, { status: string }>)['RM-011'].status,
    'failed',
  );
  const successfulRunner = makeCommandRunner(rootDirectory, commandEvents);
  await executeRemediations({
    parentKey: 'KAN-2',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: successfulRunner,
  });
  assert.deepStrictEqual(commandEvents, [
    'qwen:RM-011',
    'playwright:RM-011',
    'qwen:RM-011',
    'playwright:RM-011',
    'qwen:RM-012',
    'playwright:RM-012',
  ]);
  assert.deepStrictEqual(client.issues.map((issue) => issue.status), ['Done', 'Done']);
  assert.ok(client.issues[0].description.includes('QA-FACTORY-REMEDIATION-FAILED:RM-011:ATTEMPT:1'));
  assert.ok(client.issues[0].description.includes('QA-FACTORY-REMEDIATION-VERIFIED:RM-011:ATTEMPT:2'));
  assert.ok(client.issues[0].description.includes('tests/example.spec.ts'));
}

async function verifySingleActiveExecution(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-3', 'workflow-state.json');
  const state = loadWorkflowState(statePath, 'KAN-3');
  const client = new FakeRemediationClient([makeIssue('RM-021', '2026-03-01T00:00:00.000Z')]);
  let announceQwenStarted: () => void = () => undefined;
  let releaseQwen: () => void = () => undefined;
  const qwenStarted = new Promise<void>((resolve) => {
    announceQwenStarted = resolve;
  });
  const qwenGate = new Promise<void>((resolve) => {
    releaseQwen = resolve;
  });
  const firstExecution = executeRemediations({
    parentKey: 'KAN-3',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: async (command) => {
      if (command.startsWith('npx.cmd ts-node agent/ask-qwen.ts ')) {
        const summaryFile = command.match(/--summary "([^"]+)"/)?.[1];
        assert.ok(summaryFile);
        announceQwenStarted();
        await qwenGate;
        const absoluteSummary = path.resolve(rootDirectory, summaryFile.replace(/\//g, path.sep));
        fs.mkdirSync(path.dirname(absoluteSummary), { recursive: true });
        fs.writeFileSync(absoluteSummary, '# Qwen Execution Report\n\n- `tests/example.spec.ts`\n', 'utf-8');
        return { ok: true, output: 'Qwen output' };
      }
      return { ok: true, output: 'Playwright passed' };
    },
  });

  await qwenStarted;
  await assert.rejects(
    executeRemediations({
      parentKey: 'KAN-99',
      rootDirectory,
      statePath: path.join(rootDirectory, 'artifacts', 'kan-99', 'workflow-state.json'),
      state: loadWorkflowState(
        path.join(rootDirectory, 'artifacts', 'kan-99', 'workflow-state.json'),
        'KAN-99',
      ),
      client,
      runCommand: async () => ({ ok: true, output: '' }),
    }),
    /Another remediation execution is active/,
  );
  releaseQwen();
  await firstExecution;
}

async function qwenFailureStillRunsPlaywright(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-4', 'workflow-state.json');
  const state = loadWorkflowState(statePath, 'KAN-4');
  const client = new FakeRemediationClient([makeIssue('RM-031', '2026-03-01T00:00:00.000Z')]);
  const commandEvents: string[] = [];

  await assert.rejects(
    executeRemediations({
      parentKey: 'KAN-4',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: makeCommandRunner(rootDirectory, commandEvents, { qwen: false }),
    }),
    /failed verification/,
  );
  assert.deepStrictEqual(commandEvents, ['qwen:RM-031', 'playwright:RM-031']);
  assert.strictEqual(client.issues[0].status, 'Open');

  await executeRemediations({
    parentKey: 'KAN-4',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: makeCommandRunner(rootDirectory, commandEvents),
  });
  assert.deepStrictEqual(commandEvents, [
    'qwen:RM-031',
    'playwright:RM-031',
    'qwen:RM-031',
    'playwright:RM-031',
  ]);
  assert.strictEqual(client.issues[0].status, 'Done');
}

async function verifiedWorkResumesWithoutRegeneration(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-5', 'workflow-state.json');
  let state = loadWorkflowState(statePath, 'KAN-5');
  const client = new FakeRemediationClient([makeIssue('RM-041', '2026-03-01T00:00:00.000Z')]);
  client.transitionFailuresRemaining = 1;
  const commandEvents: string[] = [];

  await assert.rejects(
    executeRemediations({
      parentKey: 'KAN-5',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: makeCommandRunner(rootDirectory, commandEvents),
    }),
    /could not be transitioned to Done/,
  );
  assert.strictEqual(
    (state.data.remediationExecution as Record<string, { status: string }>)['RM-041'].status,
    'verified',
  );

  state = loadWorkflowState(statePath, 'KAN-5');
  await executeRemediations({
    parentKey: 'KAN-5',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: makeCommandRunner(rootDirectory, commandEvents),
  });
  assert.deepStrictEqual(commandEvents, ['qwen:RM-041', 'playwright:RM-041']);
  assert.strictEqual(client.issues[0].status, 'Done');
}

async function staleLockIsReclaimed(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-6', 'workflow-state.json');
  const lockPath = path.join(rootDirectory, 'artifacts', 'remediation-execution.lock');
  const state = loadWorkflowState(statePath, 'KAN-6');
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  fs.writeFileSync(
    lockPath,
    JSON.stringify({ pid: 2147483647, token: 'interrupted-process' }),
    'utf-8',
  );
  await executeRemediations({
    parentKey: 'KAN-6',
    rootDirectory,
    statePath,
    state,
    client: new FakeRemediationClient([]),
    runCommand: async () => {
      throw new Error('No command should be run when there are no open issues.');
    },
  });
  assert.strictEqual(fs.existsSync(lockPath), false);
}

async function succeedsAfterThreeAttempts(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-7', 'workflow-state.json');
  const client = new FakeRemediationClient([makeIssue('RM-051', '2026-03-01T00:00:00.000Z')]);
  const commandEvents: string[] = [];
  const runner = makeCommandRunner(rootDirectory, commandEvents, { playwrightFails: 2 });
  let state = loadWorkflowState(statePath, 'KAN-7');

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    await assert.rejects(
      executeRemediations({
        parentKey: 'KAN-7',
        rootDirectory,
        statePath,
        state,
        client,
        runCommand: runner,
      }),
      /failed verification/,
    );
    state = loadWorkflowState(statePath, 'KAN-7');
  }

  await executeRemediations({
    parentKey: 'KAN-7',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: runner,
  });

  const record = (state.data.remediationExecution as Record<string, {
    status: string;
    totalAttempts: number;
    firstAttemptAt?: string;
    lastAttemptAt?: string;
    lastFailureReason?: string;
    currentStatus: string;
  }>)['RM-051'];
  assert.strictEqual(record.totalAttempts, 3);
  assert.strictEqual(record.status, 'closed');
  assert.strictEqual(record.currentStatus, 'closed');
  assert.ok(record.firstAttemptAt);
  assert.ok(record.lastAttemptAt);
  assert.ok(record.lastFailureReason?.includes('Playwright verification failed'));
  assert.deepStrictEqual(commandEvents, [
    'qwen:RM-051', 'playwright:RM-051',
    'qwen:RM-051', 'playwright:RM-051',
    'qwen:RM-051', 'playwright:RM-051',
  ]);
  assert.strictEqual(client.issues[0].status, 'Done');
}

async function escalatesAtDefaultLimitAndSkipsOnRerun(rootDirectory: string): Promise<void> {
  const previousLimit = process.env.MAX_REMEDIATION_ATTEMPTS;
  process.env.MAX_REMEDIATION_ATTEMPTS = String(DEFAULT_MAX_REMEDIATION_ATTEMPTS);
  try {
    const statePath = path.join(rootDirectory, 'artifacts', 'kan-8', 'workflow-state.json');
    let state = loadWorkflowState(statePath, 'KAN-8');
    const client = new FakeRemediationClient([makeIssue('RM-061', '2026-03-01T00:00:00.000Z')]);
    const commandEvents: string[] = [];
    const runner = makeCommandRunner(rootDirectory, commandEvents, { playwright: false });

    for (let attempt = 1; attempt < DEFAULT_MAX_REMEDIATION_ATTEMPTS; attempt += 1) {
      await assert.rejects(
        executeRemediations({
          parentKey: 'KAN-8',
          rootDirectory,
          statePath,
          state,
          client,
          runCommand: runner,
        }),
        /failed verification/,
      );
      state = loadWorkflowState(statePath, 'KAN-8');
    }

    await executeRemediations({
      parentKey: 'KAN-8',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: runner,
    });

    const record = (state.data.remediationExecution as Record<string, {
      status: string;
      currentStatus: string;
      totalAttempts: number;
      firstAttemptAt?: string;
      lastAttemptAt?: string;
      lastFailureReason?: string;
      escalationReason?: string;
      escalationDisposition?: string;
    }>)['RM-061'];
    assert.strictEqual(record.totalAttempts, DEFAULT_MAX_REMEDIATION_ATTEMPTS);
    assert.strictEqual(record.status, 'escalated');
    assert.strictEqual(record.currentStatus, 'escalated');
    assert.ok(record.firstAttemptAt);
    assert.ok(record.lastAttemptAt);
    assert.ok(record.lastFailureReason?.includes('Playwright verification failed'));
    assert.ok(record.escalationReason?.includes('Maximum remediation attempts'));
    assert.strictEqual(record.escalationDisposition, 'transitioned');
    assert.strictEqual(client.issues[0].status, 'Escalated');
    assert.ok(client.labels.get('RM-061')?.has('qa-remediation-escalated'));
    assert.ok(client.commentBodies.get('QA-FACTORY-REMEDIATION-ESCALATED:RM-061')
      ?.includes(`Attempts: ${DEFAULT_MAX_REMEDIATION_ATTEMPTS}/${DEFAULT_MAX_REMEDIATION_ATTEMPTS}`));
    assert.strictEqual(commandEvents.length, DEFAULT_MAX_REMEDIATION_ATTEMPTS * 2);

    state = loadWorkflowState(statePath, 'KAN-8');
    await executeRemediations({
      parentKey: 'KAN-8',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: async () => {
        throw new Error('Escalated issues must not invoke Qwen or Playwright again.');
      },
    });
    assert.strictEqual(commandEvents.length, DEFAULT_MAX_REMEDIATION_ATTEMPTS * 2);
    assert.strictEqual(
      (state.data.remediationExecution as Record<string, { totalAttempts: number }>)['RM-061'].totalAttempts,
      DEFAULT_MAX_REMEDIATION_ATTEMPTS,
    );
  } finally {
    if (previousLimit === undefined) delete process.env.MAX_REMEDIATION_ATTEMPTS;
    else process.env.MAX_REMEDIATION_ATTEMPTS = previousLimit;
  }
}

async function escalationWithoutTransitionLeavesIssueOpen(rootDirectory: string): Promise<void> {
  const previousLimit = process.env.MAX_REMEDIATION_ATTEMPTS;
  process.env.MAX_REMEDIATION_ATTEMPTS = '1';
  try {
    const statePath = path.join(rootDirectory, 'artifacts', 'kan-9', 'workflow-state.json');
    const state = loadWorkflowState(statePath, 'KAN-9');
    const client = new FakeRemediationClient([makeIssue('RM-071', '2026-03-01T00:00:00.000Z')]);
    client.escalationTransitionAvailable = false;
    const commandEvents: string[] = [];

    await executeRemediations({
      parentKey: 'KAN-9',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: makeCommandRunner(rootDirectory, commandEvents, { playwright: false }),
    });

    const record = (state.data.remediationExecution as Record<string, {
      status: string;
      escalationDisposition?: string;
    }>)['RM-071'];
    assert.strictEqual(record.status, 'escalated');
    assert.strictEqual(record.escalationDisposition, 'labelled');
    assert.strictEqual(client.issues[0].status, 'Open');
    assert.ok(client.labels.get('RM-071')?.has('qa-remediation-escalated'));
    assert.ok(client.commentBodies.get('QA-FACTORY-REMEDIATION-ESCALATED:RM-071')
      ?.includes('Last execution result:'));
    assert.strictEqual(commandEvents.length, 2);
  } finally {
    if (previousLimit === undefined) delete process.env.MAX_REMEDIATION_ATTEMPTS;
    else process.env.MAX_REMEDIATION_ATTEMPTS = previousLimit;
  }
}

async function interruptedQwenResumesWithinSameAttempt(rootDirectory: string): Promise<void> {
  const statePath = path.join(rootDirectory, 'artifacts', 'kan-10', 'workflow-state.json');
  const state = loadWorkflowState(statePath, 'KAN-10');
  state.data.remediationExecution = {
    'RM-081': {
      issueKey: 'RM-081',
      status: 'qwen_running',
      currentStatus: 'qwen_running',
      totalAttempts: 1,
      attempts: 1,
      firstAttemptAt: '2026-03-01T00:00:00.000Z',
      lastAttemptAt: '2026-03-01T00:00:00.000Z',
      updatedAt: '2026-03-01T00:00:00.000Z',
    },
  };
  saveWorkflowState(statePath, state);
  const client = new FakeRemediationClient([makeIssue('RM-081', '2026-03-01T00:00:00.000Z')]);
  const commandEvents: string[] = [];

  await executeRemediations({
    parentKey: 'KAN-10',
    rootDirectory,
    statePath,
    state,
    client,
    runCommand: makeCommandRunner(rootDirectory, commandEvents),
  });

  const record = (state.data.remediationExecution as Record<string, {
    totalAttempts: number;
    status: string;
  }>)['RM-081'];
  assert.strictEqual(record.totalAttempts, 1, 'resuming Qwen must not count as a new attempt');
  assert.strictEqual(record.status, 'closed');
  assert.deepStrictEqual(commandEvents, ['qwen:RM-081', 'playwright:RM-081']);
}

async function interruptedFinalQwenAttemptEscalatesWithoutAnotherInvocation(
  rootDirectory: string,
): Promise<void> {
  const previousLimit = process.env.MAX_REMEDIATION_ATTEMPTS;
  process.env.MAX_REMEDIATION_ATTEMPTS = String(DEFAULT_MAX_REMEDIATION_ATTEMPTS);
  try {
    const statePath = path.join(rootDirectory, 'artifacts', 'kan-11', 'workflow-state.json');
    const state = loadWorkflowState(statePath, 'KAN-11');
    state.data.remediationExecution = {
      'RM-091': {
        issueKey: 'RM-091',
        status: 'qwen_running',
        currentStatus: 'qwen_running',
        totalAttempts: DEFAULT_MAX_REMEDIATION_ATTEMPTS,
        attempts: DEFAULT_MAX_REMEDIATION_ATTEMPTS,
        firstAttemptAt: '2026-03-01T00:00:00.000Z',
        lastAttemptAt: '2026-03-05T00:00:00.000Z',
        qwenSummaryFile: 'artifacts/kan-11/remediation-execution/rm-091/attempt-005/qwen-summary.md',
        qwenOutputFile: 'artifacts/kan-11/remediation-execution/rm-091/attempt-005/qwen-output.txt',
        updatedAt: '2026-03-05T00:00:00.000Z',
      },
    };
    saveWorkflowState(statePath, state);
    const client = new FakeRemediationClient([makeIssue('RM-091', '2026-03-01T00:00:00.000Z')]);
    client.escalationTransitionAvailable = false;
    const commandEvents: string[] = [];

    await executeRemediations({
      parentKey: 'KAN-11',
      rootDirectory,
      statePath,
      state,
      client,
      runCommand: async (command) => {
        assert.strictEqual(command, 'npx.cmd playwright test');
        commandEvents.push(command);
        return { ok: false, output: 'Playwright failed after interrupted final Qwen attempt.' };
      },
    });

    const record = (state.data.remediationExecution as Record<string, {
      totalAttempts: number;
      status: string;
      lastFailureReason?: string;
    }>)['RM-091'];
    assert.strictEqual(record.totalAttempts, DEFAULT_MAX_REMEDIATION_ATTEMPTS);
    assert.strictEqual(record.status, 'escalated');
    assert.ok(record.lastFailureReason?.includes('Playwright verification failed'));
    assert.deepStrictEqual(commandEvents, ['npx.cmd playwright test']);
    assert.ok(client.labels.get('RM-091')?.has('qa-remediation-escalated'));
  } finally {
    if (previousLimit === undefined) delete process.env.MAX_REMEDIATION_ATTEMPTS;
    else process.env.MAX_REMEDIATION_ATTEMPTS = previousLimit;
  }
}

async function main() {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'remediation-executor-'));
  const previousLimit = process.env.MAX_REMEDIATION_ATTEMPTS;
  delete process.env.MAX_REMEDIATION_ATTEMPTS;
  try {
    assert.strictEqual(getMaxRemediationAttempts(), DEFAULT_MAX_REMEDIATION_ATTEMPTS);
    process.env.MAX_REMEDIATION_ATTEMPTS = String(DEFAULT_MAX_REMEDIATION_ATTEMPTS);
    await runThreeIssueSequence(temporaryDirectory);
    await runFailureBlocksLaterIssues(temporaryDirectory);
    await verifySingleActiveExecution(temporaryDirectory);
    await qwenFailureStillRunsPlaywright(temporaryDirectory);
    await verifiedWorkResumesWithoutRegeneration(temporaryDirectory);
    await staleLockIsReclaimed(temporaryDirectory);
    await succeedsAfterThreeAttempts(temporaryDirectory);
    await escalatesAtDefaultLimitAndSkipsOnRerun(temporaryDirectory);
    await escalationWithoutTransitionLeavesIssueOpen(temporaryDirectory);
    await interruptedQwenResumesWithinSameAttempt(temporaryDirectory);
    await interruptedFinalQwenAttemptEscalatesWithoutAnotherInvocation(temporaryDirectory);
    console.log('Remediation executor tests passed: sequencing, retry limits, escalation, resume, and lock.');
  } finally {
    if (previousLimit === undefined) delete process.env.MAX_REMEDIATION_ATTEMPTS;
    else process.env.MAX_REMEDIATION_ATTEMPTS = previousLimit;
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
