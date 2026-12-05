## TC-001: Locate all text input fields
Requirement mapping: Locate all text input fields.
Preconditions: Navigate to https://qaplayground.com/practice/input-fields.
Steps:
1. Load the target URL in a browser.
2. Query the DOM for all `<input type="text">` elements.
Expected: Exactly 6 text input fields are located and visible on the page.


## TC-002: Enter valid text into supported inputs
Requirement mapping: Enter valid text into supported inputs.
Preconditions: Target page is loaded.
Steps:
1. Identify the first text input field.
2. Enter the synthetic text "TestMovie123" into the field.
Expected: The input field displays "TestMovie123" and the cursor is positioned at the end.


## TC-003: Verify entered values are persisted via Submit
Requirement mapping: Verify entered values are persisted.
Preconditions: Target page is loaded.
Steps:
1. Enter the synthetic text "TestMovie123" into the Movie name field.
2. Click the "Submit" button.
Expected: The result text for the Movie name scenario shows "You entered: TestMovie123".


## TC-004: Verify disabled inputs cannot be modified
Requirement mapping: Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Locate any input field with the `disabled` attribute.
Expected: The input field has the `disabled` attribute set to true and cannot receive focus or accept input.


## TC-005: Verify input state is reflected correctly in the UI
Requirement mapping: Verify input state is reflected correctly in the UI.
Preconditions: Target page is loaded.
Steps:
1. Focus the first text input field.
2. Type "A" then "B" sequentially.
Expected: The input field updates in real-time to show "AB".
