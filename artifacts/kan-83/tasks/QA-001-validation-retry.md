# Repair Generated Playwright Spec for KAN-83

The previous generated spec failed code review or structural validation. Correct every listed issue and output the complete expected file.
- **Target output:** tests\generated\kan-83\kan-83.spec.ts

## Original approved task
# Task QA-001: Implement Playwright Tests from Approved Test Cases (KAN-83)

- **Role:** Playwright Test Engineer (implement ONLY the provided test cases; do NOT invent new test cases).
- **Target URL:** https://qaplayground.com/practice/radio-checkbox
- **Approved Test Cases:** artifacts\kan-83\test-cases\test-cases.md
- **Target Output File:** tests\generated\kan-83\kan-83.spec.ts

## Strict Output Requirements
- Implement exactly one active Playwright test for each approved Jira Test Case in `artifacts\kan-83\test-cases\test-cases.md`, inside `tests\generated\kan-83\kan-83.spec.ts`.
- Every test title must begin with its single Jira Test Case ID in brackets, for example `[TC-001] Opens the information dialog`.
- Never combine multiple Test Case IDs in one test title; never omit an approved Test Case.
- Import `{ test, expect }` from `../../fixtures/step-screenshot-fixture` (relative to the generated spec in `tests/generated/<module>/`).
- Include at least one active `test()` declaration and at least one `expect()` assertion.
- Use real selectors from `qwen-selectors-compact.json` and the project step-screenshot fixture.
- Output the file using exact `===FILE: ...===` ... `===END_FILE===` blocks.

## Validation diagnostics
- Qwen invocation failed: 🟢 [QWEN-35B | PLAYWRIGHT ENGINEER] Starting task: artifacts\kan-83\tasks\QA-001-validation-retry.md 🔌 Model: qwen3.6:35b-a3b-coding-mtp-q4_K_M (Ollama local) 📐 Prompt budget: ~5199/20768 input tokens; context: 13351 chars. npm notice run playwright-ai-framework@1.0.0 npx npm notice run ^"ts-node^" agent/ask-qwen.ts --task artifacts\kan-83\tasks\QA-001-validation-retry.md --context artifacts\kan-83\test-cases\test-cases.md,artifacts\kan-83\qwen-selectors-compact.json,tests\fixtures\step-screenshot-fixture.ts --summary artifacts\kan-83\reviews\qwen-summary.md ❌ Failed to communicate with Ollama. Ensure Ollama is running on localhost:11434. Qwen reached the configured output token limit before completing the file. Command failed: npx.cmd ts-node agent/ask-qwen.ts --task "artifacts\kan-83\tasks\QA-001-validation-retry.md" --context "artifacts\kan-83\test-cases\test-cases.md,artifacts\kan-83\qwen-selectors-compact.json,tests\fixtures\step-screenshot-fixture.ts" --summary "artifacts\kan-83\reviews\qwen-summary.md" npm notice run playwright-ai-framework@1.0.0 npx npm notice run ^"ts-node^" agent/ask-qwen.ts --task artifacts\kan-83\tasks\QA-001-validation-retry.md --context artifacts\kan-83\test-cases\test-cases.md,artifacts\kan-83\qwen-selectors-compact.json,tests\fixtures\step-screenshot-fixture.ts --summary artifacts\kan-83\reviews\qwen-summary.md ❌ Failed to communicate with Ollama. Ensure Ollama is running on localhost:11434. Qwen reached the configured output token limit before completing the file.

Do not change the approved test cases. Keep the required fixture import, active tests, and assertions.