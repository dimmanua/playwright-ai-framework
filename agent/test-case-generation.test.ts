import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { generateTestCaseArtifacts, parseArtifactBlocks } from './test-case-generation';
import { validateQaApproval } from './qa-approval-gate';

async function main() {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-test-case-generation-'));
  try {
    const issueKey = 'TEST-501';
    const executionId = 'exec-test-501';
    const artifactDirectory = path.join(temporaryDirectory, 'artifacts', issueKey.toLowerCase());
    fs.mkdirSync(artifactDirectory, { recursive: true });
    fs.writeFileSync(path.join(artifactDirectory, 'jira-requirements.md'), '# TEST-501\nRequirement R1: users can choose a radio option and see the selected result.\nRequirement R2: submitting without a choice must not change the result.\n');
    fs.writeFileSync(path.join(artifactDirectory, 'site-map.json'), '{"pages":["radio options"]}');
    fs.writeFileSync(path.join(artifactDirectory, 'selectors.json'), '{"selectors":["radio option","submit button","result"]}');

    const generated = [
      '===FILE: test-cases/test-cases.md===',
      '# Test Cases',
      '',
      '## TC-001: Select a radio option and submit',
      'Requirement mapping: R1',
      'Preconditions: The radio option page is open.',
      'Steps:',
      '1. Select an available radio option.',
      '2. Submit the form.',
      'Expected: The result displays the selected option text.',
      '',
      '## TC-002: Submit without a selected option',
      'Requirement mapping: R2',
      'Preconditions: No radio option is selected.',
      'Steps:',
      '1. Submit the form without selecting an option.',
      'Expected: The form does not submit and the result remains unchanged.',
      '===END_FILE===',
      '===FILE: test-cases/coverage-matrix.md===',
      '# Coverage Matrix',
      '| Scenario | Requirement | Test Cases |',
      '|---|---|---|',
      '| S001 | R1 | TC-001 |',
      '| S002 | R2 | TC-002 |',
      '===END_FILE===',
    ].join('\n');
    const parsedBlocks = parseArtifactBlocks(generated);
    assert.strictEqual(parsedBlocks.size, 2);

    const fetcher: typeof fetch = async () => new Response(JSON.stringify({ message: { content: generated } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    const result = await generateTestCaseArtifacts({ issueKey, executionId, artifactDirectory, fetcher });
    assert.strictEqual(result.testCaseCount, 2);
    assert.strictEqual(result.scenarioCount, 2);
    assert.ok(fs.existsSync(result.testCasesFile));
    assert.ok(fs.existsSync(result.coverageMatrixFile));
    assert.ok(fs.existsSync(result.validationReportFile));
    const successForensic = JSON.parse(fs.readFileSync(result.forensicPath, 'utf8'));
    assert.strictEqual(successForensic.outcome, 'ACCEPTED');
    assert.strictEqual(successForensic.rawModelOutput, generated);
    assert.deepStrictEqual(validateQaApproval(
      fs.readFileSync(result.testCasesFile, 'utf8'),
      fs.readFileSync(result.coverageMatrixFile, 'utf8'),
      issueKey,
      `artifacts/${issueKey.toLowerCase()}/test-cases/test-cases.md`,
    ), []);

    const rejectedOutput = 'I cannot provide the requested complete-file blocks.';
    const rejectedFetcher: typeof fetch = async () => new Response(JSON.stringify({ message: { content: rejectedOutput } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    let rejectedError = '';
    try {
      await generateTestCaseArtifacts({ issueKey, executionId: 'exec-test-502', artifactDirectory, fetcher: rejectedFetcher });
    } catch (error) {
      rejectedError = error instanceof Error ? error.message : String(error);
    }
    assert.match(rejectedError, /Qwen did not return both required complete-file blocks/);
    const forensicPath = rejectedError.match(/\[Forensic evidence: (.+)\]$/)?.[1];
    assert.ok(forensicPath && fs.existsSync(forensicPath), 'rejected response forensic evidence is persisted');
    const rejectedForensic = JSON.parse(fs.readFileSync(forensicPath!, 'utf8'));
    assert.strictEqual(rejectedForensic.outcome, 'REJECTED');
    assert.strictEqual(rejectedForensic.rawModelOutput, rejectedOutput);
    assert.deepStrictEqual(rejectedForensic.parserDiagnostics.missingBlockNames, [
      'test-cases/test-cases.md',
      'test-cases/coverage-matrix.md',
    ]);
    assert.strictEqual(rejectedForensic.rejectionReason, '[Test Case Generation] Qwen did not return both required complete-file blocks.');
    console.log('Autonomous Test Case generation tests passed: artifact persistence, coverage mapping, and QA gate compatibility.');
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
