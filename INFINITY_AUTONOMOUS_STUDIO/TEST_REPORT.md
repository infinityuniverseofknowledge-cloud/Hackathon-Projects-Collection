# Automated test report

Environment: Node.js v20.19.2, Python 3.14.4.

Executed from this folder:

- `node --test tests/engine.test.mjs` — PASS, 7 tests, 0 failures.
- `node --check app.mjs` — PASS.
- `node --check engine.mjs` — PASS.

Coverage includes deterministic example execution, default inputs, numeric error handling, topological/cycle checks, duplicate destinations, unsupported nodes and invalid ports/endpoints, concat/state dataflow with an explicit trigger dependency, prototype-sensitive state keys, malformed/versioned imports, and JSON round-trip.

No browser-driven visual/interaction test was run; the verification above is for the engine tests and JavaScript syntax.
