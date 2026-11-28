import { chromium } from '@playwright/test';
import * as fs from 'fs';

(async () => {

  const url = process.argv[2];

  if (!url) {
    throw new Error('URL required');
  }

  const browser = await chromium.launch({
    headless: false
  });

  const page = await browser.newPage();

  await page.goto(url, {
    waitUntil: 'networkidle'
  });

  const elements = await page.evaluate(() => {

    function getCssSelector(element: Element): string {

      const id = element.getAttribute('id');

      if (id) {
        return `#${id}`;
      }

      const name = element.getAttribute('name');

      if (name) {
        return `[name="${name}"]`;
      }

      const tag = element.tagName.toLowerCase();

      const parent = element.parentElement;

      if (!parent) {
        return tag;
      }

      const index =
        Array.from(parent.children)
          .filter(e => e.tagName === element.tagName)
          .indexOf(element) + 1;

      return `${tag}:nth-of-type(${index})`;
    }

    function getLabel(element: Element): string {

      const id = element.getAttribute('id');

      if (id) {
        const label = document.querySelector(`label[for="${id}"]`);

        if (label) {
          return label.textContent?.trim() || '';
        }
      }

      return '';
    }

    return [
      ...document.querySelectorAll(
        'input,button,select,textarea,form,a,[role],[data-testid],img[alt]'
      )
    ].map(el => ({

      tag: el.tagName.toLowerCase(),

      selector: getCssSelector(el),

      id: el.getAttribute('id'),

      name: el.getAttribute('name'),

      type: el.getAttribute('type'),

      role: el.getAttribute('role'),

      label: getLabel(el),

      placeholder: el.getAttribute('placeholder'),

      ariaLabel: el.getAttribute('aria-label'),

      title: el.getAttribute('title'),

      testId: el.getAttribute('data-testid'),

      alt: el.getAttribute('alt'),

      href: el.getAttribute('href'),

      required: el.hasAttribute('required'),

      disabled: el.matches(':disabled'),

      ariaDisabled: el.getAttribute('aria-disabled') === 'true',

      readonly: el.hasAttribute('readonly'),

      multiple: el instanceof HTMLSelectElement && el.multiple,

      contentEditable: el instanceof HTMLElement
        ? el.isContentEditable
        : el.getAttribute('contenteditable') === 'true',

      text: el.textContent?.trim()

    }));

  });

  fs.mkdirSync('agent/output', {
    recursive: true
  });

  fs.writeFileSync(
    'agent/output/selectors.json',
    JSON.stringify(elements, null, 2)
  );

  console.log(`✅ Selectors: ${elements.length}`);

  await browser.close();

})();