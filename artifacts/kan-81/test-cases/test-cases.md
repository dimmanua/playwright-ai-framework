# Test Cases — KAN-81 Alerts and Dialogs

Derived from the 16 cases displayed in the discovered Test Cases panel. The original page identifiers (ALD_001–ALD_016) are retained in each case description.

## TC-001: Info dialog opens after its trigger is clicked

- Source: ALD_001, positive, high.
- Steps: Click the discovered `open-info-dialog` button; locate the dialog by role and accessible name `Session Notice`.
- Expected: The dialog is visible, has role `dialog`, and exposes `aria-modal="true"`.

## TC-002: Info dialog displays its expected heading

- Source: ALD_002, positive, high.
- Steps: Open the info dialog and inspect its heading.
- Expected: The heading is exactly `Session Notice`.

## TC-003: Close button dismisses the info dialog

- Source: ALD_003, positive, high.
- Steps: Open the info dialog; click the discovered `info-dialog-close-btn` within the dialog.
- Expected: The info dialog is no longer visible.

## TC-004: Cancel closes the unsaved dialog without applying its action

- Source: ALD_004, negative, medium.
- Steps: Open the unsaved dialog; observe the result; click its cancel control within the dialog.
- Expected: The dialog closes and the confirm result remains unchanged.

## TC-005: Confirm applies the submission action and closes its dialog

- Source: ALD_005, positive, high.
- Steps: Open the confirm-action dialog; verify its heading; click the discovered confirmation control.
- Expected: The result reads `Submission confirmed!` and the dialog closes.

## TC-006: Delete confirmation can be targeted by its accessible name

- Source: ALD_006, positive, high.
- Steps: Open the delete dialog; scope to the dialog named `Delete Account`; click its button named `Confirm account deletion`.
- Expected: The result reads `Account deleted!`.

## TC-007: Clicking outside the backdrop dialog dismisses it

- Source: ALD_007, positive, medium.
- Steps: Open the backdrop dialog; verify it is visible; click the overlay at a discovered outside-panel corner position.
- Expected: The dialog is no longer visible.

## TC-008: Escape dismisses the keyboard dialog

- Source: ALD_008, positive, high.
- Steps: Open the keyboard dialog; verify visibility; press Escape.
- Expected: The dialog closes and the page reports the keyboard dismissal result.

## TC-009: Dialog body text can be read without a test ID

- Source: ALD_009, positive, medium.
- Steps: Open the notification dialog; scope text lookup to the dialog body.
- Expected: The dialog contains the text `Sunday`.

## TC-010: Dialog exposes its required accessibility attributes

- Source: ALD_010, positive, medium.
- Steps: Open the info dialog and inspect its dialog element.
- Expected: It has role `dialog`, `aria-modal="true"`, and an `aria-labelledby` value.

## TC-011: Dialog accessible name references its visible heading

- Source: ALD_011, positive, medium.
- Steps: Open the info dialog; read its `aria-labelledby` value and the referenced heading ID.
- Expected: The attribute references the visible heading's ID.

## TC-012: Dismiss targets the selected repeated notification

- Source: ALD_012, positive, high.
- Steps: Scope to the notification with `data-notif-id="notif-2"`; click its Dismiss button.
- Expected: `Session Expiring Soon` is dismissed; `Low Disk Space` and `Security Alert` remain.

## TC-013: Dismiss confirmation is scoped to the selected notification

- Source: ALD_013, positive, medium.
- Steps: Trigger dismissal for `notif-2`; scope to the confirmation dialog carrying the same `data-notif-id`; click Confirm.
- Expected: The selected notification is dismissed without targeting another dialog or notification.

## TC-014: Clicking inside the dialog does not trigger backdrop dismissal

- Source: ALD_014, edge, low.
- Steps: Open the backdrop dialog; click inside its dialog panel.
- Expected: The dialog remains visible.

## TC-015: Escape with no open dialog leaves page state unchanged

- Source: ALD_015, edge, low.
- Steps: With no dialog open, record the visible scenario result and press Escape.
- Expected: No dialog opens and the visible result remains unchanged.

## TC-016: Initial page load has no uncaught console errors

- Source: ALD_016, positive, high.
- Steps: Capture uncaught page errors and console errors while loading the target page.
- Expected: No uncaught page or console errors occur during initial load.
