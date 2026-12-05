import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { parseTestCases } from './jira-test-case-dedup';
import { CAPABILITY_RULES, describeCapabilityModel, loadCapabilityModel } from './capability-validator';

const MODEL = process.env.QA_FACTORY_QA_MODEL || 'qwen3.6:35b-a3b-coding-mtp-q4_K_M';
const OLLAMA_URL = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');

export interface TestCaseGenerationOptions {
  issueKey: string;
  executionId: string;
  artifactDirectory: string;
  fetcher?: typeof fetch;
}

export interface GeneratedTestCaseArtifacts {
  testCasesFile: string;
  coverageMatrixFile: string;
  validationReportFile: string;
  testCaseCount: number;
  caseIds: string[];
  scenarioCount: number;
  forensicPath: string;
}

interface TestCaseGenerationForensic {
  version: 1;
  issueKey: string;
  executionId: string;
  startedAt: string;
  completedAt?: string;
  model: string;
  endpoint: string;
  outcome: 'IN_PROGRESS' | 'ACCEPTED' | 'REJECTED';
  httpStatus?: number;
  rawHttpBody?: string;
  rawModelOutput?: string;
  parserDiagnostics: Record<string, unknown>;
  validationFindings: string[];
  rejectionReason?: string;
}

function readContext(filePath: string, maxChars: number): string {
  if (!fs.existsSync(filePath)) return '(not available)';
  const content = fs.readFileSync(filePath, 'utf8');
  return content.length <= maxChars
    ? content
    : `${content.slice(0, Math.floor(maxChars * 0.8))}\n[context truncated]\n${content.slice(-Math.floor(maxChars * 0.2))}`;
}

export function parseArtifactBlocks(reply: string): Map<string, string> {
  const files = new Map<string, string>();
  const pattern = /===FILE:\s*([^\r\n=]+)===\r?\n([\s\S]*?)===END_FILE===/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(reply))) {
    const fileName = match[1].trim().replace(/\\/g, '/');
    let content = match[2].replace(/^```(?:markdown|md)?\r?\n/i, '').replace(/\r?\n```\s*$/, '').trim();
    if (!['test-cases/test-cases.md', 'test-cases/coverage-matrix.md'].includes(fileName)) continue;
    if (files.has(fileName)) throw new Error(`[Test Case Generation] Duplicate output block: ${fileName}`);
    files.set(fileName, `${content}\n`);
  }
  return files;
}

export async function generateTestCaseArtifacts(
  options: TestCaseGenerationOptions,
): Promise<GeneratedTestCaseArtifacts> {
  const artifactDirectory = path.resolve(options.artifactDirectory);
  const artifactRoot = path.dirname(artifactDirectory);
  const forensicDirectory = path.join(artifactRoot, 'workflows', options.executionId, 'forensics', 'test-case-generation');
  const forensicPath = path.join(forensicDirectory, `generation-${Date.now()}-${randomUUID()}.json`);
  const forensic: TestCaseGenerationForensic = {
    version: 1,
    issueKey: options.issueKey,
    executionId: options.executionId,
    startedAt: new Date().toISOString(),
    model: MODEL,
    endpoint: `${OLLAMA_URL}/api/chat`,
    outcome: 'IN_PROGRESS',
    parserDiagnostics: {},
    validationFindings: [],
  };
  const persistForensic = () => {
    fs.mkdirSync(forensicDirectory, { recursive: true });
    fs.writeFileSync(forensicPath, `${JSON.stringify(forensic, null, 2)}\n`, 'utf8');
  };

  try {
    const generated = await generateTestCaseArtifactsInternal(options, forensic, persistForensic);
    forensic.outcome = 'ACCEPTED';
    forensic.completedAt = new Date().toISOString();
    persistForensic();
    return { ...generated, forensicPath };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    forensic.outcome = 'REJECTED';
    forensic.completedAt = new Date().toISOString();
    forensic.rejectionReason = reason;
    persistForensic();
    throw new Error(`${reason} [Forensic evidence: ${forensicPath}]`);
  }
}

