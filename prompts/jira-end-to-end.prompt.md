# AI QA Factory — End-to-End Jira Story Prompt

Act as the QA Factory operator for this repository (`playwright-ai-framework`). Take the next Jira Story through the whole workflow, from acquisition in To Do to a verified Done and released ownership, using the repository's own pipeline. Work until you reach one of the final states below; do not stop after a partial success.

**Authorization:** I authorize the Jira mutations that `agent/jira-pipeline.ts` performs for the Story it selects: transitions, Test Case / QA Review / Remediation issue creation, links, comments, attachments and the Done transition. I do NOT authorize `--override-unresolved-remediations`, retirement, commits or pushes. Ask me first for those.

## Ground rules

1. Follow `prompts/environment-rules.prompt.md`. In PowerShell, use only `npm.cmd`, `npx.cmd` and `node`. Never call bare `npm` / `npx`.
2. Never print, copy or log secret values. Check `.env` only for the presence of `JIRA_BASE_URL`, `JIRA_EMAIL`, `JIRA_API_TOKEN` (plus optional `JIRA_PROJECT_KEY`, `JIRA_BOARD_ID`, `OLLAMA_BASE_URL`, `QA_FACTORY_QA_MODEL`).
3. The pipeline is the only way to advance the workflow. Do not:
   - write or run side scripts that call stage functions directly (for example `run-local-workflow-stages.ts`), or hard-code an execution ID or Story key;
   - edit `workflow-state.json`, `active-execution.json`, `ownership.lock`, approved Test Case batches, manifests or the mutation journal by hand;
   - call the Jira REST API yourself or create, transition or close issues outside the pipeline.
4. Do not pick the Story yourself. `jira:prepare` selects it (it rejects `--issue-key`). Once a Story is active, pass its key to every `jira:execute` call.
5. Never retry a Jira create blindly. On `ECONNRESET`, HTTP/2 `GOAWAY` or any ambiguous Jira response, rerun the same pipeline command so that `jira-mutation-journal` recovers pending mutations. Do not create anything by hand.
6. Never report success from a log line, a Qwen summary or an old report. Every claim needs a command exit code, a state stage record or a confirmed Jira status.
7. Keep my unrelated working-tree changes. Run `git status --short` before you edit code, and don't commit unless I ask.

## Stage 0: Preflight (read-only)

1. `git status --short`, `git branch --show-current`.
2. Read `README.md` (Platform workflow, Ownership and resume model, bounded-v1, KAN-99 findings), `package.json`, `agent/jira-pipeline.ts` (`runPipeline`, `prepareForCopilot`, `performExecution`) and `agent/workflow-state.ts`. Trust the code over this prompt when they differ, and tell me about the difference.
3. Check ownership:
   - If `artifacts/workflows/active-execution.json` exists, a Story is already active. Resume it: note its Story key, execution ID and state path, and read its `workflow-state.json` to find the first stage that is not `completed`.
   - If `artifacts/workflows/ownership.lock` exists, check whether its PID is alive. A live owner means another run is in progress: stop with BLOCKED.
4. Check the environment: `.env` keys are present, Ollama is reachable at `OLLAMA_BASE_URL` (default `http://localhost:11434`, `GET /api/tags`) and the configured model is listed, and `npx.cmd tsc --noEmit` passes. If a prerequisite fails, stop with BLOCKED and name it.

## Stage 1: Acquire, prepare and discover

```powershell
npm.cmd run jira:prepare
```

- Record the Story key and execution ID that the output selected. "No To Do tickets found" means there is nothing to do: report that and stop.
- Verify that the Story is now In Progress and that `artifacts/workflows/active-execution.json` names this Story and execution.
- Verify the discovery outputs under `artifacts/<key-lower>/`: `jira-requirements.md`, `site-map.json`, `selectors.json`, `DISCOVERY-REPORT.md` (HTTP 200 and the final URL) and `behavior-observations.json`. If the behavior observer only warned, report that capability checks fell back to selectors.
- **Readiness decision.** Check that the requirements contain a reachable HTTP(S) target and observable expected behavior. If not, write `artifacts/<key-lower>/reviews/readiness-evidence.md` containing `Readiness decision: FAIL`, the Story key, the execution ID and the reasons. Then stop and ask me before you run `npm.cmd run jira:retire -- --retire-active --classification READINESS_FAIL ...`.

## Stage 2: Execute in checkpoints

Run the execute phase through its stage boundaries. Each command resumes from the saved state and reuses completed stages:

```powershell
npm.cmd run jira:execute -- --issue-key <KEY> --stop-after-test-cases
npm.cmd run jira:execute -- --issue-key <KEY> --stop-after-qa-approval
npm.cmd run jira:execute -- --issue-key <KEY> --stop-after-code-validation
npm.cmd run jira:execute -- --issue-key <KEY> --stop-after-behavior-validation
npm.cmd run jira:execute -- --issue-key <KEY>
```

