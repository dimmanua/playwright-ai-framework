import { chromium } from '@playwright/test';
import * as fs from 'fs';

(async () => {

  const browser = await chromium.launch({
    headless: false
  });

  const page = await browser.newPage();

  await page.goto('https://playwright.dev');

  const result = {
    title: await page.title(),
    url: page.url()
  };

  fs.mkdirSync('agent/output', {
    recursive: true
  });

  await page.screenshot({
    path: 'agent/output/smoke-test.png',
    fullPage: true
  });

  fs.writeFileSync(
    'agent/output/smoke-test.json',
    JSON.stringify(result, null, 2)
  );

  console.log('✅ Browser OK');

  await browser.close();

})();