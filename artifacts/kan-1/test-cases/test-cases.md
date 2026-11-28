# рџ”µ [COPILOT | QA ARCHITECT] в†’ Action: Specify observable dropdown test cases | Target: KAN-1

**Prepared:** 2026-11-27
**Target:** `https://qaplayground.com/practice/dropdowns`
**Basis:** `jira-requirements.md`, `site-map.json`, and `selectors.json`

## TC-001: Tabs expose the selected tab and its corresponding content

**Priority:** P1 В· **Type:** Navigation / state В· **Automation:** Required
**Preconditions:** Page is loaded and the Practice tab is active.

**Steps:**
1. Activate the tab identified by `#practice-tab-testcases`.
2. Verify it is the only selected tab and its associated panel/content is visible.
3. Activate `#practice-tab-learn` and repeat both state checks.
4. Activate `#practice-tab-practice` and repeat both state checks.

**Expected:**
- Exactly one tab is selected after each activation.
- The selected tab's associated panel/content is visible; the other tab panels are not presented as active.
- Returning to Practice presents its dropdown controls.

**Mapped selectors:** `#practice-tab-practice`, `#practice-tab-testcases`, `#practice-tab-learn` (role `tab` in discovery). Resolve panel association from runtime semantics; no panel selector is supplied locally. If no association or observable panel state exists, mark that assertion blocked.

## TC-002: Fruit select chooses the requested visible option

**Priority:** P1 В· **Type:** Positive / native select В· **Automation:** Required
**Preconditions:** `#fruitSelect` is visible and enabled.

**Steps:**
1. Read the available options and initial selected option.
2. Select `Banana` by its visible label.
3. Read the selected option's label and value.

**Expected:**
- `Banana` is the sole selected option, with the discovered value `banana`.
- The control remains enabled.

**Mapped selectors:** `#fruitSelect`; option labels are listed in `site-map.json`.

## TC-003: Country select exposes and selects the India option value

**Priority:** P1 В· **Type:** Positive / value assertion В· **Automation:** Required
**Preconditions:** `#countrySelect` is visible and enabled.

**Steps:**
1. Read country option labels and values.
2. Select `India` by visible label.
3. Read the selected option's label and value.

**Expected:**
- The selected label is `India` and its value is exactly `india`.
- No other country option is selected.

**Mapped selectors:** `#countrySelect`; `India` в†’ `india` is recorded in `site-map.json`.

## TC-004: Language select contains the discovered ordered options

**Priority:** P1 В· **Type:** Enumeration / boundary В· **Automation:** Required
**Preconditions:** `#languageSelect` is visible and enabled.

**Steps:**
1. Read all option labels in order.
2. Compare the observed list with the locally discovered list.

**Expected:**
- The ordered labels are `Python`, `Java`, `JavaScript`, `TypeScript`.
- No discovered option is missing or duplicated.

**Mapped selectors:** `#languageSelect`.

## TC-005: Select Last chooses the final language option

**Priority:** P1 В· **Type:** Positive / boundary В· **Automation:** Required
**Preconditions:** `#languageSelect` and the button named `Select last programming language` are visible and enabled.

**Steps:**
1. Record the last option currently exposed by `#languageSelect`.
2. Activate the button named `Select last programming language`.
3. Read the selected option.

**Expected:**
- The last option in the select (`TypeScript` in local discovery) is the sole selected option.

**Mapped selectors:** `#languageSelect`, `#selectLastLanguageBtn`.

## TC-006: Select Last replaces the previous language

**Priority:** P1 В· **Type:** Replacement / negative В· **Automation:** Required
**Preconditions:** Language select and Select Last button are visible and enabled.

**Steps:**
1. Select `Python` in `#languageSelect` and verify it is selected.
2. Activate `#selectLastLanguageBtn`.
3. Read all selected options.

**Expected:**
- `TypeScript`, the final discovered option, is selected.
- `Python` is no longer selected; exactly one language is selected.

**Mapped selectors:** `#languageSelect`, `#selectLastLanguageBtn`.

## TC-007: Hero select retains multiple selected options

**Priority:** P1 В· **Type:** Positive / multi-select В· **Automation:** Required
**Preconditions:** `#heroSelect` is visible, enabled, and supports multiple selection.

**Steps:**
1. Select `Ant-Man`.
2. Add `Batman` while preserving the existing selection.
3. Read the selected option labels.

**Expected:**
- The selected set contains exactly `Ant-Man` and `Batman`.

**Mapped selectors:** `#heroSelect`.

## TC-008: Hero select allows one selected option to be removed

**Priority:** P1 В· **Type:** Negative / deselection В· **Automation:** Required
**Preconditions:** `#heroSelect` is visible, enabled, and supports multiple selection.

**Steps:**
1. Select `Aquaman` and `The Avengers`.
2. Deselect `Aquaman` without clearing the other selection.
3. Read the selected option labels.

**Expected:**
- `Aquaman` is not selected.
- `The Avengers` remains selected and is the only selected option.

**Mapped selectors:** `#heroSelect`.

## TC-009: Priority dropdown opens and selects a discovered option

**Priority:** P1 В· **Type:** Positive / custom listbox В· **Automation:** Required
**Preconditions:** `#priorityDropdownTrigger` is visible and the listbox is closed.

