# Jira Review and Remediation Integration Report

## Review workflow analysis

- The QA Reviewer prompt writes `review-report.md` with a verdict and finding
  details: Finding, Impact, Recommendation, and Priority. The prompt now also
  requires stable IDs and an explicit Open/Resolved/Accepted status.
- Review artifacts are stored under
  `artifacts/<ticket-key-lowercase>/reviews/`.
- The backlog-generation prompt consumes review reports and writes
  `remediation-backlog.md`; backlog entries include an ID, title, priority,
  description, affected files, and acceptance criteria.
- Remediation task files are stored under
  `artifacts/<ticket-key-lowercase>/tasks/`. The parser associates a task file
  only when its heading is remediation-style and its ID matches a finding. It
  deliberately excludes Qwen's `# Task QA-001: ...` implementation prompt.
- Existing artifacts use both finding headings and tables. The importer
  supports stable-ID review headings, finding tables (including disposition),
  backlog tables, and priority bullets under a Findings section. Identical
  finding IDs across a report and backlog merge into one finding.
- Current KAN-1 artifacts parse to six findings (`V-001` through `V-006`) and
  an overall `PASS` verdict. Their documented dispositions are preserved in
  the Jira remediation issue descriptions.

## Jira design and deduplication

- The pipeline creates or reuses one `QA Review - <KEY>` issue. Its description
  includes the overall review status, total and priority counts, and links to
  review files attached to the issue.
- Each distinct finding creates or reuses one `Remediation - <finding>` issue.
  Findings with IDs use a parent-scoped stable ID label; findings without IDs
  use a normalized-title hash.
- QA Review and Remediation issues default to Jira issue type `Task`, with
  `JIRA_QA_REVIEW_ISSUE_TYPE` and `JIRA_REMEDIATION_ISSUE_TYPE` overrides.
- The Story is linked to QA Review; QA Review is linked to each Remediation
  issue. Existing `Relates` links are checked before creation.
- Jira issues are searched by stable labels before creation. Review attachments
  use a content-derived name and are reused on retries. Existing Jira issues
  are updated rather than duplicated.
- Creating remediation tickets is the full scope: the integration does not
  execute code changes or transition Remediation issues.

## Workflow state

`QA_REVIEW` and `REMEDIATION` are persisted stages in
`artifacts/<key-lowercase>/workflow-state.json`. A changed review/backlog/task
artifact fingerprint invalidates these stages and reuses the already-created
Jira issues. Workflow state version 1 is migrated to version 2 with the new
stages initialized as pending.

## Files changed

- `agent/jira-review-sync.ts` — review artifact discovery/parsing, stable
  finding identities, issue payloads, and deduplicated synchronization.
- `agent/jira-review-sync.test.ts` — offline two-run issue, attachment, and
  linking simulation.
- `agent/jira-pipeline.ts` — Jira API adapter, artifact attachment links, and
  stage integration.
- `agent/workflow-state.ts` — `QA_REVIEW`/`REMEDIATION` stages and state
  migration.
- `agent/workflow-state.test.ts` — persistence, new-stage resume, and migration
  checks.
- `prompts/qa-reviewer.prompt.md` — stable machine-readable finding format.
- `prompts/ai-qa-factory-orchestration.prompt.md` and `README.md` — updated
  workflow documentation.

## Verification

- `npx.cmd tsc --noEmit` — passed.
- `npx.cmd ts-node agent/jira-review-sync.test.ts` — passed. Two simulated runs
  produced one QA Review issue, three unique Remediation issues, four unique
  links, and four reused attachments.
- `npx.cmd ts-node agent/workflow-state.test.ts` — passed, including version 1
  state migration.
- `npx.cmd ts-node agent/jira-test-case-dedup.test.ts` — passed.
- Read-only local parser check against KAN-1 artifacts — six findings, status
  `PASS`, and the three expected review artifacts.
- `git diff --check` — passed.

No live Jira issue writes were made. The Jira adapter's field configuration,
issue-type permissions, attachment behavior, and linking permissions still
need validation in an authorized Jira environment.
