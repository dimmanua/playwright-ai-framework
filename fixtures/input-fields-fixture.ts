import { expect, test as base } from '@playwright/test';
import { InputFieldsPage } from '../pages/input-fields-page';

export { expect };

type InputFieldsFixtures = {
  inputFieldsPage: InputFieldsPage;
};

export const test = base.extend<InputFieldsFixtures>({
  inputFieldsPage: async ({ page }, use) => {
    const inputFieldsPage = new InputFieldsPage(page);
    await inputFieldsPage.goto();
    await use(inputFieldsPage);
  },
});
