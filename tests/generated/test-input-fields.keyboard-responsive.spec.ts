import { expect, test } from '../../fixtures/input-fields-fixture';

test.describe('Input Fields — keyboard and responsive usability', () => {
  test('TC-015: reaches the movie input with visible keyboard focus', async ({
    inputFieldsPage,
    page,
  }) => {
    await page.keyboard.press('Tab');

    let movieInputFocused = await inputFieldsPage.movieNameInput.evaluate(
      (element) => element === document.activeElement,
    );
    for (let tabCount = 0; !movieInputFocused && tabCount < 50; tabCount += 1) {
      await page.keyboard.press('Tab');
      movieInputFocused = await inputFieldsPage.movieNameInput.evaluate(
        (element) => element === document.activeElement,
      );
    }

    await expect(inputFieldsPage.movieNameInput).toBeFocused();
    const focusIsVisible = await inputFieldsPage.movieNameInput.evaluate(
      (element) => {
        if (!element.matches(':focus-visible')) {
          return false;
        }

        const styles = (target: Element) => {
          const style = window.getComputedStyle(target);
          return [
            style.outlineStyle,
            style.outlineWidth,
            style.outlineColor,
            style.boxShadow,
            style.borderColor,
          ].join('|');
        };
        const focusedAppearance = styles(element);
        (element as HTMLElement).blur();
        return focusedAppearance !== styles(element);
      },
    );
    expect(focusIsVisible).toBe(true);
    await expect(inputFieldsPage.disabledInput).toBeDisabled();
  });

  test.describe('TC-016: narrow viewport', () => {
    test.use({ viewport: { width: 375, height: 667 } });

    test('keeps the movie controls usable without horizontal overflow', async ({
      inputFieldsPage,
      page,
    }) => {
      await expect(inputFieldsPage.movieNameInput).toBeVisible();
      await expect(inputFieldsPage.submitButton).toBeVisible();
      await expect(inputFieldsPage.movieNameInput).toBeEnabled();
      await expect(inputFieldsPage.submitButton).toBeEnabled();

      const hasHorizontalOverflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(hasHorizontalOverflow).toBe(false);

      await inputFieldsPage.movieNameInput.fill('Mobile usability');
      await inputFieldsPage.submitButton.click();
      await expect(inputFieldsPage.movieResult).toHaveText(
        'You entered: Mobile usability',
      );
    });
  });
});
