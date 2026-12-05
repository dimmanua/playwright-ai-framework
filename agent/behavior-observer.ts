import { chromium, type Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Behavior observation: records what the discovered page actually does, so QA test-case
 * generation and the QA Approval Gate can reject expectations the application cannot produce.
 *
 * For every safe action trigger inside the page's main content, the page is reloaded and the
 * trigger is clicked twice: once in the initial state ("default"), and once after every editable
 * text field has been filled with a unique probe token ("with-inputs"). For each click the observer
 * records which outputs, field values, focus, URL and dialogs changed, and which fields the
 * action reads (its output contains that field's value or probe token).
 */

export const BEHAVIOR_OBSERVATIONS_FILE = 'behavior-observations.json';

export interface ObservedControl {
  key: string;
  tag: string;
  type: string;
  name: string;
  placeholder: string;
  initialValue: string;
  editable: boolean;
  disabled: boolean;
  readonly: boolean;
  hidden: boolean;
  textLike: boolean;
  domIndex: number;
}

export interface ObservedOutput {
  key: string;
  initialText: string;
}

export interface ObservedChange {
  key: string;
  before: string;
  after: string;
}

export type ObservationMode = 'default' | 'with-inputs';

export interface ObservedAction {
  trigger: { key: string; name: string };
  mode: ObservationMode;
  filledValues: Record<string, string>;
  outputChanges: ObservedChange[];
  valueChanges: ObservedChange[];
  focusAfter: string | null;
  urlChanged: boolean;
  finalUrl: string;
  dialogs: string[];
  newAlerts: string[];
  reflectsControls: string[];
  error?: string;
}

export interface BehaviorObservations {
  version: 1;
  url: string;
  observedAt: string;
  controls: ObservedControl[];
  outputs: ObservedOutput[];
  triggers: Array<{ key: string; name: string }>;
  actions: ObservedAction[];
  skippedTriggers: Array<{ name: string; reason: string }>;
}

export interface ObserveOptions {
  maxTriggers?: number;
  settleMs?: number;
  clickTimeoutMs?: number;
}

const UNSAFE_TRIGGER = /\b(?:delete|remove|destroy|drop|log ?out|sign ?out|unsubscribe|pay|purchase|buy|checkout|order|transfer|send|publish|deactivate|close account|reset password)\b/i;
const TRIGGER_MARK = 'data-qa-behavior-trigger';

interface PageSnapshot {
  texts: Record<string, string>;
  values: Record<string, string>;
  focus: string | null;
  alerts: string[];
}

interface PageInventory {
  controls: ObservedControl[];
  outputs: ObservedOutput[];
  triggers: Array<{ index: number; key: string; name: string; disabled: boolean; hidden: boolean }>;
}

/** Collects controls, output regions, and action triggers inside the main content. */
async function inventory(page: Page): Promise<PageInventory> {
  return page.evaluate((mark) => {
    const root = document.querySelector('main') || document.body;
    const excluded = 'nav, header, footer, [role="navigation"], [role="dialog"], [aria-modal="true"]';
    const keyOf = (el: Element): string | null => {
      if (el.id) return `#${CSS.escape(el.id)}`;
      const testId = el.getAttribute('data-testid');
      return testId ? `[data-testid="${testId}"]` : null;
    };
    const isHidden = (el: Element): boolean => {
      const html = el as HTMLElement;
      const style = getComputedStyle(html);
      return style.display === 'none' || style.visibility === 'hidden' || (html.offsetParent === null && style.position !== 'fixed');
    };
    const accessibleName = (el: Element): string => {
      const aria = el.getAttribute('aria-label');
      if (aria) return aria.trim();
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const text = labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
        if (text) return text;
      }
      const labels = (el as HTMLInputElement).labels;
      if (labels && labels.length) return Array.from(labels).map((label) => label.textContent || '').join(' ').trim();
      return (el.getAttribute('placeholder') || el.getAttribute('title') || el.textContent || '').trim();
    };
    const inScope = (el: Element) => root.contains(el) && !el.closest(excluded);

    const all = Array.from(root.querySelectorAll('*'));
    const textLikeTypes = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password']);
    const controls = all
      .filter((el) => inScope(el) && (el.matches('input:not([type="hidden"]), textarea, select') || (el as HTMLElement).isContentEditable && el.getAttribute('contenteditable') !== null))
      .map((el) => {
        const input = el as HTMLInputElement;
        const tag = el.tagName.toLowerCase();
        const type = tag === 'input' ? (input.type || 'text').toLowerCase() : tag;
        const disabled = Boolean(input.disabled) || el.getAttribute('aria-disabled') === 'true';
        const readonly = Boolean(input.readOnly) || el.getAttribute('aria-readonly') === 'true';
        const hidden = isHidden(el);
        return {
          key: keyOf(el) || '',
          tag,
          type,
          name: accessibleName(el),
          placeholder: el.getAttribute('placeholder') || '',
          initialValue: 'value' in input ? String(input.value ?? '') : (el.textContent || ''),
          editable: !disabled && !readonly && !hidden,
          disabled,
          readonly,
          hidden,
          textLike: tag === 'textarea' || (tag === 'input' && textLikeTypes.has(type)),
          domIndex: all.indexOf(el),
        };
      })
      .filter((control) => control.key);

    const interactive = 'a, button, input, textarea, select, [role="button"], [contenteditable]';
    const outputs = all
      .filter((el) => inScope(el) && keyOf(el) && !el.matches(interactive) && !el.querySelector(interactive))
      .filter((el) => !Array.from(el.querySelectorAll('[id], [data-testid]')).length || el.matches('[role="status"], [role="alert"], [aria-live], output'))
      .map((el) => ({ key: keyOf(el) as string, initialText: (el.textContent || '').trim().slice(0, 300) }))
      .filter((output) => output.initialText.length <= 300);

    const triggerElements = all.filter((el) => inScope(el) && el.matches('button, input[type="submit"], input[type="button"], [role="button"]'));
    const triggers = triggerElements.map((el, index) => {
      el.setAttribute(mark, String(index));
      const input = el as HTMLButtonElement;
      return {
        index,
        key: keyOf(el) || `trigger[${index}]`,
        name: (el.getAttribute('aria-label') || el.textContent || input.value || '').trim().replace(/\s+/g, ' '),
        disabled: Boolean(input.disabled) || el.getAttribute('aria-disabled') === 'true',
        hidden: isHidden(el),
      };
    });
    return { controls, outputs, triggers };
  }, TRIGGER_MARK);
}

async function snapshot(page: Page, controlKeys: string[], outputKeys: string[]): Promise<PageSnapshot> {
  return page.evaluate(({ controlKeys, outputKeys }) => {
    const texts: Record<string, string> = {};
    for (const key of outputKeys) texts[key] = (document.querySelector(key)?.textContent || '').trim();
    const values: Record<string, string> = {};
    for (const key of controlKeys) {
      const el = document.querySelector(key) as (HTMLElement & { value?: string }) | null;
      values[key] = el ? String(typeof el.value === 'string' ? el.value : el.textContent || '') : '';
    }
    const active = document.activeElement;
    let focus: string | null = null;
    if (active && active !== document.body) {
      if (active.id) focus = `#${CSS.escape(active.id)}`;
      else if (active.getAttribute('data-testid')) focus = `[data-testid="${active.getAttribute('data-testid')}"]`;
      else if (active.getAttribute('data-qa-behavior-trigger')) focus = `trigger[${active.getAttribute('data-qa-behavior-trigger')}]`;
      else focus = active.tagName.toLowerCase();
    }
    const alerts = Array.from(document.querySelectorAll('[role="alert"], [role="status"], [aria-live="assertive"], [aria-live="polite"]'))
      .filter((el) => {
        const style = getComputedStyle(el as HTMLElement);
        return style.display !== 'none' && style.visibility !== 'hidden';
      })
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean);
    return { texts, values, focus, alerts };
  }, { controlKeys, outputKeys });
}

