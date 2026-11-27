# GET-TAB-PANEL

# Title

Remove the redundant explicit wait from tab panel lookup

# Priority

Low

# Description

Revisit `InputFieldsPage.getTabPanel` to rely on Playwright locator assertions and auto-waiting instead of an explicit `panel.waitFor({ state: 'attached' })`, while preserving defensible panel lookup by `aria-controls`.

# Affected Files

- `pages/input-fields-page.ts`
- `tests/generated/test-input-fields.accessibility.spec.ts`

# Acceptance Criteria

- `getTabPanel` continues to derive the panel from the selected tab's `aria-controls` value and throws a clear error when the attribute is missing.
- No explicit `waitFor({ state: 'attached' })` call remains in `getTabPanel` unless a concrete race not covered by assertions is documented.
- Tab assertions continue to pass with Playwright's locator auto-wait behavior.
- The Page Object implementation remains maintainable and uses accessible locators unless application semantics require the panel ID lookup.

# Implementation Notes

Review `getTabPanel` and remove the explicit attached wait if Playwright assertions already provide auto-waiting. Retain `aria-controls` extraction and a clear missing-control error. Verify the tab test still locates and asserts selected, visible, and hidden panel states correctly.

# Constraints

- Do not implement this task in the backlog or source code now.
- Preserve the existing Page Object and fixture architecture.
- Avoid hardcoded waits.
- Prefer accessible locators, with CSS/ID lookup only when semantically derived from `aria-controls`.
- Do not change tab behavior beyond removing the redundant wait.
- When documenting or listing commands, use `npm.cmd` or `npx.cmd`; never use `npm` or `npx` directly.

# Environment

- Operating system: Windows
- Terminal: PowerShell
- PowerShell execution policy blocks `npm.ps1` and `npx.ps1`.
- Administrator privileges are not available.
- Never execute or suggest `npm`, `npx`, `npm install`, `npx playwright test`, or `npx tsc --noEmit`.
- Use `npm.cmd`, `npx.cmd`, or `node` instead.
