# Test Strategy — KAN-81 Alerts and Dialogs

## Objective

Validate the eight interactive scenarios and the 16 documented test cases discovered on `https://qaplayground.com/practice/alerts-dialogs`. The strategy covers opening, reading, confirming, cancelling, closing, keyboard and backdrop dismissal, accessibility attributes, repeated notification controls, and initial page errors.

## Scope and evidence

- Source of truth: KAN-81 requirements, `site-map.json`, and `selectors.json`.
- Use only the public practice page and synthetic UI data. Do not sign in or submit personal data.
- Use Chromium through the repository Playwright configuration.
- Use accessible roles/names and discovered test IDs. Scope repeated buttons to their notification/dialog container.
- Verify visible outcomes and that dialogs close or remain open as specified; avoid action-only checks and fixed sleeps.

## Risk priorities

- **High:** Wrong confirm/cancel action, destructive confirmation, or dismissal of the wrong repeated notification.
- **Medium:** Dialog open/close behavior, correct content, keyboard/backdrop handling, and accessible dialog naming.
- **Low:** No-op Escape with no active dialog and initial-load console errors.

## Coverage approach

Implement all 16 discovered cases. Keep every dialog interaction isolated by reopening the relevant scenario in each test. Do not assert undocumented browser behavior or depend on previous test state. Use Playwright dialog events only if discovery/runtime evidence shows a native browser dialog; the discovered practice scenarios are DOM dialogs.

## Entry and exit criteria

- Entry: KAN-81 is In Progress, discovery artifacts are present, and the test-case validation review passes.
- Exit: Generated code and behavior validation pass, the ticket-scoped Playwright suite passes, QA review has no unresolved findings (or findings are remediated and reverified), Jira synchronization is verified, and the parent reaches its pipeline-authorized final status.
