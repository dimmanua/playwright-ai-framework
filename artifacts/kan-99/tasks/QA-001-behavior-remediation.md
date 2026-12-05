# Task QA-001 behavior remediation: Repair bounded Playwright tests (KAN-99)

- **Target URL:** https://qaplayground.com/practice/input-fields
- **Approved Test Cases:** artifacts\kan-99\test-cases\batch-001.md (TC-001..TC-005), artifacts\kan-99\test-cases\batch-002.md (TC-006..TC-009)
- **Discovered selectors:** artifacts\kan-99\qwen-selectors-compact.json
- **Output files (both required):**
  - tests/generated/kan-99/kan-99.batch-001.spec.ts
  - tests/generated/kan-99/kan-99.batch-002.spec.ts

## Why this task exists

The current specs passed TypeScript and structural validation but were **blocked by Behavior Validation**. That gate checks every locator and action against the discovered page and the live page. Playwright did not run. Your job is to repair the specific defects listed below. Keep every test's intent, title and step structure unless a correction below says otherwise.

Do not invent new test cases, rename tests, or change case IDs. Output exactly one test per approved case: 5 in batch-001 and 4 in batch-002.

The approved cases were revised in QA iteration 3 (2026-12-05) to match observed application behavior: TC-003, TC-006, TC-008 and TC-009 changed. The corrections below follow those revised cases. Titles come from the approved case files, which are authoritative.

> Pipeline note: the pipeline's own bounded generation tasks (`QA-001-batch-00N.md`) now include the generation rules and the observed application capabilities. This file is the detailed, case-by-case reference for the same corrections, for manual use with `agent/ask-qwen.ts`.

## Facts about the page (verified on the live page; rely on these)

The page has exactly 6 `input[type="text"]` controls. Each has a unique id; always target inputs by id.

| Scenario | Input id | Initial value | State | Related button | Result element (initial text) |
|---|---|---|---|---|---|
| S01 | `#movieNameInput` | `""` | editable | `#submitMovieBtn` (Submit) | `#result-s01` ("No input yet") |
| S02 | `#appendInput` | `"Avengers"` | editable | none (press Tab) | `#result-s02` ("Current value: Avengers") |
| S03 | `#readValueInput` | `"The Matrix"` | **readonly** | `#readValueBtn` (Read Value) | `#result-s03` ("Value: —") |
| S04 | `#clearInput` | `"Inception"` | editable | `#clearFieldBtn` (Clear) | `#result-s04` ("Field contains: Inception") |
| S05 | `#disabledInput` | `"You can't type here"` | **disabled** | none | `#result-s05` ("Input is disabled — typing is blocked") |
| S06 | `#readonlyInput` | `"Read-only content"` | **readonly** | none | `#result-s06` ("Readonly — value can be read but not edited") |

Observed behaviors:
- Submit with `#movieNameInput` empty → `#result-s01` shows "Please type a movie name first". The input stays empty. No navigation or modal happens.
- Submit after filling "TestMovie123" → `#result-s01` shows "You entered: TestMovie123".
- Read Value click → `#result-s03` shows "Value: The Matrix" (the value of `#readValueInput`).
- Clear click → `#clearInput` value becomes `""` and `#result-s04` shows "Field cleared ✓". **Focus does not move into `#clearInput`.**
- `locator.press('KeyA')` then `press('KeyB')` produces `"ab"` (lowercase), not `"AB"`. `pressSequentially('AB')` produces `"AB"`.
- `fill()` on `#disabledInput` or `#readonlyInput` throws after the timeout.

## Blocking findings and required corrections

### batch-001 (tests/generated/kan-99/kan-99.batch-001.spec.ts)

**TC-001 — keep as is.** It navigates, asserts 6 text inputs, and asserts that the first one is visible. No change.

**TC-002 — no navigation; ambiguous locator.**
- Defect: no `page.goto()`, so the test runs on a blank page. `page.locator('input[type="text"]').first()` was also flagged as "fill() targets a disabled control". The validator evaluates every control a locator matches, not just the first, and one of the 6 text inputs is disabled.
- Correction: add a first step that calls `page.goto(BASE_URL)`. Target `page.locator('#movieNameInput')` (the first text input), fill "TestMovie123", and assert `toHaveValue('TestMovie123')`.

