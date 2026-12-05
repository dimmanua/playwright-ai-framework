# Task QA-001 batch-001: Implement bounded Playwright tests (KAN-99)

- **Target URL:** https://qaplayground.com/practice/input-fields
- **Approved Test Cases:** artifacts\kan-99\test-cases\batch-001.md
- **Target Output File:** tests/generated/kan-99/kan-99.batch-001.spec.ts
- Implement exactly one active test for each listed case and no other cases.
- Every title begins with its single case ID, such as [TC-001] descriptive title.
- Import { test, expect } from ../../fixtures/step-screenshot-fixture.
- Use discovered selectors from artifacts\kan-99\qwen-selectors-compact.json.
- Include meaningful assertions for every test. Do not skip/fixme any approved case.
- Output the complete file using ===FILE: tests/generated/kan-99/kan-99.batch-001.spec.ts=== ... ===END_FILE===.

## Mandatory generation rules (enforced by Behavior Validation before Playwright runs)
1. Navigation: the first step of every test calls `await page.goto(BASE_URL)`, with BASE_URL declared once at the top of the file as the target URL. Never rely on navigation done by another test.
2. Isolation: every test creates all state it needs (typed values, clicks) inside itself. Never depend on data, focus, browser state or order of another test.
3. Static locators: every locator argument is a string literal written in the call. No selector variables, template literals, arrays of selectors, or loops that build locators; write one statement per control instead.
4. Unique targets: target each control by its discovered id (e.g. `page.locator('#controlId')`). Do not use a broad selector such as `input[type="text"]` with .first()/.nth()/.last() for actions; Behavior Validation checks every control the base selector matches. Broad selectors are allowed only in toHaveCount assertions.
5. Discovered locators only: never use `text=...`, `role=...` or any locator that does not match a discovered control or a visible result element.
6. Disabled controls: never call fill, type, press, pressSequentially, clear, click, check or selectOption on them. Assert toBeDisabled(), not.toBeEditable() and toHaveValue(<current value>) instead.
7. Readonly controls: never call fill, type, press, pressSequentially or clear on them. Assert not.toBeEditable() and toHaveValue(<current value>) instead.
8. Typing: use pressSequentially('text') or fill('text') to enter characters; press('KeyA') produces lowercase letters.
9. Assertions: assert only behavior listed in the approved case and the observed application capabilities (exact result texts, values, states). Do not assert focus, cursor position, alerts, dialogs or messages the application is not observed to produce.
10. No test.skip, test.fixme, test.only, waitForTimeout or hard-coded sleeps; at least one expect per test, inside step(...) blocks.

## Observed application capabilities (authoritative: control states, initial values, action responses)
### Controls (DOM order)
- #movieNameInput "Movie name" (text) — editable
- #appendInput "Append text and press Tab" (text) — editable; initial value "Avengers"
- #readValueInput "Field with a value to read" (text) — READONLY; initial value "The Matrix"
- #clearInput "Field to clear" (text) — editable; initial value "Inception"
- #disabledInput "Disabled input" (text) — DISABLED; initial value "You can't type here"
- #readonlyInput "Readonly input" (text) — READONLY; initial value "Read-only content"

### Observed action responses
- Click "Submit" (#submitMovieBtn): in the initial state; #result-s01 shows "Please type a movie name first"; reads no field; focus after: #submitMovieBtn
- Click "Submit" (#submitMovieBtn): after typing text into the editable fields; #result-s01 shows "You entered: <text typed into #movieNameInput>"; reads #movieNameInput; focus after: #submitMovieBtn
- Click "Read Value" (#readValueBtn): in the initial state; #result-s03 shows "Value: The Matrix"; reads #readValueInput; focus after: #readValueBtn
- Click "Read Value" (#readValueBtn): after typing text into the editable fields; #result-s03 shows "Value: The Matrix"; reads #readValueInput; focus after: #readValueBtn
- Click "Clear" (#clearFieldBtn): in the initial state; #result-s04 shows "Field cleared ✓"; #clearInput value "Inception" → ""; reads no field; focus after: #clearFieldBtn
- Click "Clear" (#clearFieldBtn): after typing text into the editable fields; #result-s04 shows "Field cleared ✓"; #clearInput value "<text typed into #clearInput>" → ""; reads no field; focus after: #clearFieldBtn