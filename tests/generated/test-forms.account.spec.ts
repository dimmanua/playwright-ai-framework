import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Account Setup', () => {
  test('TC-017: accepts matching password and terms', async ({ page, step }) => {
    await step('Fills matching account passwords and accepts terms', async () => {
      await page.locator('#password').fill('Secure123');
      await page.locator('#confirmPassword').fill('Secure123');
      await page.locator('#terms').check();
    });
    await step('Submits account setup', async () => {
      await page.locator('#submitFormBtn').click();
    });
    await step('Verifies account setup succeeds', async () => {
      await expect(page.getByText('Account Setup Complete!')).toBeVisible();
    });
  });

  test('TC-018: rejects mismatched passwords', async ({ page, step }) => {
    await step('Fills mismatched account passwords and accepts terms', async () => {
      await page.locator('#password').fill('Secure123');
      await page.locator('#confirmPassword').fill('Different123');
      await page.locator('#terms').check();
    });
    await step('Submits account setup', async () => {
      await page.locator('#submitFormBtn').click();
    });
    await step('Verifies the mismatched confirmation remains', async () => {
      await expect(page.locator('#confirmPassword')).toHaveValue('Different123');
    });
  });

  test('TC-019: enforces password length and terms', async ({ page, step }) => {
    await step('Fills passwords shorter than the minimum', async () => {
      await page.locator('#password').fill('12345');
      await page.locator('#confirmPassword').fill('12345');
    });
    await step('Submits without accepting terms', async () => {
      await page.locator('#submitFormBtn').click();
    });
    await step('Verifies short password and unchecked terms remain', async () => {
      await expect(page.locator('#password')).toHaveValue('12345');
      await expect(page.locator('#terms')).not.toBeChecked();
    });
  });

  test('TC-020: reset clears account setup', async ({ page, step }) => {
    await step('Fills account setup and accepts terms', async () => {
      await page.locator('#password').fill('Secure123');
      await page.locator('#confirmPassword').fill('Secure123');
      await page.locator('#terms').check();
    });
    await step('Resets the account setup form', async () => {
      await page.locator('#resetFormBtn').click();
    });
    await step('Verifies account fields are cleared', async () => {
      await expect(page.locator('#password')).toHaveValue('');
      await expect(page.locator('#confirmPassword')).toHaveValue('');
      await expect(page.locator('#terms')).not.toBeChecked();
    });
  });
});
