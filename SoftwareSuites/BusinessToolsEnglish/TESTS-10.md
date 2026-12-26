# Resilience Simulator — Test Notes

**Result: PASS — 13 local Chromium headless interaction checks.** The test opened the standalone HTML through a temporary local harness; no packages, network services, CDNs, or project files beyond this simulator and this note were used.

## Verified

1. Default model renders monthly rows and all four scenario comparisons.
2. Editing assumptions and recalculating updates values: with 15,000 starting cash, 10,000 monthly expenses, zero revenue, no one-time expense, and a two-month horizon, ending cash is −5,000 and the base case reports a zero crossing.
3. Zero revenue and zero monthly/one-time expenses leave cash unchanged and are clearly labeled.
4. Negative starting cash is rejected with an inline validation message.
5. Confirmed reset restores defaults.
6. Print control invokes the browser print function.
7. CSV export prefixes formula-like currency text (for example, `=SUM(1,1)`) to neutralize spreadsheet execution.
8. Negative numeric CSV values remain numeric values (no text-formula prefix).
9. Backup export followed by validated restore returns the previously exported assumptions after confirmation.
10. A structurally valid backup with negative cash is rejected as outside permitted ranges.
11. At a 390px frame width, the main layout switches to one column.
12. Tested forecast, one-time-expense month, scenario shock-month ranges and four rendered cases via UI interaction.
13. The page ran in Chromium without a startup JavaScript error after the CSV guard fix.

## Scope notes

- This is an interaction smoke test, not a full exhaustive test suite. It did not test persistence across a browser restart, print-to-PDF output, every input boundary, or every possible scenario combination.
- The simulator is simplified planning arithmetic. It does not provide financial advice or predictions, and omits collection timing, taxes, debt/financing, working capital, seasonality, and probability modeling.
