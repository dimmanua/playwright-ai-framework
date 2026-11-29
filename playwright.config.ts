import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/generated',
  testIgnore: ['**/agent/output/**'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.QA_FACTORY_PLAYWRIGHT_JSON_REPORT
    ? [
        ['html'],
        ['json', { outputFile: process.env.QA_FACTORY_PLAYWRIGHT_JSON_REPORT }],
      ]
    : 'html',
  use: {
    baseURL: 'https://qaplayground.com',
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
