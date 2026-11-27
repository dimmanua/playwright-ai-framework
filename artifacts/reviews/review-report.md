# QA Review — QA Playground Input Fields

**Reviewed:** 2026-11-26  
**Target:** `https://qaplayground.com/practice/input-fields`  
**Review scope:** coding standards, architecture, test cases, coverage matrix, Page Objects, fixtures, generated specs, and AI-generation tooling.

## Executive summary

The approved `tests/generated` suite is technically sound: **17/17 Chromium tests pass**, TypeScript compilation passes, every active generated spec contains assertions, and no hardcoded waits or disabled tests were found. The suite follows the Page Object and fixture patterns, and its locators generally follow the documented role/name/test-ID preference.

The project is **not fully compliant**. The retained AI-generated smoke spec is action-only and the generator that created it emits action-only CSS-locator tests. These are explicit violations of the coding standards and prevent an approval across the whole project. TC-018 is also correctly left out of automation because the required-field and maximum-length contract is unconfirmed.

**Overall decision: Needs remediation.**

## Verification

| Check | Result |
|---|---|
| `npx.cmd tsc --noEmit` | Passed |
| `npx.cmd playwright test --project=chromium` | 17 passed |
| Hardcoded waits in active project code | None found |
| Disabled or focused tests | None found |
| Action-only tests in active `tests/generated` suite | None found |
| Action-only retained/generated smoke spec | 1 found |

## Coverage assessment

TC-001 through TC-017 are implemented and TC-018 is intentionally blocked. Coverage is adequate for the supplied requirements:

- Page identity and initial Practice state
- Typical, empty, whitespace, short, long, Unicode, and punctuation movie names
- Append behavior and Tab focus
- Read and clear behavior
- Disabled and readonly states
- Tab and panel behavior
- Keyboard focus and narrow viewport behavior
- Accessible names and roles

The only meaningful assertion gap within covered cases is tab exclusivity in TC-014. The primary suite should also verify that only the selected tab remains selected and that the other tab panels are hidden.

## Findings

### QA-001 — Generated smoke spec violates the action/assertion standard

**Priority:** High  
**Status:** Open

**Finding:** `agent/output/generated.spec.ts` performs navigation and fills three inputs but contains no assertion. This is an action-only test, and navigation depends on `process.env.TEST_URL || ''`.

**Impact:** The test cannot verify an outcome, and with an unset `TEST_URL` it can attempt navigation to an invalid or empty URL. It may create false confidence or a configuration-dependent failure without the test being meaningful.

**Recommendation:** Remove or replace this smoke spec with a standards-compliant test that navigates an explicit target and asserts a user-visible outcome. Add a fixture or environment configuration for the target URL rather than falling back to an empty string.

### QA-002 — Test generator creates non-compliant tests

**Priority:** High  
**Status:** Open

**Finding:** `agent/test-generator.ts` emits CSS `page.locator(...)` calls and does not add any assertions. It also embeds `process.env.TEST_URL || ''` in the generated spec. It is the source of the action-only smoke-spec violation.

**Impact:** Rerunning the generator recreates standards violations and produces tests that pass only if actions do not throw, not tests that prove behavior. CSS selectors are less resilient and bypass the preferred accessible-locator hierarchy.

**Recommendation:** Update the generator to use the project Page Object and fixture patterns, derive accessible locators in its selector layer, and include at least one scenario-specific Playwright assertion per test. Add generation validation or compile/QA steps before output is accepted.

### QA-003 — Tab test does not verify exclusive tab state

**Priority:** Medium  
**Status:** Open

**Finding:** TC-014 verifies that the selected tab has `aria-selected="true"` and that its panel is visible, but it does not verify that the other tabs become `false` or that inactive panels become hidden.

**Impact:** An implementation that leaves multiple tabs selected or leaves stale panels visible could pass while the tab set has incorrect accessibility and UI state.

**Recommendation:** Add assertions that the selected tab is the only tab with `aria-selected="true"` and that its associated panel is visible while the other tab panels are hidden.

### QA-004 — A weak focus-visible assertion mutates focus

**Priority:** Low  
**Status:** Open

**Finding:** TC-015 evaluates focus appearance and calls `blur()` inside the same browser evaluation. It is more complex than necessary and removes focus after the check.

**Impact:** The test is less readable and may be sensitive to changes in browser focus styling. The current Chromium run passed, but the check does not isolate focus styling from unrelated computed-style changes.

