import { Locator, Page } from '@playwright/test';

export type InputFieldsTab = 'Practice' | 'Test Cases' | 'Learn';

export class InputFieldsPage {
  readonly page: Page;
  readonly heading: Locator;
  readonly movieNameInput: Locator;
  readonly submitButton: Locator;
  readonly movieResult: Locator;
  readonly appendTextInput: Locator;
  readonly appendResult: Locator;
  readonly readValueInput: Locator;
  readonly readValueButton: Locator;
  readonly readValueResult: Locator;
  readonly clearFieldInput: Locator;
  readonly clearButton: Locator;
  readonly clearResult: Locator;
  readonly disabledInput: Locator;
  readonly readonlyInput: Locator;
  readonly practiceTab: Locator;
  readonly testCasesTab: Locator;
  readonly learnTab: Locator;

  constructor(page: Page) {
    this.page = page;
    this.heading = page.getByRole('heading', {
      name: 'Input Field Automation Practice',
      exact: true,
    });
    this.movieNameInput = page.getByRole('textbox', {
      name: 'Movie name',
      exact: true,
    });
    this.submitButton = page.getByRole('button', {
      name: 'Submit',
      exact: true,
    });
    this.movieResult = page.getByTestId('result-s01');
    this.appendTextInput = page.getByRole('textbox', {
      name: 'Append text and press Tab',
      exact: true,
    });
    this.appendResult = page.getByTestId('result-s02');
    this.readValueInput = page.getByRole('textbox', {
      name: 'Field with a value to read',
      exact: true,
    });
    this.readValueButton = page.getByRole('button', {
      name: 'Read Value',
      exact: true,
    });
    this.readValueResult = page.getByTestId('result-s03');
    this.clearFieldInput = page.getByRole('textbox', {
      name: 'Field to clear',
      exact: true,
    });
    this.clearButton = page.getByRole('button', {
      name: 'Clear',
      exact: true,
    });
    this.clearResult = page.getByTestId('result-s04');
    this.disabledInput = page.getByRole('textbox', {
      name: 'Disabled input',
      exact: true,
    });
    this.readonlyInput = page.getByRole('textbox', {
      name: 'Readonly input',
      exact: true,
    });
    this.practiceTab = page.getByRole('tab', { name: 'Practice' });
    this.testCasesTab = page.getByRole('tab', { name: 'Test Cases' });
    this.learnTab = page.getByRole('tab', { name: 'Learn' });
  }

  async goto(): Promise<void> {
    await this.page.goto('/practice/input-fields');
  }

  async getTabPanel(tab: Locator): Promise<Locator> {
    const panelId = await tab.getAttribute('aria-controls');
    if (!panelId) {
      throw new Error('The selected tab does not identify its tab panel.');
    }

    const panel = this.page.locator(`#${panelId}`);
    await panel.waitFor({ state: 'attached' });
    return panel;
  }

  async clickTab(tabName: InputFieldsTab): Promise<void> {
    const tabs: Record<InputFieldsTab, Locator> = {
      Practice: this.practiceTab,
      'Test Cases': this.testCasesTab,
      Learn: this.learnTab,
    };
    await tabs[tabName].click();
  }
}
