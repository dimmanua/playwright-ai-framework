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

  const data = {
    title: await page.title(),

    buttons: await page.locator('button').allTextContents(),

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