**Recommendation:** Prefer a direct `toBeFocused()` assertion plus a clear, stable CSS-visible condition or a screenshot/accessibility-oriented focus check. Avoid mutating focus in the assertion itself.

### QA-005 — Redundant fixture re-export layer

**Priority:** Low  
**Status:** Open

**Finding:** `tests/fixtures/input-fields-fixture.ts` re-exports the root fixture and Page Object, but the active specs import the root fixture directly.

**Impact:** The extra alias layer adds a second location for fixture imports and exposes several unnecessary aliases. It currently creates no behavioral failure, but it reduces maintainability and may confuse future additions.

**Recommendation:** Standardize imports on one fixture module and remove the unused compatibility re-export module or explicitly document it as the single public fixture entry point.

### QA-006 — `environment-doctor.ts` is not fully type-safe and uses a prohibited tool form

**Priority:** Low  
**Status:** Open

**Finding:** `agent/environment-doctor.ts` declares `catch (error: any)` and invokes `npx` directly. The environment rules require `npx.cmd` on Windows and TypeScript strict mode is enabled.

**Impact:** Explicit `any` weakens type safety, and the direct `npx` invocation conflicts with the documented Windows execution workflow.

**Recommendation:** Catch as `unknown`, use a type-safe `instanceof Error` message check, and replace `npx` invocations with `npx.cmd` when running in this Windows environment.

## Standards compliance

| Area | Result |
|---|---|
| Language | Pass — TypeScript project |
| Strict mode | Pass — `strict: true` |
| Playwright Test | Pass for active suite |
| Hardcoded waits | Pass — none found |
| Locator hierarchy | Pass for active Page Object; generator and smoke spec violate CSS/locator expectations |
| Assertions | Pass in active suite; fail in retained generated smoke spec |
| Page Object Model | Pass — active suite uses `InputFieldsPage` |
| Reusable fixtures | Pass — one functional fixture definition |
| Shared code extraction | Pass — locators and fixture setup are centralized |
| Spec naming | Pass — `*.spec.ts` |
| Page Object naming | Pass — `*Page.ts` |
| Fixture naming | Partially pass — active fixture follows `*-fixture.ts`; redundant alias module exists |
| AI-generated code QA | Fail — action-only/generated output has not passed the standard |
| Compilation | Pass |
| Disabled tests | Pass — none found |

## Architecture compliance

The active architecture follows the required flow:

`Test Cases -> Playwright Engineer -> tests/generated -> QA Reviewer`

The active suite is separated correctly between specs, a fixture, and a Page Object. One architectural concern remains: `agent/test-generator.ts` bypasses the approved Page Object/fixture architecture and writes raw generated code with CSS locators.

The duplicate fixture re-export does not break the active suite, but it should be eliminated or made intentional to maintain a single shared import path.

## Playwright best-practice assessment

### Positive practices

- Playwright Test fixtures and Playwright assertions are used.
- Browser navigation and locator waiting are delegated to Playwright auto-waiting.
- Locators favor accessible roles and names.
- Stable test IDs are used for dynamic or result elements.
- Each test is isolated through a fresh page and fixture setup.
- `fullyParallel` is enabled and CI retry behavior is configured.
- Failure screenshots and first-retry traces are configured.
- Explicit action and navigation timeouts are defined.

### Risks

- The external live application has no local web-server setup or static test environment in this repository.
- The suite currently has only a Chromium project, so browser compatibility is not verified.
- Page-dependent seeded values are read dynamically where appropriate, but some visible text is asserted as live-baseline text rather than an independently approved product contract.
- The tab test and test-generator smoke artifact are the main correctness gaps found.

## Missing validation and requirements

TC-018 remains the sole requirements gap: required-field and maximum-length behavior is not confirmed. It is correctly excluded rather than being invented. No additional missing scenario is established by the supplied requirements.

## Remediation order

1. Remove or remediate `agent/output/generated.spec.ts` and make `agent/test-generator.ts` emit asserted, accessible, Page Object-based tests.
2. Strengthen TC-014 with exclusive tab and panel-state assertions.
3. Simplify TC-015 focus verification without mutating focus.
4. Remove or document the redundant fixture re-export.
5. Replace the explicit `any` and `npx` invocation in `agent/environment-doctor.ts`.

## Final status

The active 17-test Chromium suite is correct and passing, but the project-wide review is **not approved** until the AI-generation path and retained smoke spec comply with the documented coding standards. TC-018 remains a documented requirement gap, not an implementation defect.