After each checkpoint, confirm the stage records in `artifacts/workflows/<execution-id>/workflow-state.json` and review these artifacts:

| Checkpoint | Check |
|---|---|
| Test cases | `test-cases/test-cases.md` and `coverage-matrix.md` have sequential, unique `TC-*` IDs, every requirement is mapped, and `reviews/test-case-validation.md` is PASS. Expectations must be observable and not invented. |
| QA approval | `reviews/qa-approval-gate-report.md` is APPROVED within the iteration guard. Expectations are supported by `behavior-observations.json` (capability validator). The Jira Test Case issues are linked to the Story and their `[TC-###] Title` titles map to the local cases. |
| Code validation | `artifacts/workflows/<id>/generated-specs/manifest.json`: every batch has at most 5 cases, review is APPROVED, validation has 0 diagnostics and the hashes match the approved batches. The specs are in `tests/generated/<key-lower>/`, import `test`/`expect` from `../../fixtures/step-screenshot-fixture`, and have one test per TC with real assertions and no fixed waits. |
| Behavior validation | All locators were checked against the live UI and the result is PASS. |
| Full run | Playwright is scoped to this module: `artifacts/<key-lower>/playwright-results.json` belongs to this Story and every TC is PASSED. Jira Test Case results, screenshots and the summary comment are synced. QA Review and Remediation are processed, the Done Gate passes, `WORKFLOW_STATE_VALIDATION` is completed and the active pointer is cleared. |

## Stage 3: When a stage fails

1. Read the error, the failed stage record in `workflow-state.json`, and the forensics under `artifacts/workflows/<id>/forensics/` and `artifacts/<key-lower>/reviews|tasks/`.
2. Classify the failure:
   - **Environment** (Ollama down or out of memory, Jira auth, network): fix it or report BLOCKED. Then rerun the same command.
   - **Generated output quality** (Qwen code fails review or validation): let the pipeline use its own retries (`MAX_GENERATED_CODE_ATTEMPTS`). If they are exhausted, rerun with `--regenerate-qwen` and say why.
   - **Pipeline defect** (wrong mapping, state, parser or gate logic): fix the root cause in `agent/*.ts`, add or adjust the matching `agent/<name>.test.ts`, then run `npx.cmd ts-node agent/<name>.test.ts` and `npx.cmd tsc --noEmit`, then rerun the pipeline command. Explain the defect to me.
   - **Application defect** (the app really behaves differently from an approved, supported expectation): leave the test failing. The pipeline records it, and QA Review and Remediation handle it.
3. Use the invalidation flags only with a stated reason: `--regenerate-discovery` (prepare), `--regenerate-qwen`, `--rerun-playwright`. Use `--skip-qwen` only for an existing validated spec, and `--skip-test-case-creation` only if execution-owned Test Cases already exist in Jira.
4. If the same failure repeats after a fix attempt, stop and report it with evidence. Do not loop.

## Stage 4: QA Review and Remediation

- The pipeline processes Remediation issues oldest first, one at a time. Each one gets a Qwen attempt and Playwright verification, up to `MAX_REMEDIATION_ATTEMPTS`, and is escalated (`qa-remediation-escalated`) when the limit is reached. Let it run. Do not fix remediation targets manually behind its back.
- If a finding is review noise that the observed behavior contradicts, it may be closed as `NOT_APPLICABLE_FALSE_POSITIVE`, but only with audit evidence that shows the validated behavior is correct.
- If unresolved or escalated remediations block Done, stop and report them. Ask me before using `--override-unresolved-remediations`.

## Stage 5: Verify completion

- The Story's Jira status, fetched now, is Done, and the transition came from the pipeline.
- `WORKFLOW_STATE_VALIDATION` is completed with 0 findings, and `reviews/workflow-state-accuracy-report.md` agrees with Jira.
- `artifacts/workflows/active-execution.json` no longer exists, and no ownership lock is held.
- The approved batch hashes are unchanged from QA approval to execution.

## Final report

Give the final state:

- **DONE**: every gate passed, Jira is Done (verified) and ownership is released.
- **FAILED**: a test or validation failed and could not be resolved within these rules.
- **BLOCKED**: a prerequisite, decision or authorization is missing.

Then report:

- the Story key, the execution ID and how they were selected;
- every command you ran, with its exit code;
- the status of each stage, with QA iterations, batch count and review/validation results;
- the Playwright pass/fail/blocked counts for each TC;
- the Jira issues created or reused (Test Cases, QA Review, Remediations) and their confirmed statuses;
- the code fixes you made, with file paths and the tests you ran;
- open risks and the next action.
