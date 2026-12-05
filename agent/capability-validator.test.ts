import * as assert from 'assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { parseTestCases } from './jira-test-case-dedup';
import { createQaApprovalIteration, validateQaApproval } from './qa-approval-gate';
import { loadCapabilityModel, validateCapabilities, type CapabilityModel } from './capability-validator';
import type { BehaviorObservations } from './behavior-observer';

// Live behavior observed on https://qaplayground.com/practice/input-fields during KAN-99
// (execution 4d04d2ef-7711-408f-a08c-11e7628759e7), recorded by agent/behavior-observer.ts.
const observations = JSON.parse(fs.readFileSync(
  path.join(__dirname, 'test-fixtures', 'kan-99-behavior-observations.json'),
  'utf8',
)) as BehaviorObservations;
const model: CapabilityModel = { source: 'behavior-observations', controls: observations.controls, actions: observations.actions };

function check(markdown: string) {
  return validateCapabilities(parseTestCases(markdown, 'KAN-99', 'artifacts/kan-99/test-cases/test-cases.md'), model);
}

function rulesFor(findings: ReturnType<typeof check>, id: string): string[] {
  return findings.filter((finding) => finding.testCaseId === id).map((finding) => finding.rule).sort();
}

// Regression: the KAN-99 cases that passed QA approval but contradicted the application.
const approvedKan99 = `
## TC-001: Locate all text input fields
Requirement mapping: Locate all text input fields
Preconditions: Target page is loaded.
Steps:
1. Query the DOM for all elements with type="text".
Expected: Exactly 6 text input fields are found and are visible.

## TC-002: Enter valid text into supported inputs
Requirement mapping: Enter valid text into supported inputs.
Preconditions: Target page is loaded.
Steps:
1. Identify the first text input field.
2. Enter the synthetic text "TestMovie123" into the field.
Expected: The input field displays "TestMovie123" and the cursor is positioned at the end.

## TC-003: Verify entered values are persisted via Read Value
Requirement mapping: Verify entered values are persisted.
Preconditions: Text "TestMovie123" is entered into the first input field.
Steps:
1. Click the "Read Value" button.
Expected: The displayed value matches "TestMovie123" exactly.

## TC-004: Verify disabled inputs cannot be modified
Requirement mapping: Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Locate any input field with the \`disabled\` attribute.
Expected: The input field has the \`disabled\` attribute set to true and cannot receive focus or accept input.

## TC-005: Verify input state is reflected correctly in the UI
Requirement mapping: Verify input state is reflected correctly in the UI.
Preconditions: Target page is loaded.
Steps:
1. Focus the first text input field.
2. Type "A" then "B" sequentially.
Expected: The input field updates in real-time to show "AB".

## TC-006: Clear field functionality
Requirement mapping: Verify Clear Field functionality.
Preconditions: Text "TestMovie123" is entered into the first input field.
Steps:
1. Click the "Clear" button.
Expected: The input field is empty and the cursor is focused within it.

## TC-007: Negative case - Attempt to modify a disabled input
Requirement mapping: Verify disabled inputs cannot be modified.
Preconditions: Target page is loaded.
Steps:
1. Locate the disabled input field.
2. Attempt to type "InvalidInput" into the disabled field.
Expected: No text is entered, and the field remains unchanged (no-op behavior).

## TC-008: Verify field validation behavior on empty submission
Requirement mapping: Verify field validation behavior if present.
Preconditions: Target page is loaded.
Steps:
1. Ensure the first input field is empty.
2. Click the "Submit" button.
Expected: The page remains stable, no error message or modal is displayed, and the input field value remains empty.

## TC-009: Generate Playwright coverage for discovered input controls
Requirement mapping: Generate Playwright coverage for discovered input controls.
Preconditions: Target page is loaded.
Steps:
1. Run Playwright script to interact with all 6 text inputs.
Expected: Playwright successfully locates, types into, and reads from all 6 inputs without errors.
`;

