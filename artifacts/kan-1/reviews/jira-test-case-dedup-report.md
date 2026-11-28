# Jira Test Case Deduplication Report

## Root Cause

The Jira execution pipeline created a new Test Case issue for every parsed test-case block without first checking whether an equivalent issue already existed. Existing cases were linked to the parent with a `Relates` issue link, but those links were not used as a pre-creation deduplication check. New cases also had no stable parent, case-ID, or source-reference metadata.

The former Markdown parser split on any heading beginning with `TC-` and accepted any block starting with `#`. This could treat the document's introductory H1 as a Test Case, accounting for an additional overview issue alongside the repeated 14-case groups.

Previously created Jira duplicates are preserved. This change does not delete or alter existing issues.

## Implementation

- Added `agent/jira-test-case-dedup.ts` to parse only `TC-###: Title` headings, attach stable parent/case/source metadata, compare existing issues, log reuse/create decisions, and synchronize cases.
- Updated `agent/jira-pipeline.ts` to search relevant parent-linked issues and Test Case issues labeled with parent metadata before creating cases. Existing candidates are read from Jira, deduplicated by issue key, and reused by parent plus case identifier/source; matching titles are preferred. Legacy linked issues without metadata can still be reused by parent, identifier, and title-independent legacy matching.
- Newly created issues receive `qa-factory`, parent-key, and case-ID labels, plus description metadata, and are linked to the parent. An issue-link failure is surfaced rather than silently treated as a successful creation.
- Execution comments now report created and reused Jira keys. The existing `--skip-test-case-creation` mode verifies that each source case has a matching existing issue and does not create missing cases.
- Added `agent/jira-test-case-dedup.test.ts` for parser behavior, legacy issue reuse, conflicting source metadata, and repeat-run idempotency.

## Files

- `agent/jira-pipeline.ts` — Jira discovery, reuse/create integration, metadata, and execution summary.
- `agent/jira-test-case-dedup.ts` — deduplication and parsing helper.
- `agent/jira-test-case-dedup.test.ts` — focused offline tests.
- `artifacts/kan-1/reviews/jira-test-case-dedup-report.md` — this report.

## Verification

- `npx.cmd tsc --noEmit` — passed.
- `npx.cmd ts-node agent/jira-test-case-dedup.test.ts` — passed.
- The repeat-run test simulates the 14-case scenario: run 1 creates 14 issues; runs 2 and 3 create zero and reuse the same keys.
- Parser test confirms the document intro is not parsed as a Test Case. Legacy title variation is reused; conflicting explicit source metadata does not match.
- `git diff --check` — passed. Git emitted only existing LF/CRLF normalization warnings for other dirty artifact files.

## Safety and Remaining Verification

No live Jira write or full `jira:execute` run was performed for verification. The tests use an in-memory adapter, so this report does not claim that Jira accepted the new labels or that metadata JQL returns results in the live project.

The known legacy lookup through the parent's `issuelinks` is the primary discovery path. Prior inspection found Jira JQL searches returning no results for known linked Test Case issues; the new metadata-label JQL search therefore remains unverified against a live labeled issue. Before relying on it for unlinked metadata-tagged cases, validate that query with a safe read-only Jira request.

Sequential repeat runs are covered. Concurrent executions for the same parent are not serialized, so two simultaneous first runs could both pass the search and create the same case. Existing duplicate issues remain untouched and are logged; a single matching issue is selected for reuse.
