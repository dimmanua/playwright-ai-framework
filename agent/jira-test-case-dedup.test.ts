import { strict as assert } from 'assert';
import {
  buildTestCaseMetadata,
  ExistingTestCaseIssue,
  parseTestCases,
  synchronizeTestCases,
  TestCaseDefinition,
} from './jira-test-case-dedup';

async function run() {
  const source = [
    '# KAN-1 Test Cases',
    'Introductory text must not become a Test Case.',
    '',
    '## TC-001: Tabs expose the selected tab',
    'Verify the selected tab and panel.',
    '',
    '## TC-002: Fruit select chooses an option',
    'Select a fruit and verify the selected value.',
  ].join('\n');
  const cases = parseTestCases(
    source,
    'KAN-1',
    'artifacts\\kan-1\\test-cases\\test-cases.md',
  );

  assert.equal(cases.length, 2, 'The introductory heading is not a Test Case.');
  assert.equal(cases[0].id, 'TC-001');
  assert.equal(cases[0].sourceReference, 'KAN-1#TC-001');
  assert.equal(cases[0].sourceFile, 'artifacts/kan-1/test-cases/test-cases.md');

  const repeatRunCases = Array.from({ length: 14 }, (_, index) => {
    const id = `TC-${String(index + 1).padStart(3, '0')}`;
    return {
      id,
      title: `Behavior ${index + 1}`,
      description: `Verify behavior ${index + 1}.`,
      sourceReference: `KAN-1#${id}`,
      sourceFile: 'artifacts/kan-1/test-cases/test-cases.md',
    };
  });
  const createdIssues: ExistingTestCaseIssue[] = [];
  const logs: string[] = [];
  let nextKey = 100;
  const createIssue = async (testCase: TestCaseDefinition) => {
    const metadata = buildTestCaseMetadata('KAN-1', testCase);
    const issue: ExistingTestCaseIssue = {
      key: `KAN-${nextKey++}`,
      summary: `${testCase.id}: ${testCase.title}`,
      description: metadata.description,
      labels: metadata.labels,
      parentKeys: ['KAN-1'],
      createdAt: new Date(nextKey).toISOString(),
    };
    return issue;
  };

  const firstRun = await synchronizeTestCases('KAN-1', repeatRunCases, createdIssues, createIssue, (line) => logs.push(line));
  const secondRun = await synchronizeTestCases('KAN-1', repeatRunCases, createdIssues, createIssue, (line) => logs.push(line));
  const thirdRun = await synchronizeTestCases('KAN-1', repeatRunCases, createdIssues, createIssue, (line) => logs.push(line));

  assert.equal(firstRun.filter((result) => result.created).length, 14);
  assert.equal(secondRun.filter((result) => result.created).length, 0);
  assert.equal(thirdRun.filter((result) => result.created).length, 0);
  assert.deepEqual(
    secondRun.map((result) => result.issueKey),
    firstRun.map((result) => result.issueKey),
  );
  assert.equal(createdIssues.length, 14);

  const legacy: ExistingTestCaseIssue = {
    key: 'KAN-5',
    summary: 'TC-001: Practice tabs switch visible content',
    parentKeys: ['KAN-1'],
    createdAt: '2026-11-27T13:20:14.745+0200',
  };
  let legacyCreateCount = 0;
  const legacyResult = await synchronizeTestCases(
    'KAN-1',
    [cases[0]],
    [legacy],
    async () => {
      legacyCreateCount += 1;
      throw new Error('A linked legacy Test Case should be reused.');
    },
    (line) => logs.push(line),
  );
  assert.equal(legacyCreateCount, 0);
  assert.equal(legacyResult[0].issueKey, 'KAN-5');
  assert.equal(legacyResult[0].created, false);

  const wrongSource = {
    ...legacy,
    key: 'KAN-99',
    description: [
      'QA Factory Metadata',
      'Parent Jira: KAN-1',
      'Test Case ID: TC-001',
      'Source reference: KAN-2#TC-001',
    ].join('\n'),
  };
  let sourceMismatchCreated = false;
  const sourceMismatchResult = await synchronizeTestCases(
    'KAN-1',
    [cases[0]],
    [wrongSource],
    async (testCase) => {
      sourceMismatchCreated = true;
      return createIssue(testCase);
    },
    (line) => logs.push(line),
  );
  assert.equal(sourceMismatchCreated, true);
  assert.equal(sourceMismatchResult[0].created, true);
  assert(logs.some((line) => line.includes('[DEDUP] Reusing existing issue: KAN-5')));

  console.log('Jira Test Case dedup tests passed: parser, legacy reuse, metadata matching, and 14-case 3-run idempotency.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
