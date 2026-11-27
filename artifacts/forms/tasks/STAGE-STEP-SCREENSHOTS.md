# Apply the Step Screenshot Fixture to Forms Tests

Update the project forms fixture and all six forms specs.

## Files to update
- `tests/fixtures/forms-fixture.ts`
- `tests/generated/test-forms.login.spec.ts`
- `tests/generated/test-forms.personal.spec.ts`
- `tests/generated/test-forms.address.spec.ts`
- `tests/generated/test-forms.interests.spec.ts`
- `tests/generated/test-forms.account.spec.ts`
- `tests/generated/test-forms.tabs.spec.ts`

## Requirements
1. Make `forms-fixture.ts` extend `test` imported from `./step-screenshot-fixture`. Preserve its current `/practice/forms` navigation and readiness wait; re-export/import `expect` correctly.
2. Update every spec to import `test` and `expect` from `../fixtures/forms-fixture`.
3. Every test must request `{ page, step }`.
4. Wrap every meaningful action and related assertion in `await step('descriptive step name', async () => { ... })`. Do not leave interactions or assertions outside a named step callback.
5. Keep related actions and assertions grouped under a concise user-visible step. Use multiple steps for separate interactions/validation within a scenario.
6. Preserve TC-001 through TC-022, test titles, expectations, selectors, and existing behavior. Do not invent scenarios or use `waitForTimeout`.
7. Type the step fixture through existing exported fixture types if needed; avoid `any` and unsafe casts.
8. Output complete file blocks for every changed file using the required `===FILE: ...===` protocol.
