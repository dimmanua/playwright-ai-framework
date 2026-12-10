import { test, expect } from '@playwright/test';
import { renderDiscountCalculator } from '../../../components/discount-calculator';

test('shows the price remaining after applying a discount', { tag: '@smoke' }, async ({ page }) => {
  await page.setContent(renderDiscountCalculator());
  await page.getByRole('button', { name: 'Calculate total' }).click();

  await expect(page.locator('#total')).toHaveText('80');
});
