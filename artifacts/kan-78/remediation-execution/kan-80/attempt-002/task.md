# Jira Remediation Implementation Task

Parent Jira issue: KAN-78
Remediation Jira issue: KAN-80
Remediation title: Remediation - REM-001 - Discount calculator returns the discount amount instead of the remaining price

## Implementation objective

QA Factory Metadata
Parent Jira: KAN-78
QA Review: KAN-79
Finding ID: REM-001
Priority: High
Review status: OPEN
Disposition: Not recorded
Finding:
Discount calculator returns the discount amount instead of the remaining price
Review details:
Discount calculator returns the discount amount instead of the remaining price
Source review artifacts:
- artifacts/kan-78/reviews/remediation-validation-review.md
Local remediation task:
- artifacts/kan-78/tasks/REM-001.md
Task instructions:
# REM-001 - Calculate the remaining price after discount
## Objective
Fix `components/discount-calculator.ts` so that calculating a price of 100 with a discount of 20 displays 80, the price remaining after the discount. Keep the existing labels, button, output, and user interaction. Make an actual implementation change in the calculator code. Do not change the expected result or weaken the Playwright assertion.
The focused Playwright assertion is in `tests/generated/kan78/discount-calculator.spec.ts`. Use these existing files as context. Do not create a parallel page object or a test for a different route.
Attached task artifact link:
- artifacts/kan-78/tasks/REM-001.md
This issue tracks remediation only. The Jira integration does not execute the remediation.

## Automated remediation attempt 1
<!-- QA-FACTORY-REMEDIATION-FAILED:KAN-80:ATTEMPT:1 -->
<!-- QA-FACTORY-REMEDIATION-FAILED:KAN-80:ATTEMPT:1 -->
Attempt 1 did not pass. Qwen success: yes. Playwright result is recorded in remediation-KAN-80-attempt-1.md.

Implement this remediation in the repository using the existing project patterns. Keep the change limited to this finding, add or update focused tests where appropriate, and do not claim verification; the pipeline runs Playwright separately.

## Previous attempt output to address

 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:10784) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:64116) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34084) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:19092) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:28872) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:18824) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:53704) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:17204) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:47044) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:67556) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:35416) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

Command failed: npx.cmd playwright test
npm notice run playwright-ai-framework@1.0.0 npx
npm notice run ^"playwright^" test
(node:40500) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:10784) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:64116) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:34084) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:19092) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:28872) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:18824) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:53704) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:17204) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:47044) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:67556) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:35416) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)


