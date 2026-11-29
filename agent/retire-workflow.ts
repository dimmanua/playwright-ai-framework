import { acquireWorkflowOwnershipLock, readActiveWorkflow, retireActiveWorkflow } from './jira-workflow-ownership';
import { WorkflowRetirementClassification } from './workflow-state';

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main(): Promise<void> {
  if (!process.argv.includes('--retire-active')) {
    throw new Error('Explicit --retire-active is required.');
  }
  const evidencePath = argument('--evidence');
  const reason = argument('--reason');
  const requestedClassification = argument('--classification');
  if (!evidencePath || !reason) {
    throw new Error('Usage: npm run jira:retire -- --retire-active --classification <READINESS_FAIL|ARCHITECTURE_SUPERSEDED> --evidence <evidence.md> --reason <reason>');
  }
  const classification = (requestedClassification || 'READINESS_FAIL') as WorkflowRetirementClassification;
  if (!['READINESS_FAIL', 'ARCHITECTURE_SUPERSEDED'].includes(classification)) {
    throw new Error(`[Retirement] Unsupported classification: ${requestedClassification}`);
  }

  const releaseLock = acquireWorkflowOwnershipLock();
  try {
    const active = readActiveWorkflow();
    if (!active) throw new Error('[Retirement] No active workflow exists.');
    const retired = retireActiveWorkflow(active.executionId, reason, evidencePath, classification);
    console.log(`[Retirement] ${retired.story.key} (${active.executionId}) marked RETIRED.`);
    console.log(`[Retirement] Classification: ${classification}.`);
    console.log(`[Retirement] Evidence retained at ${retired.statePath} and ${retired.retirementRecordPath}.`);
    console.log('[Ownership] active-execution.json cleared. No Jira changes were made.');
  } finally {
    releaseLock();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
