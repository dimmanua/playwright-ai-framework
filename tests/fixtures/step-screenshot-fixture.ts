import { test as base, TestInfo } from '@playwright/test';
import fs from 'fs';
import path from 'path';

export type StepFn = <T>(title: string, body: () => Promise<T>) => Promise<T>;

export const test = base.extend<{ step: StepFn }>({
  step: async ({ page }, use, testInfo: TestInfo) => {
    let stepIndex = 0;

    const stepWrapper: StepFn = async (title, body) => {
      return await base.step(title, async () => {
        try {
          return await body();
        } finally {
          stepIndex += 1;
          const safeTestName = testInfo.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50);
          const safeStepName = title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50);
          const fileName = `${String(stepIndex).padStart(2, '0')}_${safeStepName}.png`;

          // 1. Зберігаємо копію у структуровану папку для артефактів/AI-аналізу
          const outDir = path.join('artifacts', 'screenshots', safeTestName);
          fs.mkdirSync(outDir, { recursive: true });
          const filePath = path.join(outDir, fileName);

          const buffer = await page.screenshot({ path: filePath, fullPage: true });

          // 2. Прикріплюємо прямо до поточного кроку в Playwright HTML Report
          await testInfo.attach(`📸 ${stepIndex}. ${title}`, {
            body: buffer,
            contentType: 'image/png',
          });
        }
      });
    };

    await use(stepWrapper);
  },
});

export { expect } from '@playwright/test';