import * as fs from 'fs';

const spec = `import { expect, test } from '../../fixtures/input-fields-fixture';

test('Generated smoke test', async ({ inputFieldsPage }) => {
  await expect(inputFieldsPage.heading).toBeVisible();

  await inputFieldsPage.movieNameInput.fill('The Matrix');
  await inputFieldsPage.submitButton.click();

  await expect(inputFieldsPage.movieResult).toHaveText('You entered: The Matrix');
});
`;

fs.writeFileSync('agent/output/generated.spec.ts', spec);

console.log('✅ Generated compliant smoke test');