export interface RemediationStatus {
  key: string;
  status: string;
  statusCategory?: string;
}

export interface ParentCompletionGateResult {
  unresolved: RemediationStatus[];
  overridden: boolean;
}

export interface ParentDoneOverrideAudit {
  flag: '--override-unresolved-remediations';
  recordedAt: string;
  unresolvedRemediationIssues: Array<{ key: string; status: string }>;
}

export interface ParentCompletionActions {
  hasAuditComment(marker: string): Promise<boolean>;
  addAuditComment(body: string): Promise<void>;
  recordOverride(audit: ParentDoneOverrideAudit): Promise<void>;
  transitionToDone(): Promise<boolean>;
}

const RESOLVED_STATUSES = new Set(['closed', 'complete', 'completed', 'done', 'resolved']);

export function evaluateParentCompletionGate(
  parentKey: string,
  remediationIssues: RemediationStatus[],
  allowUnresolvedOverride: boolean,
): ParentCompletionGateResult {
  const unresolved = remediationIssues.filter((issue) => {
    const status = issue.status.trim().toLowerCase();
    if (status === 'escalated') return true;
    return issue.statusCategory?.trim().toLowerCase() !== 'done' &&
      !RESOLVED_STATUSES.has(status);
  });

  if (unresolved.length > 0 && !allowUnresolvedOverride) {
    const details = unresolved
      .map((issue) => `${issue.key} (${issue.status || 'unknown status'})`)
      .join(', ');
    throw new Error(
      `[Jira] Refusing to transition ${parentKey} to Done: unresolved Remediation issues: ${details}. ` +
      'Resolve them or explicitly pass --override-unresolved-remediations to record an audited override.',
    );
  }

  return {
    unresolved,
    overridden: unresolved.length > 0 && allowUnresolvedOverride,
  };
}

export async function transitionParentToDone(
  parentKey: string,
  remediationIssues: RemediationStatus[],
  allowUnresolvedOverride: boolean,
  executionId: string,
  actions: ParentCompletionActions,
): Promise<ParentCompletionGateResult> {
  const result = evaluateParentCompletionGate(
    parentKey,
    remediationIssues,
    allowUnresolvedOverride,
  );

  if (result.overridden) {
    const marker = `QA-FACTORY-DONE-OVERRIDE:${parentKey}:${executionId}`;
    const recordedAt = new Date().toISOString();
    const unresolvedRemediationIssues = result.unresolved.map(({ key, status }) => ({
      key,
      status: status || 'unknown status',
    }));
    if (!(await actions.hasAuditComment(marker))) {
      const details = unresolvedRemediationIssues
        .map((issue) => `- ${issue.key}: ${issue.status}`)
        .join('\n');
      await actions.addAuditComment([
        marker,
        'The parent Done transition was explicitly overridden with --override-unresolved-remediations.',
        `Recorded at: ${recordedAt}`,
        'Unresolved Remediation issues at the time of override:',
        details,
      ].join('\n'));
    }
    await actions.recordOverride({
      flag: '--override-unresolved-remediations',
      recordedAt,
      unresolvedRemediationIssues,
    });
  }

  if (!(await actions.transitionToDone())) {
    throw new Error(`[Jira] ${parentKey} could not be transitioned to Done.`);
  }

  return result;
}
