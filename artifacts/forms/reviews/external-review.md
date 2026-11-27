# External Code Review

## Standards Review
- Tests compile and avoid `waitForTimeout`.
- Explicit form IDs are available and should be preferred where labels duplicate across sections.
- Reset actions are scoped to owning forms.

## Spec Review
- TC-001..TC-022 are represented.
- 11 failures are implementation locator failures, not missing test coverage.
- TC-022 should assert hint panel visibility rather than button-only visibility.

## Priority
- High: ambiguous login/password/gender locators
- High: account password locator mismatch
- Medium: weak hint assertion
