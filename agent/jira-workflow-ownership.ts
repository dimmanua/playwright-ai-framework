import * as fs from 'fs';
import * as path from 'path';
import {
  createWorkflowState,
  executionWorkflowStatePath,
  loadWorkflowState,
  saveWorkflowState,
  WorkflowRetirementClassification,
  WorkflowState,
} from './workflow-state';

export interface ActiveJiraStory {
  id: string;
  key: string;
  summary: string;
  status: string;
}

export interface ActiveWorkflowPointer {
  version: 1;
  executionId: string;
  story: ActiveJiraStory;
  statePath: string;
  startedAt: string;
  updatedAt: string;
  status: 'active';
}

const WORKFLOW_ROOT = path.join('artifacts', 'workflows');
const POINTER_PATH = path.join(WORKFLOW_ROOT, 'active-execution.json');
const LOCK_PATH = path.join(WORKFLOW_ROOT, 'ownership.lock');

export function acquireWorkflowOwnershipLock(): () => void {
  fs.mkdirSync(WORKFLOW_ROOT, { recursive: true });
  let descriptor: number;
  try {
    descriptor = fs.openSync(LOCK_PATH, 'wx');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    let owner: { pid?: number } = {};
    try { owner = JSON.parse(fs.readFileSync(LOCK_PATH, 'utf-8')); } catch { /* stale/corrupt lock is handled below */ }
    let ownerAlive = false;
    if (owner.pid) {
      try { process.kill(owner.pid, 0); ownerAlive = true; } catch { ownerAlive = false; }
    }
    if (ownerAlive) throw new Error(`[Ownership] Another Jira workflow is active (PID ${owner.pid}).`);
    fs.unlinkSync(LOCK_PATH);
    descriptor = fs.openSync(LOCK_PATH, 'wx');
  }
  fs.writeFileSync(descriptor, JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }));
  fs.closeSync(descriptor);
  return () => { if (fs.existsSync(LOCK_PATH)) fs.unlinkSync(LOCK_PATH); };
}

export function activeWorkflowPointerPath(): string {
  return POINTER_PATH;
}

export function readActiveWorkflow(): ActiveWorkflowPointer | undefined {
  if (!fs.existsSync(POINTER_PATH)) return undefined;
  const parsed = JSON.parse(fs.readFileSync(POINTER_PATH, 'utf-8')) as ActiveWorkflowPointer;
  if (parsed.version !== 1 || parsed.status !== 'active' || !parsed.executionId || !parsed.story?.id || !parsed.story?.key || !parsed.statePath) {
    throw new Error('[Ownership] Active workflow pointer is invalid.');
  }
  // Recover safely if a process stopped after persisting retirement but before clearing the pointer.
  if (fs.existsSync(parsed.statePath)) {
    const state = loadWorkflowState(parsed.statePath, parsed.story.key);
    if (state.executionId === parsed.executionId && state.outcome === 'RETIRED') {
      fs.unlinkSync(POINTER_PATH);
      return undefined;
    }
  }
  return parsed;
}

export function beginOrResumeWorkflow(story: ActiveJiraStory): {
  state: WorkflowState;
  statePath: string;
  resumed: boolean;
} {
  fs.mkdirSync(WORKFLOW_ROOT, { recursive: true });
  const current = readActiveWorkflow();
  if (current?.status === 'active' && current.story.id !== story.id) {
    throw new Error(
      `[Ownership] Cannot assign ${story.key}; active execution ${current.executionId} owns ${current.story.key}. Complete or explicitly recover that execution first.`,
    );
  }
  if (current?.status === 'active' && current.story.id === story.id) {
    if (!fs.existsSync(current.statePath)) throw new Error('[Ownership] Active execution state is missing.');
    const state = loadWorkflowState(current.statePath, story.key);
    state.data.activeJiraStory = story;
    saveWorkflowState(current.statePath, state);
    current.story = story;
    current.updatedAt = new Date().toISOString();
    fs.writeFileSync(POINTER_PATH, `${JSON.stringify(current, null, 2)}\n`, 'utf-8');
    return { state, statePath: current.statePath, resumed: true };
  }

  const state = createWorkflowState(story.key);
  state.data.activeJiraStory = story;
  // Pin the generation strategy at acquisition. Existing executions never change strategy on resume.
  state.data.generatedSpecStrategy = 'bounded-v1';
  const statePath = executionWorkflowStatePath(state.executionId);
  saveWorkflowState(statePath, state);
  const timestamp = new Date().toISOString();
  const pointer: ActiveWorkflowPointer = {
    version: 1,
    executionId: state.executionId,
    story,
    statePath,
    startedAt: timestamp,
    updatedAt: timestamp,
    status: 'active',
  };
  fs.writeFileSync(POINTER_PATH, `${JSON.stringify(pointer, null, 2)}\n`, 'utf-8');
  return { state, statePath, resumed: false };
}

export function completeActiveWorkflow(executionId: string): void {
  const current = readActiveWorkflow();
  if (!current || current.executionId !== executionId) return;
  fs.unlinkSync(POINTER_PATH);
}

