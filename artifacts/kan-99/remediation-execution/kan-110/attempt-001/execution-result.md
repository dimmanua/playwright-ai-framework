# Remediation Execution - KAN-110

- **Attempt:** 1
- **Qwen command:** `npx.cmd ts-node agent/ask-qwen.ts`
- **Qwen result:** SUCCEEDED
- **Playwright command:** `npx.cmd playwright test`
- **Playwright result:** FAILED

## Qwen output


🟢 [QWEN-35B | PLAYWRIGHT ENGINEER] Starting task: artifacts/kan-99/remediation-execution/kan-110/attempt-001/task.md
🔌 Model: qwen3.6:35b-a3b-coding-mtp-q4_K_M (Ollama local)

📐 Prompt budget: ~2222/20768 input tokens; context: 2559 chars.
⏱️ Qwen finished in 60.3s. Parsing file blocks...
💾 Written: tests/generated/kan-99/kan-99.batch-001.spec.ts
📄 Summary saved: artifacts/kan-99/remediation-execution/kan-110/attempt-001/qwen-summary.md

✅ [QWEN-35B] Completed (1 files written).



## Qwen file summary

# Qwen Execution Report
- **Task:** `artifacts/kan-99/remediation-execution/kan-110/attempt-001/task.md`
- **Model:** `qwen3.6:35b-a3b-coding-mtp-q4_K_M`
- **Duration:** 60.3s
- **Files Written:**
  - `tests/generated/kan-99/kan-99.batch-001.spec.ts`

## Playwright output

Running 111 tests using 10 workers










