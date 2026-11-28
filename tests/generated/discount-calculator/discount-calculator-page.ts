import { Page, Locator } from '@playwright/test';

export class DiscountCalculatorPage {
  constructor(private page: Page) {}

  get priceInput(): Locator {
    return this.page.getByLabel('Price');
  }

  get discountInput(): Locator {
    return this.page.getByLabel('Discount');
  }

  get calculateButton(): Locator {
    return this.page.getByRole('button', { name: 'Calculate' });
  }

  get resultDisplay(): Locator {
    return this.page.getByTestId('result');
  }

  async enterPrice(price: number): Promise<void> {
    await this.priceInput.fill(price.toString());
  }

  async enterDiscount(discount: number): Promise<void> {
    await this.discountInput.fill(discount.toString());
  }

  async clickCalculate(): Promise<void> {
    await this.calculateButton.click();
  }

  async getResult(): Promise<string> {
    return this.resultDisplay.textContent() as Promise<string>;
  }
}
