Use:

prompts/environment-rules.prompt.md
prompts/playwright-engineer.prompt.md

Review Input:

artifacts/reviews/external-review.md

Code Base:

tests/generated
pages
fixtures
helpers

Task:

Implement all Critical findings.

Implement all High findings.

Implement all Medium findings unless a finding explicitly requires architectural discussion.

Do not ignore findings.

Requirements:

- Fix existing code.
- Preserve test coverage.
- Preserve architecture.
- Preserve naming conventions.
- Preserve file structure.

After fixes:

1. Update affected files.
2. Explain every implemented fix.
3. Create remediation-summary.md

Store summary in:

artifacts/reviews/remediation-summary.md

Use environment rules.

Never execute:

npm
npx

Always use:

npm.cmd
npx.cmd
node