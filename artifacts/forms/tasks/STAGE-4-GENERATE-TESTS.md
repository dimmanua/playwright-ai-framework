# Stage 4 - Generate Forms Playwright Tests

Create one maintainable fixture and seven spec files. Map exactly:
- login TC-001..004
- personal TC-005..009
- address TC-010..013
- interests TC-014..016
- account TC-017..020
- tabs TC-021..022

Required files:
- `tests/fixtures/forms-fixture.ts`
- `tests/generated/test-forms.login.spec.ts`
- `tests/generated/test-forms.personal.spec.ts`
- `tests/generated/test-forms.address.spec.ts`
- `tests/generated/test-forms.interests.spec.ts`
- `tests/generated/test-forms.account.spec.ts`
- `tests/generated/test-forms.tabs.spec.ts`

Fixture: export `test`, `expect`, and a `page` fixture. Navigate in fixture setup to `/practice/forms` and wait for `#login-email`.

Rules: use getByRole/getByLabel/getByPlaceholder then IDs as fallback; assert all behavior; no `waitForTimeout`; scope reset buttons to form or use explicit IDs; use only the approved TC scenarios.
