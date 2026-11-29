# Task QA-001: Implement Approved Alerts and Dialogs Cases (KAN-81)

- Target: `https://qaplayground.com/practice/alerts-dialogs`
- Approved cases: `artifacts/kan-81/test-cases/test-cases.md`
- Required output: `tests/generated/kan81/kan81.spec.ts`
- Use the discovered selectors and the repository screenshot fixture.

Implement all sixteen approved cases as independent tests, using the TC identifiers in test titles. Import `{ test, expect }` from `../../fixtures/step-screenshot-fixture` relative to the generated spec. Use `step` from the fixture for named actions. Use only locators supported by the approved test cases and discovery artifacts. Scope repeated Dismiss controls and dialog buttons to their unique parent. Assert the documented visible result, dialog state, accessibility attributes, and initial-load error behavior. Do not use fixed sleeps, weaken expected values, invent controls, create other output files, or access authenticated/production data. Return the file using `===FILE: tests/generated/kan81/kan81.spec.ts===` and `===END_FILE===` blocks. Do not claim validation; the pipeline performs it.
