# AI QA Factory — Code Review Checklist

> **Purpose:** A comprehensive, codebase-specific checklist for reviewing code in the Playwright test automation framework. Each item includes prioritization, rationale, and framework-specific examples drawn from the actual codebase.
>
> **Scope:** Architecture, Page Objects, Fixtures, Test Generation, Test Isolation, Locator Strategy, Assertions, Screenshots, Flaky Test Prevention, Accessibility, AI Agent Integration, CI/CD, Documentation, Code Quality, Performance, Security, and Pre-Merge Verification.
>
> **Priority Legend:**
> - 🔴 **Critical** — Must pass; blocks merge if failing
> - 🟡 **Recommended** — Should pass; file issues for follow-up
> - 🟢 **Nice-to-Have** — Improves quality; track as technical debt

---

## Table of Contents

1. [Architecture & Framework Design](#1-architecture--framework-design)
2. [Playwright Configuration Management](#2-playwright-configuration-management)
3. [Page Object Model (POM) Quality](#3-page-object-model-pom-quality)
4. [Fixture Design & Composition](#4-fixture-design--composition)
5. [Test Generation Standards](#5-test-generation-standards)
6. [Test Isolation & Reliability](#6-test-isolation--reliability)
7. [Locator Strategy & Resilience](#7-locator-strategy--resilience)
8. [Assertions & Validation](#8-assertions--validation)
9. [Screenshot & Artifact Management](#9-screenshot--artifact-management)
10. [Flaky Test Detection & Prevention](#10-flaky-test-detection--prevention)
11. [Accessibility Testing](#11-accessibility-testing)
12. [AI Agent Integration](#12-ai-agent-integration)
13. [CI/CD & Pipeline Integration](#13-cicd--pipeline-integration)
14. [Documentation & Maintainability](#14-documentation--maintainability)
15. [Code Quality & Standards](#15-code-quality--standards)
16. [Performance & Resource Management](#16-performance--resource-management)
17. [Security & Data Privacy](#17-security--data-privacy)
18. [AI Framework Specific - Code Generation Quality](#18-ai-framework-specific---code-generation-quality)
19. [Pre-Merge Checklist & Summary](#19-pre-merge-checklist--summary)

---

## 1. Architecture & Framework Design

### 1.1 Multi-Agent Role Separation

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 1.1.1 | Each AI agent (QA Architect, Playwright Engineer, QA Reviewer, External Code Reviewer) has clearly delineated responsibilities with no overlap in output artifacts. | 🔴 Critical | |
| 1.1.2 | Agent handoffs are defined via explicit files or CLI parameters (e.g., `ask-qwen.ts` accepts `--task`, `--context`, `--summary`). | 🔴 Critical | |
| 1.1.3 | No agent performs a task outside its defined role (e.g., Playwright Engineer does not create test plans; QA Architect does not write code). | 🔴 Critical | |

**Review Guidance:** Verify that `prompts/qa-architect.prompt.md`, `prompts/playwright-engineer.prompt.md`, `prompts/qa-reviewer.prompt.md` each contain explicit "Do not" boundaries. The current framework enforces this via phrases like "Your job is implementation only" and "Do not perform QA analysis."

### 1.2 Pipeline Stage Integrity

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 1.2.1 | The pipeline stages (Discovery -> Architecture -> Validation -> Generation -> Execution -> Review -> Remediation) execute in strict sequential order with no skipped gates. | 🔴 Critical | |
| 1.2.2 | Each stage produces explicit output artifacts (e.g., `test-strategy.md`, `selectors.json`, `STATUS.md`) that serve as inputs to the next stage. | 🔴 Critical | |
| 1.2.3 | `STATUS.md` is updated at each stage to reflect current pipeline state and task progress. | 🟡 Recommended | |

**Framework-Specific Example:** The pipeline flow defined in `README.md` must match the actual execution order in `agent/run.ts` and `agent/ask-qwen.ts`. Any divergence is a Critical finding.

### 1.3 Modular Artifact Structure

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 1.3.1 | Each test module (e.g., `forms`, `input-fields`) has its own isolated artifact directory under `artifacts/<module>/` with subdirectories for `STATUS.md`, `test-plans/`, `test-cases/`, `reviews/`, and `tasks/`. | 🔴 Critical | |
| 1.3.2 | No cross-module file references exist (e.g., `forms-fixture.ts` must not import from `input-fields-fixture.ts`). | 🔴 Critical | |
| 1.3.3 | Module directories follow the naming convention: `test-<module>.*.spec.ts` for specs, `<module>-fixture.ts` for fixtures. | 🟡 Recommended | |

---

## 2. Playwright Configuration Management

### 2.1 `playwright.config.ts` Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 2.1.1 | All test files match the `testDir` glob pattern (e.g., `tests/generated/**/*.spec.ts`). No test files are outside the configured search path. | 🔴 Critical | |
| 2.1.2 | `use` object defines `viewport`, `screenshot` (on: `only-on-failure` or `on`), `trace`, and `actionTimeout` appropriately for the project's needs. | 🔴 Critical | |
| 2.1.3 | `retries` is configured (recommended: 1-2 for flaky test mitigation; 0 for CI-critical paths). | 🟡 Recommended | |
| 2.1.4 | `maxFailures` is set for CI stability (allows partial runs to complete). | 🟡 Recommended | |
| 2.1.5 | `projects` array defines at least `chromium` (or `webkit` if cross-browser is required). | 🔴 Critical | |
| 2.1.6 | `reporter` configuration includes `list` for console output and `html` for detailed reporting. | 🟡 Recommended | |
| 2.1.7 | `webServer` (if used) has a graceful shutdown configured and does not block test startup. | 🟡 Recommended | |

**Review Guidance:** Compare the actual `playwright.config.ts` against this checklist. Any missing critical configuration is a merge blocker.

### 2.2 Environment-Specific Configuration

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 2.2.1 | Base URL configuration supports environment switching (e.g., `process.env.BASE_URL` or separate config files). | 🟡 Recommended | |
| 2.2.2 | Windows-specific commands (`npm.cmd`, `npx.cmd`) are documented and used consistently (per `environment-rules.prompt.md`). | 🔴 Critical | |
| 2.2.3 | TypeScript target (`ES2022`), module (`CommonJS`), and strict mode settings in `tsconfig.json` are compatible with Playwright's runtime. | 🔴 Critical | |

---

## 3. Page Object Model (POM) Quality

### 3.1 Page Object Structure

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 3.1.1 | Every page object class has a `readonly page: Page` field injected via constructor. | 🔴 Critical | |
| 3.1.2 | All UI elements are exposed as `Locator` properties (not raw selectors). | 🔴 Critical | |
| 3.1.3 | Locators use the priority-ordered strategy: `getByRole` > `getByLabel` > `getByPlaceholder` > `getByTestId` > CSS selectors. | 🔴 Critical | |
| 3.1.4 | No raw XPath expressions are used when an alternative locator strategy exists. | 🟡 Recommended | |
| 3.1.5 | Page objects include a `goto()` method that navigates using a relative path (e.g., `this.page.goto('/practice/forms')`). | 🟡 Recommended | |
| 3.1.6 | Page objects do not contain assertions; they only expose actions and state queries. | 🔴 Critical | |

**Framework-Specific Example:** Review `pages/input-fields-page.ts` — it correctly uses `getByRole('textbox', { name: 'Movie name', exact: true })` and `getByTestId('result-s01')`. Verify new page objects follow this pattern.

### 3.2 Page Object Methods

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 3.2.1 | All public methods are `async` and return meaningful types (e.g., `Promise<void>`, `Promise<Locator>`). | 🔴 Critical | |
| 3.2.2 | Complex interactions (e.g., tab switching, multi-step workflows) are broken into reusable methods. | 🟡 Recommended | |
| 3.2.3 | No `page.` direct calls exist in page object methods; all interactions go through the injected `page` or `Locator` instances. | 🔴 Critical | |

**Review Guidance:** Check for anti-patterns like `page.locator('#some-id').click()` when `page.getByRole('button', { name: 'Submit' })` would be more resilient.

---

## 4. Fixture Design & Composition

### 4.1 Base Fixture Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 4.1.1 | `base-fixture.ts` extends `test` from `@playwright/test` and defines all shared setup/teardown logic. | 🔴 Critical | |
| 4.1.2 | Browser context is properly initialized and closed (no resource leaks). | 🔴 Critical | |
| 4.1.3 | Page navigation to base URL occurs in fixture setup before any test runs. | 🔴 Critical | |
| 4.1.4 | Fixture does not hardcode page-specific URLs; uses configurable base URL. | 🟡 Recommended | |

**Framework-Specific Example:** The current `base-fixture.ts` creates a Chromium browser context with `headless: true` and navigates to `process.env.BASE_URL || 'http://127.0.0.1:8080'`. Verify new fixtures follow this pattern.

### 4.2 Module-Specific Fixtures

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 4.2.1 | Each module has its own fixture (e.g., `forms-fixture.ts`, `input-fields-fixture.ts`) that extends the base fixture. | 🔴 Critical | |
| 4.2.2 | Module fixtures inject page objects via `this.page = new <PageClass>(this.page)` pattern. | 🔴 Critical | |
| 4.2.3 | Module fixtures do not duplicate browser context creation; they reuse the base fixture's context. | 🔴 Critical | |
| 4.2.4 | Fixtures with shared setup logic (e.g., `step-screenshot-fixture.ts`) are extracted and reused across modules. | 🟡 Recommended | |

### 4.3 Fixture Registration

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 4.3.1 | All fixtures are registered in `playwright.config.ts` `fixtures` section with correct types. | 🔴 Critical | |
| 4.3.2 | Fixture names follow PascalCase convention matching class names. | 🟡 Recommended | |
| 4.3.3 | No circular fixture dependencies exist (e.g., `forms-fixture` must not depend on `input-fields-fixture`). | 🔴 Critical | |

---

## 5. Test Generation Standards

### 5.1 Generated Test Structure

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 5.1.1 | Every generated test file follows the naming convention: `test-<module>.<functionality>.spec.ts`. | 🔴 Critical | |
| 5.1.2 | Each test file imports only its own fixture (e.g., `import { FormsFixture } from '../../fixtures/forms-fixture';`). | 🔴 Critical | |
| 5.1.3 | Tests use the `test('description', async ({ fixtureName }) => { ... })` pattern with typed fixture injection. | 🔴 Critical | |
| 5.1.4 | Each test has a unique, descriptive name that explains the scenario (e.g., `'should submit the form with all fields filled'`). | 🔴 Critical | |

### 5.2 Test Content Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 5.2.1 | Each test follows the Arrange-Act-Assert (AAA) pattern with clear section separation. | 🔴 Critical | |
| 5.2.2 | Tests interact with the application through Page Object methods, not raw Playwright calls. | 🔴 Critical | |
| 5.2.3 | Tests are self-contained and do not depend on execution order. | 🔴 Critical | |
| 5.2.4 | Tests do not use `setTimeout`, `waitForTimeout`, or any form of hardcoded sleep. | 🔴 Critical | |
| 5.2.5 | Tests use Playwright's built-in auto-waiting mechanisms (e.g., `waitForSelector`, `locator.waitFor()`). | 🔴 Critical | |
| 5.2.6 | Tests clean up any state they create (e.g., delete created records, clear forms). | 🟡 Recommended | |

**Framework-Specific Example:** Generated tests in `tests/generated/test-input-fields.*.spec.ts` use `await inputFieldsPage.submitPracticeForm()` and `await expect(...).toBeVisible()`. Verify new tests follow this pattern.

### 5.3 Test Data Management

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 5.3.1 | Test data is defined inline or in dedicated data files (no hardcoded values scattered in assertions). | 🟡 Recommended | |
| 5.3.2 | Sensitive data (passwords, tokens) is loaded from environment variables, not hardcoded. | 🔴 Critical | |
| 5.3.3 | Test data does not conflict with other tests (e.g., unique usernames, emails). | 🔴 Critical | |

---

## 6. Test Isolation & Reliability

### 6.1 Test Independence

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 6.1.1 | Each test can run independently of all other tests (no shared mutable state). | 🔴 Critical | |
| 6.1.2 | Tests do not rely on the order of execution (parallel or sequential). | 🔴 Critical | |
| 6.1.3 | Browser state from one test does not leak into another (cookies, localStorage, sessions). | 🔴 Critical | |
| 6.1.4 | Tests that modify application state include cleanup in `afterEach` or at the end of the test. | 🔴 Critical | |

### 6.2 Parallel Execution Readiness

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 6.2.1 | Tests are compatible with `--parallel` flag (no global state, no shared file handles). | 🟡 Recommended | |
| 6.2.2 | Tests do not depend on wall-clock timing or real-world time intervals. | 🔴 Critical | |
| 6.2.3 | Tests that require serial execution use `test.describe.serial()` explicitly. | 🟡 Recommended | |

### 6.3 Retry Strategy

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 6.3.1 | Tests that interact with external services (APIs, third-party pages) have appropriate retry logic. | 🟡 Recommended | |
| 6.3.2 | Retries do not mask underlying flakiness; flaky tests are fixed, not retried indefinitely. | 🔴 Critical | |

---

## 7. Locator Strategy & Resilience

### 7.1 Locator Priority Order

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 7.1.1 | `getByRole` is preferred for interactive elements (buttons, links, headings, lists). | 🔴 Critical | |
| 7.1.2 | `getByLabel` is used for form inputs associated with `<label>` elements. | 🔴 Critical | |
| 7.1.3 | `getByPlaceholder` is used when no label exists but placeholder text is stable. | 🟡 Recommended | |
| 7.1.4 | `getByTestId` is used when no accessible alternative exists (requires `data-testid` attributes in the app). | 🟡 Recommended | |
| 7.1.5 | `getByText` is used for static text content (headings, paragraphs, span text). | 🟡 Recommended | |
| 7.1.6 | CSS selectors (`locator()`) are used only as a last resort when no semantic locator exists. | 🟡 Recommended | |
| 7.1.7 | XPath selectors are avoided unless absolutely necessary for complex DOM traversal. | 🟡 Recommended | |

**Framework-Specific Example:** `input-fields-page.ts` uses `getByRole('textbox', { name: 'Movie name', exact: true })` for inputs and `getByTestId('result-s01')` for dynamic results. This follows the priority order correctly.

### 7.2 Locator Resilience

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 7.2.1 | Locators do not depend on dynamic IDs (e.g., `id="item-12345"`). | 🔴 Critical | |
| 7.2.2 | Locators do not depend on CSS classes used for styling (classes may change). | 🔴 Critical | |
| 7.2.3 | Locators are resilient to DOM structure changes (no deep XPath like `/div/div[3]/span`). | 🔴 Critical | |
| 7.2.4 | Locator strings are stable across internationalization (i18n) where applicable. | 🟡 Recommended | |

---

## 8. Assertions & Validation

### 8.1 Assertion Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 8.1.1 | All assertions use Playwright's `expect()` from `@playwright/test` (not `chai`, `assert`, or custom helpers). | 🔴 Critical | |
| 8.1.2 | Assertions use explicit matchers (`toBeVisible()`, `toBeChecked()`, `toHaveText()`, `toBeEnabled()`) rather than truthy checks. | 🔴 Critical | |
| 8.1.3 | Text assertions use exact values or `.toContain()` rather than `.toEqual()` for partial matches. | 🟡 Recommended | |
| 8.1.4 | Assertions verify both positive and negative outcomes (e.g., success message appears; error message does not appear). | 🔴 Critical | |
| 8.1.5 | Assertions check the final user-visible state, not just network responses or intermediate states. | 🔴 Critical | |

### 8.2 Assertion Best Practices

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 8.2.1 | No assertions are placed inside `setTimeout` or async callbacks without proper waiting. | 🔴 Critical | |
| 8.2.2 | Multiple assertions on the same element are combined using a single assertion call where possible. | 🟡 Recommended | |
| 8.2.3 | Custom assertion messages are provided for complex assertions to aid debugging. | 🟡 Recommended | |

**Framework-Specific Example:** The current tests use `await expect(page.getByTestId('result-s01')).toContainText('Movie name')` and `await expect(page.getByRole('textbox', { name: 'Movie name' })).toBeVisible()`. Verify new assertions follow this pattern.

---

## 9. Error Handling & Debugging

### 9.1 Test Error Handling

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 9.1.1 | Tests use `try/catch` with `expect.soft()` for non-fatal error scenarios (e.g., form validation errors). | 🟡 Recommended | |
| 9.1.2 | No silent failures exist (e.g., empty `catch` blocks, swallowed promises). | 🔴 Critical | |
| 9.1.3 | Error messages in tests are descriptive and include context (page URL, element state). | 🟡 Recommended | |

### 9.2 Debugging Support

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 9.2.1 | `test.debug()` or `test.fixme()` is removed before merge (not left as permanent state). | 🔴 Critical | |
| 9.2.2 | Screenshot capture (`page.screenshot()`) is used for complex UI flows where visual debugging helps. | 🟡 Recommended | |
| 9.2.3 | Traces are enabled for CI runs (via `trace: 'on-first-retry'` or `trace: 'retain-on-failure'`). | 🟡 Recommended | |
| 9.2.4 | Video recording is enabled for CI (`video: 'on-first-retry'`) to aid in debugging flaky tests. | 🟡 Recommended | |

### 9.3 Playwright Inspector Compatibility

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 9.3.1 | Tests can be debugged via `npx playwright test --debug` without errors. | 🟡 Recommended | |
| 9.3.2 | No custom browser devtools protocol overrides interfere with inspector mode. | 🟡 Recommended | |

---

## 10. Code Quality & Standards

### 10.1 Code Style

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 10.1.1 | All code follows the project's ESLint/Prettier rules (run `npm run lint` before submitting). | 🔴 Critical | |
| 10.1.2 | No `any` types are used in new code; proper TypeScript types are defined. | 🟡 Recommended | |
| 10.1.3 | No `console.log` statements remain in production code (use a logging library or remove). | 🟡 Recommended | |
| 10.1.4 | Code is formatted consistently (run `npm run format` or Prettier before committing). | 🔴 Critical | |

### 10.2 Naming Conventions

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 10.2.1 | Page object classes use PascalCase with `Page` suffix (e.g., `InputFieldsPage`). | 🔴 Critical | |
| 10.2.2 | Fixture classes use PascalCase with `Fixture` suffix (e.g., `InputFieldsFixture`). | 🔴 Critical | |
| 10.2.3 | Test files use kebab-case with `.spec.ts` extension (e.g., `test-input-fields.spec.ts`). | 🔴 Critical | |
| 10.2.4 | Helper/utility functions use camelCase (e.g., `fillForm`, `submitPracticeForm`). | 🟡 Recommended | |

### 10.3 Documentation

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 10.3.1 | Page object classes have JSDoc comments describing the page they represent. | 🟡 Recommended | |
| 10.3.2 | Complex test scenarios have inline comments explaining the "why" (not the "what"). | 🟡 Recommended | |
| 10.3.3 | Public methods in page objects have JSDoc comments describing parameters and return values. | 🟡 Recommended | |

---

## 11. Performance & Resource Management

### 11.1 Test Performance

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 11.1.1 | Tests do not perform unnecessary navigation (reuse current page state where possible). | 🟡 Recommended | |
| 11.1.2 | Tests close unnecessary browser tabs/popups before proceeding to reduce resource usage. | 🟡 Recommended | |
| 11.1.3 | `page.waitForLoadState()` is used with specific states (`networkidle`, `domcontentloaded`) instead of generic waits. | 🟡 Recommended | |
| 11.1.4 | Multiple independent API calls or locators are batched where possible (e.g., `Promise.all`). | 🟡 Recommended | |

### 11.2 Resource Cleanup

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 11.2.1 | Browser contexts are properly closed after tests (handled by Playwright's fixture lifecycle). | 🔴 Critical | |
| 11.2.2 | File handles, network connections, and timers are cleaned up in `afterEach` or `afterAll`. | 🟡 Recommended | |
| 11.2.3 | No memory leaks exist in page objects (e.g., event listeners not removed). | 🟡 Recommended | |

---

## 12. Security & Data Privacy

### 12.1 Credential Management

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 12.1.1 | No hardcoded passwords, API keys, or tokens in test code. | 🔴 Critical | |
| 12.1.2 | Credentials are loaded from environment variables or a secrets manager. | 🔴 Critical | |
| 12.1.3 | `.env` file is listed in `.gitignore` and not committed to version control. | 🔴 Critical | |

### 12.2 Data Handling

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 12.2.1 | Test data that resembles PII (personal identifiable information) is anonymized or synthetic. | 🔴 Critical | |
| 12.2.2 | Screenshots and traces do not capture sensitive data (passwords, credit cards, tokens). | 🔴 Critical | |
| 12.2.3 | Network requests containing sensitive data are masked in test reports. | 🟡 Recommended | |

---

## 13. Accessibility Testing

### 13.1 Accessibility Checks

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 13.1.1 | Tests verify that `getByRole` locators are used (which inherently prefer accessible elements). | 🟡 Recommended | |
| 13.1.2 | Interactive elements have associated ARIA labels or visible text. | 🟡 Recommended | |
| 13.1.3 | Form inputs have associated `<label>` elements or `aria-label` attributes. | 🟡 Recommended | |
| 13.1.4 | Color contrast and visual indicators are verified for important UI elements. | 🟡 Recommended | |

### 13.2 Accessibility Tools Integration

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 13.2.1 | Axe-core or equivalent accessibility testing tool is integrated into the test suite. | 🟡 Recommended | |
| 13.2.2 | Accessibility checks run as part of the CI pipeline (not just locally). | 🟡 Recommended | |

---

## 14. AI Framework Specific - Code Generation Quality

### 14.1 Generated Code Review

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 14.1.1 | AI-generated tests are reviewed for correctness (not blindly accepted). | 🔴 Critical | |
| 14.1.2 | AI-generated locators use the correct Playwright locator priority order. | 🔴 Critical | |
| 14.1.3 | AI-generated assertions match the actual application behavior and state. | 🔴 Critical | |
| 14.1.4 | AI-generated code follows the project's naming conventions and patterns. | 🔴 Critical | |

### 14.2 AI-Generated POM Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 14.2.1 | AI-generated page objects have clear method names that describe the action performed. | 🔴 Critical | |
| 14.2.2 | AI-generated page objects do not include assertions (POMs should only encapsulate interactions). | 🔴 Critical | |
| 14.2.3 | AI-generated page objects use consistent locator strategies (no mix of `locator()`, `getByRole`, etc. for the same element type). | 🟡 Recommended | |
| 14.2.4 | AI-generated page objects include proper TypeScript types for all method parameters and return values. | 🔴 Critical | |

### 14.3 AI-Generated Test Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 14.3.1 | AI-generated tests follow the Arrange-Act-Assert (AAA) pattern. | 🔴 Critical | |
| 14.3.2 | AI-generated tests use fixtures correctly (no manual `new Page()` or browser creation). | 🔴 Critical | |
| 14.3.3 | AI-generated tests do not use hardcoded delays (`setTimeout`, `waitFor` with arbitrary timeouts). | 🔴 Critical | |
| 14.3.4 | AI-generated tests are self-contained and do not depend on external setup. | 🔴 Critical | |

### 14.4 AI Prompt Quality

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 14.4.1 | Prompts used for AI code generation are documented and reusable. | 🟡 Recommended | |
| 14.4.2 | Prompts include context about the target page, expected behavior, and locator preferences. | 🟡 Recommended | |
| 14.4.3 | Generated code is validated against this checklist before merging. | 🔴 Critical | |

---

## 15. Pre-Merge Checklist & Summary

### 15.1 Final Verification Checklist

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 15.1.1 | All critical (🔴) checklist items pass. | 🔴 Critical | |
| 15.1.2 | All recommended (🟡) checklist items are addressed or explicitly deferred with justification. | 🟡 Recommended | |
| 15.1.3 | `npm test` passes locally with no errors or failures. | 🔴 Critical | |
| 15.1.4 | `npm run lint` passes with no errors. | 🔴 Critical | |
| 15.1.5 | New test files are added to the correct CI configuration (e.g., `playwright.config.ts` testDir). | 🔴 Critical | |
| 15.1.6 | Screenshots/video artifacts are cleaned up (not committed to repo). | 🔴 Critical | |
| 15.1.7 | Test runs reliably in CI (not just locally). | 🔴 Critical | |

### 15.2 Reviewer Sign-Off

| # | Check | Priority | Status |
|---|-------|----------|--------|
| 15.2.1 | Reviewer has verified at least one test runs successfully in the browser. | 🟡 Recommended | |
| 15.2.2 | Reviewer has confirmed POM methods are meaningful and not just pass-throughs. | 🔴 Critical | |
| 15.2.3 | Reviewer has confirmed no sensitive data is captured in test artifacts. | 🔴 Critical | |

---

*Document version: 1.0 | Last updated: 2026-01-01 | Based on Playwright AI framework conventions and best practices.*