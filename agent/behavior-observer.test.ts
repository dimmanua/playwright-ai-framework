import * as assert from 'assert';
import { chromium } from '@playwright/test';
import { observePageBehavior } from './behavior-observer';

const html = `<!DOCTYPE html><html><body>
<nav><button id="navBtn">Menu</button></nav>
<main>
  <input id="name" aria-label="Movie name" value="">
  <button id="submit" onclick="document.getElementById('r1').textContent = document.getElementById('name').value ? 'You entered: ' + document.getElementById('name').value : 'Please type a movie name first'">Submit</button>
  <span id="r1">No input yet</span>
  <input id="fixed" aria-label="Field with a value to read" value="The Matrix" readonly>
  <button id="read" onclick="document.getElementById('r2').textContent = 'Value: ' + document.getElementById('fixed').value">Read Value</button>
  <span id="r2">Value: -</span>
  <input id="toClear" aria-label="Field to clear" value="Inception">
  <button id="clear" onclick="document.getElementById('toClear').value=''; document.getElementById('r3').textContent='Field cleared'">Clear</button>
  <span id="r3">Field contains: Inception</span>
  <input id="off" aria-label="Disabled input" value="You can't type here" disabled>
  <button id="danger" onclick="document.body.innerHTML='gone'">Delete account</button>
</main></body></html>`;

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const url = `data:text/html,${encodeURIComponent(html)}`;
    const observed = await observePageBehavior(page, url, { settleMs: 50 });
    const control = (key: string) => observed.controls.find((entry) => entry.key === key)!;
    const action = (key: string, mode: 'default' | 'with-inputs') =>
      observed.actions.find((entry) => entry.trigger.key === key && entry.mode === mode)!;

    assert.deepStrictEqual(observed.controls.map(({ key }) => key), ['#name', '#fixed', '#toClear', '#off']);
    assert.strictEqual(control('#fixed').readonly, true);
    assert.strictEqual(control('#fixed').editable, false);
    assert.strictEqual(control('#fixed').initialValue, 'The Matrix');
    assert.strictEqual(control('#off').disabled, true);
    assert.strictEqual(control('#name').editable, true);

    assert.ok(!observed.triggers.some(({ key }) => key === '#navBtn'), 'Navigation chrome is out of scope.');
    assert.ok(!observed.triggers.some(({ key }) => key === '#danger'), 'Destructive triggers are never clicked.');
    assert.ok(observed.skippedTriggers.some(({ name, reason }) => name === 'Delete account' && reason === 'potentially destructive'));

    assert.deepStrictEqual(action('#submit', 'default').outputChanges, [{ key: '#r1', before: 'No input yet', after: 'Please type a movie name first' }]);
    assert.deepStrictEqual(action('#submit', 'with-inputs').reflectsControls, ['#name']);
    assert.match(action('#submit', 'with-inputs').outputChanges[0].after, /^You entered: QAPROBE1X$/);

    assert.deepStrictEqual(action('#read', 'with-inputs').reflectsControls, ['#fixed'], 'Read Value reads the readonly field, not typed input.');
    assert.strictEqual(action('#clear', 'default').focusAfter, '#clear', 'Focus stays on the Clear button.');
    assert.deepStrictEqual(action('#clear', 'with-inputs').valueChanges, [{ key: '#toClear', before: 'QAPROBE2X', after: '' }]);

    console.log('Behavior observer tests passed: control states, scoped/safe triggers, outputs, reads, focus and value changes are recorded.');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
