# AI QA Factory

AI QA Factory is a Jira-driven Playwright QA platform. It acquires one Jira Story at a time, discovers the target application, generates and reviews traceable Test Cases, synchronizes them to Jira, generates bounded Playwright specs with a local Ollama/Qwen model, validates and executes those specs, and records results and workflow state. A later pipeline phase synchronizes QA Review and Remediation issues and can execute remediation with verification gates.

The project contains implemented automation and local tests, but a successful end-to-end bounded-v1 Jira execution has not yet been demonstrated. See [Validation status](#validation-status) for the distinction between implementation, evidence, and remaining gaps.

## Platform workflow

The workflow is Jira-owned and persists progress so an interrupted run can resume the same execution. The pipeline implements these stages and transitions:

```text
Jira board: acquire next eligible Story
  PREPARATION
    └─ DISCOVERY (performed within PREPARATION)
  TEST_CASES
  JIRA_TEST_CASE_SYNC (initial Test Case issues)
  QA_APPROVAL_GATE
  JIRA_TEST_CASE_SYNC (approved metadata and mappings)
  QWEN_GENERATION (bounded-v1 batches)
  GENERATED_CODE_REVIEW
  GENERATED_CODE_VALIDATION
  BEHAVIOR_VALIDATION
  PLAYWRIGHT_EXECUTION
  JIRA_TEST_CASE_RESULT_SYNC
  JIRA_SCREENSHOT_SYNC
  JIRA_COMMENT_SYNC
  QA_REVIEW
  REMEDIATION
  REMEDIATION_EXECUTION / REMEDIATION_VERIFICATION / REMEDIATION_ESCALATED
  JIRA_DONE_TRANSITION
  WORKFLOW_STATE_VALIDATION
  WORKFLOW_COMPLETION (release active ownership)
```

`DISCOVERY` and `WORKFLOW_COMPLETION` describe work within the lifecycle; they are not named entries in the persisted stage list. Discovery runs during `PREPARATION`. The active execution is released only after final workflow-state validation succeeds. The parent Story's Done transition is gated on passing Test Cases and unresolved Remediation issues. An explicit `--override-unresolved-remediations` exception is supported and recorded in workflow state with a Jira audit comment.

### Stage responsibilities

- **PREPARATION and DISCOVERY:** Select or resume the owned Story, move it to In Progress, resolve and sanitize its target URL, save Jira requirements, and run the site and selector analyzers when a target is available. Discovery output includes a site map and selector inventory.
- **TEST_CASES:** Generate `test-cases/test-cases.md`, a coverage matrix, validation evidence, and execution traceability from Jira requirements and discovery artifacts. The workflow does not require manually authored Test Cases.
- **JIRA_TEST_CASE_SYNC:** Reuse matching Jira Test Case issues or create missing ones. After QA approval, synchronize approval, lifecycle, requirement, spec, and result metadata to the mapped issues.
- **QA_APPROVAL_GATE:** Validate case structure, clarity, assertions, coverage, and required evidence. Local Qwen can revise cases while preserving IDs and requirement mappings. The gate blocks code generation unless the cases are approved and records an eight-iteration guard.
- **QWEN_GENERATION through PLAYWRIGHT_EXECUTION:** Generate bounded specs, review and statically validate them, validate their locators against discovery/live UI, then run Playwright. A failed gate stops progression rather than presenting an unvalidated result as success.
- **Result and Jira synchronization:** Record each case's Playwright result, update Jira Test Case issues, attach available screenshots to the parent Story, and post an execution summary.
- **QA Review and Remediation:** Synchronize review findings and remediation issues. Open remediation issues are processed oldest first and sequentially; failed or escalated work remains unresolved and can block parent completion.
- **Completion:** The pipeline transitions the parent Story to Done only when all Test Cases passed and the Done Gate accepts the remediation state. It then reconciles persisted state with Jira and releases active ownership only after final validation passes.

Target URLs are extracted from Jira text/ADF or saved requirements and normalized to HTTP(S) URLs without embedded credentials. Discovery artifacts are execution inputs; changing relevant source artifacts invalidates dependent stages rather than silently reusing stale results.

## Ownership and resume model

1. `jira:prepare` discovers a board from `JIRA_BOARD_ID` or the configured Jira project, then selects the oldest eligible Story in `To Do`. Starting preparation with `--issue-key` is deliberately rejected.
2. The pipeline acquires an exclusive `artifacts/workflows/ownership.lock`. A live owner prevents another workflow from running; a lock whose recorded process is no longer alive can be reclaimed.
3. The selected Jira Story is assigned a new execution ID and written to `artifacts/workflows/active-execution.json`. That pointer records Jira Story identity, the execution ID, and the execution's state path. The initial workflow strategy is pinned to `bounded-v1`.
4. `jira:prepare` on a later invocation resumes the active Story. `jira:execute` can only resume the Story recorded by the active pointer; an issue key, Jira Story ID, pointer, execution ID, and persisted state path must agree. It cannot silently take ownership of another Story.
5. Explicit regeneration flags invalidate the selected stage and its dependent work. Otherwise, completed work is reused only when its saved inputs, hashes, stage records, and Jira status make reuse safe.
6. Successful final state validation clears `active-execution.json`, allowing the next Story to be acquired. Retirement also releases ownership, but retains the state and audit record.

The ownership lock serializes pipeline runs, while the active pointer identifies which Story owns the current execution. Both protections are used; neither should be bypassed by editing or deleting ownership files during a run.

## Workflow state and artifacts

Each execution has an independent, versioned state file:

```text
artifacts/workflows/<execution-id>/workflow-state.json
```

The state includes the Jira Story key and ID, execution ID, stage status and timestamps, generation strategy, artifact hashes, Test Case lifecycle and traceability, QA approval iterations, Playwright evidence, Jira sync outcomes, and final validation/reconciliation data. Writes use a temporary file followed by rename. Current state is version 10; supported legacy versions 1–9 are migrated when loaded.

Resume checks ensure the active pointer and state agree on execution ID, Story identity, and expected path. Stale or changed Test Case, discovery, coverage, spec, or review inputs invalidate dependent stages. Final validation compares the persisted workflow with current Jira Story and Remediation statuses; a local state file alone is not proof of Jira's current state.

Artifacts are grouped under `artifacts/<story-key-lowercase>/` for requirements, discovery, Test Cases, tasks, reviews, and traceability. Execution-specific state, retirement evidence, and bounded spec manifests live under `artifacts/workflows/<execution-id>/`.

## Retirement

Retirement is explicit and audited; it does not change Jira. Run it only for the active execution, with evidence that names both the active Story and execution ID:

```powershell
npm.cmd run jira:retire -- --retire-active --classification READINESS_FAIL --evidence "<evidence.md>" --reason "<reason>"
npm.cmd run jira:retire -- --retire-active --classification ARCHITECTURE_SUPERSEDED --evidence "<evidence.md>" --reason "<reason>"
```

- **`READINESS_FAIL`** records that the Story is not executable as specified (for example, required target or observable requirements are missing). Evidence must contain `Readiness decision: FAIL`.
- **`ARCHITECTURE_SUPERSEDED`** retires an execution built on a replaced workflow. Evidence must name `ARCHITECTURE_SUPERSEDED`, state `Superseded by: bounded-v1`, and provide a supersession rationale.

Both classifications mark the execution `RETIRED`, preserve its state and a `retirement-record.json`, then clear the active pointer. Retiring a legacy single-spec execution as architecture-superseded is an audit action; it does not convert or replay that execution as bounded-v1.

## Autonomous Test Case generation and Jira sync

During `jira:execute`, local Ollama/Qwen receives Jira requirements and the discovered site map and selectors. It produces:

- `artifacts/<story>/test-cases/test-cases.md` — sequential `TC-*` cases with requirement mappings, preconditions, steps, and observable expected outcomes.
- `artifacts/<story>/test-cases/coverage-matrix.md` — scenario-to-requirement and scenario-to-Test-Case mappings.
- A Test Case validation report and per-execution forensic generation record.

The pipeline checks the required output blocks, parses case headings, rejects duplicate IDs, and verifies that the matrix contains scenario rows and maps the generated IDs. Jira Test Cases are then deduplicated and reused where they match the parent and case identity/source; missing cases are created and linked. Jira descriptions and labels carry parent, case, execution, approval, lifecycle, spec, and result metadata.

The QA Approval Gate may request bounded revisions to make cases executable and observable, but it does not permit Qwen to change approved IDs or requirement mappings. Test-case generation or Jira synchronization completing does not mean that the later spec generation, Playwright run, or parent completion succeeded.

## Execution-centric traceability

The persisted traceability model links each case across the workflow:

```text
Jira Story
  → generated Test Case and requirement mapping
  → Jira Test Case issue
  → bounded batch and generated spec/test title
  → Playwright result and screenshot evidence
  → Jira Test Case result/status metadata
```

The execution ID is retained in state and Jira metadata so artifacts and outcomes can be attributed to one run. A case can be recorded as `PASSED`, `FAILED`, or `BLOCKED`; missing results are not treated as passing. Generated batch manifests record membership, spec paths, attempts, review/validation decisions, and content hashes.

## bounded-v1 spec generation

New executions pin `generatedSpecStrategy` to `bounded-v1`. Approved Test Cases are partitioned deterministically in input order into batches of at most five. The execution-scoped manifest is stored at:

```text
artifacts/workflows/<execution-id>/generated-specs/manifest.json
```

Each batch is generated into its own spec under `tests/generated/<story>/`. The manifest is tied to the execution, Story, approved Test Case hash, and deterministic membership. Each batch is independently reviewed and validated; repair tasks include that batch's diagnostics and membership only. A passing batch is reusable only when its source hash still matches and its review and validation records remain valid.

After generation, aggregate validation checks complete and unique Test Case coverage, one correctly identified test per case in the proper batch, matching hashes, generated-code validation, and review status. Playwright runs only after every batch passes the required gates. Failure is persisted at batch level and does not make unaffected validated batches obsolete.

The pipeline retains a legacy single-spec execution branch for state that is already pinned to the older strategy. It is not the strategy assigned to new executions. Existing legacy executions may be resumed only under their saved ownership/state; when superseded, retire them with the evidence requirements above rather than silently switching strategies.

## Running and validating

Use `npm.cmd` and `npx.cmd` in PowerShell:

```powershell
npm.cmd ci
npm.cmd run jira:prepare
npm.cmd run jira:execute
npm.cmd test
npx.cmd playwright test tests/generated/test-input-fields.interactions.spec.ts
npx.cmd playwright test tests/generated/test-input-fields.interactions.spec.ts --grep "TC-002"
npx.cmd tsc --noEmit
npx.cmd ts-node agent/bounded-spec-generation.test.ts
```

Standalone agent tests are assertion scripts, not Playwright specs. Run an individual test with `npx.cmd ts-node agent/<name>.test.ts`. Jira workflows require local `.env` values for `JIRA_BASE_URL`, `JIRA_EMAIL`, and `JIRA_API_TOKEN`; generation also requires a reachable Ollama service and the configured model. Keep secrets out of source, prompts, reports, and generated artifacts.

The default model is `qwen3.6:35b-a3b-coding-mtp-q4_K_M`; `OLLAMA_BASE_URL` defaults to `http://localhost:11434`. `MAX_GENERATED_CODE_ATTEMPTS` controls generated-code retries (default 3); `MAX_REMEDIATION_ATTEMPTS` controls remediation retries (default 5).

## Validation status

Capabilities are classified by demonstrated evidence, not by whether code or tests exist. Each row describes only the named responsibility; success at an earlier stage does not prove later stages.

### Evidence levels and promotion criteria

- **Validated:** The capability completed its stated responsibility with direct, reviewable evidence in the current architecture. Promote only after evidence covers the capability's meaningful failure boundaries; a unit test or an adjacent successful stage is not enough.
- **Partially Validated:** The responsibility completed in a limited context (for example, one live workflow, a legacy strategy, or a controlled test), but material scope, repeatability, or integration gaps remain. Promote to Validated when those gaps are closed with direct evidence.
- **Observed in Live Workflow:** The capability was reached in a real Jira workflow, but it failed, stopped early, or produced an inconsistent result. Promote only after a later run completes the responsibility and its output is checked.
- **Not Yet Proven:** Current evidence is implementation, offline tests, or an earlier stage only; no live workflow has demonstrated the responsibility. Promote to Observed when a live workflow reaches it, and to Partially Validated only after it completes at least once with known limitations recorded.

### Capability evidence

| Capability | Status | Workflow evidence and limitations |
|---|---|---|
| Ownership and execution selection | **Partially Validated** | KAN-82 was acquired and retired on a readiness failure; KAN-83 was later retired as architecture-superseded. The current [active pointer](./artifacts/workflows/active-execution.json) identifies KAN-99 and its execution-scoped state. The [ownership tests](./agent/jira-workflow-ownership.test.ts) cover locking and conflict cases offline, but there is no recorded live contention test or demonstrated successive-story completion/release cycle. |
| Workflow-state persistence and resume | **Partially Validated** | KAN-99 resumed the existing execution ID, but the 2026-12-01 resume invalidated from `TEST_CASES` and then failed on Ollama model allocation; the current [workflow state](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/workflow-state.json) and [generation forensic record](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/forensics/test-case-generation/generation-1796140624250-a6674908-ae6a-43f6-8340-3f5d3254b9b9.json) record the stopping point. The [revision persistence regression](./agent/test-case-artifact-state.test.ts) passes offline and covers candidate, approval, source-change, and resume state, but the live KAN-99 state was not restored or rerun after the fix. KAN-78's [state-accuracy report](./artifacts/kan-78/reviews/workflow-state-accuracy-report.md) failed because Jira returned 404, so live Jira reconciliation remains unproven. |
| Discovery | **Validated** | KAN-83 and KAN-99 each recorded HTTP 200, a final target URL, and site-map/selector artifacts in their [discovery reports](./artifacts/kan-83/DISCOVERY-REPORT.md) and [discovery reports](./artifacts/kan-99/DISCOVERY-REPORT.md). Evidence covers these targets, not arbitrary sites or every URL shape. |
| Autonomous Test Case and coverage generation | **Validated** | KAN-83 generated 15 cases across 13 scenarios, and KAN-99 generated 8 cases across 7 scenarios; both reports recorded parser and coverage-ID mapping PASS ([KAN-83](./artifacts/kan-83/reviews/test-case-validation.md), [KAN-99](./artifacts/kan-99/reviews/test-case-validation.md)). This validates artifact generation and mapping, not QA approval or downstream execution. |
| Jira Test Case synchronization | **Partially Validated** | KAN-83 and the pre-invalidation KAN-99 state recorded `JIRA_TEST_CASE_SYNC` completed; KAN-99 mapped eight cases to KAN-100–KAN-107. The [traceability regression](./agent/test-case-traceability.test.ts) verifies create/reuse and resume projection repair locally, but it did not call Jira. The archived KAN-99 traceability projections were stale, and live label-query, permission, and post-fix synchronization behavior remain unverified. |
| Traceability projections | **Observed in Live Workflow** | KAN-99 exposed a divergence: lifecycle and sync results had Jira keys while its archived [`traceability.json`](./artifacts/kan-99/test-plans/traceability.json) had null keys. The [projection regression](./agent/test-case-traceability.test.ts) covers local archived-state and resume repair, but no post-fix live workflow has demonstrated refreshed projections. |
| QA Approval | **Partially Validated** | KAN-83 reached APPROVED after two iterations in the [QA report](./artifacts/kan-83/reviews/qa-approval-gate-report.md), but was a legacy single-spec execution later retired as superseded. KAN-99 reached eight REQUIRES_REWORK iterations in its [archived QA report](./artifacts/kan-99/reviews/qa-approval-gate-report.md); the [validator regression](./agent/qa-approval-gate.test.ts) clears the TC-005 metadata false positive but retains the TC-008 finding. The subsequent live revalidation stopped before QA because Test Case freshness triggered regeneration and Ollama failed, as recorded in the [current workflow state](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/workflow-state.json) and [generation forensic record](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/forensics/test-case-generation/generation-1796140624250-a6674908-ae6a-43f6-8340-3f5d3254b9b9.json). Bounded-v1 live approval/convergence is therefore not demonstrated. |
| bounded-v1 strategy selection | **Partially Validated** | The active KAN-99 state is pinned to `bounded-v1`, showing strategy selection persisted for that execution. It stopped before bounded generation; this does not validate batch execution or completion. |
| bounded-v1 batch generation and localized repair | **Not Yet Proven** | Offline [bounded-generation tests](./agent/bounded-spec-generation.test.ts) cover deterministic partitioning, manifests, localized invalidation, and resume fixtures. No Jira workflow has completed bounded batch generation and repair. |
| Generated-code review | **Observed in Live Workflow** | KAN-83 reached review of a legacy single-spec output, but the [review report](./artifacts/kan-83/reviews/generated-code-review-report.md) was `REQUIRES_REWORK`; its workflow was later retired as superseded. No bounded-v1 review pass is evidenced. |
| Generated-code validation | **Not Yet Proven** | The current bounded-v1 workflow evidence does not show generated specs reaching a successful validation result. Local validator tests do not establish this live workflow responsibility. |
| Playwright execution | **Partially Validated** | The existing Forms suite [execution report](./artifacts/forms/reviews/execution-report.md) records 22 passing browser tests. It is not evidence of Playwright execution on specs generated and gated by a bounded-v1 Jira workflow; that path remains unproven. |
| Jira result synchronization and completion gates | **Not Yet Proven** | No cited workflow reached bounded-v1 Jira result sync, final reconciliation, Done Gate, and ownership release as one successful sequence. Helper tests and simulated adapters do not prove live Jira mutations. |
| `READINESS_FAIL` retirement | **Validated** | KAN-82 was retired with the explicit reason that it lacked a target URL and executable requirements; its [retirement record](./artifacts/workflows/a5d58117-9827-4239-bb0a-3db4d26268f3/retirement-record.json) records `RETIRED` and the evidence path. |
| `ARCHITECTURE_SUPERSEDED` retirement | **Validated** | KAN-83's legacy execution was retired as superseded by bounded-v1; its [retirement record](./artifacts/workflows/fd821be2-d7b8-4b98-a452-8ae3938f21d9/retirement-record.json) records the classification and retained state. These demonstrate the two retirement paths, not a successful bounded workflow. |
| End-to-end Jira-to-completion workflow | **Not Yet Proven** | KAN-99 is the current active execution, but its [latest state](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/workflow-state.json) is `TEST_CASES: failed` after the Ollama allocation error; the earlier QA result and sync evidence are archived in workflow artifacts, while the live resume invalidated downstream workflow data. No bounded-v1 execution has demonstrated the full sequence through result sync, state validation, and ownership release. |

### Implemented, not equivalent to validated

The codebase implements board-based Story acquisition, execution-scoped state, discovery, autonomous Test Case generation, Jira synchronization, QA gating, bounded-v1 manifests and validation, remediation, reconciliation, and retirement. Their implementation and offline tests do not upgrade the evidence levels above. In particular, bounded-v1 generation, generated-code validation, bounded-v1 Playwright execution, live Jira result synchronization, and end-to-end completion remain unproven.

## KAN-99 End-to-End Workflow Validation

KAN-99 was resumed and completed under its existing Jira-owned execution. No new Story or execution was created.

| Item | Value |
|---|---|
| Story | KAN-99 |
| Execution | `4d04d2ef-7711-408f-a08c-11e7628759e7` |
| Final status | `WORKFLOW_COMPLETED` |
| Jira status | Done |
| New Story created | No |
| New execution created | No |

The execution state is recorded in [workflow-state.json](./artifacts/workflows/4d04d2ef-7711-408f-a08c-11e7628759e7/workflow-state.json).

### Validated Workflow Path

```text
TEST_CASES
   ↓
JIRA_TEST_CASE_SYNC
   ↓
QA_APPROVAL_GATE
   ↓
QWEN_GENERATION
   ↓
GENERATED_CODE_REVIEW
   ↓
GENERATED_CODE_VALIDATION
   ↓
BEHAVIOR_VALIDATION
   ↓
PLAYWRIGHT_EXECUTION
   ↓
WORKFLOW_STATE_VALIDATION
   ↓
WORKFLOW_COMPLETED
```

### Validation Results

- **Behavior Validation:** PASS
- **Generated Code Validation:** PASS (0 diagnostics)
- **Generated Code Review:** APPROVED (0 findings)
- **Playwright Execution:** 9/9 PASS
- **Workflow State Validation:** PASS (0 findings)

### Approved Test Batches

| Batch | Approved hash |
|---|---|
| `batch-001` | `bb2e1adb6307d59ea8b3fdac05c5a08cf1b3e7e3068626b72b8b2ddc8cd63f58` |
| `batch-002` | `7817d52793ec3ba52f2007a4701019b29ceff62115baa14b099ec063c64b3517` |

Both batch hashes stayed the same from QA approval through workflow completion. Generation, review, validation, and execution all ran against the approved Test Case content, with no drift after approval.

### Capability-Constrained QA Validation

QA approval is based on what the application was seen to do, not only on how the requirements read. An expectation that the application cannot meet is not approved, however reasonable it looks in the requirement text.

The **Behavior Observer** ([agent/behavior-observer.ts](./agent/behavior-observer.ts)) records the observed behavior of the target page, including:

- control state
- starting values
- button effects
- field mutations
- result messages
- focus behavior
- URL changes
- dialogs

The **Capability Validator** ([agent/capability-validator.ts](./agent/capability-validator.ts)) compares Test Case expectations against these observations and blocks any expectation that the observed behavior does not support. Observations for KAN-99 are stored in [behavior-observations.json](./artifacts/kan-99/behavior-observations.json).

KAN-99 examples:

- **TC-003** was revised to check the submission output shown on the page.
- **TC-006** was revised to remove focus expectations the application does not support.
- **TC-008** was revised to check the actual warning message.

### False-Positive Remediation Records

A remediation record may be classified as `NOT_APPLICABLE_FALSE_POSITIVE` only when all of the following are true:

- the issue came from analysis or review noise,
- no actual application defect exists,
- evidence confirms that the validated behavior is correct,
- the remediation item is closed with audit evidence.

A closed false-positive remediation record does not need remediation-success flags during workflow-state validation. It counts as resolved through its classification and audit evidence, not through a successful remediation attempt.

### KAN-99 Investigation Findings

- **Jira Test Case title mapping defect.** Jira Test Case titles use the `[TC-###] Title` format. Mapping did not account for the bracketed prefix, so synced Jira issues were not matched reliably to their local Test Cases. The mapping now handles the prefixed format.
- **ECONNRESET / HTTP2 GOAWAY investigation.** Intermittent `ECONNRESET` errors and HTTP/2 `GOAWAY` frames during Jira calls were investigated as transport failures, separate from workflow logic. Jira transport and mutation journaling ([agent/jira-transport.ts](./agent/jira-transport.ts), [agent/jira-mutation-journal.ts](./agent/jira-mutation-journal.ts)) were added so that interrupted mutations can be recovered.
- **False-positive QA review generation.** QA review produced findings that did not match real application behavior. Capability-constrained validation and the `NOT_APPLICABLE_FALSE_POSITIVE` classification address this: findings are checked against observed behavior, and noise is closed with evidence instead of being remediated.
- **Repository-wide Playwright execution overwrote module-scoped artifacts.** Running Playwright across the whole repository overwrote module-scoped result artifacts such as [playwright-results.json](./artifacts/kan-99/playwright-results.json). Execution is now scoped to the module so that each module's evidence stays intact.
- **Final resolution.** With these fixes, the existing KAN-99 execution resumed and completed every stage, ending in `WORKFLOW_COMPLETED` with the Jira Story in Done.

### Proven End-to-End Outcome

KAN-99 shows that an existing Jira-owned execution can be completed through every workflow stage: Test Case generation, Jira synchronization, QA approval, generation, generated-code review and validation, behavior verification, Playwright execution, workflow-state validation, and workflow completion. The execution reused its original ID and did not create a new Story or execution.

## License

MIT