**TC-003 — approved case revised (QA iteration 3); old spec tested the wrong flow.**
- Defect: no `page.goto()`. It assumed text typed in TC-002, but Playwright tests are isolated and share no state. It asserted `page.locator('text=TestMovie123')`, which matches no control. It used Read Value, which reads the **readonly** `#readValueInput`, so it could never show an entered value.
- Approved case now: enter "TestMovie123" into the Movie name field, click Submit, and expect "You entered: TestMovie123".
- Correction: navigate first. `page.locator('#movieNameInput').fill('TestMovie123')`, then `page.locator('#submitMovieBtn').click()`. Assert `page.locator('#result-s01')` `toHaveText('You entered: TestMovie123')`. Do not use `#readValueBtn` or `#readValueInput` in this test.

**TC-004 — keep as is.** It already asserts `#disabledInput` is disabled without mutating it. Add a `page.goto(BASE_URL)` step as its first step if it lacks one; change nothing else.

**TC-005 — no navigation; ambiguous locator; wrong key API.**
- Defect: no `page.goto()`. `input[type="text"]` with `.first()` was flagged as a disabled control, for the same reason as TC-002. `press('KeyA')`/`press('KeyB')` produces "ab", so `toHaveValue('AB')` would fail.
- Correction: navigate first. Target `page.locator('#movieNameInput')` and call `focus()`. Type with `pressSequentially('AB')`, then assert `toHaveValue('AB')`.

### batch-002 (tests/generated/kan-99/kan-99.batch-002.spec.ts)

**TC-006 — fills the wrong field; asserts focus the app does not set (approved case revised: no focus expectation).**
- Defect: it fills `Movie name` but clicks the Clear button belonging to `#clearInput`. It asserts `toBeFocused()`, but the app does not move focus after Clear.
- Correction: navigate first. Fill `page.locator('#clearInput')` with "TestMovie123" and assert that value. Click `page.locator('#clearFieldBtn')`. Assert `#clearInput` `toHaveValue('')` and `#result-s04` `toHaveText('Field cleared ✓')`. Do not assert `toBeFocused()`.

**TC-007 — fill() on a disabled control.**
- Defect: `disabledInput.fill('InvalidInput')` waits for the control to become editable and times out. It also asserts `toHaveValue('')`, but the real value is "You can't type here".
- Correction: never call `fill`, `type`, `press`, `clear` or `click` on `#disabledInput`. Show the "no-op" expectation through state assertions instead:
  ```ts
  const disabledInput = page.locator('#disabledInput');
  await expect(disabledInput).toBeDisabled();
  await expect(disabledInput).not.toBeEditable();
  await expect(disabledInput).toHaveValue("You can't type here");
  await expect(page.locator('#result-s05')).toHaveText('Input is disabled — typing is blocked');
  ```

**TC-008 — `role=alert` matches no control; approved case revised to the observed validation message.**
- Defect: `page.locator('role=alert')` matched no discovered or live control, which blocks validation even inside a negative assertion. The approved case now expects the inline message the app shows on empty Submit.
- Correction: do not use `role=alert`, `text=...` or any locator that is not in the discovery table. Navigate first. Fill `#movieNameInput` with `''` and assert `toBeEmpty()`. Click `page.locator('#submitMovieBtn')`. Then assert:
  - the page is stable: `await expect(page).toHaveURL(BASE_URL)`
  - the input is still empty: `#movieNameInput` `toBeEmpty()`
  - the inline validation text: `#result-s01` `toHaveText('Please type a movie name first')`