export function retireActiveWorkflow(
  executionId: string,
  reason: string,
  evidencePath: string,
  classification: WorkflowRetirementClassification = 'READINESS_FAIL',
): { story: ActiveJiraStory; statePath: string; retirementRecordPath: string } {
  const current = readActiveWorkflow();
  if (!current || current.executionId !== executionId) {
    throw new Error(`[Ownership] Cannot retire ${executionId}: it is not the active execution.`);
  }
  if (!reason.trim()) throw new Error('[Retirement] A non-empty retirement reason is required.');
  const resolvedEvidencePath = path.resolve(evidencePath);
  if (!fs.existsSync(resolvedEvidencePath)) throw new Error(`[Retirement] Evidence not found: ${resolvedEvidencePath}`);
  const evidence = fs.readFileSync(resolvedEvidencePath, 'utf-8');
  if (!evidence.includes(current.story.key) || !evidence.includes(current.executionId)) {
    throw new Error('[Retirement] Evidence must identify the active Story and executionId.');
  }
  if (classification === 'READINESS_FAIL' && !/Readiness decision:\s*FAIL/i.test(evidence)) {
    throw new Error('[Retirement] READINESS_FAIL evidence must document "Readiness decision: FAIL".');
  }
  if (classification === 'ARCHITECTURE_SUPERSEDED' &&
    (!/Retirement classification:\s*ARCHITECTURE_SUPERSEDED/i.test(evidence) ||
      !/Superseded by:\s*bounded-v1/i.test(evidence) ||
      !/Supersession rationale:/i.test(evidence))) {
    throw new Error('[Retirement] Architecture evidence must declare its classification, bounded-v1 replacement, and supersession rationale.');
  }
  if (!['READINESS_FAIL', 'ARCHITECTURE_SUPERSEDED'].includes(classification)) {
    throw new Error(`[Retirement] Unsupported retirement classification: ${classification}`);
  }

  const state = loadWorkflowState(current.statePath, current.story.key);
  if (state.executionId !== executionId || state.issueKey !== current.story.key) {
    throw new Error('[Retirement] Active pointer and workflow state ownership do not match.');
  }
  const retiredAt = new Date().toISOString();
  state.outcome = 'RETIRED';
  state.retiredAt = retiredAt;
  state.retirementReason = reason.trim();
  state.retirementClassification = classification;
  state.retirementEvidence = path.relative(process.cwd(), resolvedEvidencePath).replace(/\\/g, '/');
  saveWorkflowState(current.statePath, state);

  const retirementRecordPath = path.join(path.dirname(current.statePath), 'retirement-record.json');
  fs.writeFileSync(retirementRecordPath, `${JSON.stringify({
    version: 2,
    outcome: 'RETIRED',
    classification,
    executionId,
    story: current.story,
    statePath: current.statePath,
    retiredAt,
    reason: state.retirementReason,
    evidencePath: state.retirementEvidence,
    originalPointer: current,
  }, null, 2)}\n`, 'utf-8');

  // The state and audit record are durable before ownership is released.
  fs.unlinkSync(POINTER_PATH);
  return { story: current.story, statePath: current.statePath, retirementRecordPath };
}

export function refreshActiveWorkflowStory(story: ActiveJiraStory): void {
  const current = readActiveWorkflow();
  if (!current || current.story.id !== story.id) return;
  current.story = story;
  current.updatedAt = new Date().toISOString();
  fs.writeFileSync(POINTER_PATH, `${JSON.stringify(current, null, 2)}\n`, 'utf-8');
  if (fs.existsSync(current.statePath)) {
    const state = loadWorkflowState(current.statePath, story.key);
    state.data.activeJiraStory = story;
    saveWorkflowState(current.statePath, state);
  }
}

export function activeWorkflowState(story: ActiveJiraStory): {
  state: WorkflowState;
  statePath: string;
  resumed: boolean;
} {
  const owned = resumeActiveWorkflow();
  if (owned.pointer.story.id !== story.id || owned.pointer.story.key !== story.key) {
    throw new Error(
      `[Ownership] Requested ${story.key} does not match active execution ${owned.pointer.executionId} Story ${owned.pointer.story.key}.`,
    );
  }
  if (JSON.stringify(owned.pointer.story) !== JSON.stringify(story)) refreshActiveWorkflowStory(story);
  owned.state.data.activeJiraStory = story;
  saveWorkflowState(owned.statePath, owned.state);
  return { state: owned.state, statePath: owned.statePath, resumed: true };
}

/** Resolve only the persisted active execution. This function never creates or reassigns ownership. */
export function resumeActiveWorkflow(): {
  pointer: ActiveWorkflowPointer;
  state: WorkflowState;
  statePath: string;
} {
  const pointer = readActiveWorkflow();
  if (!pointer || pointer.status !== 'active') {
    throw new Error('[Ownership] No active execution exists. Run jira:prepare to acquire a Story first.');
  }
  if (!fs.existsSync(pointer.statePath)) {
    throw new Error(`[Ownership] Active execution state is missing: ${pointer.statePath}`);
  }
  const expectedPath = path.resolve(executionWorkflowStatePath(pointer.executionId));
  if (path.resolve(pointer.statePath) !== expectedPath) {
    throw new Error('[Ownership] Active execution state path does not match its executionId.');
  }
  const state = loadWorkflowState(pointer.statePath, pointer.story.key);
  if (state.executionId !== pointer.executionId || state.issueKey !== pointer.story.key) {
    throw new Error('[Ownership] Active pointer and persisted workflow state identify different ownership.');
  }
  const stateStory = state.data.activeJiraStory as ActiveJiraStory | undefined;
  if (stateStory && stateStory.id !== pointer.story.id) {
    throw new Error('[Ownership] Active pointer Story ID does not match persisted workflow state.');
  }
  return { pointer, state, statePath: pointer.statePath };
}
