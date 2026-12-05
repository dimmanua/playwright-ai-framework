import { createHash } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { parseTestCases } from './jira-test-case-dedup';
import { validateCapabilities, type CapabilityModel } from './capability-validator';

export type QaApprovalClassification = 'APPROVED' | 'REQUIRES_REWORK';

export interface QaApprovalFinding {
  category: 'coverage' | 'duplicates' | 'ambiguity' | 'missing_assertions' | 'missing_negative_cases' | 'capability_mismatch';
  message: string;
  testCaseIds?: string[];
}

export interface QaApprovalIteration {
  iteration: number;
  classification: QaApprovalClassification;
  contentHash: string;
  findings: QaApprovalFinding[];
  updatedAt: string;
}

export interface QaApprovalResult {
  classification: QaApprovalClassification;
  iterations: QaApprovalIteration[];
  contentHash: string;
  findings: QaApprovalFinding[];
  approvedAt?: string;
}

const AMBIGUOUS_LANGUAGE = /\b(?:appropriate(?:ly)?|as needed|where applicable|if necessary|proper(?:ly)?|correct(?:ly)?|somehow|etc\.?|and so on|works as expected)\b/i;
const NEGATIVE_CASE = /\b(?:negative|no[- ]?op|unchanged|cancel|cancell?ation|invalid|empty|missing|without|does not|do not|no dialog|no open|escape|outside|reject|den(?:y|ied)|prevent)\b/i;
const ASSERTION_LINE = /^\s*(?:[-*]\s*)?(?:expected|assert(?:ion)?|verify|validation)s*:/im;
const TEST_CASE_ID = /\bTC-\d{1,4}\b/gi;

function getBehavioralContent(description: string): string {
  const behavioralContent: string[] = [];
  let includeLine = false;
  for (const line of description.split(/\r?\n/)) {
    const field = line.match(/^\s*(?:[-*]\s*)?([a-z][a-z ]*?)\s*:/i);
    if (field) {
      includeLine = /^(?:preconditions?|steps?|expected(?:\s+results?)?)$/i.test(field[1].trim());
      if (includeLine) behavioralContent.push(line);
    } else if (includeLine) {
      behavioralContent.push(line);
    }
  }
  return behavioralContent.join('\n');
}

function hash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

