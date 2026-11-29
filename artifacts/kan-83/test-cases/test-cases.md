## TC-001: Positive - Select radio button in 'plan' group
Requirement mapping: Handle Radio Buttons and Checkboxes - Radio Groups
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate the radio input element with name attribute `plan`.
2. Click the first radio input in the group.
Expected: The radio input displays a selected state, and its `checked` attribute evaluates to true.

## TC-002: Positive - Select multiple checkboxes in 'skills' group
Requirement mapping: Handle Radio Buttons and Checkboxes - Check / Uncheck
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate all checkbox input elements with name attribute `skills`.
2. Click the first checkbox in the list.
3. Click the second checkbox in the list.
Expected: Both targeted checkboxes display a checked state, and their `checked` attributes evaluate to true.

## TC-003: Negative - Attempt to interact with disabled checkbox
Requirement mapping: Handle Radio Buttons and Checkboxes - Disabled Controls
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate the checkbox input element with name attribute `disabled_pref`.
2. Attempt to click the input element.
Expected: The input remains visually unchecked, its `checked` attribute remains false, and the element retains the `disabled` attribute. No state change occurs.

## TC-004: Boundary - Assert radio group mutual exclusivity
Requirement mapping: Handle Radio Buttons and Checkboxes - Radio Groups
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate all radio input elements with name attribute `plan`.
2. Click the first radio input.
3. Click the second radio input.
Expected: The first radio input becomes unchecked, and the second radio input becomes checked. Exactly one radio in the group is selected at any time.

## TC-005: Accessibility - Verify label association for 'accept_terms'
Requirement mapping: Handle Radio Buttons and Checkboxes - Assert State / Accessibility
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate the checkbox input element with name attribute `accept_terms`.
2. Locate the associated `<label>` element and verify its text content is not empty.
3. Assert that the input's `id` attribute matches the `<label>`'s `for` attribute, or that `aria-labelledby` is present and valid.
Expected: The input element has a non-empty `id` attribute, and the associated `<label>` element's `for` attribute exactly matches this `id`. The label text is visible on the page and accurately describes the checkbox's purpose.

## TC-006: Negative - Attempt to select disabled radio group
Requirement mapping: Handle Radio Buttons and Checkboxes - Disabled Controls
Preconditions: Target URL https://qaplayground.com/practice/radio-checkbox is loaded.
Steps:
1. Locate the radio input element with name attribute `disabled_radio_group`.
2. Attempt to click the input element.
Expected: The input remains visually unselected, its `checked` attribute remains false, and the element retains the `disabled` attribute. No state change occurs.

## TC-007: Validate Story ownership acquired
Requirement mapping: Primary Goal - Story ownership acquired
Preconditions: Jira Story KAN-83 exists in 'To Do' status.
Steps:
1. Open Jira Story KAN-83.
2. Inspect the 'Assignee' field.
Expected: The 'Assignee' field is populated with the designated AI QA Factory agent or user.

## TC-008: Validate Test cases generated and attached
Requirement mapping: Primary Goal - Test cases generated
Preconditions: KAN-83 is assigned.
Steps:
1. Open Jira Story KAN-83.
2. Navigate to the 'Attachments' or 'Comments' section.
3. Verify the presence of the generated test case document.
Expected: The test case suite (test-cases.md) is attached or linked as a comment.

## TC-009: Validate QA Approval completed
Requirement mapping: Primary Goal - QA Approval completed
Preconditions: Test cases are attached.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'QA Approval' custom field or workflow transition history.
Expected: The field indicates 'Approved' or the transition to 'QA Review' is recorded in the history.

## TC-010: Validate Playwright code generated and linked
Requirement mapping: Primary Goal - Playwright code generated
Preconditions: QA Approval is complete.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'Playwright Code' link or attachment.
Expected: A valid Playwright script file is attached or linked, containing selectors for the target page.

## TC-011: Validate Validation gates passed
Requirement mapping: Primary Goal - Validation gates passed
Preconditions: Playwright code is linked.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'Validation Gates' custom field or checklist.
Expected: All required gates (e.g., code review, environment readiness) show a 'Pass' status.

## TC-012: Validate Playwright executed successfully
Requirement mapping: Primary Goal - Playwright executed
Preconditions: Validation gates passed.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'Execution Results' attachment or comment.
Expected: The Playwright execution log shows a 'Passed' status with 0 failures.

## TC-013: Validate QA Review synchronized
Requirement mapping: Primary Goal - QA Review synchronized
Preconditions: Playwright execution completed.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'QA Review' custom field or linked artifact.
Expected: The QA Review artifact is synchronized, showing alignment with execution results.

## TC-014: Validate Jira synchronization completed
Requirement mapping: Primary Goal - Jira synchronization completed
Preconditions: QA Review is synchronized.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'Synchronization Status' field or audit log.
Expected: The synchronization status indicates 'Complete' with no pending updates.

## TC-015: Validate Workflow state validated and Story transitioned to Done
Requirement mapping: Primary Goal - Workflow state validated, Story transitioned to Done
Preconditions: Jira synchronization completed.
Steps:
1. Open Jira Story KAN-83.
2. Check the 'Status' field.
Expected: The status is 'Done', and the workflow transition history confirms the final state change.
