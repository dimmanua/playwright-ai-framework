## TC-006: Clear field functionality
Requirement mapping: Verify Clear Field functionality.
Preconditions: Target page is loaded.
Steps:
1. Enter the synthetic text "TestMovie123" into the Field to clear.
2. Click the "Clear" button.
Expected: The Field to clear is empty and its result text shows "Field cleared ✓".


## TC-007: Negative case - Attempt to modify a disabled input
Requirement mapping: Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Locate the disabled input field.
2. Attempt to type "InvalidInput" into the disabled field.
Expected: No text is entered, and the field remains unchanged (no-op behavior).


## TC-008: Verify field validation behavior on empty submission
Requirement mapping: Verify field validation behavior if present.
Preconditions: Target page is loaded.
Steps:
1. Ensure the Movie name field is empty.
2. Click the "Submit" button.
Expected: The page stays on the same URL, the Movie name field remains empty, and the result text shows the validation message "Please type a movie name first".


## TC-009: Generate Playwright coverage for discovered input controls
Requirement mapping: Generate Playwright coverage for discovered input controls.
Preconditions: Target page is loaded.
Steps:
1. Type "Test1" into the Movie name field, "Test2" into the Append text and press Tab field, and "Test3" into the Field to clear.
2. Read the values of the Field with a value to read, the Readonly input, and the Disabled input without changing them.
Expected: The Movie name field contains "Test1", the Append text and press Tab field contains "Test2", and the Field to clear contains "Test3". The Field with a value to read and the Readonly input are not editable and keep "The Matrix" and "Read-only content"; the Disabled input is disabled and keeps "You can't type here".
