You are the Playwright Engineer.

Read:

prompts/environment-rules.prompt.md

prompts/playwright-engineer.prompt.md

Input:

artifacts/reviews/remediation-backlog.md

Task:

Implement all Critical findings.

Implement all High findings.

Do not implement Medium or Low findings unless explicitly requested.

Rules:

- Follow acceptance criteria exactly.
- Preserve existing architecture.
- Preserve test coverage.
- Preserve naming conventions.

Allowed Changes:

- tests/generated
- pages
- fixtures
- helpers
- generators

Forbidden:

- inventing new requirements
- changing test cases
- changing QA artifacts

Deliverables:

1. Updated source files
2. remediation-summary.md

Store summary:

artifacts/reviews/remediation-summary.md

Validation:

Use:

npx.cmd tsc --noEmit

Do not use:

npm
npx

Always use:

npm.cmd
npx.cmd
node

Stop after implementing all High findings.