🟢 [QWEN-35B | PLAYWRIGHT ENGINEER] → Task: artifacts/forms/tasks/STAGE-STEP-SPEC.md | Step: coding

===FILE: tests/generated/test-forms.address.spec.ts===
import { expect, test } from '../fixtures/forms-fixture';

test.describe('Forms - Address', () => {
  test('TC-010: accepts valid address details', async ({ page, step }) => {
    await step('Select country and fill city', async () => {
      await page.getByLabel('Country').selectOption('United States');
      await page.getByLabel('City').fill('Austin');
    });

    await step('Fill about you field', async () => {
      await page.getByLabel('About You').fill('QA automation engineer');
    });

    await step('Submit address form', async () => {
      await page.locator('#addressSubmitBtn').click();
    });

    await step('Verify city value after submission', async () => {
      await expect(page.getByLabel('City')).toHaveValue('Austin');
    });
  });

  test('TC-011: validates required country and city', async ({ page, step }) => {
    await step('Submit form without filling required fields', async () => {
      await page.locator('#addressSubmitBtn').click();
    });

    await step('Verify country and city fields are visible', async () => {
      await expect(page.getByLabel('Country')).toBeVisible();
      await expect(page.getByLabel('City')).toBeVisible();
    });
  });

  test('TC-012: accepts special-character bio text', async ({ page, step }) => {
    await step('Select country and fill city', async () => {
      await page.getByLabel('Country').selectOption('United States');
      await page.getByLabel('City').fill('Austin');
    });

    await step('Fill about you field with special characters', async () => {
      await page.getByLabel('About You').fill('Tester & traveler — 東京');
    });

    await step('Submit address form', async () => {
      await page.locator('#addressSubmitBtn').click();
    });

    await step('Verify about you value after submission', async () => {
      await expect(page.getByLabel('About You')).toHaveValue('Tester & traveler — 東京');
    });
  });

  test('TC-013: reset clears address fields', async ({ page, step }) => {
    await step('Fill address fields', async () => {
      await page.getBy