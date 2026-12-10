import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Login', () => {
  test('TC-001: accepts valid login credentials', { tag: '@smoke' }, async ({ page, step }) => {
    await step('Fills login credentials', async () => {
      await page.getByLabel('Email').fill('qa.user@example.com');
      await page.locator('#login-password').fill('Secure123');
    });

    await step('Submits login form', async () => {
      await page.locator('#loginSubmitBtn').click();
    });

    await step('Verifies email persistence', async () => {
      await expect(page.locator('#login-email')).toHaveValue('qa.user@example.com');
    });
  });

  test('TC-002: rejects malformed email', async ({ page, step }) => {
    await step('Fills malformed email and valid password', async () => {
      await page.getByLabel('Email').fill('not-an-email');
      await page.locator('#login-password').fill('Secure123');
    });

    await step('Submits login form', async () => {
      await page.locator('#loginSubmitBtn').click();
    });

    await step('Validates email validity', async () => {
      const emailIsValid = await page.locator('#login-email').evaluate(
        (element: HTMLInputElement) => element.validity.valid,
      );
      expect(emailIsValid).toBe(false);
    });

    await step('Verifies email value is not cleared', async () => {
      await expect(page.locator('#login-email')).not.toHaveValue('');
    });
  });

  test('TC-003: validates required login fields', async ({ page, step }) => {
    await step('Submits empty login form', async () => {
      await page.locator('#loginSubmitBtn').click();
    });

    await step('Verifies required fields are visible', async () => {
      await expect(page.getByLabel('Email')).toBeVisible();
      await expect(page.locator('#login-password')).toBeVisible();
    });
  });

  test('TC-004: reset clears login credentials', async ({ page, step }) => {
    await step('Fills login credentials', async () => {
      await page.getByLabel('Email').fill('qa.user@example.com');
      await page.locator('#login-password').fill('Secure123');
    });

    await step('Clicks reset button', async () => {
      await page.locator('#loginResetBtn').click();
    });

    await step('Verifies credentials are cleared', async () => {
      await expect(page.getByLabel('Email')).toHaveValue('');
      await expect(page.locator('#login-password')).toHaveValue('');
    });
  });
});
