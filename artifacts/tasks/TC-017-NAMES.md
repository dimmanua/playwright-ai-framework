# TC-017-NAMES

# Title

Assert exact accessible names for TC-017 controls

# Priority

Medium

# Description

Expand the TC-017 implementation to independently enumerate and assert the exact accessible names and roles of all six textboxes and three action buttons. Resolution through Page Object construction alone is insufficient.

# Affected Files

- `tests/generated/test-input-fields.accessibility.spec.ts`
- `pages/input-fields-page.ts`
- `artifacts/test-cases/test-cases.md`

# Acceptance Criteria

- Each of these textboxes is asserted with `toBeVisible()` and its exact name: Movie name, Append text and press Tab, Field with a value to read, Field to clear, Disabled input, and Readonly input.
- Each textbox is asserted to have role `textbox`.
- Submit, Read Value, and Clear are each asserted with its exact accessible name and role `button`.
- The assertions are independent rather than inferred only from locator construction.
- Existing disabled and readonly state assertions remain present.

# Implementation Notes

Add explicit role/name assertions to TC-017 for each textbox and action button. Use exact accessible names and Playwright's role and visibility assertions. The implementation may iterate over an explicit array of named locators, but each required name and role must be asserted independently in behavior.

# Constraints

- Do not implement this task in the backlog or source code now.
- Preserve existing fixture and Page Object usage.
- Prefer `getByRole` locators with exact names.
- Do not add CSS locators when a role/name locator is available.
- Do not weaken existing state assertions.
- Every test must remain assertion-based.
- When documenting or listing commands, use `npm.cmd` or `npx.cmd`; never use `npm` or `npx` directly.

# Environment

- Operating system: Windows
- Terminal: PowerShell
- PowerShell execution policy blocks `npm.ps1` and `npx.ps1`.
- Administrator privileges are not available.
- Never execute or suggest `npm`, `npx`, `npm install`, `npx playwright test`, or `npx tsc --noEmit`.
- Use `npm.cmd`, `npx.cmd`, or `node` instead.
