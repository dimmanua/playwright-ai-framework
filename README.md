# AI QA Factory

An autonomous AI-driven QA platform built on top of Playwright, Jira, and local LLMs.

The project continuously evolves from a traditional test automation framework into a controlled autonomous QA system capable of:

- Discovering target applications
- Designing test strategies
- Generating Playwright tests with AI
- Executing tests automatically
- Performing QA reviews
- Creating remediation tasks
- Self-healing defects through AI-generated fixes
- Synchronizing execution state with Jira
- Enforcing validation and safety gates

---

# Current Status

**Production Readiness**

✅ Ready for Controlled Autonomous Operation

The platform has been validated through live Jira, Playwright, and Ollama/Qwen execution workflows.

Validated capabilities include:

- Jira synchronization
- Test Case deduplication
- Workflow state persistence
- Workflow resumption
- QA Review synchronization
- Remediation synchronization
- Retry limits and escalation
- Generated Code Validation
- Behavioral Validation
- Autonomous remediation lifecycle
- Done Gate enforcement

---

# Architecture

```text
Jira Ticket
    ↓
Discovery
    ↓
QA Strategy
    ↓
Test Case Design
    ↓
Validation
    ↓
Qwen Test Generation
    ↓
Generated Code Validation
    ↓
Behavioral Validation
    ↓
Playwright Execution
    ↓
QA Review
    ↓
Remediation Creation
    ↓
Autonomous Remediation
    ↓
Verification
    ↓
Jira Synchronization
```

---

# Core Components

## Jira Integration

The platform treats Jira as the source of truth.

Features:

- Parent ticket synchronization
- Test Case generation
- QA Review generation
- Remediation issue generation
- Jira linking
- Jira execution reporting
- Workflow-state persistence

---

## Discovery Engine

Discovery stages analyze target applications before test generation.

Components:

```text
agent/site-analyzer.ts
agent/selector-analyzer.ts
agent/smoke-test.ts
```

Outputs:

- Page inventory
- Locator inventory
- Navigation structure
- Element metadata

---

## AI Test Generation

Playwright tests are generated using a local LLM.

Current model:

```text
qwen3.6:35b-a3b-coding-mtp-q4_K_M
```

Execution path:

```powershell
npx.cmd ts-node agent/ask-qwen.ts
```

Model runtime:

```text
Ollama
```

Generated tests are stored under:

```text
tests/generated/
```

---

## Generated Code Validation

Before execution, generated code must pass:

- TypeScript validation
- Import validation
- Fixture validation
- Structure validation
- Assertion validation

Invalid code never reaches Playwright.

---

## Behavioral Validation

Behavioral Validation prevents syntactically valid but behaviorally incorrect tests.

Examples:

- Non-existent locator
- Invalid control reference
- Missing page element
- Discovery mismatch

Execution flow:

```text
Generated Code Validation
        ↓
Behavioral Validation
        ↓
Playwright
```

---

## Playwright Execution

Framework capabilities:

- Parallel execution
- Screenshots
- HTML reports
- Workflow-state tracking
- Jira synchronization

Execution:

```powershell
npx.cmd playwright test
```

---

## QA Review System

Generated suites undergo automated review.

Artifacts include:

```text
reviews/
```

Outputs:

- Findings
- Quality recommendations
- Remediation candidates

---

## Autonomous Remediation

The platform can automatically remediate selected findings.

Workflow:

```text
Review Finding
        ↓
Remediation Issue
        ↓
Qwen
        ↓
Code Change
        ↓
Validation
        ↓
Playwright
        ↓
Jira Done
```

Successful autonomous remediation has been validated through live execution.

---

# Workflow State Engine

Persistent workflow state enables recovery after interruptions.

Location:

```text
artifacts/<ticket>/workflow-state.json
```

Capabilities:

- Resume support
- Retry tracking
- Escalation tracking
- Stage persistence
- Auditability

---

# Safety Mechanisms

## Deduplication

Prevents duplicate:

- Test Cases
- Reviews
- Remediation issues
- Jira links

---

## Done Gate

Parent items cannot transition to Done while unresolved remediation work exists.

Override support exists for audited exceptions.

---

## Escalation

Failed remediation automatically escalates after configurable retry limits.

Default:

```text
MAX_REMEDIATION_ATTEMPTS = 5
```

---

## Repository Locking

Prevents conflicting remediation execution.

---

# Project Structure

```text
playwright-ai-framework
│
├── agent/
│   ├── ask-qwen.ts
│   ├── site-analyzer.ts
│   ├── selector-analyzer.ts
│   └── smoke-test.ts
│
├── artifacts/
│
├── prompts/
│
├── tests/
│   ├── fixtures/
│   └── generated/
│
├── jira-pipeline.ts
├── workflow-state.ts
└── README.md
```

---

# Common Commands

Prepare Jira ticket:

```powershell
npm.cmd run jira:prepare
```

Execute workflow:

```powershell
npm.cmd run jira:execute
```

Run Playwright:

```powershell
npx.cmd playwright test
```

TypeScript validation:

```powershell
npx.cmd tsc --noEmit
```

---

# Validation Status

Validated Live:

✅ Jira

✅ Playwright

✅ Ollama

✅ Qwen

✅ Behavioral Validation

✅ Generated Code Validation

✅ Done Gate

✅ Autonomous Remediation

✅ Workflow Resume

✅ State Persistence

✅ Escalation

---

# Roadmap

## Hardening & Operational Excellence

Planned improvements:

- Workflow-state consistency
- Repository lock live validation
- Jira artifact idempotency
- Failure reporting standardization
- Advanced behavioral reasoning
- Multi-step workflow validation
- Cross-browser autonomous execution

---

# License

MIT

---

# Vision

The long-term goal is to evolve from traditional test automation toward a controlled autonomous QA platform capable of discovering, generating, validating, repairing, and maintaining automated tests with minimal human intervention while preserving traceability, governance, and operational safety.