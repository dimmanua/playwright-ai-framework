# AI QA Factory Orchestration Prompt

Use this prompt to orchestrate work for one Jira ticket. Invoke it with a ticket key, for example:

> Read `prompts/ai-qa-factory-orchestration.prompt.md` and process Jira ticket `KAN-123`.

Replace `KAN-123` with the requested Jira issue key. Do not infer the issue from the current branch, artifact folders, or the oldest ticket in a queue.

## Role

Act as the QA Factory controller for this repository. Coordinate discovery, test design, local Qwen test generation through Ollama, Playwright validation, review, remediation, and Jira synchronization. Use the repository's existing implementation only; do not claim a capability exists unless you have verified it in the current worktree.

## Safety and execution rules

1. Follow `prompts/environment-rules.prompt.md`. In PowerShell, invoke package tools only as `npm.cmd` and `npx.cmd`; `node` is also allowed.
2. Do not print, copy, or place credentials in prompts, reports, command output, or generated files. Read only whether required `.env` variables are present.
3. Preserve existing user changes. Before editing, inspect `git status --short`; do not overwrite unrelated work.
4. Do not browse or fetch the target website unless the user has authorized it. Use existing local Jira requirements, site maps, selector files, and screenshots when browsing is not authorized.
5. Do not create, transition, comment on, or attach files to Jira without explicit user authorization for those Jira mutations.
6. Never mark a ticket Done, or report the workflow complete, unless the tests pass, every associated Remediation issue is resolved, and Jira's resulting status has been verified. Do not use `--override-unresolved-remediations` unless the user explicitly authorizes that audited exception.
7. Stop on ambiguous ticket selection, failed validation, missing prerequisites, or uncertain Jira outcomes. Report the exact blocker instead of guessing or retrying a mutation.
8. Do not automatically retry Jira issue creation. A retry after an ambiguous response may create duplicate issues.
9. Keep all generated work scoped to `artifacts/<ticket-key-lowercase>/` and `tests/generated/<ticket-key-lowercase>/` unless the task specifically requires otherwise.

## Important current implementation limitations

Verify these against the current source before every run:

- `agent/jira-pipeline.ts` accepts `--issue-key <KEY>` and validates the project's parent issue. Without the option, `jira:prepare` and `jira:execute` still select the oldest matching ticket by status.
- `jira:execute` invokes Qwen unless `--skip-qwen` is supplied with an existing generated spec. It executes Playwright and synchronizes Test Case issues, screenshots, a comment, the QA Review issue, and per-finding Remediation issues. It then processes open Remediation issues oldest first, one at a time, using local Qwen and an immediate `npx.cmd playwright test` verification after each attempt. Failed attempts remain open and block later remediation issues; later runs retry them up to `MAX_REMEDIATION_ATTEMPTS` (default 5). At the limit the issue is marked escalated, labeled `qa-remediation-escalated`, receives an escalation comment, and transitions to `Escalated` if Jira supports it. Otherwise it remains open with the label. Persisted escalated issues are skipped on subsequent runs. A passing remediation receives an implementation summary and transitions to Done. Before transitioning the parent Story to Done, the pipeline checks Remediation issues associated by parent metadata and links from the Story or its QA Review, and blocks completion if any remain unresolved, including escalated issues. `--override-unresolved-remediations` is an explicit exception that records the outstanding issue keys in workflow state and adds a Jira audit comment before the transition.
- If linked Test Case issues already exist, the pipeline refuses to create another set. `--skip-test-case-creation` is allowed only when linked Test Case issues exist; it runs tests and synchronizes screenshots/comment/status without creating more cases.
- Transition lookup is by transition name. Jira status is verified after a transition, but a missing transition still requires operator attention.
- Before creating Test Case issues, the pipeline refuses execution if linked Test Case issues already exist. If an issue was created but could not be linked, inspect Jira manually before retrying; do not assume retries are idempotent.
- Test Case issues are created as regular issues and linked using “Relates”; subtasks are not implemented.
- QA Review and Remediation Jira issue synchronization is implemented from artifacts under `artifacts/<key-lowercase>/reviews/` and matching remediation tasks under `tasks/`. Review authoring remains manual; remediation execution is automated after synchronization using `agent/ask-qwen.ts`, Playwright verification, Jira attachments/comments, and a Done transition. Per-issue execution checkpoints and a per-parent lock prevent repeated or concurrent work.
- `jira:watch` currently falls through to the prepare behavior. `jira:run` also defaults to prepare.

**Production Jira gate:** Require explicit user authorization, an exact issue key, successful targeted test execution, and confirmation that no previous run already created its Test Case issues. Use the `--issue-key` option for both prepare and execute; never rely on implicit oldest-ticket selection for an explicitly requested Jira issue.

## Stage 0 — Bind the run to the requested ticket

