import * as fs from 'fs';
import * as path from 'path';
import type { TestCaseDefinition } from './jira-test-case-dedup';
import {
  BEHAVIOR_OBSERVATIONS_FILE,
  type BehaviorObservations,
  type ObservedAction,
  type ObservedControl,
} from './behavior-observer';

/**
 * Capability validation: checks every test case's Preconditions, Steps and Expected result
 * against what the discovered application can actually do (control states and observed action
 * responses). Contradictions are reported as Capability Mismatch findings, which keep the
 * QA Approval Gate from approving the suite.
 *
 * The checks only fire when the control or action a sentence refers to resolves unambiguously.
 * Anything that cannot be resolved is left to human/QA review rather than guessed at.
 */

export interface CapabilityFinding {
  rule: 'readonly-disabled' | 'action-target' | 'focus' | 'absent-message' | 'bulk-mutation';
  testCaseId: string;
  message: string;
}

export interface CapabilityModel {
  source: 'behavior-observations' | 'selectors';
  controls: ObservedControl[];
  actions: ObservedAction[];
}

export const CAPABILITY_RULES = [
  'Observed behavior is authoritative unless a requirement explicitly demands otherwise: when the application shows behavior X and no requirement asks for Y, expect X and never invent Y.',
  'Every Expected result must name observable evidence: visible UI state, text content, element state, navigation/URL, focus, accessibility state, DOM change or network result.',
  'Each Precondition, Step and Expected result must be possible on the discovered page: the control must exist, be editable when it is modified, and the action must affect the target the case claims.',
  'Never require entering, clearing, or otherwise modifying a readonly, disabled or hidden control. Validate its state instead (disabled, not editable, current value). A negative case may "attempt" a modification only if it expects no change.',
  'Align with discovered messages, validation and result states: if an action is observed to show a message, do not expect that no message appears.',
  'Every case must be verifiable by a human on the page; reject expectations with no practical verification path.',
  'When an expectation contradicts discovered behavior, it is a Capability Mismatch and must be rewritten before approval.',
];

const TEXT_LIKE = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'textarea']);

export function loadCapabilityModel(artifactDirectory: string): CapabilityModel | undefined {
  const observationsFile = path.join(artifactDirectory, BEHAVIOR_OBSERVATIONS_FILE);
  if (fs.existsSync(observationsFile)) {
    const observations = JSON.parse(fs.readFileSync(observationsFile, 'utf8')) as BehaviorObservations;
    return { source: 'behavior-observations', controls: observations.controls, actions: observations.actions };
  }
  const selectorsFile = path.join(artifactDirectory, 'selectors.json');
  if (!fs.existsSync(selectorsFile)) return undefined;
  const raw = JSON.parse(fs.readFileSync(selectorsFile, 'utf8')) as unknown;
  const elements = (Array.isArray(raw) ? raw : []) as Array<Record<string, unknown>>;
  const controls = elements
    .filter((element) => ['input', 'textarea', 'select'].includes(String(element.tag)) && element.selector && element.type !== 'hidden')
    .map((element, domIndex): ObservedControl => {
      const disabled = element.disabled === true || element.ariaDisabled === true;
      const readonly = element.readonly === true;
      const type = String(element.type || element.tag || 'text').toLowerCase();
      return {
        key: String(element.selector),
        tag: String(element.tag),
        type,
        name: String(element.ariaLabel || element.label || element.placeholder || ''),
        placeholder: String(element.placeholder || ''),
        initialValue: '',
        editable: !disabled && !readonly,
        disabled,
        readonly,
        hidden: false,
        textLike: element.tag === 'textarea' || (element.tag === 'input' && TEXT_LIKE.has(type)),
        domIndex,
      };
    });
  return controls.length ? { source: 'selectors', controls, actions: [] } : undefined;
}

