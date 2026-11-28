export interface TestCaseDefinition {
  id: string;
  title: string;
  description: string;
  sourceReference: string;
  sourceFile: string;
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
    });
  }

  if (cases.length === 0) {
    throw new Error('No Test Case headings found; expected headings like "## TC-001: Title".');
  }
  return cases;
}

export function buildTestCaseMetadata(
  parentKey: string,
  testCase: TestCaseDefinition,
): { description: string; labels: string[] } {
  const metadata = [
    'QA Factory Metadata',
    `Parent Jira: ${parentKey.toUpperCase()}`,
    `Test Case ID: ${testCase.id}`,
    `Source reference: ${testCase.sourceReference}`,
    `Source file: ${testCase.sourceFile}`,
  ].join('\n');

  return {
    description: `${testCase.description}\n\n${metadata}`.trim(),
    labels: ['qa-factory', parentMetadataLabel(parentKey), caseMetadataLabel(testCase.id)],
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
      results.push({ id: testCase.id, issueKey: selected.key, created: false });
      continue;
    }

    log(`[DEDUP] Creating new issue: ${testCase.id} - ${testCase.title}`);
    const created = await createIssue(testCase);
    existingIssues.push(created);
    log(`[DEDUP] Created new issue: ${created.key}`);
    results.push({ id: testCase.id, issueKey: created.key, created: true });
  }

  return results;
}
