# Autonomous Remediation Execution Report

## Existing workflow and lifecycle

1. Review artifacts are read from
   `artifacts/<parent-key-lowercase>/reviews/`; matching remediation task
   documents may be found under `tasks/`.
2. `jira:execute` parses findings and creates or reuses one QA Review issue and
   one Jira Remediation issue per distinct finding. Remediation issues are
   linked to the QA Review and carry the parent-scoped `qa-remediation` labels.
3. The executor searches open Remediation issues for the parent ticket and
   orders them by Jira creation time, oldest first.
4. For each issue, it writes a local task using the Jira description as the
   objective, invokes local Qwen through
   `npx.cmd ts-node agent/ask-qwen.ts`, then immediately runs
   `npx.cmd playwright test`.
5. On failure, it records and attaches the execution report, adds a Jira
   comment, leaves that Remediation issue open, and stops before starting the
   next issue.
6. On success, it records and attaches the report, adds an implementation
   summary to the Jira issue, and transitions it to Done.

Review authoring remains manual; remediation synchronization and execution run
through the existing `jira:execute` command.

## Sequential and resume behavior

- Processing uses a sequential loop; no remediation issues run concurrently.
- A repository-wide exclusive lock rejects another active remediation run,
  even for a different parent ticket, and reclaims a lock whose recorded
  process has exited.
- `artifacts/<parent>/workflow-state.json` stores per-issue attempt count,
  Qwen output paths, verification report paths, status, and failure details.
- A failed attempt can be retried with a new Qwen attempt. If Qwen completed
  before interruption, resume skips generation and proceeds to verification.
- If verification passed but the Jira transition failed or was interrupted,
  resume retries Jira closure without rerunning Qwen or Playwright.
- Closed issues are excluded from the Jira query, preventing accepted fixes
  from being regenerated or retested.
- A verification failure stops the queue, so a later issue (for example
  `RM-002`) cannot start before the earlier unresolved issue (`RM-001`) is
  completed.

## Workflow-state changes

Workflow state is now version 3. It adds `REMEDIATION_EXECUTION` and
`REMEDIATION_VERIFICATION` before the parent ticket's final Done transition.
Version 1 and version 2 state files migrate while preserving existing stage
records; the new stages initialize as pending.

## Files changed

- `agent/remediation-executor.ts` — sequential issue processing, local Qwen
  invocation, Playwright gate, Jira outcome handling, per-issue checkpoints,
  and parent-scoped lock.
- `agent/remediation-executor.test.ts` — fake Jira and command-runner scenarios
  for three issues, ordering, failure blocking, retries, lock exclusion, and
  verified-work resume.
- `agent/jira-pipeline.ts` — open Remediation search, Jira update/comment/
  attachment/transition adapter, and executor integration.
- `agent/workflow-state.ts` — new stages, state version 3, and v1/v2 migration.
- `agent/workflow-state.test.ts` — stage resume and migration coverage.
- `agent/ask-qwen.ts` — robust workspace path containment for generated files.
- `README.md`, `prompts/ai-qa-factory-orchestration.prompt.md`, and
  `artifacts/kan-1/reviews/workflow-state-report.md` — current workflow
  documentation.

## Verification

- `npx.cmd tsc --noEmit` — passed.
- `npx.cmd ts-node agent/remediation-executor.test.ts` — passed. The fake
  three-issue run processed issues in creation order, invoked Qwen and then
  Playwright for each, and transitioned each verified issue to Done. Separate
  scenarios confirmed that a failure leaves the issue open and blocks later
  work, Qwen failure still triggers Playwright, already-verified work resumes
  without regeneration, closed work is skipped, and a concurrent run is
  rejected by the lock.
- `npx.cmd ts-node agent/workflow-state.test.ts` — passed, including version 1
  and version 2 migration to version 3.
- `npx.cmd tsc --noEmit` — passed after pipeline integration.
- `git diff --check` — passed.

No live Jira write, Qwen model invocation, or real Playwright suite was run.
The execution tests use fake Jira and command runners. Live Jira permissions,
Ollama/model availability, and end-to-end behavior still require a controlled
authorized run.
