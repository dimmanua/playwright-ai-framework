# Remediation Retry Limit and Escalation Report

## Retry and escalation design

- Remediation issues are processed oldest first, one at a time. A failed issue
  remains the queue blocker; newer issues do not start while it is unresolved.
- `MAX_REMEDIATION_ATTEMPTS` is the single configuration setting for the retry
  cap. It defaults to `5` and must be a positive integer when configured.
- Per-issue workflow state persists the total attempts, first and last attempt
  timestamps, latest failure reason, current status, and escalation details in
  `artifacts/<parent-key-lowercase>/workflow-state.json`.
- Once the fifth attempt fails, the issue is marked escalated before Jira
  updates are attempted. It receives a `qa-remediation-escalated` label, an
  idempotent Jira comment with the attempt count, failure summary, last result,
  and escalation reason, plus a matching description entry.
- The executor transitions the issue to `Escalated` if Jira exposes a
  transition whose destination is that status. If it does not, the issue stays
  open with the escalation label. Escalated issues are not sent to Qwen or
  Playwright again and continue to block newer remediation issues until
  manually resolved.
- Interrupted Qwen work resumes the same attempt when below the cap. A
  persisted Qwen summary resumes directly at Playwright. If the final attempt
  was interrupted before producing a summary, the executor does not invoke
  Qwen again; it runs the verification gate and escalates the failed result.

## Workflow-state changes

Workflow-state version 4 adds `REMEDIATION_ESCALATED`. Existing version 1, 2,
and 3 files migrate to version 4 while retaining prior stage records. Escalation
status and Jira-side-effect disposition are stored per remediation issue so a
restart does not trigger another model or test run.

## Files changed

- `agent/remediation-executor.ts` — retry cap, persisted attempt history,
  escalation, Jira fallback behavior, and safe resumption of interrupted Qwen
  work.
- `agent/jira-pipeline.ts` — retrieves escalated remediation issues, adds the
  escalation label idempotently, and finds Jira transitions by destination
  status as well as action name.
- `agent/workflow-state.ts` — `REMEDIATION_ESCALATED` stage and version 4
  migration.
- `agent/remediation-executor.test.ts` — attempt-3 success, five-failure
  escalation, rerun skip, missing-transition fallback, and interruption cases.
- `agent/workflow-state.test.ts` — version 1/2/3 migration coverage.
- `README.md` and `prompts/ai-qa-factory-orchestration.prompt.md` — current
  retry and escalation behavior.

## Verification

- `npx.cmd tsc --noEmit` — passed.
- `npx.cmd ts-node agent/remediation-executor.test.ts` — passed. Tests cover
  success on attempt 3, escalation after five failures, no model/test rerun
  after escalation, the Jira `Escalated` transition path, the open-and-labeled
  fallback, and interrupted Qwen attempts.
- `npx.cmd ts-node agent/workflow-state.test.ts` — passed, including migration
  from versions 1, 2, and 3.
- `npx.cmd ts-node agent/jira-review-sync.test.ts` — passed.
- `npx.cmd ts-node agent/jira-test-case-dedup.test.ts` — passed.
- `git diff --check` — passed.

No live Jira mutations, Qwen invocation, or real Playwright suite were run.
Jira transition availability and the live integration still require a
controlled, authorized run.