const approvedFindings = check(approvedKan99);
const tc003 = approvedFindings.find((finding) => finding.testCaseId === 'TC-003');
assert.deepStrictEqual(rulesFor(approvedFindings, 'TC-003'), ['action-target']);
assert.match(tc003!.message, /does not read that field/);
assert.match(tc003!.message, /Value: The Matrix/, 'TC-003 finding must carry the observed Read Value result.');
assert.match(tc003!.message, /#readValueInput/, 'TC-003 finding must name the field Read Value actually reads.');

assert.deepStrictEqual(rulesFor(approvedFindings, 'TC-006'), ['action-target', 'focus']);
assert.match(approvedFindings.find((f) => f.testCaseId === 'TC-006' && f.rule === 'action-target')!.message, /empties "Field to clear" \(#clearInput\)/);
assert.match(approvedFindings.find((f) => f.testCaseId === 'TC-006' && f.rule === 'focus')!.message, /"Clear" button itself/);

assert.deepStrictEqual(rulesFor(approvedFindings, 'TC-008'), ['absent-message']);
assert.match(approvedFindings.find((f) => f.testCaseId === 'TC-008')!.message, /Please type a movie name first/);
assert.doesNotMatch(approvedFindings.find((f) => f.testCaseId === 'TC-008')!.message, /progress-widget/, 'Long non-message output changes must not be quoted as messages.');

assert.deepStrictEqual(rulesFor(approvedFindings, 'TC-009'), ['bulk-mutation']);
assert.match(approvedFindings.find((f) => f.testCaseId === 'TC-009')!.message, /#readValueInput.*readonly.*#disabledInput.*disabled.*#readonlyInput.*readonly/);

for (const id of ['TC-001', 'TC-002', 'TC-004', 'TC-005', 'TC-007']) {
  assert.deepStrictEqual(rulesFor(approvedFindings, id), [], `${id} matches the application and must not raise a Capability Mismatch.`);
}

// The same cases rewritten to the authoritative behavior contract
// (artifacts/kan-99/reviews/qa-decision-behavior-contract.md) must pass.
const rewritten = `
## TC-003: Verify entered values are persisted via Submit
Requirement mapping: Verify entered values are persisted.
Preconditions: Target page is loaded.
Steps:
1. Enter "TestMovie123" into the Movie name field.
2. Click the "Submit" button.
Expected: The result text shows "You entered: TestMovie123".

## TC-003B: Read the current field value via Read Value
Requirement mapping: Verify entered values are persisted.
Preconditions: Target page is loaded.
Steps:
1. Click the "Read Value" button.
Expected: The result text shows "Value: The Matrix", matching the current value of the Field with a value to read.

## TC-006: Clear field functionality
Requirement mapping: Verify Clear Field functionality.
Preconditions: Target page is loaded.
Steps:
1. Enter "TestMovie123" into the Field to clear.
2. Click the "Clear" button.
Expected: The Field to clear is empty and the result text shows "Field cleared ✓".

## TC-008: Verify field validation behavior on empty submission
Requirement mapping: Verify field validation behavior if present.
Preconditions: Target page is loaded.
Steps:
1. Ensure the Movie name field is empty.
2. Click the "Submit" button.
Expected: The page remains on the same URL, the Movie name field stays empty, and the inline validation message "Please type a movie name first" is displayed.

## TC-009: Generate Playwright coverage for discovered input controls
Requirement mapping: Generate Playwright coverage for discovered input controls.
Preconditions: Target page is loaded.
Steps:
1. Type a synthetic value into each editable text input: Movie name, Append text and press Tab, Field to clear.
2. Read the values of the readonly and disabled inputs without modifying them.
Expected: The editable fields contain the typed values; the Disabled input is disabled and the Readonly input is not editable, each keeping its initial value.
`.replace('TC-003B', 'TC-010');
assert.deepStrictEqual(check(rewritten), [], `Rewritten cases must match the observed application: ${JSON.stringify(check(rewritten), null, 2)}`);

// Focus on the trigger itself is the observed behavior and must not be flagged
// (Qwen's actual TC-006 rewrite from the capability-aware rework demo).
const focusOnButton = `
## TC-006: Clear field functionality
Requirement mapping: Verify Clear Field functionality.
Preconditions: Target page is loaded.
Steps:
1. Click the "Clear" button (#clearFieldBtn).
Expected: The #clearInput field value is cleared (initial value "Inception" becomes empty), #result-s04 displays "Field cleared ✓", and focus remains on the "Clear" button.
`;
assert.deepStrictEqual(check(focusOnButton), []);
for (const phrase of ['the Field to clear receives focus', 'focus is placed in the Field to clear', 'the cursor is inside the Field to clear']) {
  assert.deepStrictEqual(
    rulesFor(check(focusOnButton.replace('focus remains on the "Clear" button', phrase)), 'TC-006'),
    ['focus'],
    `"${phrase}" claims field focus the application does not produce.`,
  );
}

// Rule 4 examples from the improvement request.
const invalidMutations = `
## TC-101: Enter text into readonly field
Requirement mapping: R1
Preconditions: Target page is loaded.
Steps:
1. Enter "Hello" into the Readonly input.
Expected: The Readonly input shows "Hello".

## TC-102: Clear disabled field
Requirement mapping: R1
Preconditions: Target page is loaded.
Steps:
1. Clear the Disabled input.
Expected: The Disabled input is empty.
`;
const invalidFindings = check(invalidMutations);
assert.deepStrictEqual(rulesFor(invalidFindings, 'TC-101'), ['readonly-disabled']);
assert.deepStrictEqual(rulesFor(invalidFindings, 'TC-102'), ['readonly-disabled']);
assert.match(invalidFindings.find((f) => f.testCaseId === 'TC-101')!.message, /readonly.*"Read-only content"/);

// QA Approval Gate integration: mismatches block approval; no capability evidence keeps old behavior.
const coverage = '| Scenario ID | Requirement | Test Case IDs |\n|---|---|---|\n' +
  ['001', '002', '003', '004', '005', '006', '007', '008', '009'].map((n) => `| S${n} | R | TC-${n} |`).join('\n');
const gateFindings = validateQaApproval(approvedKan99, coverage, 'KAN-99', 'artifacts/kan-99/test-cases/test-cases.md', model);
const mismatchIds = [...new Set(gateFindings.filter((f) => f.category === 'capability_mismatch').flatMap((f) => f.testCaseIds || []))].sort();
assert.deepStrictEqual(mismatchIds, ['TC-003', 'TC-006', 'TC-008', 'TC-009']);
assert.ok(gateFindings.every((f) => f.category !== 'capability_mismatch' || f.message.startsWith('Capability Mismatch')));
assert.strictEqual(createQaApprovalIteration(1, approvedKan99, gateFindings).classification, 'REQUIRES_REWORK');
assert.strictEqual(
  validateQaApproval(approvedKan99, coverage, 'KAN-99', 'artifacts/kan-99/test-cases/test-cases.md')
    .filter((f) => f.category === 'capability_mismatch').length,
  0,
  'Without capability evidence the gate must behave as before.',
);

// Static fallback: selectors.json readonly/disabled flags still enforce Rule 4.
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'capability-model-'));
try {
  fs.writeFileSync(path.join(temporaryDirectory, 'selectors.json'), JSON.stringify([
    { tag: 'input', type: 'text', selector: '#name', ariaLabel: 'Customer name', disabled: false, readonly: false },
    { tag: 'input', type: 'text', selector: '#locked', ariaLabel: 'Locked reference', disabled: false, readonly: true },
  ]));
  const fallback = loadCapabilityModel(temporaryDirectory);
  assert.strictEqual(fallback?.source, 'selectors');
  const fallbackFindings = validateCapabilities(parseTestCases(`
## TC-001: Edit locked reference
Requirement mapping: R1
Preconditions: Page is open.
Steps:
1. Type "ABC" into the Locked reference field.
Expected: The Locked reference field shows "ABC".

## TC-002: Edit customer name
Requirement mapping: R1
Preconditions: Page is open.
Steps:
1. Type "ABC" into the Customer name field.
Expected: The Customer name field shows "ABC".
`, 'TEST-1', 'x'), fallback);
  assert.deepStrictEqual(fallbackFindings.map((f) => `${f.testCaseId}:${f.rule}`), ['TC-001:readonly-disabled']);
} finally {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}

console.log('Capability validator tests passed: KAN-99 TC-003/TC-006/TC-008/TC-009 raise Capability Mismatch, rewritten cases pass, readonly/disabled rules and gate integration hold.');
