export interface TestCaseDefinition {
  id: string;
  title: string;
  description: string;
  sourceReference: string;
  sourceFile: string;
  module?: string;
  requirementMapping?: string[];
}

export interface ExistingTestCaseIssue {
  key: string;
  summary: string;
  description?: string;
  labels?: string[];
  parentKeys: string[];
  createdAt?: string;
}

export interface TestCaseSyncResult {
  id: string;
  issueKey: string;
  created: boolean;
}

export function parentMetadataLabel(parentKey: string): string {
  return `qa-factory-parent-${parentKey.toLowerCase()}`;
}

export function caseMetadataLabel(caseId: string): string {
  return `qa-factory-case-${caseId.toLowerCase()}`;
}

export function parseTestCases(
  markdown: string,
  parentKey: string,
  sourceFile: string,
): TestCaseDefinition[] {
  const blocks = markdown.split(/(?=^#{2,3}\s+TC-\d+:\s+)/m);
  const cases: TestCaseDefinition[] = [];
  const seenIds = new Set<string>();

  for (const block of blocks) {
    const lines = block.trim().split(/\r?\n/);
    const heading = lines[0]?.match(/^#{2,3}\s+(TC-\d+):\s+(.+)$/i);
    if (!heading) continue;

    const id = heading[1].toUpperCase();
    if (seenIds.has(id)) {
      throw new Error(`Duplicate Test Case identifier in source file: ${id}`);
    }
    seenIds.add(id);

    const title = heading[2].trim();
    if (!title) throw new Error(`Test Case ${id} is missing a title.`);

    cases.push({
      id,
      title,
      description: lines.slice(1).join('\n').trim(),
      sourceReference: `${parentKey.toUpperCase()}#${id}`,
      sourceFile: sourceFile.replace(/\\/g, '/'),
      module: parentKey.toLowerCase(),
      requirementMapping: extractRequirementMapping(
        lines.slice(1).join('\n'),
        `${parentKey.toUpperCase()}#${id}`,
      ),
    });
  }

  if (cases.length === 0) {
    throw new Error('No Test Case headings found; expected headings like "## TC-001: Title".');
  }
  return cases;
}

function extractRequirementMapping(description: string, sourceReference: string): string[] {
  const mappings = new Set<string>();
  for (const line of description.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:[-*]\s*)?(?:requirement(?: mapping)?|requirements|maps to|source)\s*:\s*(.+)$/i);
    if (!match) continue;
    const values = match[1]
      .split(/[;,]/)
      .map((value) => value.trim().replace(/[.)]+$/, ''))
      .filter(Boolean);
    const isSourceLine = /^\s*(?:[-*]\s*)?source\s*:/i.test(line);
    for (const value of (isSourceLine ? values.slice(0, 1) : values)) mappings.add(value);
  }
  if (mappings.size === 0) mappings.add(sourceReference);
  return [...mappings];
}

export function buildTestCaseMetadata(
  parentKey: string,
  testCase: TestCaseDefinition,
  lifecycle: {
    automationStatus?: string;
    generatedTestFile?: string;
    generatedTestTitle?: string;
    playwrightResult?: string;
    qaApprovalStatus?: string;
    qaApprovalIteration?: number;
    executionId?: string;
  } = {},
): { description: string; labels: string[] } {
  const metadata = [
    'QA Factory Metadata',
    `Parent Jira: ${parentKey.toUpperCase()}`,
    `Test Case ID: ${testCase.id}`,
    `Module: ${testCase.module || parentKey.toLowerCase()}`,
    `Requirement mapping: ${(testCase.requirementMapping || [testCase.sourceReference]).join(', ')}`,
    `Source reference: ${testCase.sourceReference}`,
    `Source file: ${testCase.sourceFile}`,
    `Automation status: ${lifecycle.automationStatus || 'DRAFT'}`,
    `QA approval: ${lifecycle.qaApprovalStatus || 'PENDING'}`,
    `QA approval iteration: ${lifecycle.qaApprovalIteration ?? 'Not approved'}`,
    `Generated test file: ${lifecycle.generatedTestFile || 'Not generated'}`,
    `Generated test title: ${lifecycle.generatedTestTitle || 'Not generated'}`,
    `Playwright result: ${lifecycle.playwrightResult || 'Not run'}`,
  ].join('\n');

  return {
    description: `${testCase.description}\n\n${metadata}`.trim(),
    labels: [
      'qa-factory',
      parentMetadataLabel(parentKey),
      caseMetadataLabel(testCase.id),
      ...(lifecycle.executionId ? [`qa-factory-execution-${lifecycle.executionId.toLowerCase()}`] : []),
      `qa-approval-${(lifecycle.qaApprovalStatus || 'pending').toLowerCase()}`,
    ],
  };
}

function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

function summaryIdentifier(summary: string): string | undefined {
  return summary.match(/^\s*(TC-\d+)\s*:/i)?.[1].toUpperCase();
}

