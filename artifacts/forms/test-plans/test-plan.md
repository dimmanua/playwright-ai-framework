# Forms Practice Test Plan

## Entry Criteria
- Target is reachable
- `agent/output/site-map.json` and `agent/output/selectors.json` are freshly generated
- Baseline screenshot confirms the five form sections are visible

## Test Areas
- Login form: email, password, submit, reset
- Personal details: first name, last name, phone, date of birth, gender, submit, reset
- Address: country, city, bio, submit, reset
- Interests: five checkbox options, submit, reset
- Account setup: password, confirmation, terms, submit, reset
- Practice/Test Cases/Learn tabs and hints

## Planned Test Cases
- TC-001 to TC-020 cover happy paths, validation, boundaries, reset behavior, and tab/hint usability

## Test Data
- Valid email: `qa.user@example.com`
- Valid password: `Secure123`
- Valid phone: `1234567890`
- Valid date: `1990-01-15`
- Valid country: `United States`
- Valid city: `Austin`
- Valid bio: `QA automation engineer`

## Environment
- Playwright 1.65.1
- Chromium project
- Base URL `https://qaplayground.com`
