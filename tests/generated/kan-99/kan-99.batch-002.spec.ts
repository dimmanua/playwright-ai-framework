import { test, expect } from '../../fixtures/step-screenshot-fixture';

const BASE_URL = 'https://qaplayground.com/practice/input-fields';

test('[TC-006] Clear field functionality', async ({ page, step }) => {
  await step('Navigate to target page', async () => {
    await page.goto(BASE_URL);
  });

  await step('Enter text into Field to clear', async () => {
    await page.locator('#clearInput').fill('TestMovie123');
  });

  await step('Click Clear button', async () => {
    await page.locator('#clearFieldBtn').click();
  });

  await step('Verify field is empty and result text', async () => {
    await expect(page.locator('#clearInput')).toHaveValue('');
    await expect(page.locator('#result-s04')).toHaveText('Field cleared ✓');
  });
});

test('[TC-007] Negative case - Attempt to modify a disabled input', async ({ page, step }) => {
  await step('Navigate to target page', async () => {
    await page.goto(BASE_URL);
  });

  await step('Verify disabled input state', async () => {
    await expect(page.locator('#disabledInput')).toBeDisabled();
    await expect(page.locator('#disabledInput')).toHaveValue("You can't type here");
  });
});

test('[TC-008] Verify field validation behavior on empty submission', async ({ page, step }) => {
  await step('Navigate to target page', async () => {
    await page.goto(BASE_URL);
  });

  await step('Ensure Movie name field is empty', async () => {
    await expect(page.locator('#movieNameInput')).toHaveValue('');
  });

  await step('Click Submit button', async () => {
    await page.locator('#submitMovieBtn').click();
  });

  await step('Verify validation message and field state', async () => {
    await expect(page.locator('#movieNameInput')).toHaveValue('');
    await expect(page.locator('#result-s01')).toHaveText('Please type a movie name first');
  });
});

test('[TC-009] Generate Playwright coverage for discovered input controls', async ({ page, step }) => {
  await step('Navigate to target page', async () => {
    await page.goto(BASE_URL);
  });

  await step('Type into editable fields', async () => {
    await page.locator('#movieNameInput').fill('Test1');
    await page.locator('#appendInput').fill('Test2');
    await page.locator('#clearInput').fill('Test3');
  });

  await step('Verify typed values', async () => {
    await expect(page.locator('#movieNameInput')).toHaveValue('Test1');
    await expect(page.locator('#appendInput')).toHaveValue('Test2');
    await expect(page.locator('#clearInput')).toHaveValue('Test3');
  });

  await step('Verify readonly and disabled fields remain unchanged', async () => {
    await expect(page.locator('#readValueInput')).not.toBeEditable();
    await expect(page.locator('#readValueInput')).toHaveValue('The Matrix');
    await expect(page.locator('#readonlyInput')).not.toBeEditable();
    await expect(page.locator('#readonlyInput')).toHaveValue('Read-only content');
    await expect(page.locator('#disabledInput')).toBeDisabled();
    await expect(page.locator('#disabledInput')).toHaveValue("You can't type here");
  });
});
