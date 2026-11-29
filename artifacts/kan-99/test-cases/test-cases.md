## TC-001: Locate all text input fields
Requirement mapping: Functional Acceptance Criteria - Locate all text input fields.
Preconditions: Target URL https://qaplayground.com/practice/input-fields is loaded.
Steps:
1. Navigate to the target URL.
2. Inspect the DOM for `<input>` elements with `type="text"`.
Expected: Exactly 6 text input fields are located on the page.

## TC-002: Enter valid text into supported inputs
Requirement mapping: Functional Acceptance Criteria - Enter valid text into supported inputs.
Preconditions: Target page is loaded.
Steps:
1. Locate the first text input field.
2. Type "Test Movie Title" into the field.
Expected: The input field displays "Test Movie Title" and the cursor is positioned at the end.

## TC-003: Verify entered values are persisted via Read Value
Requirement mapping: Functional Acceptance Criteria - Verify entered values are persisted.
Preconditions: Text has been entered into a supported input field.
Steps:
1. Locate the "Read Value" button.
2. Click the "Read Value" button.
Expected: The system returns or displays the exact text entered in the input field, confirming persistence.

## TC-004: Verify disabled inputs cannot be modified
Requirement mapping: Functional Acceptance Criteria - Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Navigate to the "5 · Disabled State" section via the left sidebar link.
2. Locate the input field marked as disabled.
3. Attempt to type into the disabled input field.
Expected: The input field remains empty or retains its original value; no characters are entered.

## TC-005: Verify input state is reflected correctly in the UI
Requirement mapping: Functional Acceptance Criteria - Verify input state is reflected correctly in the UI.
Preconditions: Target page is loaded.
Steps:
1. Click the first text input field with the placeholder "Enter a movie name…" to focus it.
2. Type "Dynamic State Test" into the focused input field.
3. Verify the input field's visible value is exactly "Dynamic State Test".
4. Verify the input field retains focus, indicated by a visible focus ring or a blinking cursor at the end of the entered text.
Expected: The input field displays "Dynamic State Test", the cursor is positioned at the end of the text, and the field remains visibly focused (focus ring or blinking cursor), confirming it is actively focused and ready for input.

## TC-006: Negative/No-op case - Attempt to modify a disabled input field
Requirement mapping: Functional Acceptance Criteria - Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Navigate to the "5 · Disabled State" section.
2. Identify the disabled input element.
3. Programmatically or via UI interaction, attempt to change its value by typing into it.
Expected: No-op behavior observed; the input value remains unchanged, and no error or modification event is triggered.

## TC-007: Verify field validation behavior on Submit
Requirement mapping: Functional Acceptance Criteria - Verify field validation behavior if present.
Preconditions: Target page is loaded.
Steps:
1. Leave all text input fields empty.
2. Click the "Submit" button.
Expected: The system either prevents submission, displays a validation message, or processes the empty state without crashing, confirming validation logic is engaged.

## TC-008: Verify Playwright coverage code generation
Requirement mapping: Functional Acceptance Criteria - Generate Playwright coverage for discovered input controls.
Preconditions: Target page is loaded.
Steps:
1. Click the "Playwright" tab button located in the code snippet section below the input fields.
2. Verify the code snippet panel becomes visible on the page.
3. Verify the text content within the visible code snippet panel matches exactly `page.fill('input[placeholder="Enter a movie name…"]')`.
Expected: The code snippet panel is visible and its text content matches exactly `page.fill('input[placeholder="Enter a movie name…"]')`, confirming the tool generates the correct automation command for the focused input.
