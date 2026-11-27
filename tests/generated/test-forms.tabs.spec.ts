import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Tabs and Hints', () => {
  test('TC-021: switches practice tabs', async ({ page, step }) => {
    await step('Opens the Test Cases tab', async () => {
      await page.getByRole('tab', { name: 'Test Cases' }).click();
      await expect(page.getByRole('tab', { name: 'Test Cases' })).toHaveAttribute('aria-selected', 'true');
    });
    await step('Opens the Learn tab', async () => {
      await page.getByRole('tab', { name: 'Learn' }).click();
      await expect(page.getByRole('tab', { name: 'Learn' })).toHaveAttribute('aria-selected', 'true');
    });
    await step('Returns to the Practice tab', async () => {
      await page.getByRole('tab', { name: 'Practice' }).click();
      await expect(page.getByRole('tab', { name: 'Practice' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  test('TC-022: form hint controls expose guidance', async ({ page, step }) => {
    await step('Opens a form hint', async () => {
      const hintButton = page.getByRole('button', { name: /Show Hint/i }).first();
      await hintButton.click();
      await expect(hintButton).toBeVisible();
      await expect(hintButton).toBeEnabled();
    });
  });
});
