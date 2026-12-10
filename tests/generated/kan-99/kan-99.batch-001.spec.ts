import { test, expect } from '../../fixtures/step-screenshot-fixture';

const BASE_URL = 'https://qaplayground.com/practice/input-fields';

test('[TC-001] Locate all text input fields', { tag: '@smoke' }, async ({ page, step }) => {
  await step('Navigate to target URL', async () => {
    await page.goto(BASE_URL);
  });

  await step('Query all text input fields', async () => {
    const inputs = page.locator('input[type="text"]');
    await expect(inputs).toHaveCount(6);
  });
});

test('[TC-002] Enter valid text into supported inputs', async ({ page, step }) => {
  await step('Navigate to target URL', async () => {
    await page.goto(BASE_URL);
  });

  await step('Enter valid text into first input', async () => {
    await page.locator('#movieNameInput').fill('TestMovie123');
  });

  await step('Verify entered value', async () => {
    await expect(page.locator('#movieNameInput')).toHaveValue('TestMovie123');
  });
});

test('[TC-003] Verify entered values are persisted via Submit', async ({ page, step }) => {
  await step('Navigate to target URL', async () => {
    await page.goto(BASE_URL);
  });

  await step('Enter text into Movie name field', async () => {
    await page.locator('#movieNameInput').fill('TestMovie123');
  });

  await step('Click Submit button', async () => {
    await page.locator('#submitMovieBtn').click();
  });

  await step('Verify result text', async () => {
    await expect(page.locator('#result-s01')).toHaveText('You entered: TestMovie123');
  });
});

test('[TC-004] Verify disabled inputs cannot be modified', async ({ page, step }) => {
  await step('Navigate to target URL', async () => {
    await page.goto(BASE_URL);
  });

  await step('Verify disabled input state', async () => {
    const disabledInput = page.locator('#disabledInput');
    await expect(disabledInput).toBeDisabled();
    await expect(disabledInput).not.toBeEditable();
    await expect(disabledInput).toHaveValue("You can't type here");
  });
});

test('[TC-005] Verify input state is reflected correctly in the UI', async ({ page, step }) => {
  await step('Navigate to target URL', async () => {
    await page.goto(BASE_URL);
  });

  await step('Focus first input and type sequentially', async () => {
    await page.locator('#movieNameInput').focus();
    await page.locator('#movieNameInput').pressSequentially('AB');
  });

  await step('Verify updated input value', async () => {
    await expect(page.locator('#movieNameInput')).toHaveValue('AB');
  });
});
