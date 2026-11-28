# рџ”µ [COPILOT | QA ARCHITECT] в†’ Action: Map KAN-1 requirement and surface coverage | Target: KAN-1

| Requirement / discovered surface | Local evidence / control | Test cases | Priority |
|---|---|---|---|
| Automate scenarios for the Dropdowns practice page | `jira-requirements.md` target URL | TC-001вЂ“TC-014 | P1/P2 |
| Practice, Test Cases, Learn tab state and content | `#practice-tab-practice`, `#practice-tab-testcases`, `#practice-tab-learn` (role `tab`) | TC-001 | P1 |
| Native fruit selection | `#fruitSelect`; Apple, Banana, Orange | TC-002 | P1 |
| Native country selection and option value | `#countrySelect`; India value `india` | TC-003 | P1 |
| Language option enumeration | `#languageSelect`; four discovered labels | TC-004 | P1 |
| Select Last selects final option | `#selectLastLanguageBtn`, `#languageSelect` | TC-005 | P1 |
| Select Last replaces existing language | `#selectLastLanguageBtn`, `#languageSelect` | TC-006 | P1 |
| Hero multi-select | `#heroSelect`; multiple selection enabled | TC-007 | P1 |
| Hero deselection while retaining another option | `#heroSelect` | TC-008 | P1 |
| Custom priority listbox opens and selects | `#priorityDropdownTrigger`; runtime listbox/options | TC-009 | P1 |
| Custom priority selection replacement | `#priorityDropdownTrigger`; runtime listbox/options | TC-010 | P1 |
| City search, matching option, actual selection | `#citySearch`; runtime matching option; `PuneMH` in site map | TC-011 | P1 |
| City unmatched-query visible no-result state | `#citySearch`; runtime result area | TC-012 | P1 |
| Hint reveal and dismissal | Repeated visible `рџ’Ў Show Hint` buttons | TC-013 | P2 |
| Category and framework filter state/content | Exact visible labels: All 14, Positive, Negative, Edge; Selenium, Playwright, Cypress | TC-014 | P2 |

## Test-type coverage

| Test type | Cases |
|---|---|
| Positive selection / behavior | TC-002, TC-003, TC-005, TC-007, TC-009, TC-011 |
| Negative / deselection / no-result | TC-008, TC-012 |
| Boundary / enumeration / replacement | TC-004, TC-005, TC-006, TC-010 |
| Navigation and visible state | TC-001, TC-013, TC-014 |

## Discovery limitations affecting assertions

The local artifacts do not give tab-to-panel relationships, priority option accessible names or output state, city option roles or selection output, no-result feedback copy, hint dismissal semantics, or filter state attributes/counts. These are mapped to runtime-observable assertions, not fabricated selectors or text. If unavailable at runtime, the affected assertion must be marked blocked (or failed when the observable requirement is contradicted); do not record it as passed.

**Coverage status:** All locally identified controls and directly related interactions have a case. This is design coverage only; no implementation or test execution is claimed.