function summaryTitle(summary: string): string {
  return summary.replace(/^\s*TC-\d+\s*:\s*/i, '').trim();
}

function metadataValue(description: string, key: string): string | undefined {
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return description.match(new RegExp(`^${escapedKey}:\\s*(.+)$`, 'im'))?.[1].trim();
}

function labelIdentifier(labels: string[] = []): string | undefined {
  return labels.find((label) => /^qa-factory-case-tc-\d+$/i.test(label))
    ?.replace(/^qa-factory-case-/i, '')
    .toUpperCase();
}

function labelParentKeys(labels: string[] = []): string[] {
  return labels
    .map((label) => label.match(/^qa-factory-parent-([a-z][a-z0-9_]*-\d+)$/i)?.[1])
    .filter((key): key is string => Boolean(key))
    .map((key) => key.toUpperCase());
}

function isEquivalent(
  existing: ExistingTestCaseIssue,
  parentKey: string,
  testCase: TestCaseDefinition,
): { equivalent: boolean; titleMatches: boolean } {
  const metadataParent = metadataValue(existing.description || '', 'Parent Jira')?.toUpperCase();
  const metadataId = metadataValue(existing.description || '', 'Test Case ID')?.toUpperCase();
  const metadataSource = metadataValue(existing.description || '', 'Source reference')?.toUpperCase();
  const labels = existing.labels || [];
  const linkedParents = new Set(
    [...existing.parentKeys, ...labelParentKeys(labels)].map((key) => key.toUpperCase()),
  );
  const candidateIds = [
    metadataId,
    summaryIdentifier(existing.summary),
    labelIdentifier(labels),
  ].filter((id): id is string => Boolean(id));
  const distinctIds = new Set(candidateIds);
  const titleMatches = normalizeText(summaryTitle(existing.summary)) === normalizeText(testCase.title);

  if (!linkedParents.has(parentKey.toUpperCase())) return { equivalent: false, titleMatches };
  if (metadataParent && metadataParent !== parentKey.toUpperCase()) return { equivalent: false, titleMatches };
  if (metadataSource && metadataSource !== testCase.sourceReference.toUpperCase()) {
    return { equivalent: false, titleMatches };
  }
  if (distinctIds.size > 1 || (candidateIds.length > 0 && !distinctIds.has(testCase.id))) {
    return { equivalent: false, titleMatches };
  }

  return {
    equivalent: candidateIds.length > 0 ? distinctIds.has(testCase.id) : titleMatches,
    titleMatches,
  };
}

function compareExistingIssues(
  left: ExistingTestCaseIssue,
  right: ExistingTestCaseIssue,
  parentKey: string,
  testCase: TestCaseDefinition,
): number {
  const leftTitleMatches = isEquivalent(left, parentKey, testCase).titleMatches;
  const rightTitleMatches = isEquivalent(right, parentKey, testCase).titleMatches;
  if (leftTitleMatches !== rightTitleMatches) return leftTitleMatches ? -1 : 1;
  const createdOrder = (left.createdAt || '').localeCompare(right.createdAt || '');
  return createdOrder || left.key.localeCompare(right.key);
}

export async function synchronizeTestCases(
  parentKey: string,
  testCases: TestCaseDefinition[],
  existingIssues: ExistingTestCaseIssue[],
  createIssue: (testCase: TestCaseDefinition) => Promise<ExistingTestCaseIssue>,
  log: (message: string) => void = console.log,
  onMapped?: (result: TestCaseSyncResult) => void,
): Promise<TestCaseSyncResult[]> {
  const results: TestCaseSyncResult[] = [];

  for (const testCase of testCases) {
    const matches = existingIssues
      .filter((existing) => isEquivalent(existing, parentKey, testCase).equivalent)
      .sort((left, right) => compareExistingIssues(left, right, parentKey, testCase));

    if (matches.length > 0) {
      const selected = matches[0];
      log(`[DEDUP] Existing test case found: ${testCase.id} (${selected.key})`);
      if (!isEquivalent(selected, parentKey, testCase).titleMatches) {
        log(`[DEDUP] Title differs for ${testCase.id}; reusing by parent, identifier, and source reference.`);
      }
      if (matches.length > 1) {
        log(`[DEDUP] Found ${matches.length} equivalent issues; preserving them and reusing ${selected.key}.`);
      }
      log(`[DEDUP] Reusing existing issue: ${selected.key}`);
      const result = { id: testCase.id, issueKey: selected.key, created: false };
      results.push(result);
      onMapped?.(result);
      continue;
    }

    log(`[DEDUP] Creating new issue: ${testCase.id} - ${testCase.title}`);
    const created = await createIssue(testCase);
    existingIssues.push(created);
    log(`[DEDUP] Created new issue: ${created.key}`);
    const result = { id: testCase.id, issueKey: created.key, created: true };
    results.push(result);
    onMapped?.(result);
  }

  return results;
}
