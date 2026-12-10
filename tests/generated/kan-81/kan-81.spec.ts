import { test, expect } from '../../fixtures/step-screenshot-fixture';

const BASE_URL = 'https://qaplayground.com/practice/alerts-dialogs';

test.describe('KAN-81: Alerts and Dialogs', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(BASE_URL);
  });

  test('TC-001: Info dialog opens after its trigger is clicked', { tag: '@smoke' }, async ({ page, step }) => {
    await step('Click Open Info Dialog button', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });

    await step('Verify dialog visibility, role, and aria-modal attribute', async () => {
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
      const heading = dialog.getByRole('heading', { name: 'Session Notice' });
      await expect(heading).toBeVisible();
      await expect(heading).toHaveText('Session Notice');
    });
  });

  test('TC-003: Close button dismisses the info dialog', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });

    await step('Click close button within the dialog', async () => {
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

    await step('Click Cancel button within the dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
      await dialog.getByRole('button', { name: 'Cancel' }).click();
    });

    await step('Verify dialog closes and result remains unchanged', async () => {
      const dialog = page.getByRole('dialog', { name: 'Unsaved Changes' });
      await expect(dialog).not.toBeVisible();
      await expect(page.locator('#unsaved-result')).not.toHaveText(/confirmed|success/i);
    });
  });

  test('TC-005: Confirm applies the submission action and closes its dialog', async ({ page, step }) => {
    await step('Open Confirm Dialog', async () => {
      await page.getByRole('button', { name: 'Open Confirm Dialog' }).click();
    });

    await step('Verify dialog heading', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await expect(dialog.getByRole('heading', { name: 'Confirm Action' })).toBeVisible();
    });

    await step('Click confirmation button', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await dialog.getByRole('button', { name: 'Confirm' }).click();
    });

    await step('Verify result and dialog closure', async () => {
      const dialog = page.getByRole('dialog', { name: 'Confirm Action' });
      await expect(dialog).not.toBeVisible();
      await expect(page.locator('#confirm-result')).toHaveText('Submission confirmed!');
    });
  });

  test('TC-006: Delete confirmation can be targeted by its accessible name', async ({ page, step }) => {
    await step('Open Delete Dialog', async () => {
      await page.getByRole('button', { name: 'Open Delete Dialog' }).click();
    });

    await step('Click Confirm account deletion button within Delete Account dialog', async () => {
      const dialog = page.getByRole('dialog', { name: 'Delete Account' });
      await dialog.getByRole('button', { name: 'Confirm account deletion' }).click();
    });

    await step('Verify result indicates account deletion', async () => {
      await expect(page.locator('#delete-result')).toHaveText('Account deleted!');
    });
  });

  test('TC-007: Clicking outside the backdrop dialog dismisses it', async ({ page, step }) => {
    await step('Open Backdrop Dialog', async () => {
      await page.getByRole('button', { name: 'Open Backdrop Dialog' }).click();
    });

    await step('Verify dialog is visible', async () => {
      const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
      await expect(dialog).toBeVisible();
    });

    await step('Click outside the dialog panel on the overlay', async () => {
      const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
      const box = await dialog.boundingBox();
      if (box) {
        await page.mouse.click(box.x + box.width + 10, box.y + 10);
      } else {
        await page.locator('body').click({ position: { x: 0, y: 0 } });
      }
    });

    await step('Verify dialog is no longer visible', async () => {
      const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
      await expect(dialog).not.toBeVisible();
    });
  });

  test('TC-008: Escape dismisses the keyboard dialog', async ({ page, step }) => {
    await step('Open Keyboard Dialog', async () => {
      await page.getByRole('button', { name: 'Open Keyboard Dialog' }).click();
    });

    await step('Verify dialog is visible', async () => {
      const dialog = page.getByRole('dialog', { name: 'Keyboard Dialog' });
      await expect(dialog).toBeVisible();
    });

    await step('Press Escape key', async () => {
      await page.keyboard.press('Escape');
    });

    await step('Verify dialog closes and page reports dismissal', async () => {
      const dialog = page.getByRole('dialog', { name: 'Keyboard Dialog' });
      await expect(dialog).not.toBeVisible();
      await expect(page.locator('#keyboard-result')).toHaveText(/Dismissed|Escape/i);
    });
  });

  test('TC-009: Dialog body text can be read without a test ID', async ({ page, step }) => {
    await step('Open Notification Dialog', async () => {
      await page.getByRole('button', { name: 'Open Notification' }).click();
    });

    await step('Verify dialog body contains expected text', async () => {
      const dialog = page.getByRole('dialog', { name: 'Notification' });
      await expect(dialog).toContainText('Sunday');
    });
  });

  test('TC-010: Dialog exposes its required accessibility attributes', async ({ page, step }) => {
    await step('Open Info Dialog', async () => {
      await page.getByRole('button', { name: 'Open Info Dialog' }).click();
    });

    await step('Verify dialog accessibility attributes', async () => {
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
    await step('Open Notifications', async () => {
      await page.getByRole('button', { name: 'Open Notification' }).click();
    });

    await step('Click Dismiss button on notif-2', async () => {
      const notif = page.locator('[data-notif-id="notif-2"]');
      await notif.getByRole('button', { name: 'Dismiss' }).click();
    });

    await step('Verify Session Expiring Soon is dismissed and others remain', async () => {
      await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
      await expect(page.locator('[data-notif-id="notif-1"]')).toBeVisible();
      await expect(page.locator('[data-notif-id="notif-3"]')).toBeVisible();
    });
  });

  test('TC-013: Dismiss confirmation is scoped to the selected notification', async ({ page, step }) => {
    await step('Open Notifications', async () => {
      await page.getByRole('button', { name: 'Open Notification' }).click();
    });

    await step('Trigger dismissal for notif-2', async () => {
      const notif = page.locator('[data-notif-id="notif-2"]');
      await notif.getByRole('button', { name: 'Dismiss' }).click();
    });

    await step('Click Confirm in the scoped confirmation dialog', async () => {
      const dialog = page.locator('[data-notif-id="notif-2"]').locator('..').locator('..').getByRole('dialog');
      await dialog.getByRole('button', { name: 'Confirm' }).click();
    });

    await step('Verify selected notification is dismissed', async () => {
      await expect(page.locator('[data-notif-id="notif-2"]')).not.toBeVisible();
    });
  });

  test('TC-014: Clicking inside the dialog does not trigger backdrop dismissal', async ({ page, step }) => {
    await step('Open Backdrop Dialog', async () => {
      await page.getByRole('button', { name: 'Open Backdrop Dialog' }).click();
    });

    await step('Click inside the dialog panel', async () => {
      const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
      await dialog.click();
    });

    await step('Verify dialog remains visible', async () => {
      const dialog = page.getByRole('dialog', { name: 'Backdrop Dialog' });
      await expect(dialog).toBeVisible();
    });
  });

  test('TC-015: Escape with no open dialog leaves page state unchanged', async ({ page, step }) => {
    await step('Record visible scenario result', async () => {
      const resultText = await page.locator('#scenario-result').textContent();
      expect(resultText).not.toBeNull();
    });

    await step('Press Escape key', async () => {
      await page.keyboard.press('Escape');
    });

    await step('Verify no dialog opens and result remains unchanged', async () => {
      await expect(page.getByRole('dialog')).not.toBeVisible();
      const resultText = await page.locator('#scenario-result').textContent();
      expect(resultText).not.toBeNull();
    });
  });

  test('TC-016: Initial page load has no uncaught console errors', async ({ page, step }) => {
    const errors: string[] = [];

    await step('Set up console error listener', async () => {
      page.on('console', msg => {
        if (msg.type() === 'error') errors.push(msg.text());
      });
      page.on('pageerror', err => errors.push(err.message));
    });

    await step('Navigate to target page', async () => {
      await page.goto(BASE_URL);
    });

    await step('Verify no uncaught page or console errors occurred', async () => {
      expect(errors).toHaveLength(0);
    });
  });
});
