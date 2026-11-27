import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Interests', () => {
  test('TC-014: accepts selected interests', async ({ page, step }) => {
    await step('Selects Playwright and Cypress interests', async () => {
      await page.getByLabel('Playwright').check();
      await page.getByLabel('Cypress').check();
    });
    await step('Submits selected interests', async () => {
      await page.locator('#interestsSubmitBtn').click();
    });
    await step('Verifies selected interests remain checked', async () => {
      await expect(page.getByLabel('Playwright')).toBeChecked();
      await expect(page.getByLabel('Cypress')).toBeChecked();
    });
  });

  test('TC-015: requires at least one interest', async ({ page, step }) => {
    await step('Submits without selecting an interest', async () => {
      await page.locator('#interestsSubmitBtn').click();
    });
    await step('Verifies interest options remain available', async () => {
      await expect(page.getByLabel('Selenium')).toBeVisible();
      await expect(page.getByLabel('Playwright')).toBeVisible();
    });
  });

  test('TC-016: reset clears all interests', async ({ page, step }) => {
    await step('Selects multiple interests', async () => {
      await page.getByLabel('Selenium').check();
      await page.getByLabel('Appium').check();
      await page.getByLabel('Jest').check();
    });
    await step('Resets the interests form', async () => {
      await page.locator('form').filter({ has: page.locator('#interest-selenium') }).getByRole('button', { name: 'Reset' }).click();
    });
    await step('Verifies all interests are unchecked', async () => {
      for (const name of ['Selenium', 'Playwright', 'Cypress', 'Appium', 'Jest']) {
        await expect(page.getByLabel(name)).not.toBeChecked();
      }
    });
  });
});
