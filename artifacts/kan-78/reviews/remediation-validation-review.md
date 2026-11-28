# Autonomous Remediation Validation Review

## Summary

The controlled calculator exposes an incorrect total after a 20% discount is applied to 100. The displayed total is 20; the expected remaining price is 80.

## Findings

| ID | Finding | Priority | Status |
| --- | --- | --- | --- |
| REM-001 | Discount calculator returns the discount amount instead of the remaining price | High | OPEN |

The failure is reproducible through the user-facing Calculate total button and an observable output. The implementation objective is to calculate the amount remaining after the percentage discount and preserve the existing UI contract.
