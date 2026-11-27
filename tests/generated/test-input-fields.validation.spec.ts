import { expect, test } from '../../fixtures/input-fields-fixture';

test.describe('Input Fields — movie-name validation and boundaries', () => {
  test('TC-003: shows validation for an empty movie name', async ({
    inputFieldsPage,
  }) => {
    await inputFieldsPage.movieNameInput.fill('');
    await inputFieldsPage.submitButton.click();

    await expect(inputFieldsPage.movieResult).toHaveText(
      'Please type a movie name first',
    );
    await expect(inputFieldsPage.movieResult).not.toContainText('You entered:');
  });

  test('TC-004: treats whitespace-only input as an empty movie name', async ({
    inputFieldsPage,
  }) => {
    await inputFieldsPage.movieNameInput.fill('   ');
    await inputFieldsPage.submitButton.click();

    await expect(inputFieldsPage.movieResult).toHaveText(
      'Please type a movie name first',
    );
    await expect(inputFieldsPage.movieResult).not.toContainText('You entered:');
  });

  test('TC-005: accepts a one-character name and retains a long name', async ({
    inputFieldsPage,
  }) => {
    await inputFieldsPage.movieNameInput.fill('M');
    await inputFieldsPage.submitButton.click();
    await expect(inputFieldsPage.movieResult).toHaveText('You entered: M');

    const longValue = 'A'.repeat(256);
    await inputFieldsPage.movieNameInput.fill(longValue);
    await inputFieldsPage.submitButton.click();

    await expect(inputFieldsPage.movieNameInput).toHaveValue(longValue);
    await expect(inputFieldsPage.movieResult).toHaveText(
      `You entered: ${longValue}`,
    );
    await expect(inputFieldsPage.submitButton).toBeEnabled();
    await expect(inputFieldsPage.movieNameInput).toBeVisible();
  });

  test('TC-006: preserves Unicode and punctuation in the submitted result', async ({
    inputFieldsPage,
  }) => {
    const movieName = 'Amélie — 東京!';
    await inputFieldsPage.movieNameInput.fill(movieName);
    await inputFieldsPage.submitButton.click();

    await expect(inputFieldsPage.movieResult).toHaveText(
      `You entered: ${movieName}`,
    );
  });
});