[1/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:74:3 › KAN-1 Dropdowns › TC-002: Fruit select chooses the requested visible option
[2/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:127:3 › KAN-1 Dropdowns › TC-004: Language select contains the discovered ordered options

[3/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:138:3 › KAN-1 Dropdowns › TC-005: Select Last chooses the final language option
[4/111] [chromium] › tests\generated\discount-calculator\remediation-rem-001.spec.ts:5:3 › REM-001: Discount Calculator Remediation › should return remaining price instead of discount amount
[5/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:226:3 › KAN-1 Dropdowns › TC-009: Priority dropdown opens and selects a discovered option
[6/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:205:3 › KAN-1 Dropdowns › TC-008: Hero select allows one selected option to be removed
[7/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:95:3 › KAN-1 Dropdowns › TC-003: Country select exposes and selects the India option value
[8/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:161:3 › KAN-1 Dropdowns › TC-006: Select Last replaces the previous language
[9/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:184:3 › KAN-1 Dropdowns › TC-007: Hero select retains multiple selected options
[10/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:56:3 › KAN-1 Dropdowns › TC-001: Tabs expose the selected tab and its corresponding content
[11/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:251:3 › KAN-1 Dropdowns › TC-010: Priority dropdown replaces its selected option
[12/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:290:3 › KAN-1 Dropdowns › TC-011: City combobox filters and selects Pune
[13/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:312:3 › KAN-1 Dropdowns › TC-012: City combobox shows no matching option for an unmatched query
[14/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:332:3 › KAN-1 Dropdowns › TC-013: Hint can be revealed and dismissed
[15/111] [chromium] › tests\generated\kan-1\kan-1.spec.ts:359:3 › KAN-1 Dropdowns › TC-014: Framework and category filters change observable content
[16/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:10:3 › KAN-81: Alerts and Dialogs › TC-001: Info dialog opens after its trigger is clicked
[17/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:22:3 › KAN-81: Alerts and Dialogs › TC-002: Info dialog displays its expected heading
[18/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:35:3 › KAN-81: Alerts and Dialogs › TC-003: Close button dismisses the info dialog
[19/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:51:3 › KAN-81: Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action
[20/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:68:3 › KAN-81: Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog
[21/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:90:3 › KAN-81: Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name
[22/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:105:3 › KAN-81: Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it
[23/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:131:3 › KAN-81: Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog
[24/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:152:3 › KAN-81: Alerts and Dialogs › TC-009: Dialog body text can be read without a test ID
[25/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:163:3 › KAN-81: Alerts and Dialogs › TC-010: Dialog exposes its required accessibility attributes
[26/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:176:3 › KAN-81: Alerts and Dialogs › TC-011: Dialog accessible name references its visible heading
[27/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:190:3 › KAN-81: Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification
[28/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:207:3 › KAN-81: Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification
[29/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:227:3 › KAN-81: Alerts and Dialogs › TC-014: Clicking inside the dialog does not trigger backdrop dismissal
  1) [chromium] › tests\generated\discount-calculator\remediation-rem-001.spec.ts:5:3 › REM-001: Discount Calculator Remediation › should return remaining price instead of discount amount › Enter price and discount values 

    TimeoutError: locator.fill: Timeout 10000ms exceeded.
    Call log:
      - waiting for getByLabel('Price')


       at discount-calculator\discount-calculator-page.ts:23

      21 |
      22 |   async enterPrice(price: number): Promise<void> {
    > 23 |     await this.priceInput.fill(price.toString());
         |                           ^
      24 |   }
      25 |
      26 |   async enterDiscount(discount: number): Promise<void> {
        at DiscountCalculatorPage.enterPrice (C:\Users\dimman\playwright-ai-framework\tests\generated\discount-calculator\discount-calculator-page.ts:23:27)
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\discount-calculator\remediation-rem-001.spec.ts:13:28)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\discount-calculator\remediation-rem-001.spec.ts:12:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\discount-calculator-remedi-76635--instead-of-discount-amount-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\discount-calculator-remedi-76635--instead-of-discount-amount-chromium\error-context.md


  2) [chromium] › tests\generated\kan-81\kan-81.spec.ts:68:3 › KAN-81: Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog › Verify dialog heading 

    Error: expect(locator).toBeVisible() failed

    Locator: getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' })
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toBeVisible" getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' }) with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' })


      73 |     await step('Verify dialog heading', async () => {
      74 |       const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
    > 75 |       await expect(dialog.getByRole('heading', { name: 'Confirm Action' })).toBeVisible();
         |                                                                             ^
      76 |     });
      77 |
      78 |     await step('Click confirmation button', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:75:77)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:73:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-30bee-ction-and-closes-its-dialog-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-30bee-ction-and-closes-its-dialog-chromium\error-context.md



[30/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:243:3 › KAN-81: Alerts and Dialogs › TC-015: Escape with no open dialog leaves page state unchanged

[31/111] [chromium] › tests\generated\kan-81\kan-81.spec.ts:260:3 › KAN-81: Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors
  3) [chromium] › tests\generated\kan-81\kan-81.spec.ts:105:3 › KAN-81: Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it › Verify dialog is visible 

    Error: expect(locator).toBeVisible() failed

    Locator: getByRole('dialog', { name: 'Backdrop Dialog' })
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toBeVisible" getByRole('dialog', { name: 'Backdrop Dialog' }) with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Backdrop Dialog' })


      110 |     await step('Verify dialog is visible', async () => {
      111 |       const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
    > 112 |       await expect(dialog).toBeVisible();
          |                            ^
      113 |     });
      114 |
      115 |     await step('Click outside the dialog panel on the overlay', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:112:28)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:110:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-40079-ackdrop-dialog-dismisses-it-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-40079-ackdrop-dialog-dismisses-it-chromium\error-context.md


  4) [chromium] › tests\generated\kan-81\kan-81.spec.ts:131:3 › KAN-81: Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog › Verify dialog is visible 

    Error: expect(locator).toBeVisible() failed

    Locator: getByRole('dialog', { name: 'Keyboard Dialog' })
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toBeVisible" getByRole('dialog', { name: 'Keyboard Dialog' }) with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Keyboard Dialog' })


      136 |     await step('Verify dialog is visible', async () => {
      137 |       const dialog = page.getByRole('dialog', { name: 'Keyboard Dialog' });
    > 138 |       await expect(dialog).toBeVisible();
          |                            ^
      139 |     });
      140 |
      141 |     await step('Press Escape key', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:138:28)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:136:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-932e1-smisses-the-keyboard-dialog-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-932e1-smisses-the-keyboard-dialog-chromium\error-context.md


  5) [chromium] › tests\generated\kan-81\kan-81.spec.ts:90:3 › KAN-81: Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name › Verify result indicates account deletion 

    Error: expect(locator).toHaveText(expected) failed

    Locator: locator('#delete-result')
    Expected: "Account deleted!"
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toHaveText" locator('#delete-result') with timeout 5000ms
      - waiting for locator('#delete-result')


       99 |
      100 |     await step('Verify result indicates account deletion', async () => {
    > 101 |       await expect(page.locator('#delete-result')).toHaveText('Account deleted!');
          |                                                    ^
      102 |     });
      103 |   });
      104 |
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:101:52)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:100:5

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-8e353-eted-by-its-accessible-name-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-8e353-eted-by-its-accessible-name-chromium\error-context.md


  6) [chromium] › tests\generated\kan-81\kan-81.spec.ts:152:3 › KAN-81: Alerts and Dialogs › TC-009: Dialog body text can be read without a test ID › Verify dialog body contains expected text 

    Error: expect(locator).toContainText(expected) failed

    Locator: getByRole('dialog', { name: 'Notification' })
    Expected substring: "Sunday"
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toContainText" getByRole('dialog', { name: 'Notification' }) with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Notification' })


      157 |     await step('Verify dialog body contains expected text', async () => {
      158 |       const dialog = page.getByRole('dialog', { name: 'Notification' });
    > 159 |       await expect(dialog).toContainText('Sunday');
          |                            ^
      160 |     });
      161 |   });
      162 |
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:159:28)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:157:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-ebd4a-n-be-read-without-a-test-ID-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-ebd4a-n-be-read-without-a-test-ID-chromium\error-context.md



[32/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:5:1 › [TC-001] Positive - Select radio button in plan group


[33/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:49:1 › [TC-003] Negative - Attempt to interact with disabled checkbox
[34/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:22:1 › [TC-002] Positive - Select multiple checkboxes in skills group

[35/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:71:1 › [TC-004] Boundary - Assert radio group mutual exclusivity
  7) [chromium] › tests\generated\kan-81\kan-81.spec.ts:260:3 › KAN-81: Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors › Verify no uncaught page or console errors occurred 

    Error: expect(received).toHaveLength(expected)

    Expected length: 0
    Received length: 2
    Received array:  ["Failed to load resource: the server responded with a status of 429 ()", "Failed to load resource: the server responded with a status of 429 ()"]

      273 |
      274 |     await step('Verify no uncaught page or console errors occurred', async () => {
    > 275 |       expect(errors).toHaveLength(0);
          |                      ^
      276 |     });
      277 |   });
      278 | });
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:275:22)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:274:5

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-07843--no-uncaught-console-errors-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-07843--no-uncaught-console-errors-chromium\error-context.md


[36/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:127:1 › [TC-006] Negative - Attempt to select disabled radio group

[37/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:98:1 › [TC-005] Accessibility - Verify label association for accept_terms
[38/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:152:6 › [TC-007] Validate Story ownership acquired
[39/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:157:6 › [TC-008] Validate Test cases generated and attached
[40/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:162:6 › [TC-009] Validate QA Approval completed
[41/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:167:6 › [TC-010] Validate Playwright code generated and linked
[42/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:172:6 › [TC-011] Validate Validation gates passed
[43/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:177:6 › [TC-012] Validate Playwright executed successfully
[44/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:182:6 › [TC-013] Validate QA Review synchronized
[45/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:187:6 › [TC-014] Validate Jira synchronization completed
[46/111] [chromium] › tests\generated\kan-83\kan-83.spec.ts:192:6 › [TC-015] Validate Workflow state validated and Story transitioned to Done
[47/111] [chromium] › tests\generated\kan-99\kan-99.batch-001.spec.ts:5:1 › [TC-001] Locate all text input fields
  8) [chromium] › tests\generated\kan-81\kan-81.spec.ts:51:3 › KAN-81: Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action › Click Cancel button within the dialog 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for getByRole('dialog', { name: 'Unsaved Changes' }).getByRole('button', { name: 'Cancel' })


      56 |     await step('Click Cancel button within the dialog', async () => {
      57 |       const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
    > 58 |       await dialog.getByRole('button', { name: 'Cancel' }).click();
         |                                                            ^
      59 |     });
      60 |
      61 |     await step('Verify dialog closes and result remains unchanged', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:58:60)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:56:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-672cc-without-applying-its-action-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-672cc-without-applying-its-action-chromium\error-context.md



[48/111] [chromium] › tests\generated\kan-99\kan-99.batch-001.spec.ts:16:1 › [TC-002] Enter valid text into supported inputs
[49/111] [chromium] › tests\generated\kan-99\kan-99.batch-001.spec.ts:30:1 › [TC-003] Verify entered values are persisted via Submit
[50/111] [chromium] › tests\generated\kan-99\kan-99.batch-001.spec.ts:48:1 › [TC-004] Verify disabled inputs cannot be modified
[51/111] [chromium] › tests\generated\kan-99\kan-99.batch-001.spec.ts:61:1 › [TC-005] Verify input state is reflected correctly in the UI
[52/111] [chromium] › tests\generated\kan-99\kan-99.batch-002.spec.ts:5:1 › [TC-006] Clear field functionality
[53/111] [chromium] › tests\generated\kan-99\kan-99.batch-002.spec.ts:24:1 › [TC-007] Negative case - Attempt to modify a disabled input
  9) [chromium] › tests\generated\kan-81\kan-81.spec.ts:190:3 › KAN-81: Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification › Click Dismiss button on notif-2 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('[data-notif-id="notif-2"]').getByRole('button', { name: 'Dismiss' })
        - locator resolved to <button type="button" data-testid="notif-dismiss-btn" class="alerts-dialogs-module__nGvyEG__notifDismissBtn">Dismiss</button>
      - attempting click action
        2 × waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
        - waiting 20ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      2 × retrying click action
          - waiting 100ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      4 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      2 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      - retrying click action
        - waiting 500ms


      195 |     await step('Click Dismiss button on notif-2', async () => {
      196 |       const notif = page.locator('[data-notif-id="notif-2"]');
    > 197 |       await notif.getByRole('button', { name: 'Dismiss' }).click();
          |                                                            ^
      198 |     });
      199 |
      200 |     await step('Verify Session Expiring Soon is dismissed and others remain', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:197:60)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:195:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-a8aa8-ected-repeated-notification-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-a8aa8-ected-repeated-notification-chromium\error-context.md


  10) [chromium] › tests\generated\kan-81\kan-81.spec.ts:207:3 › KAN-81: Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification › Trigger dismissal for notif-2 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('[data-notif-id="notif-2"]').getByRole('button', { name: 'Dismiss' })
        - locator resolved to <button type="button" data-testid="notif-dismiss-btn" class="alerts-dialogs-module__nGvyEG__notifDismissBtn">Dismiss</button>
      - attempting click action
        2 × waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
        - waiting 20ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      2 × retrying click action
          - waiting 100ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      4 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      2 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      - retrying click action
        - waiting 500ms


      212 |     await step('Trigger dismissal for notif-2', async () => {
      213 |       const notif = page.locator('[data-notif-id="notif-2"]');
    > 214 |       await notif.getByRole('button', { name: 'Dismiss' }).click();
          |                                                            ^
      215 |     });
      216 |
      217 |     await step('Click Confirm in the scoped confirmation dialog', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:214:60)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:212:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-23f29-o-the-selected-notification-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-23f29-o-the-selected-notification-chromium\error-context.md


[54/111] [chromium] › tests\generated\kan78\discount-calculator.spec.ts:4:1 › shows the price remaining after applying a discount
  11) [chromium] › tests\generated\kan-81\kan-81.spec.ts:227:3 › KAN-81: Alerts and Dialogs › TC-014: Clicking inside the dialog does not trigger backdrop dismissal › Click inside the dialog panel 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for getByRole('dialog', { name: 'Backdrop Dialog' })


      232 |     await step('Click inside the dialog panel', async () => {
      233 |       const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
    > 234 |       await dialog.click();
          |                    ^
      235 |     });
      236 |
      237 |     await step('Verify dialog remains visible', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:234:20)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:232:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-1ad36--trigger-backdrop-dismissal-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-1ad36--trigger-backdrop-dismissal-chromium\error-context.md


[55/111] [chromium] › tests\generated\kan81\kan81.spec.ts:21:3 › KAN-81 Alerts and Dialogs › TC-002: Info dialog displays its expected heading
[56/111] [chromium] › tests\generated\kan81\kan81.spec.ts:31:3 › KAN-81 Alerts and Dialogs › TC-003: Close button dismisses the info dialog
[57/111] [chromium] › tests\generated\kan81\kan81.spec.ts:45:3 › KAN-81 Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action

[58/111] [chromium] › tests\generated\kan-99\kan-99.batch-002.spec.ts:35:1 › [TC-008] Verify field validation behavior on empty submission

[59/111] [chromium] › tests\generated\kan-99\kan-99.batch-002.spec.ts:54:1 › [TC-009] Generate Playwright coverage for discovered input controls

[60/111] [chromium] › tests\generated\kan81\kan81.spec.ts:10:3 › KAN-81 Alerts and Dialogs › TC-001: Info dialog opens after its trigger is clicked
  12) [chromium] › tests\generated\kan-83\kan-83.spec.ts:5:1 › [TC-001] Positive - Select radio button in plan group › Assert the radio input displays a selected state 

    Error: expect(locator).toHaveAttribute() failed

    Locator:  locator('input[name="plan"]').first()
    Expected: have attribute
    Received: attribute not present
    Timeout:  5000ms

    Call log:
      - Expect "toHaveAttribute" locator('input[name="plan"]').first() with timeout 5000ms
      - waiting for locator('input[name="plan"]').first()
        14 × locator resolved to <input name="plan" type="radio" value="starter" id="radio-plan-starter" data-testid="radio-plan-starter" class="h-4 w-4 cursor-pointer accent-primary"/>
           - unexpected value "attribute not present"


      16 |     const radioPlan = page.locator('input[name="plan"]');
      17 |     await expect(radioPlan.first()).toBeChecked();
    > 18 |     await expect(radioPlan.first()).toHaveAttribute('checked');
         |                                     ^
      19 |   });
      20 | });
      21 |
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:18:37
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:18
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:15:3

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-83-kan-83--TC-001-Posi-19585--radio-button-in-plan-group-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-83-kan-83--TC-001-Posi-19585--radio-button-in-plan-group-chromium\error-context.md


[61/111] [chromium] › tests\generated\kan81\kan81.spec.ts:78:3 › KAN-81 Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name

[62/111] [chromium] › tests\generated\kan81\kan81.spec.ts:91:3 › KAN-81 Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it
[63/111] [chromium] › tests\generated\kan81\kan81.spec.ts:59:3 › KAN-81 Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog
[64/111] [chromium] › tests\generated\kan81\kan81.spec.ts:106:3 › KAN-81 Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog
[65/111] [chromium] › tests\generated\kan81\kan81.spec.ts:122:3 › KAN-81 Alerts and Dialogs › TC-009: Dialog body text can be read without a test ID
[66/111] [chromium] › tests\generated\kan81\kan81.spec.ts:132:3 › KAN-81 Alerts and Dialogs › TC-010: Dialog exposes its required accessibility attributes
  13) [chromium] › tests\generated\kan81\kan81.spec.ts:78:3 › KAN-81 Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name › Verify result 

    Error: expect(locator).toBeVisible() failed

    Locator: getByText('Account deleted!')
    Expected: visible
    Error: strict mode violation: getByText('Account deleted!') resolved to 2 elements:
        1) <span id="result-s04" data-testid="result-s04" class="flex min-h-8 min-w-[220px] flex-1 items-center rounded-[6px] border px-2.5 py-1.5 font-[family-name:var(--font-ibm-plex-mono)] text-[12.5px] transition-colors max-sm:min-w-full border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-[var(--success-readable)]">Account deleted!</span> aka getByTestId('result-s04')
        2) <div class="text-[11.5px] leading-[1.5] text-muted-foreground">…</div> aka getByTestId('tc-row-ald_006').getByText('Expected: Result reads "')

    Call log:
      - Expect "toBeVisible" getByText('Account deleted!') with timeout 5000ms
      - waiting for getByText('Account deleted!')


      85 |     });
      86 |     await step('Verify result', async () => {
    > 87 |       await expect(page.getByText('Account deleted!')).toBeVisible();
         |                                                        ^
      88 |     });
      89 |   });
      90 |
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:87:56)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:86:5

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--6ed04-eted-by-its-accessible-name-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--6ed04-eted-by-its-accessible-name-chromium\error-context.md



[67/111] [chromium] › tests\generated\kan81\kan81.spec.ts:144:3 › KAN-81 Alerts and Dialogs › TC-011: Dialog accessible name references its visible heading
[68/111] [chromium] › tests\generated\kan81\kan81.spec.ts:157:3 › KAN-81 Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification
[69/111] [chromium] › tests\generated\kan81\kan81.spec.ts:172:3 › KAN-81 Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification
  14) [chromium] › tests\generated\kan-81\kan-81.spec.ts:243:3 › KAN-81: Alerts and Dialogs › TC-015: Escape with no open dialog leaves page state unchanged › Record visible scenario result 

    TimeoutError: locator.textContent: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('#scenario-result')


      243 |   test('TC-015: Escape with no open dialog leaves page state unchanged', async ({ page, step }) => {
      244 |     await step('Record visible scenario result', async () => {
    > 245 |       const resultText = await page.locator('#scenario-result').textContent();
          |                                                                 ^
      246 |       expect(resultText).not.toBeNull();
      247 |     });
      248 |
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:245:65)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-81\kan-81.spec.ts:244:5

    attachment #2: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-81-kan-81-KAN-81-Alert-735a1-leaves-page-state-unchanged-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-81-kan-81-KAN-81-Alert-735a1-leaves-page-state-unchanged-chromium\error-context.md



[70/111] [chromium] › tests\generated\kan81\kan81.spec.ts:186:3 › KAN-81 Alerts and Dialogs › TC-014: Clicking inside the dialog does not trigger backdrop dismissal
[71/111] [chromium] › tests\generated\kan81\kan81.spec.ts:199:3 › KAN-81 Alerts and Dialogs › TC-015: Escape with no open dialog leaves page state unchanged
  15) [chromium] › tests\generated\kan-83\kan-83.spec.ts:49:1 › [TC-003] Negative - Attempt to interact with disabled checkbox › Attempt to click the disabled input element 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('input[name="disabled_pref"]')
        - locator resolved to <input disabled type="checkbox" id="chk-disabled" name="disabled_pref" data-testid="chk-disabled" class="h-4 w-4 cursor-not-allowed rounded border-gray-300 accent-primary opacity-50"/>
      - attempting click action
        2 × waiting for element to be visible, enabled and stable
          - element is not enabled
        - retrying click action
        - waiting 20ms
        2 × waiting for element to be visible, enabled and stable
          - element is not enabled
        - retrying click action
          - waiting 100ms
        19 × waiting for element to be visible, enabled and stable
           - element is not enabled
         - retrying click action
           - waiting 500ms


      59 |   await step('Attempt to click the disabled input element', async () => {
      60 |     const disabledCheckbox = page.locator('input[name="disabled_pref"]');
    > 61 |     await disabledCheckbox.click();
         |                            ^
      62 |   });
      63 |
      64 |   await step('Assert the input remains visually unchecked and retains disabled attribute', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:61:28)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:59:3

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-83-kan-83--TC-003-Nega-238c0-ract-with-disabled-checkbox-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-83-kan-83--TC-003-Nega-238c0-ract-with-disabled-checkbox-chromium\error-context.md



[72/111] [chromium] › tests\generated\kan81\kan81.spec.ts:211:3 › KAN-81 Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors
[73/111] [chromium] › tests\generated\test-forms.account.spec.ts:4:3 › Forms - Account Setup › TC-017: accepts matching password and terms
[74/111] [chromium] › tests\generated\test-forms.account.spec.ts:18:3 › Forms - Account Setup › TC-018: rejects mismatched passwords
  16) [chromium] › tests\generated\kan-83\kan-83.spec.ts:127:1 › [TC-006] Negative - Attempt to select disabled radio group › Attempt to click the disabled radio input 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('input[name="disabled_radio_group"]')
        - locator resolved to <input disabled type="radio" value="locked" id="radio-disabled" name="disabled_radio_group" data-testid="radio-disabled" class="h-4 w-4 cursor-not-allowed accent-primary opacity-50"/>
      - attempting click action
        2 × waiting for element to be visible, enabled and stable
          - element is not enabled
        - retrying click action
        - waiting 20ms
        2 × waiting for element to be visible, enabled and stable
          - element is not enabled
        - retrying click action
          - waiting 100ms
        19 × waiting for element to be visible, enabled and stable
           - element is not enabled
         - retrying click action
           - waiting 500ms


      137 |   await step('Attempt to click the disabled radio input', async () => {
      138 |     const disabledRadio = page.locator('input[name="disabled_radio_group"]');
    > 139 |     await disabledRadio.click();
          |                         ^
      140 |   });
      141 |
      142 |   await step('Assert the input remains unselected and retains disabled attribute', async () => {
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:139:25)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan-83\kan-83.spec.ts:137:3

    attachment #4: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan-83-kan-83--TC-006-Nega-6e1be-select-disabled-radio-group-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan-83-kan-83--TC-006-Nega-6e1be-select-disabled-radio-group-chromium\error-context.md


[75/111] [chromium] › tests\generated\test-forms.account.spec.ts:46:3 › Forms - Account Setup › TC-020: reset clears account setup

[76/111] [chromium] › tests\generated\test-forms.account.spec.ts:32:3 › Forms - Account Setup › TC-019: enforces password length and terms
[77/111] [chromium] › tests\generated\test-forms.address.spec.ts:4:3 › Forms - Address › TC-010: accepts valid address details
  17) [chromium] › tests\generated\kan81\kan81.spec.ts:91:3 › KAN-81 Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it › Verify dialog is no longer visible 

    Error: expect(locator).not.toBeVisible() failed

    Locator:  getByRole('dialog')
    Expected: not visible
    Received: visible
    Timeout:  5000ms

    Call log:
      - Expect "not toBeVisible" getByRole('dialog') with timeout 5000ms
      - waiting for getByRole('dialog')
        14 × locator resolved to <div role="dialog" aria-modal="true" data-dialog-type="backdrop" data-testid="backdrop-dismiss-dialog" aria-labelledby="backdrop-dialog-title" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div>
           - unexpected value "visible"


      100 |     });
      101 |     await step('Verify dialog is no longer visible', async () => {
    > 102 |       await expect(page.getByRole('dialog')).not.toBeVisible();
          |                                                  ^
      103 |     });
      104 |   });
      105 |
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:102:50)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:101:5

    attachment #5: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--835ab-ackdrop-dialog-dismisses-it-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--835ab-ackdrop-dialog-dismisses-it-chromium\error-context.md


  18) [chromium] › tests\generated\kan81\kan81.spec.ts:59:3 › KAN-81 Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog › Verify dialog heading 

    Error: expect(locator).toHaveText(expected) failed

    Locator: getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' })
    Expected: "Confirm Action"
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toHaveText" getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' }) with timeout 5000ms
      - waiting for getByRole('dialog', { name: 'Confirm Action' }).getByRole('heading', { name: 'Confirm Action' })


      63 |     await step('Verify dialog heading', async () => {
      64 |       const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
    > 65 |       await expect(dialog.getByRole('heading', { name: 'Confirm Action' })).toHaveText('Confirm Action');
         |                                                                             ^
      66 |     });
      67 |     await step('Click confirmation control', async () => {
      68 |       const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:65:77)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:63:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--1e5cc-ction-and-closes-its-dialog-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--1e5cc-ction-and-closes-its-dialog-chromium\error-context.md



[78/111] [chromium] › tests\generated\test-forms.address.spec.ts:18:3 › Forms - Address › TC-011: validates required country and city

  19) [chromium] › tests\generated\kan81\kan81.spec.ts:106:3 › KAN-81 Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog › Verify dialog closes and page reports dismissal 

    Error: expect(locator).toBeVisible() failed

    Locator: getByText('Dialog dismissed via keyboard')
    Expected: visible
    Timeout: 5000ms
    Error: element(s) not found

    Call log:
      - Expect "toBeVisible" getByText('Dialog dismissed via keyboard') with timeout 5000ms
      - waiting for getByText('Dialog dismissed via keyboard')


      116 |     await step('Verify dialog closes and page reports dismissal', async () => {
      117 |       await expect(page.getByRole('dialog')).not.toBeVisible();
    > 118 |       await expect(page.getByText('Dialog dismissed via keyboard')).toBeVisible();
          |                                                                     ^
      119 |     });
      120 |   });
      121 |
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:118:69
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:18
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:116:5

    attachment #5: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--1db63-smisses-the-keyboard-dialog-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--1db63-smisses-the-keyboard-dialog-chromium\error-context.md


