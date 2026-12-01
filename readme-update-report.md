# README Architecture Refresh Report

## Sections changed

- Replaced the platform overview, production-readiness claim, and linear legacy architecture diagram with the current Jira-driven lifecycle.
- Added workflow lifecycle, ownership/acquisition, resume protections, execution-scoped state, and retirement sections.
- Reworked Test Case generation, Jira synchronization, and execution-centric traceability documentation.
- Added bounded-v1 architecture, generation/repair/aggregate validation behavior, and legacy-strategy handling.
- Replaced the broad “Validated Live” list and roadmap with evidence-qualified implementation, validation, and not-yet-proven sections.
- Updated commands and environment prerequisites for the current pipeline.

## Obsolete content removed or corrected

- Removed the claim that the system is production-ready for controlled autonomous operation and that its full capabilities were validated live.
- Removed manual QA strategy/Test Case authoring as a required workflow step.
- Replaced the old single-spec Qwen flow and ticket-scoped workflow-state path with bounded-v1 and execution-scoped state.
- Corrected broad claims that Playwright execution, autonomous remediation, resume, Jira synchronization, and final completion were all proven end to end.
- Clarified that discovery occurs inside `PREPARATION`, while final ownership release follows `WORKFLOW_STATE_VALIDATION`; neither is a separately named persisted stage.

## New architecture documented

- Board-based Story acquisition, `ownership.lock`, `active-execution.json`, execution identity, strict resume checks, safe invalidation, and final pointer release.
- Versioned `artifacts/workflows/<execution-id>/workflow-state.json`, persisted evidence, migration, and Jira reconciliation.
- Evidence-bound `READINESS_FAIL` and `ARCHITECTURE_SUPERSEDED` retirement.
- Autonomous Test Case/coverage-matrix generation, QA Approval Gate, Jira issue reuse/create, and per-case traceability.
- bounded-v1 manifests, deterministic batches, localized repair, hashes, aggregate checks, and retained legacy-strategy handling.
- Separate implementation claims from validated evidence and open end-to-end gaps.

## Evidence reviewed

- Current workflow and ownership/state implementations in `agent/jira-pipeline.ts`, `agent/jira-workflow-ownership.ts`, `agent/workflow-state.ts`, and `agent/retire-workflow.ts`.
- Test Case generation, Jira dedup/sync, bounded generation, and URL normalization implementations.
- Latest KAN-99 artifacts dated 2026-11-29: Discovery report, Test Case validation report, and QA Approval Gate report. The execution generated 8 cases and 7 scenarios, recorded Jira Test Case sync complete, then stopped at `QA_APPROVAL_GATE: failed` after eight REQUIRES_REWORK iterations.
- KAN-83 QA Approval report dated 2026-11-28 (APPROVED after two iterations); its workflow was subsequently retired as `ARCHITECTURE_SUPERSEDED`, so it does not prove bounded-v1 completion.
- KAN-82 live ownership validation (PASS) and KAN-78 workflow-state accuracy report (FAIL because Jira returned 404/inaccessible evidence).
- Historical remediation and Jira integration reports, which state that their command-runner/Jira simulations did not prove live Jira mutations or real end-to-end execution.

## Open validation gaps

- No evidence yet of successful bounded-v1 generated-code review and aggregate validation in a Jira execution.
- No evidence yet of successful Playwright execution under bounded-v1 or a full bounded-v1 workflow reaching Jira completion, final state validation, and ownership release.
- The latest active execution is blocked at QA approval; TC-005 and TC-008 had unresolved ambiguity findings.
- Live Jira metadata-label lookup, issue-type and transition permissions, attachment behavior, and all result-sync paths still need controlled verification.
- A current passing live workflow-state reconciliation run is not evidenced; the available KAN-78 report could not read the Jira issue.

## Checks run

The following focused offline tests passed:

- `npx.cmd ts-node agent/bounded-spec-generation.test.ts`
- `npx.cmd ts-node agent/jira-workflow-ownership.test.ts`
- `npx.cmd ts-node agent/workflow-state.test.ts`
- `npx.cmd ts-node agent/test-case-generation.test.ts`
- `npx.cmd ts-node agent/jira-test-case-dedup.test.ts`

These tests support the specific helpers and simulated behaviors listed above; they do not establish live Jira or full end-to-end bounded-v1 success.
