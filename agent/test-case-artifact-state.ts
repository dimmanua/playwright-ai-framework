import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { WorkflowState } from './workflow-state';

export interface TestCaseArtifactHashes {
  testCasesHash: string;
  coverageHash: string;
}

export interface TestCaseSourceHashes {
  requirements: string | null;
  siteMap: string | null;
  selectors: string | null;
}

export type TestCaseCandidateStatus =
  | 'GENERATED'
  | 'PENDING_REVIEW'
  | 'REQUIRES_REWORK'
  | 'APPROVED';

interface TestCaseArtifactCandidate extends TestCaseArtifactHashes {
  status: TestCaseCandidateStatus;
  iteration: number;
  updatedAt: string;
}

export interface TestCaseArtifactState {
  version: 1;
  executionId: string;
  generationProvenance: TestCaseArtifactHashes;
  sourceHashes: TestCaseSourceHashes;
  currentCandidate: TestCaseArtifactCandidate;
  approved?: TestCaseArtifactHashes & { iteration: number; approvedAt: string };
}

interface TestCaseGenerationMetadata extends TestCaseArtifactHashes {
  executionId?: string;
}

interface QaApprovalIterationEvidence {
  iteration: number;
  classification: string;
  contentHash: string;
}

interface QaApprovalEvidence {
  classification?: string;
  contentHash?: string;
  iterations?: QaApprovalIterationEvidence[];
}

const SOURCE_FILES: Record<keyof TestCaseSourceHashes, string> = {
  requirements: 'jira-requirements.md',
  siteMap: 'site-map.json',
  selectors: 'selectors.json',
};