[79/111] [chromium] › tests\generated\test-forms.address.spec.ts:42:3 › Forms - Address › TC-013: reset clears address fields
[80/111] [chromium] › tests\generated\test-forms.address.spec.ts:28:3 › Forms - Address › TC-012: accepts special-character bio text
[81/111] [chromium] › tests\generated\test-forms.interests.spec.ts:18:3 › Forms - Interests › TC-015: requires at least one interest

[82/111] [chromium] › tests\generated\test-forms.interests.spec.ts:4:3 › Forms - Interests › TC-014: accepts selected interests
[83/111] [chromium] › tests\generated\test-forms.interests.spec.ts:28:3 › Forms - Interests › TC-016: reset clears all interests
  20) [chromium] › tests\generated\kan81\kan81.spec.ts:211:3 › KAN-81 Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors › Capture uncaught page errors and console errors during load › Verify no uncaught page or console errors 

    Error: expect(received).toHaveLength(expected)

    Expected length: 0
    Received length: 1
    Received array:  ["Failed to load resource: the server responded with a status of 429 ()"]

      219 |       await page.waitForLoadState('networkidle');
      220 |       await step('Verify no uncaught page or console errors', async () => {
    > 221 |         expect(errors).toHaveLength(0);
          |                        ^
      222 |       });
      223 |     });
      224 |   });
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:221:24)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:220:7
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:18
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:212:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--4b691--no-uncaught-console-errors-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--4b691--no-uncaught-console-errors-chromium\error-context.md


