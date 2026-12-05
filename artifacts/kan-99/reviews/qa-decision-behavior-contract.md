# QA Decision — Behavior Contract for TC-003, TC-006, TC-008 (KAN-99)

- **Execution:** 4d04d2ef-7711-408f-a08c-11e7628759e7
- **Date:** 2026-12-05
- **Trigger:** Behavior Validation blocked Playwright execution. Analysis found 3 approved test cases whose expected results contradict the observed behavior of the target page.
- **Status:** Recommendation. Takes effect once QA accepts it and the test cases are revised.

## Evidence used (in order of authority)

1. **The page's own test-case catalog.** The "Test Cases" tab on https://qaplayground.com/practice/input-fields defines INP_001–INP_012. This is the page author's statement of intended behavior.
2. **Scenario hints on the page.** These are the "💡 Show Hint" texts for S01, S03 and S04.
3. **KAN-99 acceptance criteria** (`artifacts/kan-99/jira-requirements.md`).
4. **Observed live behavior.** I probed the page with Playwright on 2026-12-05.
5. **QA Approval Gate report.** It had already flagged TC-008 under *missing_assertions*: it "needs an explicit, observable expected result/assertion".

## Decisions

### TC-003 — Verify entered values are persisted via Read Value

**Verdict: the application is correct; the test case is defective.**

- The test case types "TestMovie123" into the *first input* (`#movieNameInput`, scenario S01). It then clicks *Read Value*, which belongs to a different scenario (S03) and reads a different field: `#readValueInput`.
- `#readValueInput` is **readonly** and pre-filled with "The Matrix". No user can type "TestMovie123" into it, so the approved expectation can never be met.
- The page's intended contract is **INP_006**: "Reading returns the value currently in the field". The S03 hint says the same: read with `inputValue()`.
- Observed: clicking Read Value changes `#result-s03` from "Value: —" to "Value: The Matrix".

**Authoritative expected behavior:**
After clicking `#readValueBtn`, `#result-s03` shows `Value: ` followed by the current value of `#readValueInput`, which is "The Matrix".

**Traceability note:** read this way, TC-003 no longer checks an *entered* value, which is what its requirement ("Verify entered values are persisted") asks for. The page's **INP_002** covers that requirement: "Submitting the typed value updates the result". Observed: fill "TestMovie123" in `#movieNameInput` → Submit → `#result-s01` shows "You entered: TestMovie123".

**Recommended revision (choose one):**
- **A (recommended).** Keep the requirement mapping and retarget TC-003 to the S01 Submit flow. Steps: fill "TestMovie123" into the Movie name field, then click Submit. Expected: the result shows "You entered: TestMovie123". Title: "Verify entered values are persisted via Submit".
- **B (minimal).** Keep "via Read Value" and fix the data. Precondition: page loaded. Expected: "Value: The Matrix", matching the field's current value. This proves reading works, but no longer proves that *entered* values persist.

### TC-006 — Clear field functionality

**Verdict: intended behavior; the test case is defective. This is not an application defect.**

- The page's contract is **INP_007**: "Field becomes empty after clearing". The S04 hint says: "Clear … then assert the value is empty". Neither requires focus.
- KAN-99's acceptance criteria don't include Clear at all. Scenario S006 was added during test-case generation, and the focus expectation came from that generation step, not from a requirement.
- The test case also targets the wrong field. Its precondition puts text into the *first input*, but Clear acts on `#clearInput`, which is pre-filled with "Inception".
- Observed: after Clear, `#clearInput` is `""`, `#result-s04` shows "Field cleared ✓", and focus does not move into the field.

**Authoritative expected behavior:**
With `#clearInput` holding a value (the pre-filled "Inception", or synthetic text entered in the test), clicking `#clearFieldBtn` leaves `#clearInput` empty and shows "Field cleared ✓" in `#result-s04`. Focus is not part of the contract and must not be asserted.

**Revision required:**
- Precondition: the *Field to clear* input contains text.
- Expected: the field is empty and the result shows "Field cleared ✓".
- Remove "cursor is focused within it".

### TC-008 — Verify field validation behavior on empty submission

**Verdict: the application is correct; the test case is defective.**

- The requirement is "Verify field validation behavior **if present**". Validation is present: submitting an empty Movie name shows an inline message.
- The approved expectation ("no error message … is displayed") asserts that the behavior the requirement asks us to verify is *absent*. It contradicts its own requirement.
- The QA Approval Gate had already flagged TC-008 for lacking an observable assertion.
- The page's **INP_002** ("Result reflects exactly what was entered") and the S01 hint ("click Submit and assert the result") make `#result-s01` the place where outcomes are reported.
- Observed: empty Submit → `#result-s01` changes from "No input yet" to "Please type a movie name first". The input stays empty, the URL is unchanged, and no visible dialog or modal appears.

**Authoritative expected behavior:**
Clicking Submit with the Movie name field empty leaves the field empty and keeps the user on the same page. No modal appears. The result area shows the inline validation message "Please type a movie name first".

**Revision required:**
Expected becomes: "The page remains stable, the input stays empty, and the inline validation message 'Please type a movie name first' is displayed."

## Summary

| Case | Source of truth | Approved test case | Action |
|---|---|---|---|
| TC-003 | Application (INP_006 / INP_002) | Incorrect: reads a readonly field it expects to be typed into | Revise (Option A recommended) |
| TC-006 | Application (INP_007); focus is not in the contract | Incorrect: wrong field and an unsupported focus expectation | Revise |
| TC-008 | Application ("validation if present" → present) | Incorrect: asserts absence of the validation it should verify | Revise |

**Conclusion:** automation must **not** keep targeting the currently approved expectations for these three cases. TC-003 and TC-008 can never pass against this page as written. TC-006 would fail on its focus assertion. The approved test cases should be revised.

## Workflow impact (for planning; nothing has been executed)

- Editing `artifacts/kan-99/test-cases/test-cases.md` changes `testCasesHash`. The next resume will then invalidate **TEST_CASES and every later stage** in the same execution. No new execution is needed.
- **Jira:** the existing test-case issues KAN-102 (TC-003), KAN-105 (TC-006) and KAN-107 (TC-008) should be updated in place through the execution-label lookup, not recreated. Check this on the resume.
- **QA Approval Gate** will run again on the revised cases.
- **Regeneration:** spec generation (QWEN_GENERATION) runs again afterwards. The remediation prompt `artifacts/kan-99/tasks/QA-001-behavior-remediation.md` already assumes the application-side contract for all three cases. If Option A is chosen for TC-003, update its TC-003 section first.