function hashFile(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function hashTestCaseSourceArtifacts(artifactDirectory: string): TestCaseSourceHashes {
  const hashes = {} as TestCaseSourceHashes;
  for (const [key, fileName] of Object.entries(SOURCE_FILES) as Array<[keyof TestCaseSourceHashes, string]>) {
    const filePath = path.join(artifactDirectory, fileName);
    hashes[key] = fs.existsSync(filePath) ? hashFile(filePath) : null;
  }
  return hashes;
}

function sameHashes(left: TestCaseArtifactHashes, right: TestCaseArtifactHashes): boolean {
  return left.testCasesHash === right.testCasesHash && left.coverageHash === right.coverageHash;
}

function sameSourceHashes(left: TestCaseSourceHashes, right: TestCaseSourceHashes): boolean {
  return left.requirements === right.requirements &&
    left.siteMap === right.siteMap &&
    left.selectors === right.selectors;
}

function readGeneration(state: WorkflowState): TestCaseGenerationMetadata | undefined {
  const value = state.data.testCaseGeneration as Partial<TestCaseGenerationMetadata> | undefined;
  if (
    !value ||
    value.executionId !== state.executionId ||
    typeof value.testCasesHash !== 'string' ||
    typeof value.coverageHash !== 'string'
  ) return undefined;
  return value as TestCaseGenerationMetadata;
}

function readQaEvidence(state: WorkflowState): QaApprovalEvidence | undefined {
  const value = state.data.qaApprovalGate as Partial<QaApprovalEvidence> | undefined;
  return value && typeof value === 'object' ? value as QaApprovalEvidence : undefined;
}

function createArtifactState(
  state: WorkflowState,
  provenance: TestCaseArtifactHashes,
  candidate: TestCaseArtifactHashes,
  candidateStatus: TestCaseCandidateStatus,
  iteration: number,
  sourceHashes: TestCaseSourceHashes,
): TestCaseArtifactState {
  const artifactState: TestCaseArtifactState = {
    version: 1,
    executionId: state.executionId,
    generationProvenance: { ...provenance },
    sourceHashes: { ...sourceHashes },
    currentCandidate: {
      ...candidate,
      status: candidateStatus,
      iteration,
      updatedAt: new Date().toISOString(),
    },
  };
  if (candidateStatus === 'APPROVED') {
    artifactState.approved = {
      ...candidate,
      iteration,
      approvedAt: new Date().toISOString(),
    };
  }
  return artifactState;
}

export function initializeTestCaseArtifactState(
  state: WorkflowState,
  sourceHashes: TestCaseSourceHashes,
): TestCaseArtifactState {
  const generation = readGeneration(state);
  if (!generation) {
    throw new Error('[TEST CASE STATE] Cannot initialize artifact state without generation provenance.');
  }
  const hashes = {
    testCasesHash: generation.testCasesHash,
    coverageHash: generation.coverageHash,
  };
  const artifactState = createArtifactState(
    state,
    hashes,
    hashes,
    'GENERATED',
    0,
    sourceHashes,
  );
  state.data.testCaseArtifactState = artifactState;
  state.data.testCasesHash = hashes.testCasesHash;
  return artifactState;
}

export function recordTestCaseArtifactCandidate(
  state: WorkflowState,
  hashes: TestCaseArtifactHashes,
  status: TestCaseCandidateStatus,
  iteration: number,
): TestCaseArtifactState {
  const artifactState = state.data.testCaseArtifactState as TestCaseArtifactState | undefined;
  if (!artifactState || artifactState.version !== 1 || artifactState.executionId !== state.executionId) {
    throw new Error('[TEST CASE STATE] Cannot update a missing or incompatible artifact state.');
  }
  artifactState.currentCandidate = {
    ...hashes,
    status,
    iteration,
    updatedAt: new Date().toISOString(),
  };
  if (status === 'APPROVED') {
    artifactState.approved = {
      ...hashes,
      iteration,
      approvedAt: new Date().toISOString(),
    };
  } else {
    delete artifactState.approved;
  }
  state.data.testCasesHash = hashes.testCasesHash;
  state.data.qaApprovalCoverageHash = hashes.coverageHash;
  return artifactState;
}

function hasCurrentQaEvidence(
  state: WorkflowState,
  hashes: TestCaseArtifactHashes,
  status: TestCaseCandidateStatus,
  iteration: number,
): boolean {
  const evidence = readQaEvidence(state);
  const iterations = evidence?.iterations;
  const latest = Array.isArray(iterations) ? iterations[iterations.length - 1] : undefined;

  if (status === 'GENERATED') {
    return !evidence;
  }
  if (!evidence || !latest) return false;
  if (status === 'PENDING_REVIEW') {
    return (state.stages.QA_APPROVAL_GATE.status === 'in_progress' ||
      state.stages.QA_APPROVAL_GATE.status === 'failed') &&
      latest.iteration + 1 === iteration &&
      evidence.contentHash === latest.contentHash &&
      evidence.classification === latest.classification;
  }
  if (latest.iteration !== iteration || latest.contentHash !== hashes.testCasesHash) return false;
  if (status === 'APPROVED') {
    return latest.classification === 'APPROVED' &&
      evidence.classification === 'APPROVED' &&
      evidence.contentHash === hashes.testCasesHash;
  }
  return latest.classification === 'REQUIRES_REWORK' &&
    evidence.classification === 'REQUIRES_REWORK' &&
    evidence.contentHash === hashes.testCasesHash;
}

function isValidArtifactState(
  state: WorkflowState,
  artifactState: TestCaseArtifactState,
  generation: TestCaseGenerationMetadata,
  currentHashes: TestCaseArtifactHashes,
  sourceHashes: TestCaseSourceHashes,
): boolean {
  if (
    !artifactState.generationProvenance ||
    !artifactState.sourceHashes ||
    !artifactState.currentCandidate ||
    artifactState.version !== 1 ||
    artifactState.executionId !== state.executionId ||
    !sameHashes(artifactState.generationProvenance, generation) ||
    !sameSourceHashes(artifactState.sourceHashes, sourceHashes) ||
    !sameHashes(artifactState.currentCandidate, currentHashes)
  ) return false;

  const candidate = artifactState.currentCandidate;
  if (!['GENERATED', 'PENDING_REVIEW', 'REQUIRES_REWORK', 'APPROVED'].includes(candidate.status)) {
    return false;
  }
  if (candidate.status === 'GENERATED' &&
    !sameHashes(candidate, artifactState.generationProvenance)) return false;
  if (!hasCurrentQaEvidence(state, currentHashes, candidate.status, candidate.iteration)) return false;
  if (candidate.status === 'APPROVED') {
    if (!artifactState.approved || !sameHashes(artifactState.approved, currentHashes)) return false;
  }
  return true;
}

function migrateLegacyArtifactState(
  state: WorkflowState,
  generation: TestCaseGenerationMetadata,
  currentHashes: TestCaseArtifactHashes,
  sourceHashes: TestCaseSourceHashes,
): boolean {
  const provenance = {
    testCasesHash: generation.testCasesHash,
    coverageHash: generation.coverageHash,
  };
  const evidence = readQaEvidence(state);
  const iterations = Array.isArray(evidence?.iterations) ? evidence.iterations : [];
  const latest = iterations[iterations.length - 1];
  const coverageEvidence = typeof state.data.qaApprovalCoverageHash === 'string'
    ? state.data.qaApprovalCoverageHash
    : generation.coverageHash;
  let status: TestCaseCandidateStatus;
  let iteration = 0;

  if (sameHashes(currentHashes, provenance)) {
    if (evidence) {
      if (
        !latest ||
        latest.contentHash !== currentHashes.testCasesHash ||
        coverageEvidence !== currentHashes.coverageHash ||
        evidence.contentHash !== latest.contentHash ||
        evidence.classification !== latest.classification
      ) return false;
      if (latest.classification === 'APPROVED') status = 'APPROVED';
      else if (latest.classification === 'REQUIRES_REWORK') status = 'REQUIRES_REWORK';
      else return false;
    } else {
      status = 'GENERATED';
    }
    iteration = latest?.iteration || 0;
  } else {
    if (
      !evidence ||
      !latest ||
      latest.contentHash !== currentHashes.testCasesHash ||
      coverageEvidence !== currentHashes.coverageHash ||
      evidence.contentHash !== latest.contentHash ||
      (latest.classification !== 'REQUIRES_REWORK' && latest.classification !== 'APPROVED') ||
      evidence.classification !== latest.classification
    ) return false;
    status = latest.classification === 'APPROVED' ? 'APPROVED' : 'REQUIRES_REWORK';
    iteration = latest.iteration;
  }

  const artifactState = createArtifactState(
    state,
    provenance,
    currentHashes,
    status,
    iteration,
    sourceHashes,
  );
  state.data.testCaseArtifactState = artifactState;
  state.data.testCasesHash = currentHashes.testCasesHash;
  state.data.qaApprovalCoverageHash = currentHashes.coverageHash;
  return true;
}

export function reconcileTestCaseArtifactState(
  state: WorkflowState,
  currentHashes: TestCaseArtifactHashes,
  sourceHashes: TestCaseSourceHashes,
): boolean {
  const generation = readGeneration(state);
  if (!generation) return false;

  const artifactState = state.data.testCaseArtifactState as TestCaseArtifactState | undefined;
  if (artifactState) {
    if (!isValidArtifactState(state, artifactState, generation, currentHashes, sourceHashes)) return false;
    state.data.testCasesHash = currentHashes.testCasesHash;
    return true;
  }
  return migrateLegacyArtifactState(state, generation, currentHashes, sourceHashes);
}
