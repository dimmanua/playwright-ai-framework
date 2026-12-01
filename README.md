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

These statuses describe distinct levels of evidence. A passing unit test or a completed early pipeline stage is not evidence that the full Jira-to-Done path has passed.

### Implemented

- Board-based Story acquisition, exclusive process lock, active execution ownership, strict resume checks, execution-scoped versioned state, and final ownership release.
- Discovery URL normalization, site/selector discovery, autonomous Test Case and coverage-matrix generation, Jira Test Case reuse/create, and QA approval/revision gating.
- bounded-v1 deterministic batching, per-batch review/validation and localized repair, aggregate coverage validation, behavioral validation, Playwright result capture, and Jira result/review/remediation synchronization.
- Evidence-bound `READINESS_FAIL` and `ARCHITECTURE_SUPERSEDED` retirement.
- State reconciliation, escalation, and the parent Story Done Gate.

### Validated

- **Ownership:** The 2026-11-28 live ownership validation report records a PASS for Jira Story read, execution-scoped state, and resume preserving the execution ID. Offline ownership tests also cover conflicting ownership, completion, and both retirement classifications.
- **Discovery:** The 2026-11-29 KAN-99 discovery report records HTTP 200 and retained site-map/selector artifacts for the target URL.
- **Autonomous Test Case generation:** The 2026-11-29 KAN-99 generation report records 8 parsed Test Cases, 7 scenarios, parser PASS, and coverage-ID mapping PASS.
- **Jira Test Case sync:** The KAN-99 execution state records `JIRA_TEST_CASE_SYNC` completed with 8 case mappings before approval. Historical deduplication tests cover create/reuse/idempotency; live Jira query/label behavior has separate limitations below.
- **QA Approval Gate:** Its implemented path has been exercised. The 2026-11-28 KAN-83 report reached APPROVED after two iterations, but that execution used the legacy single-spec architecture and was later retired as `ARCHITECTURE_SUPERSEDED`. This does not prove bounded-v1 approval-to-completion.
- **bounded-v1 mechanics:** Offline tests cover deterministic partitioning, manifest validation, localized batch invalidation, and resume for 15- and 50-case fixtures. These tests do not prove the generated-code or Playwright phases of a live bounded-v1 execution.
- **Retirement and state:** Offline ownership/state tests exercise execution-scoped resume, supported migration, retirement audit records, and ownership release. Jira remediation and workflow accuracy also have helper-level tests and simulated integrations.

### Not yet proven

- **Latest execution is not complete:** The most recent KAN-99 workflow state is still active and stops at `QA_APPROVAL_GATE: failed`. Its 2026-11-29 report ended REQUIRES_REWORK after the maximum eight iterations, with unresolved ambiguity findings for TC-005 and TC-008. Qwen spec generation, generated-code validation, behavior validation, Playwright execution, final Jira result sync, Done Gate, and final state validation were not reached in this execution.
- **Successful bounded-v1 generated-code path:** No reviewed evidence shows all batches generated, reviewed, and aggregate-validated in a Jira execution.
- **Successful Playwright execution under bounded-v1:** Not demonstrated. Existing Playwright tests and simulated remediation tests are not proof of this path.
- **Full end-to-end completion:** No current evidence shows a bounded-v1 Story passing through Jira result synchronization, all completion gates, final state validation, and active-pointer release.
- **Live Jira coverage of every sync path:** Offline tests cover idempotency, but Jira metadata-label search, issue-type/transition permissions, attachments, and all result-sync paths require controlled live verification. Historical reports explicitly note that simulated adapters do not prove Jira accepted those mutations.
- **Workflow-state accuracy report limitations:** The 2026-11-28 KAN-78 report is FAIL because Jira returned 404 / inaccessible issue evidence; it does not establish a current passing live reconciliation run.

The framework should therefore be described as a platform with substantial implemented and partially validated workflow automation, not as production-ready or proven for autonomous end-to-end completion.

## License

MIT
