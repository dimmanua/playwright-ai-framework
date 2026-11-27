# Test Strategy — QA Playground Input Fields

**Prepared:** 2026-11-26  
**Target:** `https://qaplayground.com/practice/input-fields`  
**Discovery evidence:** `agent/output/site-map.json`, `agent/output/selectors.json`  
**Runtime baseline:** Browser inspection on 2026-11-26

## Purpose and scope

Validate the six interactive input scenarios on the Input Fields practice page, plus its tabs, keyboard behavior, accessibility semantics, and narrow-viewport usability. This strategy defines coverage and risk; implementation belongs in the generated Playwright suite.

Included: page identity; movie submission and validation; editable append field and Tab focus; readonly value reading; clearing; disabled and readonly states; page tabs; keyboard access; responsive layout; accessible names and roles.

Excluded: authentication, persistence, other pages, external links, performance, security, and cross-browser certification beyond the configured Chromium project.

## Evidence and expected-result policy

The supplied analysis artifacts identify six text inputs, three practice tabs, and the relevant buttons and states. Their stable IDs and accessible names are available in `selectors.json`. A live browser baseline additionally observed:

- The movie scenario starts with “No input yet”; submitting `The Matrix` displays `You entered: The Matrix`.
- Empty and whitespace-only submissions display `Please type a movie name first`.
- The append input starts as `Avengers`; entering text and pressing Tab leaves the entered value in the input and advances focus.
- Read Value displays `Value: The Matrix`, matching the readonly source input.
- Clear empties the editable field and displays `Field cleared ✓`.
- The disabled and readonly inputs expose their respective native states.

These are observed UI behaviors, not an approved product specification. Tests may assert these current observable results as regression baselines; if the product contract changes, update the cases and obtain product confirmation. No required attribute or maximum length was found in the selector artifact. A 256-character value is a probe, not an assumed supported limit.

## Risk model

| Priority | Risk | Coverage |
|---|---|---|
| P1 | Core input actions report incorrect values or leave controls in the wrong state. | TC-002–TC-013 |
| P1 | Disabled or readonly semantics regress, allowing misleading or unintended edits. | TC-011–TC-013, TC-017 |
| P2 | Empty/whitespace validation, keyboard navigation, tabs, or accessible semantics regress. | TC-003–TC-004, TC-007, TC-014–TC-015, TC-017 |
| P2 | Boundary values or narrow layouts cause truncation, loss, or unusable controls. | TC-005–TC-006, TC-016 |
| P2 | Required/length rules are assumed without product requirements. | TC-018 (blocked; manual requirement follow-up only) |

## Test approach

1. Use isolated browser tests and synthetic input only.
2. Prefer Playwright role/name locators; use the stable IDs in `selectors.json` only where the accessible interface cannot identify an element reliably.
3. Assert the visible result and source field state, not merely that a click or fill completed.
4. Inspect the disabled input only; never focus, click, or type into it.
5. Test readonly edit resistance through normal keyboard input and compare against a recorded initial value.
6. Exercise tabs, keyboard focus, and a 375 × 667 viewport. Avoid exact CSS/pixel assertions where behavior can be checked directly.
7. Keep TC-018 out of automation until the product owner confirms required and length constraints.

## Data and environment

Use isolated, non-sensitive data: `The Matrix`, a one-character value, 256 repeated characters, `Amélie — 東京!`, and a distinct append suffix. The target is an external site; record execution date, configured browser, and viewport. Current project configuration runs Chromium. Other browser support is not specified.

## Entry and exit criteria

**Entry:** The page is reachable; the site map and selector artifacts are present; expected outcomes are taken from the live baseline or a confirmed product requirement.

**Exit:** All executable P1 scenarios pass; P2 scenarios are run or dispositioned; no test interacts with the disabled field; no Critical or High review findings remain; TC-018 remains explicitly blocked until requirements are supplied.

## Open requirements

- Whether the current observed text is the approved acceptance contract.
- Required-field and maximum-length expectations.
- Officially supported browser and viewport matrix.
