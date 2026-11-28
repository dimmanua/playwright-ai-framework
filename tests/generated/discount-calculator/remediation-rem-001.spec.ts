import { test, expect } from '../../fixtures/step-screenshot-fixture';
import { DiscountCalculatorPage } from './discount-calculator-page';

test.describe('REM-001: Discount Calculator Remediation', () => {
  test('should return remaining price instead of discount amount', async ({ page, step }) => {
    const calculatorPage = new DiscountCalculatorPage(page);

    await step('Navigate to discount calculator', async () => {
      await page.goto('/discount-calculator');
    });

    await step('Enter price and discount values', async () => {
      await calculatorPage.enterPrice(100);
      await calculatorPage.enterDiscount(20);
    });

    await step('Trigger calculation', async () => {
      await calculatorPage.clickCalculate();
    });

    await step('Verify result displays remaining price', async () => {
      const result = await calculatorPage.getResult();
      // Expected: 100 - 20 = 80
      // Bug: Returned 20 (discount amount)
      expect(result).toContain('80');
    });
  });
});