/** Human-readable capability summary for generation and rework prompts. */
export function describeCapabilityModel(model: CapabilityModel | undefined): string {
  if (!model) return '(no discovered capability evidence available)';
  const state = (control: ObservedControl) =>
    control.hidden ? 'HIDDEN' : control.disabled ? 'DISABLED' : control.readonly ? 'READONLY' : 'editable';
  const lines = ['### Controls (DOM order)'];
  for (const control of model.controls) {
    lines.push(`- ${control.key} "${control.name}" (${control.type}) — ${state(control)}${control.initialValue ? `; initial value "${control.initialValue}"` : ''}`);
  }
  const meaningful = model.actions.filter((action) =>
    !action.error && (action.outputChanges.length || action.valueChanges.length || action.dialogs.length || action.newAlerts.length || action.urlChanged));
  if (meaningful.length) {
    lines.push('', '### Observed action responses');
    for (const action of meaningful) {
      // Probe tokens are placeholders for whatever the test types; never expected literals.
      const probes = Object.entries(action.filledValues || {});
      const label = (text: string) => probes.reduce(
        (result, [key, token]) => result.split(token).join(`<text typed into ${key}>`),
        text,
      );
      const effects = [
        action.mode === 'with-inputs' ? 'after typing text into the editable fields' : 'in the initial state',
        ...action.outputChanges.filter((change) => change.after.length <= 120).slice(0, 3)
          .map((change) => `${change.key} shows "${label(change.after)}"`),
        ...action.valueChanges.map((change) => `${change.key} value "${label(change.before)}" → "${label(change.after)}"`),
        ...action.dialogs.map((message) => `dialog "${message}"`),
        ...action.newAlerts.map((message) => `alert "${message}"`),
        action.urlChanged ? `navigates to ${action.finalUrl}` : '',
        `reads ${action.reflectsControls.length ? action.reflectsControls.join(', ') : 'no field'}`,
        `focus after: ${action.focusAfter || 'page body'}`,
      ].filter(Boolean);
      lines.push(`- Click "${action.trigger.name}" (${action.trigger.key}): ${effects.join('; ')}`);
    }
  }
  return lines.join('\n');
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function phraseIn(text: string, phrase: string): boolean {
  const normalizedPhrase = normalize(phrase);
  if (normalizedPhrase.length < 4) return false;
  return ` ${normalize(text)} `.includes(` ${normalizedPhrase} `);
}

function keyWords(key: string): string {
  return key.replace(/^#|^\[data-testid="|"]$/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ');
}

interface ParsedCase {
  setup: string[];
  steps: string[];
  expected: string;
}

function parseCase(testCase: TestCaseDefinition): ParsedCase {
  const parsed: ParsedCase = { setup: [], steps: [], expected: '' };
  let field = '';
  for (const rawLine of testCase.description.split(/\r?\n/)) {
    const line = rawLine.trim();
    const label = line.match(/^(?:[-*]\s*)?(preconditions?|steps?|expected(?:\s+results?)?)\s*:\s*(.*)$/i);
    if (label) {
      field = label[1].toLowerCase().startsWith('pre') ? 'pre' : label[1].toLowerCase().startsWith('step') ? 'steps' : 'expected';
      if (label[2]) pushLine(parsed, field, label[2]);
      continue;
    }
    if (/^[a-z][a-z ]*:/i.test(line)) {
      field = '';
      continue;
    }
    if (line && field) pushLine(parsed, field, line.replace(/^(?:\d+[.)]|[-*])\s*/, ''));
  }
  return parsed;
}

function pushLine(parsed: ParsedCase, field: string, line: string): void {
  if (field === 'pre') parsed.setup.push(line);
  else if (field === 'steps') parsed.steps.push(line);
  else if (field === 'expected') parsed.expected = `${parsed.expected} ${line}`.trim();
}

const MUTATION = /\b(?:enter(?:s|ed)?|typ(?:e|es|ed|ing)|fill(?:s|ed)?|append(?:s|ed)?|clear(?:s|ed)?|edit(?:s|ed)?|modif(?:y|ies|ied)|writ(?:e|es|ten)|paste[sd]?|types into)\b/i;
const ATTEMPT = /\b(?:attempt(?:s|ed|ing)?|try|tries|trying|cannot|can't|should not|must not|unable|not be able)\b/i;
const CLICK = /\b(?:click(?:s|ed)?|press(?:es|ed)?|tap(?:s|ped)?|activate[sd]?|submit(?:s|ted)?)\b/i;
// Expectations that place focus or the cursor inside a field (not on a button or elsewhere).
const FIELD_FOCUS_EXPECTED = new RegExp([
  String.raw`\bcursor\b[^.]{0,40}\b(?:in|inside|within|into)\b`,
  String.raw`\bfocus(?:ed)?\s+(?:is\s+)?(?:placed\s+|set\s+|moved?\s+|returns?\s+)?(?:in|inside|within|into)\b`,
  String.raw`\b(?:field|input|text\s*box|textarea)\b[^.]{0,40}\b(?:receives|gains|has|regains|is)\s+(?:the\s+)?focus(?:ed)?\b`,
].join('|'), 'i');
const NEGATED_FOCUS = /\b(?:not|no longer|loses?|lost)\b[^.]{0,30}\bfocus/i;
const ABSENT_MESSAGE = /\bno\s+(?:(?:error|validation|warning)\s+)?(?:message|error|warning|alert|feedback)s?\b|\bwithout\s+(?:an?\s+)?(?:error|validation|warning)\b|\bno\s+error\b/i;
const EMPTIED = /\b(?:is|becomes|be|remains)\s+(?:empty|blank|cleared)\b|\bempt(?:y|ied)\b/i;
const BULK = /\ball\s+(?:\d+\s+|the\s+)?(?:text\s+)?(?:inputs?|input fields?|fields?|controls?)\b/i;

export function validateCapabilities(
  testCases: TestCaseDefinition[],
  model: CapabilityModel | undefined,
): CapabilityFinding[] {
  if (!model || model.controls.length === 0) return [];
  const findings: CapabilityFinding[] = [];
  const controlName = (key: string) => {
    const control = model.controls.find((entry) => entry.key === key);
    return control ? `"${control.name || keyWords(control.key)}" (${control.key})` : key;
  };
  const stateOf = (control: ObservedControl) => (control.disabled ? 'disabled' : control.readonly ? 'readonly' : 'hidden');
  const textInputs = model.controls.filter((control) => control.textLike && !control.hidden).sort((a, b) => a.domIndex - b.domIndex);
  const triggers = [...new Map(model.actions.map((action) => [action.trigger.key, action.trigger])).values()];

  const resolveControls = (sentence: string): ObservedControl[] => {
    const matched = new Set<ObservedControl>();
    for (const control of model.controls) {
      const names = [control.name, control.placeholder, keyWords(control.key)].filter((name) => name && normalize(name).length >= 4);
      if (names.some((name) => phraseIn(sentence, name))) matched.add(control);
    }
    if (/\bfirst\s+(?:text\s+)?input(?:\s+field)?\b/i.test(sentence) && textInputs[0]) matched.add(textInputs[0]);
    if (/\bdisabled\s+(?:input|field|control|text\s*box)\b/i.test(sentence)) {
      const disabled = model.controls.filter((control) => control.disabled);
      if (disabled.length === 1) matched.add(disabled[0]);
    }
    return [...matched];
  };
  const resolveTriggers = (sentence: string) => (CLICK.test(sentence)
    ? triggers.filter((trigger) => trigger.name && (phraseIn(sentence, trigger.name) || sentence.toLowerCase().includes(`"${trigger.name.toLowerCase()}"`)))
    : []);
  const actionFor = (triggerKey: string, mode: ObservedAction['mode']) =>
    model.actions.find((action) => action.trigger.key === triggerKey && action.mode === mode && !action.error);

  for (const testCase of testCases) {
    const parsed = parseCase(testCase);
    const sentences = [...parsed.setup, ...parsed.steps];
    const report = (rule: CapabilityFinding['rule'], message: string) => {
      if (!findings.some((finding) => finding.testCaseId === testCase.id && finding.rule === rule)) {
        findings.push({ rule, testCaseId: testCase.id, message: `${testCase.id}: ${message}` });
      }
    };

    // Rule 4: modifications of readonly/disabled/hidden controls; collect entered values per control.
    let lastControls: ObservedControl[] = [];
    const entered: Array<{ control: ObservedControl; value: string }> = [];
    const clicked: Array<{ key: string; name: string }> = [];
    for (const sentence of sentences) {
      const controls = resolveControls(sentence).filter((control) => !triggers.some((trigger) => trigger.key === control.key));
      const sentenceTriggers = resolveTriggers(sentence);
      clicked.push(...sentenceTriggers);
      const targets = controls.length ? controls : (MUTATION.test(sentence) && !sentenceTriggers.length ? lastControls : []);
      if (MUTATION.test(sentence) && !sentenceTriggers.length) {
        for (const control of targets) {
          if (!control.editable && !ATTEMPT.test(sentence)) {
            report('readonly-disabled', `requires modifying ${controlName(control.key)}, which is ${stateOf(control)} on the discovered page ("${sentence}"). Validate its state and current value${control.initialValue ? ` ("${control.initialValue}")` : ''} instead of modifying it.`);
          }
          const value = sentence.match(/["“']([^"”']{1,80})["”']/)?.[1];
          if (control.editable && value) entered.push({ control, value });
        }
      }
      if (controls.length) lastControls = controls;
    }

    // Bulk mutation across "all inputs" that include non-editable controls.
    const bulkText = [...sentences, parsed.expected].find((text) => BULK.test(text) && MUTATION.test(text) && !ATTEMPT.test(text));
    if (bulkText) {
      const blocked = textInputs.filter((control) => !control.editable);
      if (blocked.length) {
        report('bulk-mutation', `expects typing into all text inputs ("${bulkText}"), but ${blocked.map((control) => `${controlName(control.key)} is ${stateOf(control)}`).join(', ')}. Type only into editable fields (${textInputs.filter((control) => control.editable).map((control) => control.key).join(', ')}) and assert the state and value of the others.`);
      }
    }

    for (const trigger of clicked) {
      const withInputs = actionFor(trigger.key, 'with-inputs');
      const initialState = actionFor(trigger.key, 'default');

      // Rule 3: the action must affect/read the control the case claims.
      for (const { control, value } of entered) {
        if (withInputs && parsed.expected.includes(value) && !withInputs.reflectsControls.includes(control.key)) {
          const shown = (initialState || withInputs).outputChanges[0];
          const reads = (initialState || withInputs).reflectsControls;
          report('action-target', `expects "${trigger.name}" to show the value entered into ${controlName(control.key)}, but clicking "${trigger.name}" does not read that field. Observed: ${shown ? `${shown.key} shows "${shown.after}"` : 'no visible output change'}${reads.length ? `, reading ${reads.map(controlName).join(', ')}` : ''}.`);
        }
        if (withInputs && EMPTIED.test(parsed.expected) && /\bclear/i.test(trigger.name) &&
          !withInputs.valueChanges.some((change) => change.key === control.key && change.after === '')) {
          const emptied = withInputs.valueChanges.filter((change) => change.after === '').map((change) => controlName(change.key));
          report('action-target', `expects "${trigger.name}" to empty ${controlName(control.key)}, but clicking "${trigger.name}" ${emptied.length ? `empties ${emptied.join(', ')}` : 'empties no field'}.`);
        }
      }

      // Rule 1/2: focus expectations must match the observed focus after the action.
      const focusAction = withInputs || initialState;
      if (focusAction && FIELD_FOCUS_EXPECTED.test(parsed.expected) && !NEGATED_FOCUS.test(parsed.expected)) {
        const focusedControl = model.controls.find((control) => control.key === focusAction.focusAfter);
        if (!focusedControl) {
          report('focus', `expects focus/cursor inside a field after clicking "${trigger.name}", but the observed focus after that action is ${focusAction.focusAfter ? `on ${focusAction.focusAfter === trigger.key ? `the "${trigger.name}" button itself` : focusAction.focusAfter}` : 'not in any field'}. Do not assert focus the application does not produce.`);
        }
      }

      // Rule 5: "no message" expectations must not contradict an observed message.
      if (initialState && ABSENT_MESSAGE.test(parsed.expected)) {
        const messages = [
          ...initialState.outputChanges.filter((change) => change.after && change.after.length <= 120).map((change) => `${change.key} shows "${change.after}"`),
          ...initialState.newAlerts.map((text) => `alert "${text}"`),
          ...initialState.dialogs.map((text) => `dialog "${text}"`),
        ];
        if (messages.length) {
          report('absent-message', `expects no message after clicking "${trigger.name}", but the application is observed to respond with ${messages.slice(0, 2).join(' and ')}. Expect the observed message instead.`);
        }
      }
    }
  }
  return findings;
}
