# AI QA Factory Production Readiness Report

**Validation date:** 2026-11-27  
**Verdict:** **NOT READY** for autonomous production operation  
**Scope:** Live Jira, local Ollama/Qwen, Playwright, persistence/resume, deduplication, remediation escalation, and repository locking.

## Executive summary

The workflow completed a controlled end-to-end run against a disposable Jira
ticket and a separate validation workspace. Jira issue creation, linking,
deduplication, state persistence, interruption recovery, and escalation skip
behavior were observed live. Local Qwen and Playwright were also exercised.

The workflow is not production-ready: the first Qwen-generated Playwright test
was invalid and required a manual correction; the remediation never passed
verification; and the parent Story transitioned to Done while its escalated
Remediation remained open. Repeated runs also attached screenshots with
repeated filenames. Repository locking and the configured default retry limit
were not validated live.

## Validation setup

- **Parent:** [KAN-64 — AI QA Factory Validation](https://rdimman.atlassian.net/browse/KAN-64), created specifically for validation and labeled `validation`.
- **Test Case:** KAN-65.
- **QA Review:** KAN-66.
- **Remediation:** KAN-67.
- Live artifacts and generated code were isolated from the existing project files. The existing worktree was already dirty; no application source change was made for this validation.
- The live remediation cap was explicitly set to **2 attempts** to bound a controlled failure test. This is not evidence that the default cap of 5 was live-tested.

## Capability checklist

| Capability | Result | Live evidence |
|---|---|---|
| Test Case deduplication | **PASS** | KAN-65 was created once and reused on repeat execution; no duplicate Test Case issue appeared. |
| Workflow state persistence | **PASS** | `workflow-state.json` persisted stage statuses, Jira keys, Playwright results, and KAN-67's attempt/escalation data across process restart. |
| Workflow resume | **PASS** | The process was stopped while `QWEN_GENERATION` was `in_progress`. Restart with `--skip-qwen` logged resumption at that stage, skipped completed Test Cases, reused the existing spec, and completed the targeted test successfully. |
| QA Review Jira sync | **PASS** | One QA Review, KAN-66, was created and linked to KAN-64; subsequent runs reused it and its links. |
| Remediation Jira sync | **PASS** | One Remediation, KAN-67, was created and linked to KAN-66; repeat runs reused the issue and link. |
| Autonomous remediation | **FAIL** | Qwen ran, but its generated remediation test deliberately failed. No live remediation completed successfully and transitioned to Done. |
| Retry limits | **PASS (limited)** | With the live cap set to 2, KAN-67 recorded two attempts and stopped retrying. The production default of 5 was not exercised live. |
| Escalation logic | **PASS (with caveat)** | KAN-67 received escalation comments and `qa-remediation-escalated`; a later run skipped it without another Qwen or Playwright attempt. Jira had no escalation transition, so the issue remained To Do/open as designed. |
| Jira linking | **PASS** | Observed links: KAN-64 → KAN-65, KAN-64 → KAN-66, and KAN-66 → KAN-67. Repeat execution reported existing links rather than creating new ones. |
| Repository locking | **NOT TESTED** | A remediation lock implementation and unit test exist, but competing live executions were not run. |
| Live Ollama/Qwen | **PASS (execution only)** | Local Ollama was reachable and `qwen3.6:35b-a3b-coding-mtp-q4_K_M` returned generated files. Output quality was not reliable enough for unattended use; see findings. |
| Live Playwright | **PASS (execution)** | The regular suite passed 53/53, generated an HTML report and 119 screenshots. The recovered targeted run passed 1/1. The controlled remediation suite had 54 passes and 2 intentional failures. |

## Observed execution sequence

Commands were run from the isolated validation workspace, using `npm.cmd` and
`npx.cmd`:

1. `npm.cmd run jira:prepare -- --issue-key KAN-64`
   - Selected KAN-64, transitioned it to In Progress, and ran discovery.
2. `npm.cmd run jira:execute -- --issue-key KAN-64`
   - Created KAN-65, KAN-66, and KAN-67; generated and ran a test; synchronized review/remediation data.
3. `npm.cmd run jira:execute -- --issue-key KAN-64 --rerun-playwright`
   - After a manual correction to the generated test in the isolated workspace, the targeted test passed; Jira issues and links were reused.
4. `npx.cmd ts-node agent/ask-qwen.ts`
   - A direct local-model probe returned output and wrote the expected proof/summary files.
5. Remediation processing invoked `npx.cmd ts-node agent/ask-qwen.ts`, followed by `npx.cmd playwright test`.
   - The first model attempt reached its output-token limit without completing a file. The next attempt generated the controlled failing test; Playwright ran 56 tests, with 54 passing and the two deliberate validation tests failing.
6. To test recovery, KAN-64 was returned to In Progress. The command
   `npm.cmd run jira:execute -- --issue-key KAN-64 --regenerate-qwen` was interrupted after the persisted state showed `QWEN_GENERATION: in_progress`.
7. `npm.cmd run jira:execute -- --issue-key KAN-64 --skip-qwen`
   - Resumed from QWEN_GENERATION, skipped completed Test Cases, passed the existing targeted test, reused Jira records/links, skipped escalated KAN-67, and completed.
8. A final live Jira read showed KAN-64 Done, KAN-65/KAN-66/KAN-67 still To Do, KAN-67 labeled escalated with three comments and three attachments, and no duplicate Test Case, Review, or Remediation issue.

## Findings and risks

### High — Qwen-generated code was not reliably executable

The initial generated KAN-64 spec referenced `page` without receiving the
Playwright fixture, so the targeted test failed. A manual correction in the
isolated workspace was required before it passed. During remediation, one
generation attempt also stopped at the model output-token limit. Although a
later attempt produced a file, that file contained the intentional failing
assertion used for escalation validation and did not verify a successful fix.
This leaves no live evidence of a Qwen-generated remediation that passes
verification without human intervention.

**Recommendation:** Add generation validation before accepting output, bounded
repair/retry behavior, and a production gate that prevents unreviewed generated
code from being treated as a successful fix.

### High — Parent Story closed while remediation remained unresolved

After escalation, KAN-67 remained open in To Do with an escalation label, but
the parent KAN-64 transitioned to Done. This can make unresolved QA work look
complete to downstream users.

**Recommendation:** Block the parent Done transition while any linked
Remediation remains open or escalated, or require an explicit audited
override.

### Medium — Repeated execution created duplicate-named attachments

The final Jira record for KAN-64 had 11 attachments. The same screenshot
filename, `01_Navigate_to_the_input-fields-page.png`, appeared three times
with different sizes. Several other screenshot filenames appeared more than
once. This is consistent with attachment deduplication distinguishing files
by both name and size.

**Recommendation:** Use a stable content hash or execution identifier for
attachment identity, and avoid re-uploading unchanged artifacts.

### Medium — Transient Jira attachment failure

The first remediation result synchronization hit a transient `fetch failed`.
Later execution attempts did synchronize results, but this demonstrates that
external Jira/network operations can fail partway through the workflow.

**Recommendation:** Make attachment/comment synchronization idempotent and
resumable, surface partial-sync status, and add bounded retries for transient
network failures.

### Validation gaps

- Retry escalation was exercised live with a cap of 2, not the default cap of
  5.
- Repository locking was found in the implementation and unit tests, but was
  not tested with concurrent live processes.
- A successful autonomous remediation and its Jira transition to Done were
  not observed.
- The first remediation attempt's result attachment was blocked by the
  transient fetch failure.

## Recommended release gates

1. Prevent parent completion when remediation is open or escalated.
2. Demonstrate Qwen-generated code that passes without manual repair, including
   generation truncation and invalid-output handling.
3. Make screenshot and Jira artifact synchronization safely idempotent.
4. Live-test the default retry limit and competing executions against the
   repository lock.
5. Run a complete controlled cycle in which a remediation passes Playwright,
   is recorded in Jira, and closes only after verification.

## Final verdict

**NOT READY** for autonomous operation. Live Jira integration, deduplication,
state recovery, and escalation were observed working, but the workflow has
unresolved correctness and traceability risks and has not demonstrated a
successful unattended remediation cycle.

## Follow-up implementation — 2026-11-28

A parent-completion gate was added after this live validation. Before attempting
to transition a parent to Done, the pipeline now checks all Remediation issues
associated through parent metadata or links from the Story/QA Review and blocks
if any are unresolved, including escalated issues. The explicit
`--override-unresolved-remediations` option records the outstanding issue keys
in workflow state and adds a Jira audit comment before allowing the transition.
The gate's unit tests and project TypeScript check pass; this follow-up has
**not** been validated against live Jira. The verdict above remains unchanged
until that live validation occurs.

## Follow-up implementation — generated-code validation

The pipeline now validates generated TypeScript, import resolution, the required
Playwright fixture import, and basic test/assertion structure before starting
Playwright. Invalid output is bounded to three Qwen generation attempts by
default (`MAX_GENERATED_CODE_ATTEMPTS`); an invalid spec cannot proceed to test
execution. Validation is also persisted as a workflow stage, and older saved
states migrate to the new state version. Unit tests and the project TypeScript
check pass. This change has not been exercised with live Qwen output or live
Playwright execution, so it does not change the report's NOT READY verdict.
