# English Business Tools

Ten English-language offline browser tools in an experimental draft pull request. Open each HTML file locally. For every app except `03-pricing.html`, keep its matching `.js` file in the same folder. The files use no external services or dependencies. A local HTTP server also works; no account or internet connection is required for normal use. Browser storage is local to the browser and its origin: moving between file and HTTP origins may expose separate data. Export backups and do not rely on browser storage as your only copy.

1. **Opportunity Pipeline:** opportunities, weighted pipeline, follow-ups.
2. **Scope & Proposal Studio:** scope, line items and proposal calculations.
3. **Pricing Lab:** pricing and scenarios.
4. **Launch Desk:** launch planning and tasks.
5. **KPI Dashboard:** business metrics and calculated rates.
6. **Experiment Lab:** offers, variants and descriptive conversion measurements; not significance testing.
7. **Client Journey:** client stages, actions and follow-up.
8. **Knowledge Atlas:** linked notes, tags, search and reviews.
9. **Automation Mapper:** workflows, risk and estimated time-saving scenarios; it does not run automations.
10. **Resilience Simulator:** cash/runway scenarios with explicit assumptions; not financial advice or forecasts.

## Quality and limitations

These tools are experimental; validate calculations and exports before relying on them. They do not guarantee revenue, statistical conclusions, legal compliance or enterprise security. Data stays in the user's browser unless exported, but local storage is not encrypted. Avoid sensitive customer information. Browser data may be deleted. Backups and keyboard/screen-reader accessibility have not been comprehensively verified across all applications.

Initial modular smoke tests (`TESTS-MODULAR.md`) found two CSP blocks and a mobile layout issue. Follow-up fixes and results are documented in `TESTS-CSP-FIX.md` and `TESTS-RESPONSIVE-FIX.md`. See `TESTS-RECOVERED.md`, `TESTS-06-07.md`, `TESTS-08-09.md` and `TESTS-10.md` for additional scope and test limitations. Draft PR; not merged into main.
