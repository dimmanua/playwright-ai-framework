# Behavioral Validation Layer Design

**Status:** Design completed before implementation; implementation and focused live validation completed  
**Scope:** Validate generated Playwright locators and elementary action/control consistency against the ticket's captured discovery artifacts before test execution.

## Current architecture

1. `agent/site-analyzer.ts` opens the target with Playwright and writes `site-map.json` and `site.png`. It records the page title, button text, links, and selected form/dropdown metadata.
2. `agent/selector-analyzer.ts` records discovered interactive elements and attributes such as tag, selector, id, role, label, placeholder, disabled, readonly, and text.
3. `jira-pipeline.ts` copies these outputs under `artifacts/<issue-key>/`, invokes Qwen, then runs `validateGeneratedCode()` before `npx.cmd playwright test`.
4. `agent/generated-code-validator.ts` checks TypeScript diagnostics, imports, the required screenshot fixture, an active `test()` call, and an `expect()` call. It does not compare a locator to the target UI.
5. `agent/workflow-state.ts` now persists version-6 workflow stages, including `BEHAVIOR_VALIDATION`.

The KAN-75 live run demonstrated the gap: the generated spec compiled and passed the structural gate, but `getByRole('button', { name: 'Primary' })` did not match the captured button controls on the live page. The discovery artifacts contain controls such as `Find Location` and `Find my color?`, but no `Primary` button.

## Implemented execution flow

```text
QWEN_GENERATION
  -> GENERATED_CODE_VALIDATION
  -> BEHAVIOR_VALIDATION
  -> PLAYWRIGHT_EXECUTION
```

Behavior validation runs after generated-code validation and before the Playwright test runner. `agent/behavior-validator.ts` parses the generated TypeScript AST, extracts allowlisted locator chains without evaluating generated code, compares them with the ticket's captured `selectors.json` / `site-map.json`, and performs a read-only browser probe against the target URL. The probe only navigates and checks locator counts/control attributes; it does not import generated test code or perform UI actions.

## Validation approach

### Locator discovery

Parse the generated TypeScript with the existing TypeScript compiler API. Extract supported statically resolvable Playwright locator calls and compare them with discovered controls:

- `getByRole()` using explicit or inferred roles and accessible-name metadata.
- `getByLabel()`, `getByPlaceholder()`, `getByText()`, and `getByTestId()`.
- `locator()` for selectors that can be resolved against captured selector metadata.

Use the existing metadata first: role, tag, accessible label, placeholder, test id, id/name, selector, text, and site-map button/link text. Match literal names and statically expressible regular expressions using Playwright-like exact/substring semantics. If metadata cannot resolve a locator, replay its parsed, allowlisted locator-builder chain against a read-only page and use `count()` to validate existence and CSS syntax.

Controls found in the discovery snapshot but absent from the initial live DOM may be conditional or revealed by earlier test steps; retain them as snapshot-backed matches. A locator absent from both discovery and the initial page fails closed.

### Behavioral consistency

Associate statically identifiable locator variables with their actions. Reject a generated flow when:

- a locator has no match in the discovery snapshot;
- a CSS selector is malformed or cannot identify a discovered control;
- an action targets a discovered disabled control; or
- a mutating action such as `fill()` or typing targets a readonly control.

Unresolvable dynamic locator expressions fail closed with a diagnostic rather than being silently accepted. Diagnostics include the spec path, source location when available, locator expression, and reason.

### Fail-closed behavior

Missing or malformed discovery artifacts, target URL, browser probe failures, unsupported unresolved locators, and locator/action inconsistencies are validation failures. The pipeline records diagnostics, marks `BEHAVIOR_VALIDATION` failed, and must not start `PLAYWRIGHT_EXECUTION`.

This first version validates against the discovery snapshot already collected for the ticket. It deliberately avoids running arbitrary generated actions before the test runner, since those actions could mutate application state.

## Workflow-state and resume behavior

- `BEHAVIOR_VALIDATION` runs immediately after `GENERATED_CODE_VALIDATION`.
- Workflow-state schema version 6 migrates version-5 states while preserving their existing stage records and initializes the new stage as pending.
- State stores the result status, diagnostics, checked locator count, generated-spec hash, discovery-artifact hash, and timestamp.
- A completed behavior stage is skipped only when both the spec and discovery hashes still match.
- Spec/discovery changes invalidate the behavior stage and downstream stages. On validation failure, Playwright and all later stages are reset to pending while the failed behavior result remains recorded.
- A validation failure adds an idempotent Jira comment marked with the issue key and spec hash, then aborts before Playwright.

## Focused tests

1. Reject the KAN-75 `Primary` button locator against the captured button-page controls.
2. Accept a discovered button locator such as `Find my color?`.
3. Reject an unknown CSS selector and malformed selector.
4. Reject clicking a discovered disabled control and mutating a readonly control.
5. Fail closed on missing/malformed discovery artifacts and dynamic locators that cannot be resolved.
6. Verify state migration, hash-based resume, and that behavior failure prevents the Playwright-stage callback from running.

## Live validation plan

- **Scenario A:** In the isolated KAN-75 workspace, retain or regenerate a spec using the nonexistent `Primary` button locator. Run the normal pipeline and verify that `BEHAVIOR_VALIDATION` fails, `PLAYWRIGHT_EXECUTION` remains pending, and Jira/workflow evidence records the block.
- **Scenario B:** Generate a spec using a control confirmed by the KAN-75 discovery snapshot. Run the normal pipeline and verify behavior validation passes and Playwright starts. Record Playwright and Jira synchronization outcomes separately from the gate result.

## Limitations

- Discovery is a snapshot; it can become stale as the target page changes.
- Dynamic controls that are absent from captured metadata are intentionally blocked unless discovery is enhanced to describe their state.
- Static control presence and action checks do not prove every multi-step outcome or the semantic quality of assertions. Playwright execution and review remain necessary.
- Accessible-name computation from captured HTML attributes is an approximation; browser accessibility-tree behavior can be more nuanced.
- Dynamic locator expressions not resolved from literals/constants are deliberately rejected. Framework-specific locator wrappers and multi-step state transitions are not inferred.

## Implementation and validation status

The implementation adds `agent/behavior-validator.ts`, integrates the new gate in `agent/jira-pipeline.ts`, and enriches discovery metadata in `agent/site-analyzer.ts` and `agent/selector-analyzer.ts`. Focused tests cover known/unknown locators, disabled and readonly actions, unresolved expressions, invalid locator probes, missing input artifacts, stable discovery hashes, v5-to-v6 migration, and downstream invalidation.

Live results for both scenarios are recorded in [behavior-validation-report.md](./behavior-validation-report.md).
