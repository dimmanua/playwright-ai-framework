# External Code Review

**Scope:** `tests/generated`, `pages`, `fixtures`, `helpers`  
**Standards:** `docs/coding-standards.md`, `docs/architecture.md`  
**Spec:** `artifacts/test-cases/test-cases.md`

No fixed-point diff was supplied and the workspace is not a Git repository, so this is a folder-level review rather than a `HEAD...fixed-point` diff review.

## Standards

### Findings

1. **Missing exclusive-tab assertions — `TC-014`**  
   `tests/generated/test-input-fields.accessibility.spec.ts:39-53` verifies that the selected tab is selected and visible, but neither asserts that the other tabs become unselected nor that their panels become hidden. This is a weak implementation of the tab-state behavior documented by the repository standards and test case. **Judgement call / Medium.**

2. **Low-level CSS/ID locator in the Page Object — `getTabPanel`**  
   `pages/input-fields-page.ts:76-88` uses `aria-controls` to construct `#${panelId}` and calls `waitFor`. The coding standards prefer accessible locators, and use of `locator(...)` is the lowest documented tier. Here the tab panel ID is supplied by application semantics, so a direct CSS locator may be defensible, but the explicit wait is redundant because Playwright assertions and locators auto-wait. **Judgement call / Low.**

3. **Unnecessary focus mutation — `TC-015`**  
   `tests/generated/test-input-fields.keyboard-responsive.spec.ts:18-42` calls `blur()` inside `evaluate()` solely to compare computed focus styles. This makes the assertion mutate the state it is verifying and is more brittle than a direct focus assertion. It also conflicts with the goal of clear, maintainable Playwright tests even though no hardcoded wait is used. **Judgement call / Low.**

4. **Helpers directory has no implementation**  
   `helpers/` is empty. This is not a violation while no shared helper is needed, but future shared logic should live there rather than being duplicated across specs or the Page Object.

### Standards that pass

- TypeScript and strict mode are used.
- Active specs use Playwright Test, reusable fixtures, a Page Object, and assertions.
- Spec names, Page Object name, and fixture name follow repository naming rules.
- No `waitForTimeout`, disabled tests, focused tests, `@ts-ignore`, or `@ts-expect-error` directives are present in scope.
- Locators in the Page Object use `getByRole`, `getByLabel`-equivalent native semantics, and `getByTestId` before CSS.
- No explicit `any` is present in scope.

**Standards axis:** 3 review findings: 0 hard violations and 3 judgement calls (1 Medium, 2 Low). The worst issue is incomplete tab-state assertion coverage.

## Spec

### Requirements and findings

1. **TC-014 is partially implemented**  
   The spec requires selecting Test Cases, Learn, and Practice and verifying the chosen tab's selected state and matching panel. The test does this for the three tab names, but it does not verify that unselected tabs become false or that inactive panels become hidden. This is an incomplete implementation of the associated selected/panel behavior.  
   **Spec quote:** "Verify each selected tab’s `aria-selected` state and associated tab panel."  
   **Priority: Medium.**

2. **TC-015 visible-focus behavior is implemented but mutates state**  
   The test reaches the movie input by keyboard and verifies `:focus-visible` plus a style difference. The behavior is covered, but calling `blur()` inside the style assertion invalidates the focus state after the check. It can be stronger and more maintainable by asserting focus directly and comparing a stable focus indicator separately.  
   **Spec quote:** "Verify focus is on the expected enabled control and is visibly indicated."  
   **Priority: Low.**

3. **TC-017 does not independently verify six accessible names**  
   The Page Object locators are already role/name locators, and `toBeVisible` confirms they resolve. However, `TC-017` does not enumerate or assert the exact accessible names of all six textboxes and three actions independently. Exact role/name resolution is implicit through locator construction, not explicit in the test.  
   **Spec quote:** "Inspect the accessible names of the six scenario inputs and Submit, Read Value, and Clear buttons."  
   **Priority: Medium.**

4. **TC-018 is correctly excluded**  
   The test cases explicitly mark required-field and length constraints as blocked. No implementation invents required or maximum-length behavior.  
   **Spec quote:** "this case must remain blocked until the contract is known and is not automated."  
   **Priority: No finding.**

### Scope and implementation result

No requirement-based scope creep is visible in the requested folders. The implementation covers TC-001 through TC-017 and does not add TC-018. A Chromium run of the scoped suite passed **17/17**; `npx.cmd tsc --noEmit` passed.

**Spec axis:** 3 findings (2 Medium, 1 Low). The worst issue is that tab and accessible-name behavior is weaker than the originating test cases require.