**Steps:**
1. Activate `#priorityDropdownTrigger`.
2. Wait for the runtime-exposed listbox and its options to become visible.
3. Record the visible option labels, then select one option by its observed accessible name.
4. Observe the trigger's resulting selection and listbox visibility.

**Expected:**
- The listbox opens and exposes selectable options.
- The selected option is reflected in the trigger or another directly observable selected state.
- The listbox closes after selection.

**Mapped selectors:** `#priorityDropdownTrigger`; role `listbox`/`option` is referenced by the local page FAQ, but exact option names are not recorded. If runtime roles/names or a selected-state output are unavailable, mark the unsupported assertion blocked rather than inventing selectors or labels.

## TC-010: Priority dropdown replaces its selected option

**Priority:** P1 В· **Type:** Replacement / boundary В· **Automation:** Required
**Preconditions:** The priority dropdown is visible and exposes at least two distinct options at runtime. This case starts from its own initial page state and does not depend on TC-009.

**Steps:**
1. Open `#priorityDropdownTrigger` and select one option by its observed accessible name.
2. Verify the first option is reflected in the trigger or another directly observable selected state.
3. Reopen `#priorityDropdownTrigger`.
4. Select a different option by its observed accessible name.
5. Observe the selected priority and listbox state.

**Expected:**
- The new option replaces, rather than adds to, the prior selection.
- Exactly one priority is selected and the listbox closes.
- If no observable selected state is exposed, mark the selection assertion blocked.

**Mapped selectors:** `#priorityDropdownTrigger`, runtime-exposed listbox/options. If the selection model cannot be observed, mark blocked.

## TC-011: City combobox filters and selects an actual matching option

**Priority:** P1 В· **Type:** Positive / searchable combobox В· **Automation:** Required
**Preconditions:** `#citySearch` is visible and enabled.

**Steps:**
1. Enter `Pune` in the combobox.
2. Wait for a matching option to become visible using a condition-based assertion, not a fixed delay.
3. Verify the visible matching option corresponds to Pune, rendered as `Pune MH`.
4. Activate that option (do not stop after typing).
5. Observe the combobox's selected/display state and any exposed selected value.

**Expected:**
- A matching Pune option is presented and can be selected.
- After selection, the combobox retains `Pune`, the results list closes, and the page displays `City selected: Pune`.
- If the application exposes a selected value, it corresponds to the option selected.

**Mapped selectors:** `#citySearch` (role `combobox`, label `City`, placeholder `Search city`); runtime option role/name matching `Pune MH`; visible selected-state text beginning `City selected: Pune`.

## TC-012: City combobox shows visible no-result feedback for an unmatched query

**Priority:** P1 В· **Type:** Negative / no-result В· **Automation:** Required
**Preconditions:** `#citySearch` is visible and enabled.

**Steps:**
1. Enter the distinctive unmatched query `zzzz-no-city-match`.
2. Wait for the `City results` listbox to reflect the query without using a fixed sleep.
3. Verify its visible no-result message and confirm it contains no options.

**Expected:**
- The query remains in the combobox.
- The `City results` listbox displays `No city matches found` and offers no city options.
- The page remains interactive.

**Mapped selectors:** `#citySearch`, role `listbox` named `City results`, and its runtime-discovered no-result message `No city matches found`.

## TC-013: Hint disclosure can be dismissed

**Priority:** P2 В· **Type:** Usability / disclosure В· **Automation:** Required
**Preconditions:** Practice tab is active and a `рџ’Ў Show Hint` button is visible within a control's example area.

**Steps:**
1. Activate that example's `рџ’Ў Show Hint` button.
2. Verify the fruit guidance `selectOption({ label: "Apple" })` becomes visible.
3. Activate the `💡 Hide Hint` toggle.
4. Verify the guidance is no longer visible.

**Expected:**
- Activating Show Hint reveals guidance; dismissing it hides that guidance.
- The disclosure can be opened again if the page exposes a toggle.
- The associated dropdown selection is unchanged.

**Mapped selectors:** visible button text `💡 Show Hint` and `💡 Hide Hint`; the fruit guidance is identified by its visible code text. Multiple hint buttons are present, so select the intended example explicitly.

## TC-014: Framework and category filters change observable state

**Priority:** P2 В· **Type:** Usability / filtering В· **Automation:** Required
**Preconditions:** The page is loaded with the Practice tab active. The category controls are in the Test Cases tab; framework controls are in the Practice sidebar.

**Steps:**
1. Activate the Test Cases tab and record the visible case rows.
2. Activate the Positive filter and verify the visible case rows change.
3. Activate the Negative filter and verify matching rows or the visible empty state.
4. Activate the Edge filter and verify matching rows appear.
5. Activate All 14 and verify the original set of rows is restored.
6. Return to Practice, select Playwright in the framework sidebar, and verify its example content replaces the Selenium example.
7. Verify dropdown values and the active Practice tab are preserved.

**Expected:**
- Positive and Edge filters show matching rows; Negative shows the visible no-match state.
- `All 14` restores the baseline rows.
- Selecting Playwright changes the sidebar example content from Selenium to Playwright.
- Filtering does not change dropdown selections or the active tab unexpectedly.
- No exact count or unobserved filtering rule is assumed.

**Mapped selectors:** category controls use their discovered `data-testid` values; framework choices are buttons named Selenium, Playwright, and Cypress. The sidebar content changes from `Selenium (Java)` to `Playwright JS / PY`.
