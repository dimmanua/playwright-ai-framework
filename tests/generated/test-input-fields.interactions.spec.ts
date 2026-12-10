import { expect, test } from '../../fixtures/input-fields-fixture';

test.describe('Input Fields — core interactions', () => {
  test('TC-001: loads the page with Practice selected', { tag: '@smoke' }, async ({
    inputFieldsPage,
    page,
  }) => {
    await expect(page).toHaveTitle(/Input Field Automation Practice/);
    await expect(inputFieldsPage.heading).toBeVisible();
    await expect(inputFieldsPage.practiceTab).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const practicePanel = await inputFieldsPage.getTabPanel(
      inputFieldsPage.practiceTab,
    );
    await expect(practicePanel).toHaveAttribute('role', 'tabpanel');
    await expect(practicePanel).toBeVisible();
    await expect(inputFieldsPage.movieNameInput).toBeVisible();
  });

  test('TC-002: submits a typical movie name', { tag: '@smoke' }, async ({
    inputFieldsPage,
  }) => {
    await inputFieldsPage.movieNameInput.fill('The Matrix');
    await inputFieldsPage.submitButton.click();

    await expect(inputFieldsPage.movieResult).toHaveText('You entered: The Matrix');
  });

  test('TC-007: updates the append value and advances focus with Tab', async ({
    inputFieldsPage,
  }) => {
    const startingValue = await inputFieldsPage.appendTextInput.inputValue();
    const suffix = ' suffix';
    await inputFieldsPage.appendTextInput.focus();
    await inputFieldsPage.appendTextInput.press('End');
    await inputFieldsPage.appendTextInput.pressSequentially(suffix);
    await inputFieldsPage.appendTextInput.press('Tab');

    const expectedValue = `${startingValue}${suffix}`;
    await expect(inputFieldsPage.appendTextInput).toHaveValue(expectedValue);
    await expect(inputFieldsPage.appendResult).toHaveText(
      `Current value: ${expectedValue}`,
    );
    await expect(inputFieldsPage.appendTextInput).not.toBeFocused();
  });

  test('TC-008: displays the current readonly field value', async ({
    inputFieldsPage,
  }) => {
    const sourceValue = await inputFieldsPage.readValueInput.inputValue();
    await inputFieldsPage.readValueButton.click();

    await expect(inputFieldsPage.readValueResult).toHaveText(
      `Value: ${sourceValue}`,
    );
  });

  test('TC-009: clears only the populated target field', async ({
    inputFieldsPage,
  }) => {
    const unrelatedValue = await inputFieldsPage.readValueInput.inputValue();
    await inputFieldsPage.clearFieldInput.fill('clear-me-test');
    await inputFieldsPage.clearButton.click();

    await expect(inputFieldsPage.clearFieldInput).toHaveValue('');
    await expect(inputFieldsPage.clearResult).toHaveText('Field cleared ✓');
    await expect(inputFieldsPage.readValueInput).toHaveValue(unrelatedValue);
  });

  test('TC-010: remains usable when clearing an already-empty field', async ({
    inputFieldsPage,
  }) => {
    const unrelatedValue = await inputFieldsPage.readValueInput.inputValue();
    await inputFieldsPage.clearFieldInput.fill('');
    await inputFieldsPage.clearButton.click();

    await expect(inputFieldsPage.clearFieldInput).toHaveValue('');
    await expect(inputFieldsPage.readValueInput).toHaveValue(unrelatedValue);
    await expect(inputFieldsPage.clearButton).toBeEnabled();
  });
});