**TC-009 — dynamic locator in a loop; mutates disabled/readonly controls.**
- Defect: `page.locator(input.selector)` inside a loop is "not statically resolvable", so the validator cannot check it. The loop also calls `fill()` on `#disabledInput`, `#readonlyInput` **and** `#readValueInput`. All three are non-editable; `#readValueInput` is readonly too.
- Correction: no loops over selectors and no selector variables. Write one statement per control with a literal selector string.
  - Editable controls (`#movieNameInput`, `#appendInput`, `#clearInput`): `fill('Test1')`, `fill('Test2')` and `fill('Test3')` respectively, then `toHaveValue(...)` on each.
  - Non-editable controls: assert state and read the value, without mutating.
    - `#readValueInput`: `not.toBeEditable()` and `toHaveValue('The Matrix')`.
    - `#disabledInput`: `toBeDisabled()` and `toHaveValue("You can't type here")`.
    - `#readonlyInput`: `not.toBeEditable()` and `toHaveValue('Read-only content')`.
  - Still assert the total: `await expect(page.locator('input[type="text"]')).toHaveCount(6)`.

## Mandatory generation rules (apply to every test; Behavior Validation enforces them)

1. **Navigation:** every test's first step calls `await page.goto(BASE_URL)`, with `const BASE_URL = 'https://qaplayground.com/practice/input-fields';` declared at the top of each file. Never rely on navigation done by another test.
2. **Isolation:** every test creates all the state it needs inside itself. Never depend on data, browser state, focus or navigation from another test, and never on test order.
3. **Static locators only:** every locator argument is a string literal written in the call. Do not use variables, template literals, arrays of selectors or loops to build locators.
4. **Unique, discovered targets:** use the ids from the table above, e.g. `page.locator('#movieNameInput')`. Do not use `input[type="text"]` with `.first()`, `.nth()` or `.last()` for any action; the validator checks every control the base selector matches. Use `input[type="text"]` only in a `toHaveCount` assertion. Do not use `text=...`, `role=...` or any locator absent from the discovery table.
5. **Disabled controls:** never call `fill`, `type`, `press`, `clear`, `click`, `check` or `selectOption` on them. Assert `toBeDisabled()`, `not.toBeEditable()` and `toHaveValue(...)` instead.
6. **Readonly controls** (`#readValueInput`, `#readonlyInput`): never call `fill`, `type`, `press` or `clear` on them. Assert `not.toBeEditable()` and `toHaveValue(...)` instead.
7. **Bulk operations:** when a case covers several inputs, mutate only the editable ones. Validate disabled, readonly and hidden inputs with state assertions unless the case explicitly tests those states.
8. **Keyboard input:** use `pressSequentially('text')` to type characters. `press('KeyX')` produces lowercase letters.
9. **Assert only verified behavior:** use the observed behaviors listed above. Do not assert focus, cursor position, alerts or modals the page does not produce.

## Keep unchanged

- Import: `import { test, expect } from '../../fixtures/step-screenshot-fixture';`
- Test signature: `async ({ page, step }) => { ... }`, with every action and assertion inside `await step('...', async () => { ... })`.
- Titles, exactly as they are today:
  - `[TC-001] Locate all text input fields`
  - `[TC-002] Enter valid text into supported inputs`
  - `[TC-003] Verify entered values are persisted via Submit`
  - `[TC-004] Verify disabled inputs cannot be modified`
  - `[TC-005] Verify input state is reflected correctly in the UI`
  - `[TC-006] Clear field functionality`
  - `[TC-007] Negative case - Attempt to modify a disabled input`
  - `[TC-008] Verify field validation behavior on empty submission`
  - `[TC-009] Generate Playwright coverage for discovered input controls`
- No `test.skip`, `test.fixme`, `test.only`, `waitForTimeout`, or hard-coded sleeps. At least one `expect` per test.

## Self-check before output

For each test, confirm:
- [ ] The first step navigates with `page.goto(BASE_URL)`.
- [ ] No state is assumed from another test.
- [ ] Every locator is a string literal from the discovery table (or `input[type="text"]` used only with `toHaveCount`).
- [ ] No mutating action targets `#disabledInput`, `#readonlyInput` or `#readValueInput`.
- [ ] No loop or variable builds a locator.
- [ ] Every expected value matches the verified page facts above.

## Output

Output both complete files and nothing else:

===FILE: tests/generated/kan-99/kan-99.batch-001.spec.ts===
(complete file: TC-001..TC-005)
===END_FILE===

===FILE: tests/generated/kan-99/kan-99.batch-002.spec.ts===
(complete file: TC-006..TC-009)
===END_FILE===
