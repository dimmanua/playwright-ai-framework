# Behavioral Validation Layer Report

## Result

**PASS — both requested live gate scenarios behaved as expected.**

The behavioral gate ran between generated-code validation and Playwright. The invalid locator was blocked before Playwright; the discovery-backed locator passed the gate and reached Playwright.

## Design

The validator parses generated TypeScript with the TypeScript AST and only interprets allowlisted, statically resolvable Playwright locator chains. It compares role/name, labels, placeholders, text, test IDs, CSS selectors, and related attributes with the ticket's captured `selectors.json` and `site-map.json`. A read-only Playwright probe navigates to the ticket URL and checks locator existence and control attributes; it does not execute generated test code or perform UI actions.

Action checks reject interactions with disabled controls, mutations of readonly controls, and incompatible actions such as `selectOption()` on a non-select. Unknown or dynamic locator expressions fail closed.

Execution order:

```text
QWEN_GENERATION
  -> GENERATED_CODE_VALIDATION
  -> BEHAVIOR_VALIDATION
  -> PLAYWRIGHT_EXECUTION
```

Workflow-state schema version 6 adds `BEHAVIOR_VALIDATION`. Completed results are reusable only when both the generated-spec hash and discovery-artifact hash match. A failed behavior check leaves its diagnostics persisted, resets Playwright and later stages to pending, records an idempotent Jira comment, and exits before test execution.

## Implementation

- `agent/behavior-validator.ts` — locator extraction, discovery matching, action/control checks, read-only browser probe, and discovery hashing.
- `agent/behavior-validator.test.ts` — focused validation and stable-hash tests.
- `agent/jira-pipeline.ts` — runs the behavior gate before Playwright, validates persisted hashes for resume, invalidates downstream stages on failure, and writes deduplicated Jira failure evidence.
- `agent/workflow-state.ts` — schema version 6, `BEHAVIOR_VALIDATION`, migration from version 5, and downstream invalidation.
- `agent/workflow-state.test.ts` — migration, resume, and failed-gate downstream state coverage.
- `agent/site-analyzer.ts` — captures page headings in the site map.
- `agent/selector-analyzer.ts` — captures accessible/test-id metadata, disabled/read-only/content-editable state, and multi-select information.

## Live validation evidence

Validation ran in the isolated workspace `C:\Users\dimman\playwright-ai-framework-validation-generated-code-KAN-75` against Jira issue [KAN-75](https://rdimman.atlassian.net/browse/KAN-75), whose target page was `https://qaplayground.com/practice/buttons`.

Both runs used:

```powershell
npx.cmd ts-node agent/jira-pipeline.ts --execute --issue-key KAN-75 --skip-qwen
```

`--skip-qwen` intentionally reused the existing Qwen-generated spec so the gate could be tested deterministically. The invalid and valid locator variants were edited only in the isolated validation workspace. Qwen generation was not invoked as part of these two scenarios.

### Scenario A — invalid locator

- **Expected:** `Primary` is absent from both discovery metadata and the live page; behavior validation blocks and Playwright does not start.
- **Actual:** `GENERATED_CODE_VALIDATION` passed, then `BEHAVIOR_VALIDATION` failed with: `locator matched no discovered or live control: page.getByRole('button', { name: 'Primary' })`.
- The pipeline exited before its Playwright stage. The workflow recorded `BEHAVIOR_VALIDATION=failed` and reset `PLAYWRIGHT_EXECUTION=pending`.
- Jira comment [10016](https://rdimman.atlassian.net/browse/KAN-75?focusedCommentId=10016) contains the `BLOCKED` result, spec hash marker, and diagnostic.
- **Scenario result: PASS.**

### Scenario B — discovery-backed locator

- **Expected:** A locator matching a discovered and live control passes behavior validation and reaches Playwright.
- **Actual:** Replaced the nonexistent name with the discovered `Find my color?` button. Behavior validation passed after checking one locator. Playwright ran one test and **1 passed**.
- Jira synchronization reused Test Case **KAN-76** and QA Review **KAN-77**; it did not create duplicates. Existing screenshots were recognized and skipped. Jira execution comment [10017](https://rdimman.atlassian.net/browse/KAN-75?focusedCommentId=10017) recorded the run.
- The normal successful workflow transitioned KAN-75 to **Done**; Jira confirmed that status.
- **Scenario result: PASS.**

### Resume verification

A subsequent execution against the completed ticket logged:

- `[STATE] Skipping completed stage: BEHAVIOR_VALIDATION`
- `[STATE] Skipping completed stage: PLAYWRIGHT_EXECUTION`

This verified that unchanged spec and discovery hashes permit safe reuse. Final persisted state was schema version 6 with behavior validation, Playwright execution, and the Done transition completed.

## Automated verification

Passed:

- `npx.cmd tsc --noEmit`
- `agent/behavior-validator.test.ts`
- `agent/workflow-state.test.ts`
- `agent/generated-code-validator.test.ts`
- `agent/jira-test-case-dedup.test.ts`
- `agent/jira-review-sync.test.ts`
- `agent/jira-completion-gate.test.ts`
- `agent/remediation-executor.test.ts`

The local Ollama endpoint responded to a reachability check. Qwen inference was not run for this validation, so model prompt/response behavior is **not tested here**.

## Remaining limitations

- Discovery is a snapshot and can become stale; the read-only live probe only sees the initial page state.
- The validator checks locator existence and basic action/control compatibility, not the complete semantics of multi-step user flows or assertion correctness.
- Dynamic expressions and unsupported locator wrappers fail closed and may reject legitimate generated code until explicitly supported.
- Accessible-name matching against captured metadata is an approximation; the live Playwright probe helps but does not prove that a locator is semantically correct for every state.
- This focused validation does not establish overall production readiness or validate Qwen generation.
