# Senior QA Architect Brief for KAN-83

## Role & Rules
- Follow `prompts/qa-architect.prompt.md`, `prompts/qa-reviewer.prompt.md`, and `prompts/environment-rules.prompt.md`.
- Do NOT write Playwright `.spec.ts` code — Qwen will implement the tests after your test cases are ready.
- Do NOT fetch external URLs or browse the web — rely strictly on local discovery files (`site-map.json`, `selectors.json`, `jira-requirements.md`).

## Inputs
- Jira Requirements: `artifacts\kan-83\jira-requirements.md`
- Target URL: https://qaplayground.com/practice/radio-checkbox|https://qaplayground.com/practice/radio-checkbox|smart-link]
- Site Map JSON: `artifacts\kan-83\site-map.json`
- Selectors JSON: `artifacts\kan-83\selectors.json`

## Required Deliverables (Written by Copilot)
1. `artifacts\kan-83\test-plans\test-strategy.md`
2. `artifacts\kan-83\test-plans\test-plan.md`
3. `artifacts\kan-83\test-cases\test-cases.md` (Use `## TC-001: <Title>` headings so Jira sync parses each test case automatically)
4. `artifacts\kan-83\test-cases\coverage-matrix.md`
5. `artifacts\kan-83\reviews\test-case-validation.md`

## Next Step After Completion
Run `npm.cmd run jira:execute -- --issue-key KAN-83` to dispatch Playwright test implementation to Qwen, execute tests, create Jira Test Case tickets, and attach screenshots.