# QA Test Case Rework for KAN-99

Revise the approved test case Markdown document only. This is QA authoring/review, not Playwright code generation.
- Output the complete revised test case file to `artifacts/kan-99/test-cases/test-cases.md` using the required ===FILE:...=== protocol.
- If coverage-matrix mapping is a finding, also update the complete matrix at `artifacts/kan-99/test-cases/coverage-matrix.md` and output it with a separate file block.
- Preserve every existing TC identifier and requirement mapping.
- Do not invent requirements, UI behavior, selectors, or scenarios. Use only the Jira requirements, discovery artifacts, current test cases, and coverage matrix in context.
- Correct every listed finding. Make each case unambiguous with an observable Expected assertion; ensure the coverage matrix maps every scenario and case; include a valid negative/no-op case when supported by the provided requirement/discovery evidence.
- Keep Markdown headings in the exact `## TC-###: Title` format.

## QA Approval Findings
- [ambiguity] TC-005 contains vague language; state the concrete user action and observable result.
- [ambiguity] TC-008 contains vague language; state the concrete user action and observable result.