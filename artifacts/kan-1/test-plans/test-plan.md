# рџ”µ [COPILOT | QA ARCHITECT] в†’ Action: Plan KAN-1 dropdown validation | Target: KAN-1

**Prepared:** 2026-11-27
**Target:** `https://qaplayground.com/practice/dropdowns`
**Strategy:** `artifacts/kan-1/test-plans/test-strategy.md`

## Objective

Verify discovered dropdown controls and directly related interactions using observable outcomes. This is a design plan only; it does not claim implementation or execution.

## Entry and exit

**Entry:** Local Jira and discovery files are available; the page and Practice tab can be reached.
**Exit:** TC-001 through TC-014 each have a recorded pass/fail/blocked outcome, with runtime-discovered names or evidence recorded. Do not treat unknown application behavior as a pass.

## Coverage and execution order

| Area | Cases | Priority |
|---|---|---|
| Tabs and associated visible content | TC-001 | P1 |
| Fruit and country native selects | TC-002вЂ“TC-003 | P1 |
| Language options and Select Last replacement | TC-004вЂ“TC-006 | P1 |
| Hero multi-select/deselection | TC-007вЂ“TC-008 | P1 |
| Custom priority listbox selection/replacement | TC-009вЂ“TC-010 | P1 |
| City combobox match, selection, and no-result state | TC-011вЂ“TC-012 | P1 |
| Hint disclosure/dismissal | TC-013 | P2 |
| Framework/category filter state and content | TC-014 | P2 |

Run each case independently. A suggested sequence is TC-001, TC-002вЂ“TC-008, TC-009вЂ“TC-010, TC-011вЂ“TC-012, then TC-013вЂ“TC-014.

## Evidence-backed data

| Control | Locally recorded options/data |
|---|---|
| `#fruitSelect` | Apple, Banana, Orange; initial placeholder `Select Fruit` |
| `#countrySelect` | Argentina, India (`india`), Japan, United States; initial placeholder `Select Country` |
| `#languageSelect` | Python, Java, JavaScript, TypeScript; Python initially selected |
| `#heroSelect` | Ant-Man, Aquaman, The Avengers, Batman; multiple selection enabled |
| `#selectLastLanguageBtn` | Button accessible name `Select last programming language` |
| `#priorityDropdownTrigger` | `Choose priority`; options recorded as Low, Medium, High priority, but names are not separately captured |
| `#citySearch` | Combobox label `City`, placeholder `Search city`; discovered city text includes PuneMH, MumbaiMH, BengaluruKA, DelhiDL, HyderabadTS |
| Filters | Framework buttons Selenium, Playwright, Cypress; category buttons All 14, вњ… Positive, вќЊ Negative, вљ пёЏ Edge |

## Assertion and reporting rules

- Assert exact native selected label and, when captured in discovery, exact option value. For India the discovered value is `india`.
- Assert the active tab and the corresponding visible panel/content; find the panel through runtime-exposed relationships rather than an invented ID.
- For the city result, select the matching Pune option (rendered `Pune MH`) and verify the `City selected: Pune` status and closed results list. Runtime inspection confirmed the no-match listbox is named `City results`, displays `No city matches found`, and contains no options for the unmatched query. Wait on these observable states; use no fixed delay.
- For hints and filters, verify state/content changes via exposed runtime state or visible content; do not assume wording, exact counts, or undocumented accessibility attributes.
- Record browser, TC ID, disposition, and concise evidence. Mark ambiguous or unsupported expected behavior blocked.

## Known discovery limitations

Runtime inspection confirmed tab/panel associations, priority listbox options, the city's selected status and no-result state, hint reveal/dismiss behavior, category filter outcomes, and framework-example switching. Tests assert those visible results; they do not depend on private implementation state or fixed waits.
