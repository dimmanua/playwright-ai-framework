# Forms Remediation Backlog

| ID | Priority | Finding | Files |
|---|---|---|---|
| QA-001 | High | Login password locators are ambiguous across forms | `tests/generated/test-forms.login.spec.ts` |
| QA-002 | High | Account password/terms locators are ambiguous or missing exact account scope | `tests/generated/test-forms.account.spec.ts` |
| QA-003 | High | Male/Female/Other label matching needs explicit radio IDs | `tests/generated/test-forms.personal.spec.ts` |
| QA-004 | Medium | Hint test should assert guidance content appears | `tests/generated/test-forms.tabs.spec.ts` |
| QA-005 | High | Malformed-email validation assertion uses an invalid property shape | `tests/generated/test-forms.login.spec.ts` |
