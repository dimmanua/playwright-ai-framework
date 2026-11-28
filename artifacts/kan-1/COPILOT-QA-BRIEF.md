# Senior QA Architect Brief for KAN-1

## Role & Rules
- Follow `prompts/qa-architect.prompt.md`, `prompts/qa-reviewer.prompt.md`, and `prompts/environment-rules.prompt.md`.
- Do NOT write Playwright `.spec.ts` code — Qwen will implement the tests after your test cases are ready.
- Do NOT fetch external URLs or browse the web — rely strictly on local discovery files (`site-map.json`, `selectors.json`, `jira-requirements.md`).

## Inputs
- Jira Requirements: `artifacts\kan-1\jira-requirements.md`
- Target URL: https://qaplayground.com/practice/dropdowns
- Site Map JSON: `artifacts\kan-1\site-map.json`
- Selectors JSON: `artifacts\kan-1\selectors.json`

## Required Deliverables (Written by Copilot)
1. `artifacts\kan-1\test-plans\test-strategy.md`
2. `artifacts\kan-1\test-plans\test-plan.md`
3. `artifacts\kan-1\test-cases\test-cases.md` (Use `## TC-001: <Title>` headings so Jira sync parses each test case automatically)
4. `artifacts\kan-1\test-cases\coverage-matrix.md`
5. `artifacts\kan-1\reviews\test-case-validation.md`

## Next Step After Completion
Run `npm.cmd run jira:execute -- --issue-key KAN-1` to dispatch Playwright test implementation to Qwen, execute tests, create Jira Test Case tickets, and attach screenshots. For an already-reviewed generated spec, add `--skip-qwen`. If KAN-1 already has linked Test Case issues, use `--skip-test-case-creation` to avoid duplicates; this is only accepted when linked Test Cases exist.