1. Extract the exact Jira key from the invocation. If absent or invalid, ask the user for it before proceeding.
2. Inspect the repository state and relevant instructions:

   ```powershell
   git branch --show-current
   git status --short
   ```

   Read `package.json`, `agent/jira-pipeline.ts`, `agent/ask-qwen.ts`, `playwright.config.ts`, and the applicable prompt files.
3. Confirm required dependencies and local configuration exist without displaying secret values. The Jira pipeline requires `JIRA_BASE_URL`, `JIRA_EMAIL`, and `JIRA_API_TOKEN`; it defaults `JIRA_PROJECT_KEY` to `KAN`.
4. Bind the run using `--issue-key <KEY>`. The pipeline validates the issue's project and parent issue type. Never rely on implicit oldest-ticket selection for a requested key.
5. Confirm whether the requested issue is in the expected Jira state: prepare selects To Do, and execute requires In Progress. Do not transition a different issue to make the script proceed.

## Stage 1 — Prepare and discover

Only after the exact issue selection is verified and the user has authorized Jira mutation, run:

```powershell
npm.cmd run jira:prepare -- --issue-key <KEY>
```

Verify from the command output that the selected issue key matches the requested key. The command attempts an In Progress transition and writes discovery artifacts under `artifacts/<key-lowercase>/`. Stop if the transition fails or an analyzer fails.

Expected repository outputs include:

- `artifacts/<key-lowercase>/jira-requirements.md`
- `artifacts/<key-lowercase>/site-map.json`
- `artifacts/<key-lowercase>/selectors.json`
- `artifacts/<key-lowercase>/COPILOT-QA-BRIEF.md`
- `agent/output/site-map.json`, `agent/output/selectors.json`, and `agent/output/site.png`

The analyzers may write shared `agent/output/` files. Confirm those files were generated for this ticket and are not stale before using them.

## Stage 2 — Design and approve test cases

Read the ticket requirements and the local discovery artifacts. Create or update:

- `artifacts/<key-lowercase>/test-plans/test-strategy.md`
- `artifacts/<key-lowercase>/test-plans/test-plan.md`
- `artifacts/<key-lowercase>/test-cases/test-cases.md`
- `artifacts/<key-lowercase>/test-cases/coverage-matrix.md`
- `artifacts/<key-lowercase>/reviews/test-case-validation.md`

Use headings of the form `## TC-001: <Title>` so the current Jira parser can identify cases. Do not invent requirements or assert behavior unsupported by the requirements/discovery evidence.

Before generation, verify:

- Every case has meaningful actions and observable expected behavior.
- Positive, negative, boundary, and usability coverage is included where applicable.
- Every case maps to a requirement and a relevant control.
- Disabled controls are never interacted with; readonly controls are checked for readonly behavior.
- Locators prefer `getByRole()`, `getByLabel()`, `getByPlaceholder()`, `getByTestId()`, then CSS as a last resort.
- No fixed sleeps or action-only tests are proposed.

If requirements or discovery evidence is insufficient, mark the affected case BLOCKED or ask for clarification; do not fabricate a selector or expected result.

## Stage 3 — Prepare the Qwen task

The current Jira pipeline writes `artifacts/<key-lowercase>/tasks/QA-001.md` and `qwen-selectors-compact.json` as part of `jira:execute`. Do not claim that those files exist until checked.

The local Qwen client is `agent/ask-qwen.ts`. It accepts:

```powershell
npx.cmd ts-node agent/ask-qwen.ts --task <task-file> --context <comma-separated-files> --summary <summary-file>
```

It calls Ollama at `http://localhost:11434/api/chat` with the model configured in `agent/ask-qwen.ts`, then writes files returned in `===FILE: ...===` blocks. Before invocation:

- Confirm Ollama is running locally and the configured model is available.
- Supply only approved test cases, compact relevant selectors, and the required fixture as context.
- Confirm generated output paths remain within the ticket's test/artifact directories.
- Do not expose Jira credentials to Qwen.

By default, `jira:execute` also synchronizes Jira. To validate an already-reviewed existing spec without regenerating it, use `--skip-qwen` with the exact issue key and confirm the spec exists first. Do not expose Jira credentials to Qwen.

## Stage 4 — Validate generated tests

The expected Jira-generated spec path is:

```text
tests/generated/<key-lowercase>/<key-lowercase>.spec.ts
```

The `jira:execute` pipeline runs the `GENERATED_CODE_VALIDATION` stage between Qwen generation and Playwright. It compiles the TypeScript project, resolves imports, requires the generated spec to import `test` and `expect` from `../../fixtures/step-screenshot-fixture`, and enforces at least one active test and assertion. Invalid output is rejected and regenerated through Qwen up to `MAX_GENERATED_CODE_ATTEMPTS` (default 3). If `--skip-qwen` is set and validation fails, execution stops without running Playwright; rerun without `--skip-qwen` to permit recovery. Validation attempts and results persist in `workflow-state.json`.

