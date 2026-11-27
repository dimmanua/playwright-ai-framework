# AI QA Factory — Autonomous Playwright Test Automation Framework

An autonomous AI-driven QA pipeline for website discovery, test design, **Playwright (TypeScript)** end-to-end test generation, test execution, dual code review, and atomic defect remediation without manual prompt copy-pasting.

---

## 🎯 What the Project Does

1. **Discovers Target Pages Automatically** — inspects DOM structure, interactive controls, selectors, and visual captures.
2. **Designs QA Artifacts** — generates test strategy, test plan, detailed test cases (`TC-001`..`TC-XXX`), and a coverage matrix mapping UI elements to test scenarios.
3. **Generates Typed Playwright Tests** — creates modular fixtures (`tests/fixtures/`) and spec files (`tests/generated/`) where each step captures automatic screenshots for reporting.
4. **Runs Tests & Performs Dual Code Review** — validates scenario coverage, resilient locators (`getByRole`, `getByLabel`, `getByPlaceholder`), absence of anti-patterns, and runtime execution results.
5. **Remediates Issues Sequentially** — breaks review and execution findings into atomic tasks (`QA-001`, `QA-002`...) and dispatches them one by one to a local coding model, re-running tests after each fix.

---

## 🧠 Architecture & AI Agent Roles

The framework uses a hybrid multi-agent workflow: **GitHub Copilot (Agent Mode)** acts as orchestrator, architect, and reviewer, while a local **Qwen (`qwen3.6:35b-a3b-coding-mtp-q4_K_M`)** model served via **Ollama** acts as Playwright test engineer. Handoffs run automatically over CLI through `agent/ask-qwen.ts`.

| Role | Executor | Responsibilities |
| :--- | :--- | :--- |
| **🔵 QA Architect & Orchestrator** | GitHub Copilot (Agent Mode) | Analyzes `site-map.json` and `selectors.json`, authors `test-strategy.md`, `test-plan.md`, `test-cases.md`, and `coverage-matrix.md`, coordinates stages, and updates `STATUS.md`. |
| **🟢 Playwright Engineer** | Local Qwen 35B (`Ollama` via `agent/ask-qwen.ts`) | Implements fixtures, helpers/page objects, and `.spec.ts` suites strictly mapped to `TC-XXX`, and executes atomic `QA-XXX` fixes. |
| **🟣 QA Reviewer** | GitHub Copilot | Validates test cases (Gate 3) and performs internal code review for `TC-XXX` alignment and Playwright best practices. |
| **🟠 External Code Reviewer** | GitHub Copilot (independent review pass) | Audits locator resilience, assertion quality, maintainability, and compiles `remediation-backlog.md`. |

---

## 🔄 End-to-End Autonomous Pipeline

```text
[Target URL]
     │
     ▼
1. Site & Selector Discovery (site-analyzer.ts, selector-analyzer.ts, smoke-test.ts)
     │
     ▼
2. QA Architecture & Test Design ──► test-strategy.md, test-plan.md, test-cases.md, coverage-matrix.md
     │
     ▼
3. Test Case Validation Gate ──────► test-case-validation.md
     │
     ▼
4. Automated Test Generation ──────► agent/ask-qwen.ts (Ollama Qwen) ──► tests/fixtures/ + tests/generated/
     │
     ▼
5. Playwright Execution ───────────► npx.cmd playwright test + per-step screenshots
     │
     ▼
6. Dual Code Review & Remediation ─► QA-001..QA-XXX ──► ask-qwen.ts (one task at a time) ──► Re-test
```

---

## 📂 Project Structure

```text
playwright-ai-framework/
├── agent/                          # Site discovery tools and local LLM bridge
│   ├── ask-qwen.ts                 # CLI bridge to invoke Ollama (Qwen) and write generated files
│   ├── environment-doctor.ts       # Environment health checks (Node, Playwright, browsers)
│   ├── site-analyzer.ts            # Page structure and visual state capture
│   ├── selector-analyzer.ts        # Interactive element selector extraction and analysis
│   ├── smoke-test.ts               # Quick availability check for target URLs
│   ├── run.ts                      # Analyzer runner entry point
│   └── output/                     # Discovery outputs (site-map.json, selectors.json, screenshots)
├── artifacts/                      # Per-module QA artifacts (e.g., artifacts/forms/)
│   └── <module>/
│       ├── STATUS.md               # Live pipeline stage and task tracker
│       ├── test-plans/             # Test strategy and test plan documents
│       ├── test-cases/             # Detailed test cases (TC-XXX) and coverage matrix
│       ├── reviews/                # Validation, test execution, and dual code review reports
│       └── tasks/                  # Atomic remediation tasks (QA-001.md, QA-002.md...)
├── prompts/                        # Role instructions and governance prompts
│   ├── environment-rules.prompt.md
│   ├── qa-architect.prompt.md
│   ├── playwright-engineer.prompt.md
│   ├── qa-reviewer.prompt.md
│   ├── external-code-reviewer.prompt.md
│   └── website-analysis-request.md
├── tests/
│   ├── fixtures/
│   │   ├── step-screenshot-fixture.ts  # Base fixture: automatic per-step screenshot capture & report attachment
│   │   └── <module>-fixture.ts         # Feature-specific fixtures and helpers
│   └── generated/
│       └── test-<module>.*.spec.ts     # Generated Playwright test specs
├── docs/                           # Architecture notes and coding standards
└── playwright.config.ts            # Playwright runner configuration
```

---

## ⚙️ Prerequisites & Environment Setup

* **OS:** Windows (PowerShell)
* **Node.js** with dependencies installed (`npm.cmd install`)
* **Playwright Browsers** (`npx.cmd playwright install`)
* **Ollama** running locally on `http://localhost:11434` with the target model pulled:
  ```powershell
  ollama pull qwen3.6:35b-a3b-coding-mtp-q4_K_M
  ```
* **VS Code** with **GitHub Copilot Chat (Agent Mode)** enabled

> **Windows PowerShell Note:** Explicit `npm.cmd` and `npx.cmd` commands are used instead of bare `npm`/`npx` to avoid PowerShell script/alias issues.

---

## 🚀 Quick Start

### 1. Install dependencies and browsers
```powershell
npm.cmd install
npx.cmd playwright install
```

### 2. Verify environment
```powershell
npx.cmd ts-node agent/environment-doctor.ts
```

### 3. Run Playwright tests and view the HTML report
```powershell
npx.cmd playwright test --reporter=list
npx.cmd playwright show-report
```

### 4. Invoke local Qwen directly for a specific task (optional)
```powershell
npx.cmd ts-node agent/ask-qwen.ts --task artifacts/forms/tasks/QA-001.md --context tests/fixtures/forms-fixture.ts --summary artifacts/forms/tasks/QA-001-summary.md
```