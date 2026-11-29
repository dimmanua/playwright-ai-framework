# Coverage Matrix — KAN-81 Alerts and Dialogs

| Discovered scenario / risk | Test cases | Evidence/control |
|---|---|---|
| S01 Close Info Alert Dialog: open and verify | TC-001, TC-002 | `open-info-dialog`, dialog name `Session Notice`, heading, role, `aria-modal` |
| S01 Close Info Alert Dialog: close | TC-003 | `info-dialog-close-btn` scoped within info dialog |
| S02 Confirm Action in Dialog | TC-005 | `open-confirm-dialog`, scoped confirmation control, `Submission confirmed!` result |
| S03 Cancel and Stay on Page | TC-004 | `open-unsaved-dialog`, scoped Cancel action, unchanged result |
| S04 Destructive Delete Confirm | TC-006 | `open-delete-dialog`, dialog name, accessible confirmation name, result text |
| S05 Backdrop Click to Dismiss | TC-007, TC-014 | `open-backdrop-dialog`, overlay and panel; outside click closes, inside click does not |
| S06 Escape Key to Dismiss | TC-008, TC-015 | `open-escape-dialog`, keyboard dismissal and no-dialog no-op |
| S07 Assert Dialog Content | TC-009, TC-010, TC-011 | Notification dialog body, role/modal/label attributes, heading reference |
| S08 Scoped Dismiss — Repeated Triggers | TC-012, TC-013 | `notif-item`, `data-notif-id="notif-2"`, scoped Dismiss and confirm dialog |
| Initial runtime health | TC-016 | Page-error and console-error events on initial navigation |

All 8 discovered scenarios and all 16 displayed case identifiers ALD_001–ALD_016 are mapped to executable Jira cases TC-001–TC-016. No case requires authentication or production data.