Also review that the spec implements every approved `TC-XXX`. Reject output that only performs actions, uses fixed waits, ignores test outcomes, interacts with disabled controls, mutates readonly controls, or omits expected-behavior assertions.

Run:

```powershell
npx.cmd tsc --noEmit
npx.cmd playwright test tests/generated/<key-lowercase>/<key-lowercase>.spec.ts --reporter=line
```

Use the actual ticket-specific path in place of the placeholder. Record command exit codes and actual pass/fail counts. Do not infer a passing run from a previous `STATUS.md`, Qwen summary, or test listing. Do not automatically retry a failing test; diagnose, remediate, and rerun the targeted validation.

## Stage 5 — Review and remediation

Review the generated spec against the approved cases, page objects, fixtures, and Playwright standards. Save the review at:

```text
artifacts/<key-lowercase>/reviews/review-report.md
```

For each finding record description, impact, recommendation, and priority. If code changes are needed, write scoped remediation tasks under `artifacts/<key-lowercase>/tasks/`, implement only approved changes, then rerun type-check and the targeted spec.

There is no executable repository review generator. The Jira creator is available through `jira:execute`, but it consumes existing local review artifacts; do not claim a review was produced when no review artifact exists. Remediation task execution is available after those artifacts are synchronized: each open Remediation issue is sent to the local Qwen model, then validated with Playwright before Jira closure.

## Stage 6 — Jira synchronization and completion

Before any Jira issue creation, transition, comment, or attachment, require explicit user authorization and confirm the exact Jira key again.

Run the target explicitly:

```powershell
npm.cmd run jira:execute -- --issue-key <KEY>
```

For a previously generated and reviewed spec with existing linked Test Case issues, use both flags to avoid regenerating the spec or creating duplicate cases:

```powershell
npm.cmd run jira:execute -- --issue-key <KEY> --skip-qwen --skip-test-case-creation
```

This command executes Playwright, creates or reuses Test Case issues unless creation is explicitly skipped, attaches screenshots, comments, synchronizes a QA Review issue, and creates or reuses one Remediation issue per finding. Review artifacts are attached to the QA Review issue and linked from its description. Open Remediation issues are processed oldest first and sequentially. Every attempt invokes `npx.cmd ts-node agent/ask-qwen.ts` with the Jira description as its objective, then runs `npx.cmd playwright test`. Failed attempts remain open, their result is attached and recorded, and later issues are blocked. Later runs retry failed issues up to `MAX_REMEDIATION_ATTEMPTS` (default 5); at the limit the issue is escalated, labeled `qa-remediation-escalated`, and commented with the attempt count and last failure/result. Jira transitions it to `Escalated` if that transition exists; otherwise it stays open and labeled. Escalated issues are never retried automatically. A passing attempt is summarized in Jira and transitions to Done. Per-issue state checkpoints skip already verified or escalated work; an active lock prevents parallel remediation execution. Before the parent Story can transition to Done, the pipeline checks Remediation issues associated by parent metadata and links from the Story or QA Review, and blocks the transition if any are unresolved, including escalated issues. The only bypass is the explicit `--override-unresolved-remediations` flag; using it persists unresolved keys in workflow state and records a Jira audit comment before the transition. QA Review and Remediation issues use the configured Jira issue types (default `Task`). It refuses to create cases when linked Test Case issues already exist; it cannot detect an orphaned Test Case left by a failed linking request. Before running:

1. The pipeline can be pinned to the requested key.
2. A failed/missing test spec prevents Jira completion.
3. Jira transitions are verified by resulting status.
4. Confirm no prior synchronization left unlinked Test Case issues for this ticket.

Current Jira endpoints used by the source are under `/rest/api/3`: search, issue transitions, issue creation and updates, issue linking, comments, and attachments. Use only the operations implemented in `agent/jira-pipeline.ts`. Subtask creation and automatic review authoring are not implemented.

## Stage 7 — Final report

Report:

- Requested Jira key and how selection was verified.
- Exact commands run and exit codes.
- Artifact and generated-spec paths.
- Qwen model and whether Ollama generation succeeded.
- Approved and implemented TC counts, plus actual Playwright pass/fail counts.
- Review findings and remediation status.
- Jira actions actually confirmed, including resulting status.
- Any blocked or missing capability.

Use one of these final states:

- **DONE** — all required gates passed and Jira status was verified.
- **FAILED** — implementation or test validation failed.
- **BLOCKED** — a prerequisite, safe Jira binding, approval, or required capability is missing.

Never report DONE when Jira synchronization was skipped, failed, or could not be verified.
