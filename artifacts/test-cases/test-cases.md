# Test Cases — QA Playground Input Fields

**Prepared:** 2026-11-26  
**Target:** `https://qaplayground.com/practice/input-fields`

## Baseline and conventions

The live page was inspected on 2026-11-26. Expected visible text below records that runtime baseline; it is not an approved product contract. Accessible names and stable IDs are taken from `agent/output/selectors.json`. No automation is defined for TC-018 because product constraints are unknown.

### TC-001 — Load the Input Fields page

**Priority:** P1 · **Type:** Functional / positive

1. Navigate to the target page.
2. Inspect the page title, main heading, and selected Practice tab.

**Expected:** The title contains “Input Field Automation Practice”; the matching main heading, Practice tab panel, and movie input are visible.

### TC-002 — Submit a typical movie name

**Priority:** P1 · **Type:** Functional / positive

1. Enter `The Matrix` in “Movie name”.
2. Select Submit.

**Expected:** The movie scenario displays `You entered: The Matrix`.

### TC-003 — Submit an empty movie-name field

**Priority:** P2 · **Type:** Negative / validation

1. Leave “Movie name” empty.
2. Select Submit.

**Expected:** The movie scenario displays `Please type a movie name first`; no success result is shown for an empty value.

### TC-004 — Submit whitespace-only movie-name input

**Priority:** P2 · **Type:** Negative / validation

1. Enter three spaces in “Movie name”.
2. Select Submit.

**Expected:** The movie scenario displays `Please type a movie name first`; whitespace-only input is not treated as a successful movie name.

### TC-005 — Submit one-character and long movie names

**Priority:** P2 · **Type:** Boundary

1. Submit `M` and verify the result includes the exact value.
2. Submit a synthetic 256-character string.
3. Verify the input retains all 256 characters, the result echoes all 256 characters, and the page remains usable.

**Expected:** The short and long values are echoed exactly. The long value is not silently truncated in the input or result; no maximum length is asserted because none is documented.

### TC-006 — Submit Unicode and punctuation

**Priority:** P2 · **Type:** Boundary / functional

1. Enter `Amélie — 東京!`.
2. Select Submit.

**Expected:** The result displays `You entered: Amélie — 東京!` without loss or corruption.

### TC-007 — Enter append text and press Tab

**Priority:** P1 · **Type:** Functional / keyboard

1. Record the initial value of “Append text and press Tab” (the current page seeds it as `Avengers`).
2. Append the distinct suffix ` suffix` without discarding the initial value.
3. Press Tab once.

**Expected:** The input and “Current value” display contain the initial value followed by ` suffix` (`Avengers suffix` with the current seed), and keyboard focus advances from the input.

### TC-008 — Read the current field value

**Priority:** P1 · **Type:** Functional / positive

1. Record the value of “Field with a value to read”.
2. Select Read Value.

**Expected:** The output reads `Value: <source value>`; with the current seeded value, `Value: The Matrix`.

### TC-009 — Clear a populated field

**Priority:** P1 · **Type:** Functional / positive

1. Enter `clear-me-test` in “Field to clear”.
2. Select Clear.
3. Check that the Read Value field is unchanged.

**Expected:** “Field to clear” is empty and its status reads `Field cleared ✓`; the unrelated Read Value input is not cleared.

### TC-010 — Clear an already-empty field

**Priority:** P2 · **Type:** Negative / idempotence

1. Empty “Field to clear”.
2. Select Clear again.

**Expected:** The input remains empty and the page remains usable; no unrelated field changes.

### TC-011 — Verify disabled input without interacting

**Priority:** P1 · **Type:** State / accessibility

1. Inspect “Disabled input” and its disabled state.
2. Do not focus, click, or type into it.

**Expected:** The input is exposed as disabled; its value/state may be read without interaction.

### TC-012 — Verify Read Value input is readonly and preserves its value

**Priority:** P1 · **Type:** State / negative

1. Record the initial value of “Field with a value to read”.
2. Verify it is readonly.
3. Attempt normal keyboard text input.
4. Re-read the value.

**Expected:** The field remains readonly and unchanged.

### TC-013 — Verify the separate readonly input

**Priority:** P1 · **Type:** State / negative

1. Record the initial value of “Readonly input”.
2. Verify it is readonly.
3. Attempt normal keyboard text input.
4. Re-read the value.

**Expected:** The field remains readonly and unchanged.

### TC-014 — Switch between Practice, Test Cases, and Learn tabs

**Priority:** P2 · **Type:** Functional / accessibility

1. Select Test Cases, Learn, then Practice.
2. Verify each selected tab’s `aria-selected` state and associated tab panel.

**Expected:** The chosen tab is selected, its matching panel is visible, and the Practice panel can be returned to.

### TC-015 — Verify keyboard access and visible focus

**Priority:** P2 · **Type:** Usability / accessibility

1. Use Tab from the page start to reach enabled controls, including the movie input.
2. Verify focus is on the expected enabled control and is visibly indicated.
3. Do not attempt to interact with the disabled input.

**Expected:** Keyboard focus advances through enabled controls and remains visible; the disabled input is not activated.

### TC-016 — Verify narrow-viewport usability

**Priority:** P2 · **Type:** Responsive / UI

1. Set the viewport to 375 × 667.
2. Verify the movie input and Submit button are visible and usable.
3. Check that the page has no horizontal overflow.

**Expected:** Controls remain visible and usable without horizontal page overflow or clipped primary content.

### TC-017 — Verify accessible names, roles, and states

**Priority:** P2 · **Type:** Accessibility

1. Inspect the accessible names of the six scenario inputs and Submit, Read Value, and Clear buttons.
2. Inspect Practice, Test Cases, and Learn tab roles and selected state.
3. Inspect native disabled/readonly states.

**Expected:** Inputs and actions have meaningful names and appropriate roles; selected, disabled, and readonly states are programmatically exposed.

### TC-018 — Confirm required-field and length constraints

**Priority:** P2 · **Type:** Requirements / validation · **Status:** Blocked

1. Obtain product-owner confirmation of whether a field is required or length-constrained.
2. Compare the confirmed contract with the live attributes and validation behavior.

**Expected:** Behavior matches confirmed requirements. The supplied artifacts report no required controls and no maximum length; this case must remain blocked until the contract is known and is not automated.
