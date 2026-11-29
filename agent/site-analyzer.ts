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

  const response = await page.goto(url, {
    waitUntil: 'networkidle'
  });

  const selectControls = await page.locator('select').evaluateAll(elements =>
    elements.map(el => {
      const select = el as HTMLSelectElement;

      return {
        id: select.id || null,
        name: select.name || null,
        ariaLabel: select.getAttribute('aria-label'),
        multiple: select.multiple,
        required: select.required,
        disabled: select.disabled,
        options: Array.from(select.options).map(option => ({
          text: option.text.trim(),
          value: option.value,
          selected: option.selected,
          disabled: option.disabled
        }))
      };
    })
  );

  const dropdownControls: Array<{
    selector: string;
    text: string;
    options: string[];
  }> = [];

  const customDropdownTriggers = page.locator(
    'button[aria-haspopup="listbox"], button[role="combobox"], [role="button"][aria-haspopup="listbox"], [id*="Dropdown" i], [id*="dropdown" i]'
  );
  const customTriggerCount = await customDropdownTriggers.count();

  for (let index = 0; index < customTriggerCount; index++) {
    const trigger = customDropdownTriggers.nth(index);

    if (!(await trigger.isVisible())) continue;

    const triggerText = (await trigger.textContent())?.trim() || '';
    let selector = `button:nth-of-type(${index + 1})`;
    const id = await trigger.getAttribute('id');
    if (id) selector = `#${id}`;

    await trigger.click();
    await page.waitForTimeout(150);

    const options = await page.getByRole('option').evaluateAll(elements =>
      elements
        .filter(el => {
          if (el.tagName === 'OPTION') return false;
          const style = getComputedStyle(el);
          return style.display !== 'none' && style.visibility !== 'hidden';
        })
        .map(el => el.textContent?.trim() || '')
        .filter(Boolean)
    );

    dropdownControls.push({
      selector,
      text: triggerText,
      options: Array.from(new Set(options))
    });

    await trigger.click();
    await page.waitForTimeout(100);
  }

  const comboboxControls: Array<{
    id: string | null;
    name: string | null;
    ariaLabel: string | null;
    placeholder: string | null;
    options: string[];
  }> = [];

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);

  const comboboxes = page.locator('input[role="combobox"], textarea[role="combobox"], [role="combobox"]:not(select)');
  const comboboxCount = await comboboxes.count();

  for (let index = 0; index < comboboxCount; index++) {
    const combobox = comboboxes.nth(index);

    if (!(await combobox.isVisible())) continue;

    await combobox.fill('');
    await page.waitForTimeout(150);

    const discovered = new Set<string>();

    const collectVisibleOptions = async () => {
      const options = await page.getByRole('option').evaluateAll(elements =>
        elements
          .filter(el => {
            if (el.tagName === 'OPTION') return false;
            const style = getComputedStyle(el);
            return style.display !== 'none' && style.visibility !== 'hidden';
          })
          .map(el => el.textContent?.trim() || '')
          .filter(Boolean)
      );

      options.forEach(option => discovered.add(option));
    };

    await collectVisibleOptions();

    for (const query of 'abcdefghijklmnopqrstuvwxyz') {
      await combobox.fill(query);
      await page.waitForTimeout(100);
      await collectVisibleOptions();
    }

    await combobox.fill('');

    comboboxControls.push({
      id: await combobox.getAttribute('id'),
      name: await combobox.getAttribute('name'),
      ariaLabel: await combobox.getAttribute('aria-label'),
      placeholder: await combobox.getAttribute('placeholder'),
      options: Array.from(discovered)
    });
  }

  const data = {
    requestedUrl: url,
    finalUrl: page.url(),
    httpStatus: response?.status() ?? null,
    title: await page.title(),

    buttons: await page.locator('button').allTextContents(),
    headings: await page.locator('h1,h2,h3,h4,h5,h6,[role="heading"]').allTextContents(),

    selectControls,

    dropdownControls,

    comboboxControls,

    inputs: await page.locator('input').evaluateAll(elements =>
      elements.map(el => ({
        type: (el as HTMLInputElement).type,
        name: (el as HTMLInputElement).name,
        placeholder: (el as HTMLInputElement).placeholder
      }))
    ),

    links: await page.locator('a').evaluateAll(elements =>
      elements.map(el => ({
        text: el.textContent?.trim(),
        href: (el as HTMLAnchorElement).href
      }))
    )
  };

  fs.mkdirSync('agent/output', {
    recursive: true
  });

  await page.screenshot({
    path: 'agent/output/site.png',
    fullPage: true
  });

  fs.writeFileSync(
    'agent/output/site-map.json',
    JSON.stringify(data, null, 2)
  );

  console.log('✅ Analysis complete');

  await browser.close();

})();
