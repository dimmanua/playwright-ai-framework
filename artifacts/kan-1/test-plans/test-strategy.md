# рџ”µ [COPILOT | QA ARCHITECT] в†’ Action: Define risk-based test strategy | Target: KAN-1

**Prepared:** 2026-11-27
**Target:** `https://qaplayground.com/practice/dropdowns`
**Requirement source:** `artifacts/kan-1/jira-requirements.md`

## Objective and basis

Design focused functional checks for the Dropdowns practice page and its directly related tabs, hints, and filters. The Jira description supplies only the target URL and the request to automate test scenarios; detailed expected behavior is not specified. Test scope and data therefore stay within the local QA brief, `site-map.json`, and `selectors.json`. Do not infer backend behavior, persistence, exact hint copy, filter counts, or undocumented labels.

## Scope

**In scope:** Practice/Test Cases/Learn tabs; native fruit, country, language, and multiple-hero selects; Select Last; custom priority dropdown; searchable city combobox; hint disclosures; framework and category filters.

**Out of scope:** Authentication, external navigation, persistence/API behavior, responsive or cross-browser certification, accessibility conformance, and content not evidenced by local artifacts.

## Risk and priority

| Priority | Risk | Coverage |
|---|---|---|
| P1 | Native selection/value or replacement is incorrect | Fruit, country, language, Select Last |
| P1 | Multiple selection or deselection loses selected values | Hero select |
| P1 | Custom listbox does not open, select, or close | Priority dropdown |
| P1 | City filtering, result selection, or no-result feedback is incorrect | City combobox |
| P1 | Tabs do not reflect the active tab and corresponding content | Tab navigation |
| P2 | Hint cannot be dismissed or filters do not change state/content | Hints and filters |

## Test approach

- Start each case from a known page state; reset by navigating/reloading where needed.
- Prefer evidence-backed stable IDs for native controls and tabs; use role/name or exact visible text for dynamic controls. Do not invent panel, option, hint, or filter selectors.
- Assert observable state, not just successful actions: selected option labels/values, selected sets, active-tab state and visible panel, listbox visibility and selection, combobox option selection, no-result feedback, disclosure visibility, and filter state/content.
- Use condition-based visibility/state assertions. Do not use fixed sleeps.
- Discover priority labels and runtime accessibility relationships before interacting. If the required semantic target cannot be uniquely identified, report the affected case blocked rather than guessing.
- Do not assert exact hint copy or filter result counts; neither is in the local evidence.

## Entry, exit, and limitations

**Entry:** Local requirements and discovery artifacts are available; target page and practice controls are reachable.
**Exit:** Each mapped case has a pass/fail/blocked disposition; all P1 surfaces are covered; evidence and any runtime-discovered labels are recorded. No execution is implied by this design.

Discovery files do not provide tab-panel IDs/relationships, hint dismissal controls/state, filter selected-state attributes or result counts, a no-result message, nor priority option accessible names (only compact combined text/value strings). They also do not expose city option roles or a selected-city output. Resolve these from observable runtime semantics during implementation; do not fabricate selectors or exact copy. If the page provides no observable behavior needed by a case, mark that assertion blocked for clarification.
