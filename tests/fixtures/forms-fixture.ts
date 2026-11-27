import { Page } from '@playwright/test';
import { test as base, expect } from './step-screenshot-fixture';

export { expect };

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    await page.goto('/practice/forms');
    await page.locator('#login-email').waitFor({ state: 'visible' });
    await use(page);
  },
});
