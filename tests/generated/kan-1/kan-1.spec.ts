import { test, expect } from '../../fixtures/step-screenshot-fixture';
import type { Locator, Page } from '@playwright/test';

const pageUrl = 'https://qaplayground.com/practice/dropdowns';

async function selectedLabels(select: Locator): Promise<string[]> {
  return (await select.locator('option:checked').allTextContents()).map((label) => label.trim());
}

async function selectedValues(select: Locator): Promise<string[]> {
  return select.locator('option:checked').evaluateAll((options) =>
    options.map((option) => (option as HTMLOptionElement).value),
  );
}

async function expectSelectedTabPanel(page: Page, tabName: string | RegExp): Promise<void> {
  const selectedTabs = page.getByRole('tab', { selected: true });
  await expect(selectedTabs).toHaveCount(1);
  const selectedTab = page.getByRole('tab', { name: tabName, selected: true });
  await expect(selectedTab).toHaveCount(1);

  const panelId = await selectedTab.getAttribute('aria-controls');
  expect(panelId).toBeTruthy();
  const associatedPanelIsVisible = await page.getByRole('tabpanel').evaluateAll((panels, id) =>
    panels.some((panel) => {
      const style = window.getComputedStyle(panel);
      return panel.id === id
        && panel.getClientRects().length > 0
        && style.display !== 'none'
        && style.visibility !== 'hidden';
    }),
    panelId,
  );
  expect(associatedPanelIsVisible).toBe(true);
  const visiblePanelCount = await page.getByRole('tabpanel').evaluateAll((panels) =>
    panels.filter((panel) => {
      const style = window.getComputedStyle(panel);
      return panel.getClientRects().length > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    }).length,
  );
  expect(visiblePanelCount).toBe(1);
}

async function readObservedOptionName(option: Locator): Promise<string> {
  const ariaLabel = await option.getAttribute('aria-label');
  return (ariaLabel || (await option.innerText())).trim();
}

