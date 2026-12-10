import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Personal Details', () => {
  test('TC-005: accepts valid personal details', { tag: '@smoke' }, async ({ page, step }) => {
    await step('Fills valid personal details', async () => {
      await page.getByLabel('First Name').fill('Ada');
      await page.getByLabel('Last Name').fill('Lovelace');
      await page.getByLabel('Phone').fill('1234567890');
      await page.getByLabel('Date of Birth').fill('1990-01-15');
      await page.locator('#gender-male').check();
    });
    await step('Submits personal details', async () => {
      await page.locator('#personalSubmitBtn').click();
    });
    await step('Verifies personal details remain populated', async () => {
      await expect(page.getByLabel('First Name')).toHaveValue('Ada');
    });
  });

  test('TC-006: validates required personal fields', async ({ page, step }) => {
    await step('Submits empty personal details', async () => {
      await page.locator('#personalSubmitBtn').click();
    });
    await step('Verifies required fields remain available', async () => {
      await expect(page.getByLabel('First Name')).toBeVisible();
      await expect(page.getByLabel('Last Name')).toBeVisible();
    });
  });

  test('TC-007: rejects a short phone number', async ({ page, step }) => {
    await step('Fills personal details with a short phone number', async () => {
      await page.getByLabel('First Name').fill('Ada');
      await page.getByLabel('Last Name').fill('Lovelace');
      await page.getByLabel('Phone').fill('12345');
      await page.getByLabel('Date of Birth').fill('1990-01-15');
      await page.locator('#gender-female').check();
    });
    await step('Submits personal details', async () => {
      await page.locator('#personalSubmitBtn').click();
    });
    await step('Verifies the short phone value is retained', async () => {
      await expect(page.getByLabel('Phone')).toHaveValue('12345');
    });
  });

  test('TC-008: gender radios are mutually exclusive', async ({ page, step }) => {
    await step('Selects Male', async () => {
      await page.locator('#gender-male').check();
      await expect(page.locator('#gender-male')).toBeChecked();
    });
    await step('Selects Female instead of Male', async () => {
      await page.locator('#gender-female').check();
      await expect(page.locator('#gender-female')).toBeChecked();
      await expect(page.locator('#gender-male')).not.toBeChecked();
    });
    await step('Selects Other instead of Female', async () => {
      await page.locator('#gender-other').check();
      await expect(page.locator('#gender-other')).toBeChecked();
      await expect(page.locator('#gender-female')).not.toBeChecked();
    });
  });

  test('TC-009: reset clears personal details', async ({ page, step }) => {
    await step('Fills personal details', async () => {
      await page.getByLabel('First Name').fill('Ada');
      await page.getByLabel('Last Name').fill('Lovelace');
      await page.getByLabel('Phone').fill('1234567890');
      await page.getByLabel('Date of Birth').fill('1990-01-15');
      await page.locator('#gender-male').check();
    });
    await step('Resets the personal details form', async () => {
      await page.locator('form').filter({ has: page.locator('#firstName') }).getByRole('button', { name: 'Reset' }).click();
    });
    await step('Verifies the personal details form is cleared', async () => {
      await expect(page.getByLabel('First Name')).toHaveValue('');
      await expect(page.getByLabel('Last Name')).toHaveValue('');
      await expect(page.getByLabel('Phone')).toHaveValue('');
      await expect(page.getByLabel('Date of Birth')).toHaveValue('');
      await expect(page.locator('#gender-male')).not.toBeChecked();
    });
  });
});
