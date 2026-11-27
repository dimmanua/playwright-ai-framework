# Remediation Backlog

## Critical

No critical findings.

## High

### QA-002

**Title:** Make the test generator emit standards-compliant Playwright tests

**Priority:** High

**Description:** Update the AI test-generation path so generated specs use the project fixture and Page Object, prefer accessible locators, navigate with a configured base URL, and include scenario-specific assertions. The generator must no longer emit raw CSS `page.locator(...)` actions or accept an empty `TEST_URL` fallback.

**Affected Files:**
- `agent/test-generator.ts`
- `agent/output/selectors.json`
- `fixtures/input-fields-fixture.ts`
- `pages/input-fields-page.ts`
- `playwright.config.ts`

**Acceptance Criteria:**
- Running the generator produces TypeScript that compiles in strict mode.
- Generated specs import the project fixture or Page Object pattern rather than constructing raw CSS locators.
- Each generated test contains at least one scenario-specific Playwright assertion.
- Navigation uses the configured Playwright `baseURL` or an explicitly validated target URL; an empty URL is never used.
- Disabled and readonly controls are not selected for interaction.
- Generated tests contain no action-only test, `waitForTimeout`, `@ts-ignore`, or `@ts-expect-error`.
- A generation validation step or test run is available to reject non-compliant output.

### QA-001

**Title:** Replace or remediate the retained generated smoke spec

**Priority:** High

**Description:** Remove or replace `agent/output/generated.spec.ts` as an action-only, configuration-dependent smoke test. The replacement must verify meaningful user-visible behavior and must not navigate to an empty string.

**Affected Files:**
- `agent/output/generated.spec.ts`
- `agent/test-generator.ts`
- `fixtures/input-fields-fixture.ts`
- `playwright.config.ts`

**Acceptance Criteria:**
- `agent/output/generated.spec.ts` either is removed or is replaced by a standards-compliant test.
- The replacement navigates through a valid configured base URL or explicit target URL.
- The replacement contains assertions that verify visible behavior, not only successful action calls.
- The replacement uses the project fixture/Page Object and accessible locators.
- The retained/generated smoke artifact passes the generated test verification or is excluded from the active test suite explicitly.

## Medium

### QA-003

**Title:** Strengthen TC-014 with exclusive tab and panel state assertions

**Priority:** Medium

**Description:** Complete TC-014 so the test verifies that selecting each tab leaves exactly one tab selected and shows only the matching tab panel.

**Affected Files:**
- `tests/generated/test-input-fields.accessibility.spec.ts`
- `pages/input-fields-page.ts`

**Acceptance Criteria:**
- After selecting Test Cases, Learn, or Practice, exactly one tab has `aria-selected="true"`.
- Every non-selected tab has `aria-selected="false"`.
- The associated panel for the selected tab is visible and has `role="tabpanel"`.
- Every non-associated tab panel is hidden.
- The test remains readable and uses existing Page Object locators.

### TC-017-NAMES

**Title:** Assert exact accessible names for TC-017 controls

**Priority:** Medium

**Description:** Expand the TC-017 implementation to independently enumerate and assert the exact accessible names and roles of all six textboxes and three action buttons. Resolution through Page Object construction alone is insufficient.

**Affected Files:**
- `tests/generated/test-input-fields.accessibility.spec.ts`
- `pages/input-fields-page.ts`
- `artifacts/test-cases/test-cases.md`

**Acceptance Criteria:**
- Each of these textboxes is asserted with `toBeVisible()` and its exact name: Movie name, Append text and press Tab, Field with a value to read, Field to clear, Disabled input, and Readonly input.
- Each textbox is asserted to have role `textbox`.
- Submit, Read Value, and Clear are each asserted with its exact accessible name and role `button`.
- The assertions are independent rather than inferred only from locator construction.
- Existing disabled and readonly state assertions remain present.

## Low

### QA-004

**Title:** Remove focus mutation from TC-015

**Priority:** Low

**Description:** Simplify TC-015 focus verification by asserting the current focus state directly and checking a stable visible focus indicator without blurring or otherwise mutating the control.

**Affected Files:**
- `tests/generated/test-input-fields.keyboard-responsive.spec.ts`
- `pages/input-fields-page.ts`

**Acceptance Criteria:**
- The movie input is asserted with `toBeFocused()` while it remains focused.
- The test verifies a stable visible focus condition such as `:focus-visible` and a clearly visible computed outline or border state.
- The test does not call `blur()`, dispatch focus-changing events, or otherwise mutate the element being verified.
- The disabled input is not activated and its disabled state remains asserted.
- The test is stable under Chromium and remains readable.

### QA-005

**Title:** Consolidate the duplicate fixture entry point

**Priority:** Low

**Description:** Remove or intentionally document the redundant `tests/fixtures/input-fields-fixture.ts` compatibility re-export layer so future tests have one canonical fixture import path.

**Affected Files:**
- `fixtures/input-fields-fixture.ts`
- `tests/fixtures/input-fields-fixture.ts`
- `tests/generated/*.spec.ts`

**Acceptance Criteria:**
- All active specs use one canonical fixture module.
- The compatibility alias module is removed, or it is explicitly documented and consistently used if retained.
- No extra fixture aliases remain exported unless intentionally needed.
- The active suite compiles and passes after the consolidation.

### QA-006

**Title:** Restore type safety and Windows command compatibility in the environment doctor

**Priority:** Low

**Description:** Replace the explicit `any` catch variable and direct `npx` subprocess invocations in the environment diagnostics script with strict-TypeScript-safe error handling and Windows-compatible command execution.

**Affected Files:**
- `agent/environment-doctor.ts`

**Acceptance Criteria:**
- No explicit `any` is present in `agent/environment-doctor.ts`.
- `catch` values are typed as `unknown` and error messages are extracted only after a type-safe `instanceof Error` or equivalent guard.
- TypeScript and Playwright version checks invoke `npx.cmd` in the Windows environment.
- The environment doctor still reports success and failure in the existing per-check format.
- `npx.cmd tsc --noEmit` passes for the project.

### GET-TAB-PANEL

**Title:** Remove the redundant explicit wait from tab panel lookup

**Priority:** Low

**Description:** Revisit `InputFieldsPage.getTabPanel` to rely on Playwright locator assertions and auto-waiting instead of an explicit `panel.waitFor({ state: 'attached' })`, while preserving defensible panel lookup by `aria-controls`.

**Affected Files:**
- `pages/input-fields-page.ts`
- `tests/generated/test-input-fields.accessibility.spec.ts`

**Acceptance Criteria:**
- `getTabPanel` continues to derive the panel from the selected tab's `aria-controls` value and throws a clear error when the attribute is missing.
- No explicit `waitFor({ state: 'attached' })` call remains in `getTabPanel` unless a concrete race not covered by assertions is documented.
- Tab assertions continue to pass with Playwright's locator auto-wait behavior.
- The Page Object implementation remains maintainable and uses accessible locators unless application semantics require the panel ID lookup.