function normalized(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

export function validateQaApproval(
  markdown: string,
  coverageMatrix: string,
  parentKey: string,
  sourceFile: string,
  capabilities?: CapabilityModel,
): QaApprovalFinding[] {
  const findings: QaApprovalFinding[] = [];
  let cases;
  try {
    cases = parseTestCases(markdown, parentKey, sourceFile);
  } catch (error) {
    return [{ category: 'duplicates', message: error instanceof Error ? error.message : String(error) }];
  }

  const seenTitles = new Map<string, string>();
  const seenCaseBodies = new Map<string, string>();
  for (const testCase of cases) {
    const title = normalized(testCase.title);
    const previous = seenTitles.get(title);
    if (previous) {
      findings.push({
        category: 'duplicates',
        message: `${testCase.id} duplicates the title of ${previous}.`,
        testCaseIds: [previous, testCase.id],
      });
    } else {
      seenTitles.set(title, testCase.id);
    }
    const bodyFingerprint = normalized(testCase.description
      .split(/\r?\n/)
      .filter((line) => /^\s*(?:[-*]\s*)?(?:steps?|expected|assert(?:ion)?)\s*:/i.test(line))
      .join(' '));
    if (bodyFingerprint) {
      const previousBody = seenCaseBodies.get(bodyFingerprint);
      if (previousBody && previousBody !== testCase.id) {
        findings.push({
          category: 'duplicates',
          message: `${testCase.id} repeats the steps and expected outcome of ${previousBody}.`,
          testCaseIds: [previousBody, testCase.id],
        });
      } else {
        seenCaseBodies.set(bodyFingerprint, testCase.id);
      }
    }
    const behavioralContent = getBehavioralContent(testCase.description);
    if (AMBIGUOUS_LANGUAGE.test(behavioralContent)) {
      findings.push({
        category: 'ambiguity',
        message: `${testCase.id} contains vague language; state the concrete user action and observable result.`,
        testCaseIds: [testCase.id],
      });
    }
    if (!ASSERTION_LINE.test(behavioralContent) || !/\b(?:visible|hidden|closed|open|contain|equal|remain|change|unchanged|attribute|text|count|enabled|disabled|selected|focused|URL|error|result|role|dialog|heading)\b/i.test(behavioralContent)) {
      findings.push({
        category: 'missing_assertions',
        message: `${testCase.id} needs an explicit, observable expected result/assertion.`,
        testCaseIds: [testCase.id],
      });
    }
  }

  const knownIds = new Set(cases.map(({ id }) => id));
  const coverageCaseIds = new Set((coverageMatrix.match(TEST_CASE_ID) || []).map((id) => id.toUpperCase()));
  const uncoveredCases = cases.filter(({ id }) => !coverageCaseIds.has(id)).map(({ id }) => id);
  const unmappedMatrixCases = [...coverageCaseIds].filter((id) => !knownIds.has(id));
  const scenarioRows = coverageMatrix.split(/\r?\n/).filter((line) => /\bS\d{1,3}\b/i.test(line));
  const uncoveredScenarios = scenarioRows
    .filter((line) => !(line.match(TEST_CASE_ID) || []).some((id) => knownIds.has(id.toUpperCase())))
    .map((line) => line.match(/\bS\d{1,3}\b/i)?.[0].toUpperCase() || 'unknown scenario');
  if (uncoveredCases.length || unmappedMatrixCases.length || uncoveredScenarios.length || scenarioRows.length === 0) {
    findings.push({
      category: 'coverage',
      message: [
        uncoveredCases.length ? `Cases absent from coverage matrix: ${uncoveredCases.join(', ')}` : '',
        unmappedMatrixCases.length ? `Unknown cases in matrix: ${unmappedMatrixCases.join(', ')}` : '',
        uncoveredScenarios.length ? `Scenarios without a mapped Test Case: ${uncoveredScenarios.join(', ')}` : '',
        scenarioRows.length === 0 ? 'Coverage matrix contains no scenario rows (S##).' : '',
      ].filter(Boolean).join('; '),
      testCaseIds: [...new Set([...uncoveredCases, ...unmappedMatrixCases])],
    });
  }

  if (!cases.some(({ description }) => NEGATIVE_CASE.test(getBehavioralContent(description)))) {
    findings.push({
      category: 'missing_negative_cases',
      message: 'The suite has no explicit negative, rejection, cancellation, or no-op case.',
    });
  }

  for (const mismatch of validateCapabilities(cases, capabilities)) {
    findings.push({
      category: 'capability_mismatch',
      message: `Capability Mismatch (${mismatch.rule}) — ${mismatch.message}`,
      testCaseIds: [mismatch.testCaseId],
    });
  }
  return findings;
}

export function buildQaApprovalResult(
  iterations: QaApprovalIteration[],
): QaApprovalResult {
  const latest = iterations[iterations.length - 1];
  if (!latest) throw new Error('[QA Approval Gate] No validation iteration was recorded.');
  return {
    classification: latest.classification,
    iterations,
    contentHash: latest.contentHash,
    findings: latest.findings,
    approvedAt: latest.classification === 'APPROVED' ? latest.updatedAt : undefined,
  };
}

export function createQaApprovalIteration(
  iteration: number,
  markdown: string,
  findings: QaApprovalFinding[],
): QaApprovalIteration {
  return {
    iteration,
    classification: findings.length === 0 ? 'APPROVED' : 'REQUIRES_REWORK',
    contentHash: hash(markdown),
    findings,
    updatedAt: new Date().toISOString(),
  };
}

export function saveQaApprovalArtifacts(
  reportFile: string,
  result: QaApprovalResult,
): void {
  fs.mkdirSync(path.dirname(reportFile), { recursive: true });
  const rows = result.iterations.flatMap((entry) => [
    `## Iteration ${entry.iteration}: ${entry.classification}`,
    '',
    `- Content SHA-256: \`${entry.contentHash}\``,
    `- Recorded: ${entry.updatedAt}`,
    ...(entry.findings.length ? entry.findings.map((finding) => `- **${finding.category}:** ${finding.message}`) : ['- No findings.']),
    '',
  ]);
  fs.writeFileSync(reportFile, [
    '# QA Approval Gate Report',
    '',
    `**Classification: ${result.classification}**`,
    `**Approved at:** ${result.approvedAt || 'Not approved'}`,
    '',
    ...rows,
  ].join('\n'), 'utf-8');
}
