import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { getTestCaseLifecycle, getTestCaseTraceability } from './test-case-lifecycle';
import { saveWorkflowState, WorkflowState } from './workflow-state';

export interface TraceabilityProjectionOptions {
  parentKey: string;
  outputRoot?: string;
}

interface TraceabilityProjection {
  version: 1;
  executionId: string;
  updatedAt: string;
  mappings: ReturnType<typeof getTestCaseTraceability>;
}

interface StagedFile {
  targetPath: string;
  temporaryPath: string;
}

function buildTraceabilityProjection(state: WorkflowState): TraceabilityProjection {
  const lifecycle = getTestCaseLifecycle(state);
  if (!lifecycle) {
    throw new Error('[Traceability] Cannot build projections without Test Case lifecycle state.');
  }

  return {
    version: 1,
    executionId: state.executionId,
    updatedAt: new Date().toISOString(),
    mappings: getTestCaseTraceability(state),
  };
}

function validateCompletedSyncMappings(
  state: WorkflowState,
  projection: TraceabilityProjection,
): void {
  if (state.stages.JIRA_TEST_CASE_SYNC.status !== 'completed') return;
  const results = state.data.caseSyncResults as Array<{ id: string; issueKey: string }> | undefined;
  if (!Array.isArray(results)) {
    throw new Error('[Traceability] Completed Jira Test Case sync has no saved caseSyncResults.');
  }

  const resultMap = new Map<string, string>();
  for (const result of results) {
    if (resultMap.has(result.id)) {
      throw new Error(`[Traceability] Jira Test Case sync contains duplicate mapping for ${result.id}.`);
    }
    resultMap.set(result.id, result.issueKey);
  }
  if (resultMap.size !== projection.mappings.length) {
    throw new Error('[Traceability] Jira Test Case sync and lifecycle have different case counts.');
  }
  for (const mapping of projection.mappings) {
    if (!mapping.jiraIssueKey || resultMap.get(mapping.testCaseId) !== mapping.jiraIssueKey) {
      throw new Error(
        `[Traceability] Jira Test Case sync and lifecycle disagree for ${mapping.testCaseId}.`,
      );
    }
  }
}

function renderTraceabilityMatrix(
  projection: TraceabilityProjection,
  state: WorkflowState,
): string {
  const batchTraceability = state.data.testCaseBatchTraceability as Array<{
    testCaseId: string;
    batchId?: string;
    specHash?: string;
  }> | undefined;
  return [
    '# Test Case Traceability Matrix',
    '',
    '| Test Case | Jira Issue | Batch | Spec File | Test Title | Playwright | Execution ID | Spec Hash |',
    '|---|---|---|---|---|---|---|---|',
    ...projection.mappings.map((mapping) => {
      const batch = batchTraceability?.find((entry) => entry.testCaseId === mapping.testCaseId);
      return `| ${mapping.testCaseId} | ${mapping.jiraIssueKey || 'Pending'} | ${batch?.batchId || 'N/A'} | ${
        mapping.specFile || 'Pending'
      } | ${(mapping.testTitle || 'Pending').replace(/\|/g, '\\|')} | ${
        mapping.playwrightStatus || 'Not run'
      } | ${mapping.executionId || 'N/A'} | ${batch?.specHash || 'N/A'} |`;
    }),
    '',
  ].join('\n');
}

function renderTraceabilityReport(parentKey: string, projection: TraceabilityProjection): string {
  const mappedCount = projection.mappings.filter((mapping) =>
    mapping.jiraIssueKey && mapping.specFile && mapping.testTitle,
  ).length;
  const passedCount = projection.mappings.filter((mapping) =>
    mapping.playwrightStatus === 'PASSED',
  ).length;
  return [
    '# Test Case Driven Automation Traceability Report',
    '',
    `**Issue:** ${parentKey.toUpperCase()}`,
    `**Generated:** ${projection.updatedAt}`,
    `**Traceable cases:** ${mappedCount}/${projection.mappings.length}`,
    `**Playwright passed:** ${passedCount}/${projection.mappings.length}`,
    '',
    '## Jira Test Case → Spec File → Test Title',
    '',
    ...projection.mappings.flatMap((mapping) => [
      `### ${mapping.testCaseId}${mapping.jiraIssueKey ? ` (${mapping.jiraIssueKey})` : ''}`,
      `- Spec file: ${mapping.specFile || 'Pending generation'}`,
      `- Test title: ${mapping.testTitle || 'Pending generation'}`,
      `- Playwright result: ${mapping.playwrightStatus || 'Not run'}`,
      `- Execution ID: ${mapping.executionId || 'N/A'}`,
      '',
    ]),
    `**Current mapping completeness:** ${mappedCount === projection.mappings.length ? 'COMPLETE' : 'PENDING'}`,
  ].join('\n');
}

function stageFile(targetPath: string, content: string): StagedFile {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const temporaryPath = `${targetPath}.${process.pid}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporaryPath, content, 'utf-8');
  return { targetPath, temporaryPath };
}

export function persistTestCaseTraceabilityProjections(
  state: WorkflowState,
  statePath: string,
  options: TraceabilityProjectionOptions,
): void {
  const projection = buildTraceabilityProjection(state);
  validateCompletedSyncMappings(state, projection);
  const outputRoot = options.outputRoot || '.';
  const artifactDir = path.join(outputRoot, 'artifacts', options.parentKey.toLowerCase());
  const stagedFiles: StagedFile[] = [];

  try {
    stagedFiles.push(stageFile(
      path.join(artifactDir, 'test-plans', 'traceability.json'),
      `${JSON.stringify(projection, null, 2)}\n`,
    ));
    stagedFiles.push(stageFile(
      path.join(artifactDir, 'test-cases', 'traceability-matrix.md'),
      renderTraceabilityMatrix(projection, state),
    ));
    stagedFiles.push(stageFile(
      path.join(outputRoot, 'test-case-traceability-report.md'),
      renderTraceabilityReport(options.parentKey, projection),
    ));

    state.data.testCaseTraceability = projection;
    saveWorkflowState(statePath, state);

    for (const stagedFile of stagedFiles) {
      fs.renameSync(stagedFile.temporaryPath, stagedFile.targetPath);
    }
  } catch (error) {
    for (const stagedFile of stagedFiles) {
      if (fs.existsSync(stagedFile.temporaryPath)) fs.unlinkSync(stagedFile.temporaryPath);
    }
    throw error;
  }
}
