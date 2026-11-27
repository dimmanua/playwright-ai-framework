# Test Plan — QA Playground Input Fields

**Prepared:** 2026-11-26  
**Target:** `https://qaplayground.com/practice/input-fields`  
**Related strategy:** [test-strategy.md](./test-strategy.md)

## Objective

Verify user-visible behavior and control states for the six input scenarios, their page tabs, and basic keyboard/accessibility/responsive requirements. The expected text below is a current live-browser baseline, not a substitute for an approved product specification.

## Test environment and preconditions

- Browser project: Chromium as configured in `playwright.config.ts`.
- Viewports: configured desktop default and 375 × 667 for narrow-layout coverage.
- Navigate to the target URL before each independent test.
- Use synthetic values only; do not interact with the disabled input.
- Selector artifacts are discovery data; use accessible roles/names first and stable IDs only as necessary.

## Execution order

1. Confirm page title, main heading, and Practice tab panel (TC-001).
2. Exercise successful, empty, whitespace, short, long, and Unicode movie submissions (TC-002–TC-006).
3. Verify append-field value and Tab focus movement (TC-007).
4. Verify Read Value output equals the readonly source value (TC-008).
5. Verify Clear empties only the target field and repeat Clear is stable (TC-009–TC-010).
6. Check disabled/readonly states and readonly value preservation without acting on the disabled field (TC-011–TC-013).
7. Verify tab selection, keyboard navigation, responsive usability, and accessible names/roles (TC-014–TC-017).
8. Track required-field and maximum-length requirements as blocked manual follow-up (TC-018).

## Pass, fail, and blocked rules

- **Pass:** The observed result matches the case’s stated baseline and state assertions.
- **Fail:** The observed behavior contradicts a stated baseline, or an interaction/state is unusable.
- **Blocked:** Acceptance depends on an unspecified product rule, especially TC-018.
- **Exploratory:** A boundary probe is recorded without asserting an unsupported maximum or undocumented behavior.

Do not pass a test solely because an action completed. In particular, long-input coverage checks loss/truncation and continued usability, not an undocumented maximum; accessibility coverage checks exposed semantics and names rather than visual appearance alone.

## Completion

Report case ID, browser, viewport where relevant, expected-result source (runtime baseline or confirmed requirement), and status. Complete when executable P1 cases pass or are dispositioned, P2 cases are completed or deferred with rationale, review has no Critical/High findings, and TC-018 is not misrepresented as validated.

See [test-cases.md](../test-cases/test-cases.md) for executable steps and [coverage-matrix.md](../test-cases/coverage-matrix.md) for traceability.