[84/111] [chromium] › tests\generated\test-forms.login.spec.ts:19:3 › Forms - Login › TC-002: rejects malformed email
[85/111] [chromium] › tests\generated\test-forms.login.spec.ts:41:3 › Forms - Login › TC-003: validates required login fields

[86/111] [chromium] › tests\generated\test-forms.login.spec.ts:52:3 › Forms - Login › TC-004: reset clears login credentials
[87/111] [chromium] › tests\generated\test-forms.login.spec.ts:4:3 › Forms - Login › TC-001: accepts valid login credentials
[88/111] [chromium] › tests\generated\test-forms.personal.spec.ts:4:3 › Forms - Personal Details › TC-005: accepts valid personal details
[89/111] [chromium] › tests\generated\test-forms.personal.spec.ts:20:3 › Forms - Personal Details › TC-006: validates required personal fields
  21) [chromium] › tests\generated\kan81\kan81.spec.ts:45:3 › KAN-81 Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action › Click Cancel button within dialog 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for getByRole('dialog', { name: 'Unsaved Changes' }).getByRole('button', { name: 'Cancel' })


      49 |     await step('Click Cancel button within dialog', async () => {
      50 |       const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
    > 51 |       await dialog.getByRole('button', { name: 'Cancel' }).click();
         |                                                            ^
      52 |     });
      53 |     await step('Verify dialog closes and confirm result remains unchanged', async () => {
      54 |       const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:51:60)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:49:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--0e0a5-without-applying-its-action-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--0e0a5-without-applying-its-action-chromium\error-context.md


[90/111] [chromium] › tests\generated\test-forms.personal.spec.ts:46:3 › Forms - Personal Details › TC-008: gender radios are mutually exclusive
[91/111] [chromium] › tests\generated\test-forms.personal.spec.ts:63:3 › Forms - Personal Details › TC-009: reset clears personal details

[92/111] [chromium] › tests\generated\test-forms.personal.spec.ts:30:3 › Forms - Personal Details › TC-007: rejects a short phone number
[93/111] [chromium] › tests\generated\test-forms.tabs.spec.ts:4:3 › Forms - Tabs and Hints › TC-021: switches practice tabs
[94/111] [chromium] › tests\generated\test-forms.tabs.spec.ts:19:3 › Forms - Tabs and Hints › TC-022: form hint controls expose guidance
[95/111] [chromium] › tests\generated\test-input-fields.accessibility.spec.ts:4:3 › Input Fields — accessible controls and state › TC-011: exposes the disabled input as disabled without interacting with it
[96/111] [chromium] › tests\generated\test-input-fields.accessibility.spec.ts:11:3 › Input Fields — accessible controls and state › TC-012: preserves the Read Value field while readonly
[97/111] [chromium] › tests\generated\test-input-fields.accessibility.spec.ts:25:3 › Input Fields — accessible controls and state › TC-013: preserves the separate readonly input during keyboard input
[98/111] [chromium] › tests\generated\test-input-fields.accessibility.spec.ts:39:3 › Input Fields — accessible controls and state › TC-014: switches tabs and exposes each matching panel
[99/111] [chromium] › tests\generated\test-input-fields.accessibility.spec.ts:57:3 › Input Fields — accessible controls and state › TC-017: exposes meaningful names, roles, and native control states
[100/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:4:3 › Input Fields — core interactions › TC-001: loads the page with Practice selected
[101/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:22:3 › Input Fields — core interactions › TC-002: submits a typical movie name
[102/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:49:3 › Input Fields — core interactions › TC-008: displays the current readonly field value
[103/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:31:3 › Input Fields — core interactions › TC-007: updates the append value and advances focus with Tab
[104/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:60:3 › Input Fields — core interactions › TC-009: clears only the populated target field
[105/111] [chromium] › tests\generated\test-input-fields.interactions.spec.ts:72:3 › Input Fields — core interactions › TC-010: remains usable when clearing an already-empty field
[106/111] [chromium] › tests\generated\test-input-fields.keyboard-responsive.spec.ts:4:3 › Input Fields — keyboard and responsive usability › TC-015: reaches the movie input with visible keyboard focus
[107/111] [chromium] › tests\generated\test-input-fields.keyboard-responsive.spec.ts:49:5 › Input Fields — keyboard and responsive usability › TC-016: narrow viewport › keeps the movie controls usable without horizontal overflow
[108/111] [chromium] › tests\generated\test-input-fields.validation.spec.ts:4:3 › Input Fields — movie-name validation and boundaries › TC-003: shows validation for an empty movie name
  22) [chromium] › tests\generated\kan81\kan81.spec.ts:172:3 › KAN-81 Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification › Scope to confirmation dialog and click Confirm 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for getByRole('dialog').filter({ has: locator('[data-notif-id="notif-2"]') }).getByRole('button', { name: 'Confirm' })


      177 |     await step('Scope to confirmation dialog and click Confirm', async () => {
      178 |       const dialog = page.getByRole('dialog').filter({ has: page.locator('[data-notif-id="notif-2"]') });
    > 179 |       await dialog.getByRole('button', { name: 'Confirm' }).click();
          |                                                             ^
      180 |     });
      181 |     await step('Verify selected notification dismissed', async () => {
      182 |       await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:179:61)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:177:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--b4697-o-the-selected-notification-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--b4697-o-the-selected-notification-chromium\error-context.md


  23) [chromium] › tests\generated\kan81\kan81.spec.ts:157:3 › KAN-81 Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification › Scope to notif-2 and click Dismiss 

    TimeoutError: locator.click: Timeout 10000ms exceeded.
    Call log:
      - waiting for locator('[data-notif-id="notif-2"]').getByRole('button', { name: 'Dismiss' })
        - locator resolved to <button type="button" data-testid="notif-dismiss-btn" class="alerts-dialogs-module__nGvyEG__notifDismissBtn">Dismiss</button>
      - attempting click action
        2 × waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
        - waiting 20ms
        - waiting for element to be visible, enabled and stable
        - element is visible, enabled and stable
        - scrolling into view if needed
        - done scrolling
        - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      2 × retrying click action
          - waiting 100ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      4 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
        - retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div class="nav-module__Efbrta__inner">…</div> from <nav id="nav" role="navigation" aria-label="Main navigation" class="nav-module__Efbrta__nav nav-module__Efbrta__scrolled">…</nav> subtree intercepts pointer events
      2 × retrying click action
          - waiting 500ms
          - waiting for element to be visible, enabled and stable
          - element is visible, enabled and stable
          - scrolling into view if needed
          - done scrolling
          - <div role="dialog" aria-modal="true" data-dialog-type="notification" aria-labelledby="notif-dialog-title" data-testid="system-notification-dialog" class="alerts-dialogs-module__nGvyEG__dialogBackdrop">…</div> intercepts pointer events
      - retrying click action
        - waiting 500ms


      161 |     await step('Scope to notif-2 and click Dismiss', async () => {
      162 |       const notif = page.locator('[data-notif-id="notif-2"]');
    > 163 |       await notif.getByRole('button', { name: 'Dismiss' }).click();
          |                                                            ^
      164 |     });
      165 |     await step('Verify Session Expiring Soon dismissed, others remain', async () => {
      166 |       await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
        at body (C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:163:60)
        at C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:14:24
        at stepWrapper (C:\Users\dimman\playwright-ai-framework\tests\fixtures\step-screenshot-fixture.ts:12:14)
        at C:\Users\dimman\playwright-ai-framework\tests\generated\kan81\kan81.spec.ts:161:5

    attachment #3: screenshot (image/png) ──────────────────────────────────────────────────────────
    test-results\kan81-kan81-KAN-81-Alerts--99002-ected-repeated-notification-chromium\test-failed-1.png
    ────────────────────────────────────────────────────────────────────────────────────────────────

    Error Context: test-results\kan81-kan81-KAN-81-Alerts--99002-ected-repeated-notification-chromium\error-context.md


[109/111] [chromium] › tests\generated\test-input-fields.validation.spec.ts:47:3 › Input Fields — movie-name validation and boundaries › TC-006: preserves Unicode and punctuation in the submitted result


[110/111] [chromium] › tests\generated\test-input-fields.validation.spec.ts:28:3 › Input Fields — movie-name validation and boundaries › TC-005: accepts a one-character name and retains a long name
[111/111] [chromium] › tests\generated\test-input-fields.validation.spec.ts:16:3 › Input Fields — movie-name validation and boundaries › TC-004: treats whitespace-only input as an empty movie name
  23 failed
    [chromium] › tests\generated\discount-calculator\remediation-rem-001.spec.ts:5:3 › REM-001: Discount Calculator Remediation › should return remaining price instead of discount amount 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:51:3 › KAN-81: Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:68:3 › KAN-81: Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:90:3 › KAN-81: Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:105:3 › KAN-81: Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:131:3 › KAN-81: Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:152:3 › KAN-81: Alerts and Dialogs › TC-009: Dialog body text can be read without a test ID 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:190:3 › KAN-81: Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:207:3 › KAN-81: Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:227:3 › KAN-81: Alerts and Dialogs › TC-014: Clicking inside the dialog does not trigger backdrop dismissal 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:243:3 › KAN-81: Alerts and Dialogs › TC-015: Escape with no open dialog leaves page state unchanged 
    [chromium] › tests\generated\kan-81\kan-81.spec.ts:260:3 › KAN-81: Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors 
    [chromium] › tests\generated\kan-83\kan-83.spec.ts:5:1 › [TC-001] Positive - Select radio button in plan group 
    [chromium] › tests\generated\kan-83\kan-83.spec.ts:49:1 › [TC-003] Negative - Attempt to interact with disabled checkbox 
    [chromium] › tests\generated\kan-83\kan-83.spec.ts:127:1 › [TC-006] Negative - Attempt to select disabled radio group 
    [chromium] › tests\generated\kan81\kan81.spec.ts:45:3 › KAN-81 Alerts and Dialogs › TC-004: Cancel closes the unsaved dialog without applying its action 
    [chromium] › tests\generated\kan81\kan81.spec.ts:59:3 › KAN-81 Alerts and Dialogs › TC-005: Confirm applies the submission action and closes its dialog 
    [chromium] › tests\generated\kan81\kan81.spec.ts:78:3 › KAN-81 Alerts and Dialogs › TC-006: Delete confirmation can be targeted by its accessible name 
    [chromium] › tests\generated\kan81\kan81.spec.ts:91:3 › KAN-81 Alerts and Dialogs › TC-007: Clicking outside the backdrop dialog dismisses it 
    [chromium] › tests\generated\kan81\kan81.spec.ts:106:3 › KAN-81 Alerts and Dialogs › TC-008: Escape dismisses the keyboard dialog 
    [chromium] › tests\generated\kan81\kan81.spec.ts:157:3 › KAN-81 Alerts and Dialogs › TC-012: Dismiss targets the selected repeated notification 
    [chromium] › tests\generated\kan81\kan81.spec.ts:172:3 › KAN-81 Alerts and Dialogs › TC-013: Dismiss confirmation is scoped to the selected notification 
    [chromium] › tests\generated\kan81\kan81.spec.ts:211:3 › KAN-81 Alerts and Dialogs › TC-016: Initial page load has no uncaught console errors 
  9 skipped
  79 passed (40.9s)

npm notice run playwright-ai-framework@1.0.0 npx
npm notice run ^"playwright^" test
(node:38080) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:26252) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37320) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:24928) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:31996) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:41700) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43860) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:40056) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43004) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:8844) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:48280) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39344) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:26276) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:49176) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39332) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37348) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:31276) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:42228) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:49740) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:46640) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:12148) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37592) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:45316) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:30596) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:10200) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:51008) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43208) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:17080) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:32872) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:41512) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:14424) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:38840) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:15648) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)

Command failed: npx.cmd playwright test
npm notice run playwright-ai-framework@1.0.0 npx
npm notice run ^"playwright^" test
(node:38080) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:26252) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37320) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:24928) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:31996) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:41700) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43860) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:40056) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43004) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:8844) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:48280) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39344) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:26276) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:49176) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:39332) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37348) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:31276) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:42228) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:49740) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:46640) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:12148) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:37592) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:45316) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:30596) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:10200) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:51008) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:43208) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:17080) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:32872) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:41512) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:14424) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:38840) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
(node:15648) Warning: The 'NO_COLOR' env is ignored due to the 'FORCE_COLOR' env being set.
(Use `node --trace-warnings ...` to show where the warning was created)
