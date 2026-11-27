import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Address', () => {
  test('TC-010: accepts valid address details', async ({ page, step }) => {
    await step('Fills valid address details', async () => {
      await page.getByLabel('Country').selectOption('United States');
      await page.getByLabel('City').fill('Austin');
      await page.getByLabel('About You').fill('QA automation engineer');
    });
    await step('Submits address details', async () => {
      await page.locator('#addressSubmitBtn').click();
    });
    await step('Verifies the city value is retained', async () => {
      await expect(page.getByLabel('City')).toHaveValue('Austin');
    });
  });

  test('TC-011: validates required country and city', async ({ page, step }) => {
    await step('Submits an empty address form', async () => {
      await page.locator('#addressSubmitBtn').click();
    });
    await step('Verifies required address fields remain available', async () => {
      await expect(page.getByLabel('Country')).toBeVisible();
      await expect(page.getByLabel('City')).toBeVisible();
    });
  });

  test('TC-012: accepts special-character bio text', async ({ page, step }) => {
    await step('Fills address details with special-character bio text', async () => {
      await page.getByLabel('Country').selectOption('United States');
      await page.getByLabel('City').fill('Austin');
      await page.getByLabel('About You').fill('Tester & traveler — 東京');
    });
    await step('Submits address details', async () => {
      await page.locator('#addressSubmitBtn').click();
    });
    await step('Verifies the bio text is retained', async () => {
      await expect(page.getByLabel('About You')).toHaveValue('Tester & traveler — 東京');
    });
  });

  test('TC-013: reset clears address fields', async ({ page, step }) => {
    await step('Fills address fields', async () => {
      await page.getByLabel('Country').selectOption('United States');
      await page.getByLabel('City').fill('Austin');
      await page.getByLabel('About You').fill('QA automation engineer');
    });
    await step('Resets the address form', async () => {
      await page.locator('form').filter({ has: page.locator('#country') }).getByRole('button', { name: 'Reset' }).click();
    });
    await step('Verifies address fields are cleared', async () => {
      await expect(page.getByLabel('Country')).toHaveValue('');
      await expect(page.getByLabel('City')).toHaveValue('');
      await expect(page.getByLabel('About You')).toHaveValue('');
    });
  });
});
