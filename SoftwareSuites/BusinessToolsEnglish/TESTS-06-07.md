# Offline app verification — 06 / 07

- `node --check` passed for each inline application JavaScript bundle.
- Chromium headless interaction checks passed against temporary harness copies; production HTML files were not altered by the harness.

## 06 — Experiment Lab
- Created an experiment with Control 10/100 and Variant B 12/100; verified browser-local persistence, 10% vs 12% observed rates, +2.00 percentage-point difference, and +20.0% descriptive relative uplift.
- Search filtered the record; editing updated the saved title.
- A conversion count greater than exposure was rejected without saving.
- CSV export code guards formula-leading values; it reports descriptive observations and makes no significance claim.

## 07 — Client Journey
- Created a client with today as the next-action date; verified local persistence and due-today status.
- A name containing `<img src=x>` rendered as text, with no image element created.
- Stage filter worked; advancing Lead → Discovery persisted; edit persisted a changed name.
- Missing next action was rejected.

Backups use size-bounded JSON parsing, schema/value validation, and explicit confirmation before replacing local records. Data remains in the browser profile; no server, network services, or integrations are used.