async function generateTestCaseArtifactsInternal(
  options: TestCaseGenerationOptions,
  forensic: TestCaseGenerationForensic,
  persistForensic: () => void,
): Promise<GeneratedTestCaseArtifacts> {
  const artifactDirectory = path.resolve(options.artifactDirectory);
  const testCasesDirectory = path.join(artifactDirectory, 'test-cases');
  const reviewsDirectory = path.join(artifactDirectory, 'reviews');
  const testCasesFile = path.join(testCasesDirectory, 'test-cases.md');
  const coverageMatrixFile = path.join(testCasesDirectory, 'coverage-matrix.md');
  const validationReportFile = path.join(reviewsDirectory, 'test-case-validation.md');
  const requirements = readContext(path.join(artifactDirectory, 'jira-requirements.md'), 10000);
  const siteMap = readContext(path.join(artifactDirectory, 'site-map.json'), 9000);
  const selectors = readContext(path.join(artifactDirectory, 'selectors.json'), 11000);
  const capabilities = describeCapabilityModel(loadCapabilityModel(artifactDirectory)).slice(0, 8000);

  if (requirements === '(not available)') {
    throw new Error('[Test Case Generation] Jira requirements are missing; cannot generate grounded Test Cases.');
  }

  const prompt = [
    `Create a complete, evidence-based QA Test Case suite for Jira Story ${options.issueKey}.`,
    `This generation belongs to execution ${options.executionId}.`,
    'Use only behavior stated in the Story requirements and supported by the supplied discovery artifacts. Do not invent product behavior.',
    'Generate practical UI cases across positive, negative, boundary, and accessibility behavior when supported by evidence. Every case must have concise, executable Steps and an observable Expected assertion. Include at least one evidence-supported negative/no-op case.',
    'CAPABILITY RULES (mandatory; the QA Approval Gate rejects violations as Capability Mismatch):',
    ...CAPABILITY_RULES.map((rule, index) => `${index + 1}. ${rule}`),
    'Derive every Precondition, Step and Expected result from both the requirement intent and the "Observed application capabilities" section. Name the specific control (by its label) that each step acts on and the specific element where the expected result is visible.',
    'Use stable sequential IDs starting at TC-001. Keep requirement mappings explicit in each case using a line `Requirement mapping: <requirement or Story section>`.',
    'OUTPUT CONTRACT: This response is consumed by a strict file-block parser. The literal boundary markers below are mandatory syntax, not examples of optional formatting.',
    'Return exactly two blocks in this order. Begin the response with the first ===FILE marker and end it with the second ===END_FILE=== marker.',
    'Never wrap the response or either block in Markdown fences. Never put a filename on a standalone line instead of the ===FILE: ...=== marker. Do not add labels, commentary, or text outside the two blocks.',
    'Copy the boundary lines exactly, including capitalization, colons, equals signs, paths, and END_FILE spelling. Replace only the example body content.',
    'Required block syntax example:',
    '===FILE: test-cases/test-cases.md===',
    '## TC-001: Example case title',
    'Requirement mapping: Example requirement',
    'Preconditions: Example precondition',
    'Steps:',
    '1. Example action.',
    'Expected: Example observable result.',
    '===END_FILE===',
    '===FILE: test-cases/coverage-matrix.md===',
    '| Scenario ID | Requirement | Test Case IDs |',
    '|---|---|---|',
    '| S001 | Example requirement | TC-001 |',
    '===END_FILE===',
    'Create exactly these two Markdown files using the required complete-file blocks:',
    '1) `test-cases/test-cases.md`, headings `## TC-001: Title` and fields `Requirement mapping:`, `Preconditions:`, `Steps:`, `Expected:`.',
    '2) `test-cases/coverage-matrix.md`, a Markdown table with scenario IDs S001, S002...; each row must map one or more requirement references to one or more existing TC IDs. Map every generated Test Case and every supported requirement scenario.',
    'Do not include code, prose outside the file blocks, or any other files.',
    '',
    '## Jira requirements', requirements,
    '',
    '## Discovered site map', siteMap,
    '',
    '## Discovered selectors', selectors,
    '',
    '## Observed application capabilities (authoritative)', capabilities,
  ].join('\n');

  const fetcher = options.fetcher || fetch;
  const response = await fetcher(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      messages: [
        {
          role: 'system',
          content: 'You are an autonomous Senior QA Architect. Produce rigorous, traceable test documentation only. The literal ===FILE: path=== and ===END_FILE=== delimiters are mandatory machine protocol. Never use outer Markdown fences or standalone filename labels. Follow the requested file format exactly. Do not ask questions.',
        },
        { role: 'user', content: prompt },
      ],
      options: { temperature: 0.1, num_ctx: 32768, num_predict: 12000 },
    }),
  });
  forensic.httpStatus = response.status;
  const rawHttpBody = await response.text();
  forensic.rawHttpBody = rawHttpBody;
  if (!response.ok) {
    forensic.parserDiagnostics = { skipped: true, reason: 'HTTP response was not successful.' };
    throw new Error(`[Test Case Generation] Qwen/Ollama returned HTTP ${response.status}: ${rawHttpBody.slice(0, 1200)}`);
  }
  let payload: { message?: { content?: string }; error?: string };
  try {
    payload = JSON.parse(rawHttpBody) as { message?: { content?: string }; error?: string };
  } catch (error) {
    forensic.parserDiagnostics = { jsonResponseValid: false };
    throw new Error(`[Test Case Generation] Ollama response was not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  forensic.rawModelOutput = payload.message?.content || '';
  const observedBlockNames = [...forensic.rawModelOutput.matchAll(/===FILE:\s*([^\r\n=]+)===/g)]
    .map((match) => match[1].trim().replace(/\\/g, '/'));
  forensic.parserDiagnostics = {
    jsonResponseValid: true,
    observedBlockNames,
    expectedBlockNames: ['test-cases/test-cases.md', 'test-cases/coverage-matrix.md'],
    fileBlockMarkerCount: observedBlockNames.length,
  };
  persistForensic();
  if (payload.error) throw new Error(`[Test Case Generation] Qwen/Ollama error: ${payload.error}`);
  const files = parseArtifactBlocks(payload.message?.content || '');
  const testCases = files.get('test-cases/test-cases.md');
  const coverage = files.get('test-cases/coverage-matrix.md');
  if (!testCases || !coverage) {
    forensic.parserDiagnostics = {
      ...forensic.parserDiagnostics,
      acceptedBlockNames: [...files.keys()],
      missingBlockNames: [
        !testCases ? 'test-cases/test-cases.md' : '',
        !coverage ? 'test-cases/coverage-matrix.md' : '',
      ].filter(Boolean),
      parserAcceptedRequiredBlocks: false,
    };
    forensic.validationFindings.push('Required complete-file block(s) were missing after parsing.');
    persistForensic();
    throw new Error('[Test Case Generation] Qwen did not return both required complete-file blocks.');
  }

  forensic.parserDiagnostics = { ...forensic.parserDiagnostics, acceptedBlockNames: [...files.keys()], parserAcceptedRequiredBlocks: true };
  let parsed;
  try {
    parsed = parseTestCases(testCases, options.issueKey, `artifacts/${options.issueKey.toLowerCase()}/test-cases/test-cases.md`);
  } catch (error) {
    forensic.validationFindings.push(error instanceof Error ? error.message : String(error));
    persistForensic();
    throw error;
  }
  const caseIds = new Set(parsed.map(({ id }) => id));
  const coverageIds = new Set((coverage.match(/\bTC-\d{1,4}\b/gi) || []).map((id) => id.toUpperCase()));
  const absent = [...caseIds].filter((id) => !coverageIds.has(id));
  const unmapped = [...coverageIds].filter((id) => !caseIds.has(id));
  const scenarioRows = coverage.split(/\r?\n/).filter((line) => /^\s*\|?\s*S\d{1,3}\b/i.test(line));
  if (absent.length || unmapped.length || scenarioRows.length === 0) {
    if (absent.length) forensic.validationFindings.push(`Cases missing from matrix: ${absent.join(', ')}`);
    if (unmapped.length) forensic.validationFindings.push(`Unknown case IDs in matrix: ${unmapped.join(', ')}`);
    if (scenarioRows.length === 0) forensic.validationFindings.push('No S### scenario rows were produced.');
    persistForensic();
    throw new Error([
      '[Test Case Generation] Generated coverage matrix failed structural validation.',
      absent.length ? `Cases missing from matrix: ${absent.join(', ')}` : '',
      unmapped.length ? `Unknown case IDs in matrix: ${unmapped.join(', ')}` : '',
      scenarioRows.length === 0 ? 'No S### scenario rows were produced.' : '',
    ].filter(Boolean).join(' '));
  }

  fs.mkdirSync(testCasesDirectory, { recursive: true });
  fs.mkdirSync(reviewsDirectory, { recursive: true });
  fs.writeFileSync(testCasesFile, testCases, 'utf8');
  fs.writeFileSync(coverageMatrixFile, coverage, 'utf8');
  fs.writeFileSync(validationReportFile, [
    `# Autonomous Test Case Generation Validation — ${options.issueKey}`,
    '',
    `- Execution ID: ${options.executionId}`,
    `- Generated at: ${new Date().toISOString()}`,
    `- Test Cases: ${parsed.length}`,
    `- Scenarios: ${scenarioRows.length}`,
    '- Parser validation: PASS',
    '- Coverage ID mapping validation: PASS',
    '- Source of requirements: Jira Story and local discovery artifacts',
  ].join('\n') + '\n', 'utf8');

  forensic.parserDiagnostics = {
    ...forensic.parserDiagnostics,
    parsedTestCaseCount: parsed.length,
    scenarioRowCount: scenarioRows.length,
    parserAcceptedRequiredBlocks: true,
  };
  persistForensic();

  return {
    testCasesFile,
    coverageMatrixFile,
    validationReportFile,
    testCaseCount: parsed.length,
    caseIds: parsed.map(({ id }) => id),
    scenarioCount: scenarioRows.length,
    forensicPath: '',
  };
}
