# Coverage Matrix — QA Playground Input Fields

**Prepared:** 2026-11-26  
**Target:** `https://qaplayground.com/practice/input-fields`

## Traceability

| Requirement / feature | Positive | Negative / validation | Boundary | State / accessibility | Responsive / keyboard | Case IDs | Status |
|---|---|---|---|---|---|---|---|
| Page identity and initial state | Page title and Practice panel | — | — | Main content availability | — | TC-001 | Pass |
| Movie entry and Submit | Typical value echo | Empty and whitespace validation | One-character, long, Unicode | Result visibility | — | TC-002–TC-006 | Pass |
| Append field and Tab | Value/status update | — | Existing seeded value plus distinct suffix | — | Focus advances | TC-007, TC-015 | Pass |
| Read Value | Output matches source value | Readonly edit blocked | — | Readonly state/value preservation | — | TC-008, TC-012 | Pass |
| Clear field | Populated field clears | Repeat clear | — | Unrelated input remains unchanged | — | TC-009–TC-010 | Pass |
| Disabled input | — | Interaction prohibited by test design | — | Native disabled state | Excluded from active keyboard interaction | TC-011, TC-015, TC-017 | Pass |
| Separate readonly input | — | Normal keyboard edit does not change value | — | Native readonly state/value preservation | — | TC-013, TC-017 | Pass |
| Practice/Test Cases/Learn tabs | Select each tab | Repeated selection / return to Practice | — | Role and selected state | Keyboard focus | TC-014–TC-015, TC-017 | Pass |
| Keyboard usability | Move through enabled controls | Disabled control not activated | — | Visible focus | Keyboard navigation | TC-007, TC-015 | Pass |
| Responsive presentation | Use primary input at 375 × 667 | — | Narrow viewport | Controls remain visible | No horizontal overflow | TC-016 | Pass |
| Accessible names and roles | — | — | — | Inputs, buttons, tabs, readonly/disabled states | Keyboard semantics | TC-017 | Pass |
| Required/length rules | — | Empty validation contract | Long value probe | Native constraints | — | TC-003, TC-005, TC-018 | TC-018 blocked; product requirements unavailable |

## Risk coverage

| Risk | Mitigating cases | Priority |
|---|---|---|
| Submission does not show the entered value or validate empty input | TC-002–TC-006 | P1/P2 |
| Keyboard append scenario loses input or fails to move focus | TC-007, TC-015 | P1/P2 |
| Read Value output differs from its source | TC-008, TC-012 | P1 |
| Clear affects the wrong field or fails on repeat | TC-009–TC-010 | P1/P2 |
| Disabled/readonly semantics regress | TC-011–TC-013, TC-017 | P1 |
| Tab controls expose incorrect selected/panel state | TC-014, TC-017 | P2 |
| Keyboard or narrow viewport prevents normal use | TC-015–TC-016 | P2 |
| Unsupported required/length assumptions enter acceptance tests | TC-018 | P2 |

## Coverage status and limits

The generated suite passed all 17 automated cases (TC-001–TC-017) in Chromium. TypeScript validation also passed. Current observed response text is a regression baseline, while approved product requirements are not supplied. TC-018 is intentionally blocked and excluded from automation. Browser coverage is limited to the configured Chromium project; additional support requirements are unknown.
