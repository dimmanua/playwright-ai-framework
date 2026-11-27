Coding Standards
Language
TypeScript only
Strict mode enabled
Playwright
Use Playwright Test
Avoid hardcoded waits
Avoid page.waitForTimeout()
Locators Priority
getByRole()
getByLabel()
getByPlaceholder()
getByTestId()
CSS selectors
Assertions
Every test must contain assertions
Action-only tests are forbidden
Architecture
Page Object Model required
Reusable fixtures required
Shared code must be extracted
Naming
Spec files:

*.spec.ts

Page Objects:

*Page.ts

Fixtures:

*-fixture.ts

AI Generated Code
Must pass QA review
Must not contain compilation errors
Must not contain disabled tests