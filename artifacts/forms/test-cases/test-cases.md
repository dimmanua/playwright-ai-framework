# Forms Practice Test Cases

## TC-001 — Login accepts a valid email and password
**Preconditions:** Page loaded at `/practice/forms`; login form reset.
**Steps:** Enter `qa.user@example.com` in `#login-email`; enter `Secure123` in `#login-password`; click `#loginSubmitBtn`.
**Expected:** A success state or success message is presented without validation errors.
**Mapped selectors:** `#login-email`, `#login-password`, `#loginSubmitBtn`

## TC-002 — Login rejects malformed email
**Steps:** Enter `not-an-email` in `#login-email`; enter `Secure123` in `#login-password`; click `#loginSubmitBtn`.
**Expected:** Login is not successful and an email validation/error state is visible.
**Mapped selectors:** `#login-email`, `#login-password`, `#loginSubmitBtn`

## TC-003 — Login required fields are validated
**Steps:** Leave `#login-email` and `#login-password` empty; click `#loginSubmitBtn`.
**Expected:** Required-field validation is shown and no login success occurs.
**Mapped selectors:** `#login-email`, `#login-password`, `#loginSubmitBtn`

## TC-004 — Login reset clears credentials
**Steps:** Fill both login fields; click `#loginResetBtn`.
**Expected:** Both login fields are empty.
**Mapped selectors:** `#login-email`, `#login-password`, `#loginResetBtn`

## TC-005 — Personal details accept valid values
**Steps:** Fill first name, last name, phone `1234567890`, DOB `1990-01-15`; select `#gender-male`; click `#personalSubmitBtn`.
**Expected:** Personal-details success state is displayed and fields retain valid values.
**Mapped selectors:** `#firstName`, `#lastName`, `#phone`, `#dob`, `#gender-male`, `#personalSubmitBtn`

## TC-006 — Personal details require all mandatory fields
**Steps:** Leave all personal-detail fields unselected and empty; click `#personalSubmitBtn`.
**Expected:** Required validation is shown and the form remains unsuccessful.
**Mapped selectors:** `#firstName`, `#lastName`, `#phone`, `#dob`, gender radios, `#personalSubmitBtn`

## TC-007 — Phone rejects fewer than ten digits
**Steps:** Fill valid names/DOB/gender; enter `12345` in `#phone`; submit.
**Expected:** Phone validation is shown and details are not submitted successfully.
**Mapped selectors:** `#phone`, `#personalSubmitBtn`

## TC-008 — Personal gender radios are mutually exclusive
**Steps:** Select Male, then Female, then Other.
**Expected:** Only the most recently selected gender radio remains checked.
**Mapped selectors:** `#gender-male`, `#gender-female`, `#gender-other`

## TC-009 — Personal details reset clears every field
**Steps:** Fill all personal fields and select a gender; click the Personal Details Reset button.
**Expected:** Text/date fields are empty and no gender radio is checked.
**Mapped selectors:** `#firstName`, `#lastName`, `#phone`, `#dob`, gender radios, Personal Details reset button

## TC-010 — Address accepts valid country, city, and optional bio
**Steps:** Select `United States` in `#country`; enter `Austin` in `#city`; enter `QA automation engineer` in `#bio`; click `#addressSubmitBtn`.
**Expected:** Address success state is displayed.
**Mapped selectors:** `#country`, `#city`, `#bio`, `#addressSubmitBtn`

## TC-011 — Address requires country and city
**Steps:** Leave `#country` and `#city` empty; click `#addressSubmitBtn`.
**Expected:** Required validation appears for country/city and no success occurs.
**Mapped selectors:** `#country`, `#city`, `#addressSubmitBtn`

## TC-012 — Address optional bio accepts special text
**Steps:** Select a country and enter a city; enter `Tester & traveler — 東京` in `#bio`; submit.
**Expected:** Submission succeeds and the bio text is retained or accepted.
**Mapped selectors:** `#country`, `#city`, `#bio`, `#addressSubmitBtn`

## TC-013 — Address reset clears all address fields
**Steps:** Fill/select country, city, and bio; click the Address Reset button.
**Expected:** Country/city/bio are cleared or reset to placeholders.
**Mapped selectors:** `#country`, `#city`, `#bio`, Address Reset button

## TC-014 — Interests accept at least one selection
**Steps:** Check `#interest-playwright` and `#interest-cypress`; click `#interestsSubmitBtn`.
**Expected:** Interests submission succeeds and selected states remain checked.
**Mapped selectors:** `#interest-playwright`, `#interest-cypress`, `#interestsSubmitBtn`

## TC-015 — Interests require a selection
**Steps:** Leave every interest unchecked; click `#interestsSubmitBtn`.
**Expected:** Required-interest validation appears and submission does not succeed.
**Mapped selectors:** `#interest-selenium`, `#interest-playwright`, `#interest-cypress`, `#interest-appium`, `#interest-jest`, `#interestsSubmitBtn`

## TC-016 — Interests reset clears all checkboxes
**Steps:** Check multiple interests; click the Interests Reset button.
**Expected:** Every interest checkbox is unchecked.
**Mapped selectors:** all `#interest-*` inputs, Interests Reset button

## TC-017 — Account setup accepts matching strong password and terms
**Steps:** Enter `Secure123` in `#password`; enter `Secure123` in `#confirmPassword`; check `#terms`; click `#submitFormBtn`.
**Expected:** Account setup succeeds and no password or terms errors appear.
**Mapped selectors:** `#password`, `#confirmPassword`, `#terms`, `#submitFormBtn`

## TC-018 — Account setup rejects mismatched passwords
**Steps:** Enter `Secure123` and `Different123`; check terms; submit.
**Expected:** Password mismatch validation appears and account setup does not succeed.
**Mapped selectors:** `#password`, `#confirmPassword`, `#terms`, `#submitFormBtn`

## TC-019 — Account setup enforces minimum password length and terms
**Steps:** Enter `12345` and `12345`; leave terms unchecked; submit.
**Expected:** Minimum-length and terms-required validation are shown.
**Mapped selectors:** `#password`, `#confirmPassword`, `#terms`, `#submitFormBtn`

## TC-020 — Account setup reset clears all fields
**Steps:** Fill both password fields, accept terms, then click `#resetFormBtn`.
**Expected:** Both password fields are empty and terms remains unchecked.
**Mapped selectors:** `#password`, `#confirmPassword`, `#terms`, `#resetFormBtn`

## TC-021 — Practice, Test Cases, and Learn tabs switch content
**Steps:** Click `#practice-tab-practice`, `#practice-tab-testcases`, and `#practice-tab-learn` in sequence.
**Expected:** Each tab becomes selected and exposes its corresponding panel/content.
**Mapped selectors:** `#practice-tab-practice`, `#practice-tab-testcases`, `#practice-tab-learn`

## TC-022 — Form hint controls expose guidance
**Steps:** Activate a visible hint button in a form section.
**Expected:** Hint content becomes visible and can be dismissed or hidden.
**Mapped selectors:** hint buttons within form sections
