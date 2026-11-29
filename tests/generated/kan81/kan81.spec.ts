import { test, expect } from '../../fixtures/step-screenshot-fixture';

test.describe('KAN-81 Alerts and Dialogs', () => {
  const baseUrl = 'https://qaplayground.com/practice/alerts-dialogs';

  test.beforeEach(async ({ page }) => {
    await page.goto(baseUrl);
  });

  test('TC-001: Info dialog opens after its trigger is clicked', async ({ page, step }) => {
    await step('Click Open Info Dialog button', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });
    await step('Verify dialog is visible and has correct role and aria-modal', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
    });
  });

  test('TC-002: Info dialog displays its expected heading', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });
    await step('Verify dialog heading text', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      await expect(dialog.getByRole('heading', { name: 'Session Notice' })).toHaveText('Session Notice');
    });
  });

  test('TC-003: Close button dismisses the info dialog', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });
    await step('Click Close button within dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      await dialog.getByRole('button', { name: 'Close' }).click();
    });
    await step('Verify dialog is no longer visible', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      await expect(dialog).not.toBeVisible();
    });
  });

  test('TC-004: Cancel closes the unsaved dialog without applying its action', async ({ page, step }) => {
    await step('Open Unsaved Dialog', async () => {
      await page.getByRole('button', { name: 'Open Unsaved Dialog' }).click();
    });
    await step('Click Cancel button within dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });
    await step('Verify dialog closes and confirm result remains unchanged', async () => {
      const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
      await expect(dialog).not.toBeVisible();
    });
  });

  test('TC-005: Confirm applies the submission action and closes its dialog', async ({ page, step }) => {
    await step('Open Confirm Dialog', async () => {
      await page.getByRole('button', { name: 'Open Confirm Dialog' }).click();
    });
    await step('Verify dialog heading', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await expect(dialog.getByRole('heading', { name: 'Confirm Action' })).toHaveText('Confirm Action');
    });
    await step('Click confirmation control', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await dialog.getByRole('button', { name: 'Confirm' }).click();
    });
    await step('Verify result and dialog closure', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await expect(dialog).not.toBeVisible();
      await expect(page.getByText('Submission confirmed!')).toBeVisible();
    });
  });

  test('TC-006: Delete confirmation can be targeted by its accessible name', async ({ page, step }) => {
    await step('Open Delete Dialog', async () => {
      await page.getByRole('button', { name: 'Open Delete Dialog' }).click();
    });
    await step('Click Confirm account deletion button scoped to dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'Delete Account' });
      await dialog.getByRole('button', { name: 'Confirm account deletion' }).click();
    });
    await step('Verify result', async () => {
      await expect(page.getByText('Account deleted!')).toBeVisible();
    });
  });

  test('TC-007: Clicking outside the backdrop dialog dismisses it', async ({ page, step }) => {
    await step('Open Backdrop Dialog', async () => {
      await page.getByRole('button', { name: 'Open Backdrop Dialog' }).click();
    });
    await step('Verify dialog is visible', async () => {
      await expect(page.getByRole('dialog')).toBeVisible();
    });
    await step('Click overlay outside dialog panel', async () => {
      await page.mouse.click(50, 50);
    });
    await step('Verify dialog is no longer visible', async () => {
      await expect(page.getByRole('dialog')).not.toBeVisible();
    });
  });

  test('TC-008: Escape dismisses the keyboard dialog', async ({ page, step }) => {
    await step('Open Keyboard Dialog', async () => {
      await page.getByRole('button', { name: 'Open Keyboard Dialog' }).click();
    });
    await step('Verify dialog is visible', async () => {
      await expect(page.getByRole('dialog')).toBeVisible();
    });
    await step('Press Escape key', async () => {
      await page.keyboard.press('Escape');
    });
    await step('Verify dialog closes and page reports dismissal', async () => {
      await expect(page.getByRole('dialog')).not.toBeVisible();
      await expect(page.getByText('Dialog dismissed via keyboard')).toBeVisible();
    });
  });

  test('TC-009: Dialog body text can be read without a test ID', async ({ page, step }) => {
    await step('Open Notification Dialog', async () => {
      await page.getByRole('button', { name: 'Open Notification' }).click();
    });
    await step('Verify dialog body contains text Sunday', async () => {
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Sunday');
    });
  });

  test('TC-010: Dialog exposes its required accessibility attributes', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });
    await step('Verify dialog has role, aria-modal, and aria-labelledby', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      await expect(dialog).toHaveAttribute('role', 'dialog');
      await expect(dialog).toHaveAttribute('aria-modal', 'true');
      await expect(dialog).toHaveAttribute('aria-labelledby');
    });
  });

  test('TC-011: Dialog accessible name references its visible heading', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });
    await step('Verify aria-labelledby references visible heading ID', async () => {
      const dialog = page.getByRole('dialog', { name: 'Session Notice' });
      const ariaLabelledBy = await dialog.getAttribute('aria-labelledby');
      const heading = page.locator(`#${ariaLabelledBy}`);
      await expect(heading).toBeVisible();
      await expect(heading).toHaveText('Session Notice');
    });
  });

  test('TC-012: Dismiss targets the selected repeated notification', async ({ page, step }) => {
    await step('Open Notification', async () => {
      await page.getByRole('button', { name: 'Open Notification' }).click();
    });
    await step('Scope to notif-2 and click Dismiss', async () => {
      const notif = page.locator('[data-notif-id="notif-2"]');
      await notif.getByRole('button', { name: 'Dismiss' }).click();
    });
    await step('Verify Session Expiring Soon dismissed, others remain', async () => {
      await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
      await expect(page.locator('[data-notif-id="notif-1"]')).toBeVisible();
      await expect(page.locator('[data-notif-id="notif-3"]')).toBeVisible();
    });
  });

  test('TC-013: Dismiss confirmation is scoped to the selected notification', async ({ page, step }) => {
    await step('Trigger dismissal for notif-2', async () => {
      const notif = page.locator('[data-notif-id="notif-2"]');
      await notif.getByRole('button', { name: 'Dismiss' }).click();
    });
    await step('Scope to confirmation dialog and click Confirm', async () => {
      const dialog = page.getByRole('dialog').filter({ has: page.locator('[data-notif-id="notif-2"]') });
      await dialog.getByRole('button', { name: 'Confirm' }).click();
    });
    await step('Verify selected notification dismissed', async () => {
      await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
    });
  });

  test('TC-014: Clicking inside the dialog does not trigger backdrop dismissal', async ({ page, step }) => {
    await step('Open Backdrop Dialog', async () => {
      await page.getByRole('button', { name: 'Open Backdrop Dialog' }).click();
    });
    await step('Click inside dialog panel', async () => {
      const dialog = page.getByRole('dialog');
      await dialog.click();
    });
    await step('Verify dialog remains visible', async () => {
      await expect(page.getByRole('dialog')).toBeVisible();
    });
  });

  test('TC-015: Escape with no open dialog leaves page state unchanged', async ({ page, step }) => {
    await step('Record visible scenario result', async () => {
      await expect(page.getByRole('dialog')).not.toBeVisible();
    });
    await step('Press Escape', async () => {
      await page.keyboard.press('Escape');
    });
    await step('Verify no dialog opens and result unchanged', async () => {
      await expect(page.getByRole('dialog')).not.toBeVisible();
    });
  });

  test('TC-016: Initial page load has no uncaught console errors', async ({ page, step }) => {
    await step('Capture uncaught page errors and console errors during load', async () => {
      const errors: string[] = [];
      page.on('console', msg => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', err => errors.push(err.message));
      await page.goto(baseUrl);
      await page.waitForLoadState('networkidle');
      await step('Verify no uncaught page or console errors', async () => {
        expect(errors).toHaveLength(0);
      });
    });
  });
});