function diff(before: Record<string, string>, after: Record<string, string>): ObservedChange[] {
  return Object.keys(after)
    .filter((key) => before[key] !== after[key])
    .map((key) => ({ key, before: before[key] ?? '', after: after[key] }));
}

export async function observePageBehavior(
  page: Page,
  url: string,
  options: ObserveOptions = {},
): Promise<BehaviorObservations> {
  const maxTriggers = options.maxTriggers ?? 30;
  const settleMs = options.settleMs ?? 400;
  const clickTimeoutMs = options.clickTimeoutMs ?? 3000;
  const load = async () => {
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => undefined);
  };

  await load();
  const initial = await inventory(page);
  const controlKeys = initial.controls.map(({ key }) => key);
  const outputKeys = initial.outputs.map(({ key }) => key);
  const skippedTriggers: BehaviorObservations['skippedTriggers'] = [];
  const triggers = initial.triggers.filter((trigger) => {
    const reason = trigger.hidden ? 'hidden' : trigger.disabled ? 'disabled' : UNSAFE_TRIGGER.test(trigger.name) ? 'potentially destructive' : '';
    if (reason) skippedTriggers.push({ name: trigger.name || trigger.key, reason });
    return !reason;
  });
  for (const trigger of triggers.slice(maxTriggers)) skippedTriggers.push({ name: trigger.name || trigger.key, reason: `over the ${maxTriggers}-trigger limit` });

  const actions: ObservedAction[] = [];
  const editableTextControls = initial.controls.filter((control) => control.editable && control.textLike);
  for (const trigger of triggers.slice(0, maxTriggers)) {
    for (const mode of ['default', 'with-inputs'] as ObservationMode[]) {
      if (mode === 'with-inputs' && editableTextControls.length === 0) continue;
      const dialogs: string[] = [];
      const onDialog = (dialog: { message(): string; dismiss(): Promise<void> }) => {
        dialogs.push(dialog.message());
        dialog.dismiss().catch(() => undefined);
      };
      page.on('dialog', onDialog);
      const action: ObservedAction = {
        trigger: { key: trigger.key, name: trigger.name },
        mode,
        filledValues: {},
        outputChanges: [],
        valueChanges: [],
        focusAfter: null,
        urlChanged: false,
        finalUrl: url,
        dialogs,
        newAlerts: [],
        reflectsControls: [],
      };
      try {
        await load();
        await inventory(page); // re-marks triggers after reload
        if (mode === 'with-inputs') {
          for (const [index, control] of editableTextControls.entries()) {
            const token = `QAPROBE${index + 1}X`;
            await page.locator(control.key).fill(token, { timeout: clickTimeoutMs });
            action.filledValues[control.key] = token;
          }
        }
        const before = await snapshot(page, controlKeys, outputKeys);
        const urlBefore = page.url();
        await page.locator(`[${TRIGGER_MARK}="${trigger.index}"]`).click({ timeout: clickTimeoutMs });
        await page.waitForTimeout(settleMs);
        action.finalUrl = page.url();
        action.urlChanged = action.finalUrl !== urlBefore;
        if (!action.urlChanged) {
          const after = await snapshot(page, controlKeys, outputKeys);
          action.outputChanges = diff(before.texts, after.texts);
          action.valueChanges = diff(before.values, after.values);
          action.focusAfter = after.focus;
          action.newAlerts = after.alerts.filter((text) => !before.alerts.includes(text));
          const changedText = [...action.outputChanges.map(({ after: text }) => text), ...action.newAlerts].join('\n');
          action.reflectsControls = initial.controls
            .filter((control) => {
              const value = action.filledValues[control.key] ?? before.values[control.key] ?? '';
              return value.trim().length >= 3 && changedText.includes(value.trim()) &&
                !action.outputChanges.some(({ before: text }) => text.includes(value.trim()));
            })
            .map(({ key }) => key);
        }
      } catch (error) {
        action.error = error instanceof Error ? error.message.split('\n')[0] : String(error);
      } finally {
        page.off('dialog', onDialog);
      }
      actions.push(action);
    }
  }

  return {
    version: 1,
    url,
    observedAt: new Date().toISOString(),
    controls: initial.controls,
    outputs: initial.outputs,
    triggers: triggers.slice(0, maxTriggers).map(({ key, name }) => ({ key, name })),
    actions,
    skippedTriggers,
  };
}

async function main(): Promise<void> {
  const url = process.argv[2];
  if (!url) throw new Error('Usage: ts-node agent/behavior-observer.ts <url> [output-file]');
  const outputFile = process.argv[3] || path.join('agent', 'output', BEHAVIOR_OBSERVATIONS_FILE);
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const observations = await observePageBehavior(page, url);
    fs.mkdirSync(path.dirname(outputFile), { recursive: true });
    fs.writeFileSync(outputFile, `${JSON.stringify(observations, null, 2)}\n`, 'utf8');
    console.log(`✅ Behavior observation complete: ${observations.controls.length} controls, ${observations.triggers.length} triggers, ${observations.actions.length} actions -> ${outputFile}`);
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.stack || error.message : String(error));
    process.exit(1);
  });
}
