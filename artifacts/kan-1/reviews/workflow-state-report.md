# Workflow State and Remediation Execution Report

## Discovered workflow stages

The Jira pipeline implements these executable stages:

1. `PREPARATION` — transition the ticket to In Progress, run available discovery analyzers, and write the Jira requirements and Copilot brief.
2. `TEST_CASES` — parse and validate the approved `test-cases.md` input.
3. `QWEN_GENERATION` — create the Qwen task/context artifacts and invoke the local Qwen integration to generate the Playwright spec.
4. `PLAYWRIGHT_EXECUTION` — run the generated spec and retain its result and screenshot paths.
5. `JIRA_TEST_CASE_SYNC` — reuse or create linked Test Case issues.
6. `JIRA_SCREENSHOT_SYNC` — attach screenshots to the parent ticket.
7. `JIRA_COMMENT_SYNC` — write the execution summary comment.
8. `QA_REVIEW` — summarize available ticket-specific review artifacts and create/update the linked QA Review issue.
9. `REMEDIATION` — create/update one linked Jira Remediation issue per distinct finding.
10. `REMEDIATION_EXECUTION` — process open Remediation issues oldest first and invoke local Qwen for each issue.
11. `REMEDIATION_VERIFICATION` — run Playwright after each attempt, record/attach the result, and close only verified issues.
12. `JIRA_DONE_TRANSITION` — transition a passing parent ticket to Done.

Test design and review authoring remain manual. The review synchronization,
Remediation issue creation, and remediation execution are executable.
`TEST_CASES` records input validation, not the manual generation of that file.

## Root cause

The Jira script previously had no durable record of completed work. Each
execution rewrote task artifacts, invoked Qwen, ran Playwright, and repeated
Jira synchronization regardless of prior progress. Jira Remediation issues were
created for review findings but previously required manual code changes.

## State model and resume behavior

State is stored independently per ticket at
`artifacts/<ticket-key-lowercase>/workflow-state.json`. Each stage records its
status (`pending`, `in_progress`, `completed`, or `failed`) and timestamps.
State writes use a temporary file followed by rename so interrupted writes do
not leave a partially written state document. State version 3 migrates version
1 and version 2 state files and adds remediation execution and verification.

- A completed stage is skipped on subsequent runs.
- A failed or interrupted (`in_progress`) stage is retried; later stages resume
  only after it completes.
- A changed `test-cases.md` invalidates `TEST_CASES` and all following stages.
- A changed generated spec invalidates Playwright execution and later stages,
  while preserving Qwen output.
- `--regenerate-discovery`, `--regenerate-qwen`, and `--rerun-playwright`
  intentionally reset work from their respective stage.
- Jira Test Case synchronization retains its existing deduplication behavior.
- Review artifacts are parsed by stable finding ID or finding text; review and
  backlog entries with the same ID merge into one Jira Remediation issue.
- Review files are attached to the QA Review issue and exposed as attachment
  links; the parent Story links to QA Review and QA Review links to each
  Remediation issue.
- Open Remediation issues are queried by parent-scoped labels and sorted by Jira
  creation time, oldest first. One issue completes or fails before the next
  starts; a failed issue blocks the rest of the queue.
- Each issue has a persistent attempt record. Qwen uses the Jira description as
  its objective through `npx.cmd ts-node agent/ask-qwen.ts`, followed
  immediately by `npx.cmd playwright test`. Failed attempts remain open and
  their output is attached and recorded. Passing attempts are summarized in
  Jira and transitioned to Done.
- A verification failure can be retried with a new Qwen attempt. If Qwen already
  completed but verification or Jira closure was interrupted, resume starts at
  verification/closure without regenerating the fix. Closed issues are never
  regenerated or retested.
- A repository-wide exclusive lock prevents concurrent remediation runs,
  including runs for different parents; stale locks are reclaimed when their
  recorded process is no longer running.
- Existing Jira issue keys and links are searched before creation; repeated
  synchronization reuses both issues and links.
- Screenshot sync checks current Jira attachments by filename and size before
  uploading. Comment retries search for the stable execution ID. Jira status
  transitions verify the current status first.
- A ticket already in Done can resume final state recording only when its saved
  state confirms completed synchronization and passing Playwright results.

## Files changed

- `agent/workflow-state.ts` — version 3 per-ticket state, migration, and stage runner.
- `agent/workflow-state.test.ts` — offline restart/resume and duplicate-stage
  simulation, including version 1 and version 2 migration.
- `agent/jira-pipeline.ts` — stage checkpoints, safe resume/invalidation, and
  Jira search, attachment, comment, update, and transition adapters.
- `agent/remediation-executor.ts` — sequential Qwen/Playwright execution,
  per-issue recovery, lock, and Jira closure logic.
- `agent/remediation-executor.test.ts` — offline three-issue sequencing,
  failure-blocking, resume, Qwen/Playwright, Jira closure, and lock simulations.
- `agent/ask-qwen.ts` — hardened workspace path containment for generated files.
- `agent/jira-review-sync.ts` — artifact parsing, finding identity, and
  idempotent Jira review/remediation synchronization.
- `agent/jira-review-sync.test.ts` — offline two-run issue, attachment, and
  relationship verification.
- `README.md` — state location, actual stages, and regeneration commands.
- `prompts/qa-reviewer.prompt.md` and `prompts/ai-qa-factory-orchestration.prompt.md` —
  structured finding format and updated integration instructions.

## Verification

- `npx.cmd tsc --noEmit` — passed.
- `npx.cmd ts-node agent/workflow-state.test.ts` — passed. The test stops after
  Qwen generation, reloads state, resumes through Playwright and simulated Jira
  synchronization including QA Review and Remediation, then runs the full
  sequence again. Each stage counter remained at one.
- `npx.cmd ts-node agent/jira-review-sync.test.ts` — passed. Two runs against
  fake Jira produced one QA Review, three distinct Remediation issues, four
  unique links, and four reused artifact attachments.
- `npx.cmd ts-node agent/remediation-executor.test.ts` — passed. Three fake
  issues ran in creation order; each Qwen call was followed by Playwright and
  Jira closure. A failure left the issue open and blocked later work; retry
  resumed safely. The test also covered Qwen failure, already-verified resume,
  closed-item deduplication, and concurrent lock rejection.
- `git diff --check` — passed; Git emitted only existing/newline-normalization
  warnings for files using different line endings.

No live Jira issue writes, local Qwen model calls, or real Playwright tests were
run. Executor tests use fake Jira and command runners; live Jira permissions,
Ollama/model availability, and test-suite behavior still require a controlled
integration run.

## Remaining limitations

- Copilot/manual review authoring has no executable pipeline stage; Jira
  synchronization and execution consume available review findings.
- Attachment duplicate detection uses filename and size; distinct screenshots
  with identical names and sizes could be mistaken for an existing attachment.
- Qwen and Playwright cannot resume mid-request or mid-test. An interrupted,
  uncheckpointed attempt is retried as a new attempt; already verified work is
  retained.