test.describe('KAN-1 Dropdowns', () => {
  test.beforeEach(async ({ page, step }) => {
    await step('Open the dropdown practice page', async () => {
      await page.goto(pageUrl);
    });
  });

  test('TC-001: Tabs expose the selected tab and its corresponding content', async ({ page, step }) => {
    await step('Activate Test Cases tab and verify its panel', async () => {
      await page.getByRole('tab', { name: /^Test Cases/ }).click();
      await expectSelectedTabPanel(page, /^Test Cases/);
    });

    await step('Activate Learn tab and verify its panel', async () => {
      await page.getByRole('tab', { name: 'Learn', exact: true }).click();
      await expectSelectedTabPanel(page, 'Learn');
    });

    await step('Return to Practice and verify its controls', async () => {
      await page.getByRole('tab', { name: /^Practice/ }).click();
      await expectSelectedTabPanel(page, /^Practice/);
      await expect(page.getByLabel('Select Fruit')).toBeVisible();
    });
  });

  test('TC-002: Fruit select chooses the requested visible option', async ({ page, step }) => {
    const fruitSelect = page.getByLabel('Select Fruit');

    await step('Read available fruit options and initial selection', async () => {
      await expect(fruitSelect).toBeVisible();
      await expect(fruitSelect).toBeEnabled();
      await expect(fruitSelect.locator('option')).toContainText(['Select Fruit', 'Apple', 'Banana', 'Orange']);
      expect(await selectedLabels(fruitSelect)).toEqual(['Select Fruit']);
    });

    await step('Select Banana', async () => {
      await fruitSelect.selectOption({ label: 'Banana' });
    });

    await step('Verify the selected fruit label and value', async () => {
      expect(await selectedLabels(fruitSelect)).toEqual(['Banana']);
      expect(await selectedValues(fruitSelect)).toEqual(['banana']);
      await expect(fruitSelect).toBeEnabled();
    });
  });

  test('TC-003: Country select exposes and selects the India option value', async ({ page, step }) => {
    const countrySelect = page.getByLabel('Select Country');

    await step('Read country option labels and values', async () => {
      await expect(countrySelect).toBeVisible();
      await expect(countrySelect).toBeEnabled();
      const options = await countrySelect.locator('option').evaluateAll((items) =>
        items.map((option) => ({
          label: (option as HTMLOptionElement).textContent?.trim(),
          value: (option as HTMLOptionElement).value,
        })),
      );
      expect(options.map((option) => option.label)).toEqual([
        'Select Country',
        'Argentina',
        'India',
        'Japan',
        'United States',
      ]);
      expect(options.find((option) => option.label === 'India')?.value).toBe('india');
    });

    await step('Select India', async () => {
      await countrySelect.selectOption({ label: 'India' });
    });

    await step('Verify India is the sole selected country', async () => {
      expect(await selectedLabels(countrySelect)).toEqual(['India']);
      expect(await selectedValues(countrySelect)).toEqual(['india']);
    });
  });

  test('TC-004: Language select contains the discovered ordered options', async ({ page, step }) => {
    const languageSelect = page.getByLabel('Select Language');

    await step('Read ordered language options', async () => {
      await expect(languageSelect).toBeVisible();
      await expect(languageSelect).toBeEnabled();
      const labels = await languageSelect.locator('option').allTextContents();
      expect(labels.map((label) => label.trim())).toEqual(['Python', 'Java', 'JavaScript', 'TypeScript']);
    });
  });

  test('TC-005: Select Last chooses the final language option', async ({ page, step }) => {
    const languageSelect = page.getByLabel('Select Language');
    const selectLastButton = page.getByRole('button', { name: 'Select last programming language' });

    await step('Record the final exposed language option', async () => {
      await expect(languageSelect).toBeVisible();
      await expect(languageSelect).toBeEnabled();
      await expect(selectLastButton).toBeVisible();
      await expect(selectLastButton).toBeEnabled();
      const labels = (await languageSelect.locator('option').allTextContents()).map((label) => label.trim());
      expect(labels[labels.length - 1]).toBe('TypeScript');
    });

    await step('Activate Select Last', async () => {
      await selectLastButton.click();
    });

    await step('Verify the final language is the sole selection', async () => {
      expect(await selectedLabels(languageSelect)).toEqual(['TypeScript']);
      expect(await selectedValues(languageSelect)).toEqual(['typescript']);
    });
  });

  test('TC-006: Select Last replaces the previous language', async ({ page, step }) => {
    const languageSelect = page.getByLabel('Select Language');

    await step('Select Python and verify the starting selection', async () => {
      await expect(languageSelect).toBeVisible();
      await expect(languageSelect).toBeEnabled();
      await languageSelect.selectOption({ label: 'Python' });
      expect(await selectedLabels(languageSelect)).toEqual(['Python']);
    });

    await step('Activate Select Last', async () => {
      const selectLastButton = page.getByRole('button', { name: 'Select last programming language' });
      await expect(selectLastButton).toBeVisible();
      await expect(selectLastButton).toBeEnabled();
      await selectLastButton.click();
    });

    await step('Verify TypeScript replaced Python', async () => {
      expect(await selectedLabels(languageSelect)).toEqual(['TypeScript']);
      expect(await selectedValues(languageSelect)).toEqual(['typescript']);
    });
  });

  test('TC-007: Hero select retains multiple selected options', async ({ page, step }) => {
    const heroSelect = page.getByLabel('Select Superheroes');

    await step('Select Ant-Man', async () => {
      await expect(heroSelect).toBeVisible();
      await expect(heroSelect).toBeEnabled();
      expect(await heroSelect.evaluate((select) => (select as HTMLSelectElement).multiple)).toBe(true);
      await heroSelect.selectOption({ label: 'Ant-Man' });
      expect(await selectedLabels(heroSelect)).toEqual(['Ant-Man']);
    });

    await step('Add Batman while retaining Ant-Man', async () => {
      const existingValues = await selectedValues(heroSelect);
      await heroSelect.selectOption([...existingValues, 'batman']);
    });

    await step('Verify the selected hero labels', async () => {
      expect(await selectedLabels(heroSelect)).toEqual(['Ant-Man', 'Batman']);
    });
  });

  test('TC-008: Hero select allows one selected option to be removed', async ({ page, step }) => {
    const heroSelect = page.getByLabel('Select Superheroes');

    await step('Select Aquaman and The Avengers', async () => {
      await expect(heroSelect).toBeVisible();
      await expect(heroSelect).toBeEnabled();
      expect(await heroSelect.evaluate((select) => (select as HTMLSelectElement).multiple)).toBe(true);
      await heroSelect.selectOption(['aquaman', 'the-avengers']);
      expect(await selectedLabels(heroSelect)).toEqual(['Aquaman', 'The Avengers']);
    });

    await step('Remove Aquaman while retaining The Avengers', async () => {
      const remainingValues = (await selectedValues(heroSelect)).filter((value) => value !== 'aquaman');
      await heroSelect.selectOption(remainingValues);
    });

    await step('Verify only The Avengers remains selected', async () => {
      expect(await selectedLabels(heroSelect)).toEqual(['The Avengers']);
    });
  });

  test('TC-009: Priority dropdown opens and selects a discovered option', async ({ page, step }) => {
    const trigger = page.getByRole('button', { name: /priority/i });
    const listbox = page.getByRole('listbox', { name: 'Priority options' });
    let selectedOptionName = '';

    await step('Open priority dropdown and observe its options', async () => {
      await expect(listbox).toBeHidden();
      await trigger.click();
      await expect(listbox).toBeVisible();
      const options = listbox.getByRole('option');
      await expect(options).not.toHaveCount(0);
      selectedOptionName = await readObservedOptionName(options.first());
      expect(selectedOptionName).not.toBe('');
    });

    await step('Select the observed priority option', async () => {
      await listbox.getByRole('option', { name: selectedOptionName, exact: true }).click();
    });

    await step('Verify the selected priority and closed listbox', async () => {
      await expect(trigger).toContainText(selectedOptionName.split(/\r?\n/)[0].trim());
      await expect(listbox).toBeHidden();
    });
  });

  test('TC-010: Priority dropdown replaces its selected option', async ({ page, step }) => {
    const trigger = page.getByRole('button', { name: /priority/i });
    const listbox = page.getByRole('listbox', { name: 'Priority options' });
    let firstOptionName = '';
    let replacementOptionName = '';

    await step('Open priority dropdown and observe two distinct options', async () => {
      await expect(listbox).toBeHidden();
      await trigger.click();
      await expect(listbox).toBeVisible();
      const options = listbox.getByRole('option');
      const optionCount = await options.count();
      expect(optionCount).toBeGreaterThan(1);
      firstOptionName = await readObservedOptionName(options.nth(0));
      replacementOptionName = await readObservedOptionName(options.nth(1));
      expect(firstOptionName).not.toBe('');
      expect(replacementOptionName).not.toBe('');
      expect(replacementOptionName).not.toBe(firstOptionName);
    });

    await step('Select the first observed priority option', async () => {
      await listbox.getByRole('option', { name: firstOptionName, exact: true }).click();
      await expect(trigger).toContainText(firstOptionName.split(/\r?\n/)[0].trim());
      await expect(listbox).toBeHidden();
    });

    await step('Replace it with a different priority option', async () => {
      await trigger.click();
      await expect(listbox).toBeVisible();
      await listbox.getByRole('option', { name: replacementOptionName, exact: true }).click();
    });

    await step('Verify replacement and closed listbox', async () => {
      await expect(trigger).toContainText(replacementOptionName.split(/\r?\n/)[0].trim());
      await expect(trigger).not.toContainText(firstOptionName.split(/\r?\n/)[0].trim());
      await expect(listbox).toBeHidden();
    });
  });

  test('TC-011: City combobox filters and selects Pune', { tag: '@smoke' }, async ({ page, step }) => {
    const cityCombobox = page.getByRole('combobox', { name: 'City' });
    const cityResults = page.getByRole('listbox', { name: 'City results' });

    await step('Search for Pune and verify its matching option', async () => {
      await expect(cityCombobox).toBeVisible();
      await expect(cityCombobox).toBeEnabled();
      await cityCombobox.fill('Pune');
      await expect(cityResults.getByRole('option', { name: /^Pune\s*MH$/ })).toBeVisible();
    });

    await step('Select the Pune option', async () => {
      await cityResults.getByRole('option', { name: /^Pune\s*MH$/ }).click();
    });

    await step('Verify Pune is displayed as the selected city', async () => {
      await expect(cityCombobox).toHaveValue('Pune');
      await expect(cityResults).toBeHidden();
      await expect(page.getByText(/^City selected:\s*Pune\b/)).toBeVisible();
    });
  });

  test('TC-012: City combobox shows no matching option for an unmatched query', async ({ page, step }) => {
    const cityCombobox = page.getByRole('combobox', { name: 'City' });
    const unmatchedQuery = 'zzzz-no-city-match';
    const cityResults = page.getByRole('listbox', { name: 'City results' });

    await step('Search for an unmatched city', async () => {
      await expect(cityCombobox).toBeVisible();
      await cityCombobox.fill(unmatchedQuery);
      await expect(cityCombobox).toHaveValue(unmatchedQuery);
    });

    await step('Verify the visible no-result state', async () => {
      await expect(cityResults).toBeVisible();
      await expect(cityResults).toHaveText('No city matches found');
      await expect(cityResults.getByRole('option')).toHaveCount(0);
      await expect(cityCombobox).toHaveValue(unmatchedQuery);
      await expect(cityCombobox).toBeEnabled();
    });
  });

  test('TC-013: Hint can be revealed and dismissed', async ({ page, step }) => {
    const fruitSelect = page.getByLabel('Select Fruit');
    const hintButton = page.getByRole('button', { name: '💡 Show Hint', exact: true }).first();
    const hintContent = page.getByText('selectOption({ label: "Apple" })', { exact: true });
    let initialSelectionLabels: string[] = [];
    let initialSelectionValues: string[] = [];

    await step('Record the fruit selection and confirm the hint is hidden', async () => {
      await expect(hintButton).toBeVisible();
      await expect(hintContent).toBeHidden();
      initialSelectionLabels = await selectedLabels(fruitSelect);
      initialSelectionValues = await selectedValues(fruitSelect);
    });

    await step('Reveal the hint and verify its guidance is visible', async () => {
      await hintButton.click();
      await expect(hintContent).toBeVisible();
    });

    await step('Dismiss the hint and verify its content is hidden', async () => {
      await page.getByRole('button', { name: '💡 Hide Hint', exact: true }).click();
      await expect(hintContent).toBeHidden();
      expect(await selectedLabels(fruitSelect)).toEqual(initialSelectionLabels);
      expect(await selectedValues(fruitSelect)).toEqual(initialSelectionValues);
    });
  });

  test('TC-014: Framework and category filters change observable content', async ({ page, step }) => {
    const table = page.getByTestId('test-cases-table');
    const caseRows = table.locator('[data-testid^="tc-row-"]');
    const practiceTab = page.getByRole('tab', { name: /^Practice/ });
    const sidebar = page.getByTestId('practice-sidebar');
    let initialSelectValues: string[][] = [];
    let allCaseCount = 0;

    await step('Open the test-case tab and record baseline', async () => {
      const selects = [
        page.getByLabel('Select Fruit'),
        page.getByLabel('Select Country'),
        page.getByLabel('Select Language'),
        page.getByLabel('Select Superheroes'),
      ];
      initialSelectValues = await Promise.all(selects.map((select) => selectedValues(select)));
      await page.getByRole('tab', { name: /^Test Cases/ }).click();
      await expect(table).toBeVisible();
      allCaseCount = await caseRows.count();
      expect(allCaseCount).toBeGreaterThan(0);
    });

    await step('Filter to positive cases', async () => {
      await page.getByTestId('filter-positive').click();
      await expect(caseRows).not.toHaveCount(allCaseCount);
      await expect(caseRows).not.toHaveCount(0);
    });

    await step('Filter to negative cases and verify the empty state', async () => {
      await page.getByTestId('filter-negative').click();
      await expect(caseRows).toHaveCount(0);
      await expect(table.getByText('No test cases match this filter.', { exact: true })).toBeVisible();
    });

    await step('Filter to edge cases', async () => {
      await page.getByTestId('filter-edge').click();
      await expect.poll(() => caseRows.count()).toBeGreaterThan(0);
      expect(await caseRows.count()).toBeLessThan(allCaseCount);
    });

    await step('Restore all cases and verify the complete set', async () => {
      await page.getByTestId('filter-all').click();
      await expect(caseRows).toHaveCount(allCaseCount);
    });

    await step('Change the framework example and verify its content', async () => {
      await practiceTab.click();
      await expect(sidebar).toContainText('Selenium (Java)');
      await sidebar.getByRole('button', { name: 'Playwright', exact: true }).click();
      await expect(sidebar).toContainText('Playwright JS / PY');
      await expect(sidebar).not.toContainText('Selenium (Java)');
    });

    await step('Verify dropdown values and active tab are preserved', async () => {
      const selects = [
        page.getByLabel('Select Fruit'),
        page.getByLabel('Select Country'),
        page.getByLabel('Select Language'),
        page.getByLabel('Select Superheroes'),
      ];
      expect(await Promise.all(selects.map((select) => selectedValues(select)))).toEqual(initialSelectValues);
      await expect(page.getByRole('tab', { selected: true })).toHaveCount(1);
      await expect(practiceTab).toHaveAttribute('aria-selected', 'true');
    });
  });
});
