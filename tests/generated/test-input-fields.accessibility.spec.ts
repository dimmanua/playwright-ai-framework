import { expect, test } from '../../fixtures/input-fields-fixture';

test.describe('Input Fields — accessible controls and state', () => {
  test('TC-011: exposes the disabled input as disabled without interacting with it', async ({
    inputFieldsPage,
  }) => {
    await expect(inputFieldsPage.disabledInput).toBeDisabled();
    await expect(inputFieldsPage.disabledInput).toHaveValue("You can't type here");
  });

  test('TC-012: preserves the Read Value field while readonly', async ({
    inputFieldsPage,
  }) => {
    const initialValue = await inputFieldsPage.readValueInput.inputValue();
    await expect(inputFieldsPage.readValueInput).toHaveAttribute('readonly', '');

    await inputFieldsPage.readValueInput.focus();
    await inputFieldsPage.readValueInput.press('a');
    await inputFieldsPage.readValueInput.press('Delete');

    await expect(inputFieldsPage.readValueInput).toHaveValue(initialValue);
    await expect(inputFieldsPage.readValueInput).toHaveAttribute('readonly', '');
  });

  test('TC-013: preserves the separate readonly input during keyboard input', async ({
    inputFieldsPage,
  }) => {
    const initialValue = await inputFieldsPage.readonlyInput.inputValue();
    await expect(inputFieldsPage.readonlyInput).toHaveAttribute('readonly', '');

    await inputFieldsPage.readonlyInput.focus();
    await inputFieldsPage.readonlyInput.press('a');
    await inputFieldsPage.readonlyInput.press('Delete');

    await expect(inputFieldsPage.readonlyInput).toHaveValue(initialValue);
    await expect(inputFieldsPage.readonlyInput).toHaveAttribute('readonly', '');
  });

  test('TC-014: switches tabs and exposes each matching panel', async ({
    inputFieldsPage,
  }) => {
    const tabs = [
      ['Test Cases', inputFieldsPage.testCasesTab],
      ['Learn', inputFieldsPage.learnTab],
      ['Practice', inputFieldsPage.practiceTab],
    ] as const;

    for (const [name, locator] of tabs) {
      await inputFieldsPage.clickTab(name);
      await expect(locator).toHaveAttribute('aria-selected', 'true');
      const panel = await inputFieldsPage.getTabPanel(locator);
      await expect(panel).toHaveAttribute('role', 'tabpanel');
      await expect(panel).toBeVisible();
    }
  });

  test('TC-017: exposes meaningful names, roles, and native control states', async ({
    inputFieldsPage,
  }) => {
    const textboxes = [
      inputFieldsPage.movieNameInput,
      inputFieldsPage.appendTextInput,
      inputFieldsPage.readValueInput,
      inputFieldsPage.clearFieldInput,
      inputFieldsPage.disabledInput,
      inputFieldsPage.readonlyInput,
    ];
    for (const textbox of textboxes) {
      await expect(textbox).toBeVisible();
    }

    await expect(inputFieldsPage.submitButton).toBeVisible();
    await expect(inputFieldsPage.readValueButton).toBeVisible();
    await expect(inputFieldsPage.clearButton).toBeVisible();

    for (const tab of [
      inputFieldsPage.practiceTab,
      inputFieldsPage.testCasesTab,
      inputFieldsPage.learnTab,
    ]) {
      await expect(tab).toHaveRole('tab');
      await expect(tab).toHaveAttribute('aria-selected', /true|false/);
    }

    await expect(inputFieldsPage.practiceTab).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(inputFieldsPage.disabledInput).toBeDisabled();
    await expect(inputFieldsPage.readValueInput).toHaveAttribute('readonly', '');
    await expect(inputFieldsPage.readonlyInput).toHaveAttribute('readonly', '');
  });
});
