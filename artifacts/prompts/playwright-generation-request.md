Use:

- playwright-engineer.prompt.md
- test-cases.md
- coverage-matrix.md
- selectors.json

Generate Playwright automation.

Requirements:

- Implement every test case.
- Add assertions.
- Use Playwright best practices.
- Avoid flaky selectors.
- Produce maintainable code.
- Create reusable tests.

## Test Title Format

Every generated Playwright test title must begin with:

  [TC-001] Description

Forbidden formats:

  TC-001: Description

The colon format is only allowed in section headings:

  ## TC-001: Description

Save output into:

tests/generated/