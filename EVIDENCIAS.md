# Comandos de reprodução

```sh
(cd INFINITY_POLYGLOT_LAB && python3 tests/run-tests.py)
(cd INFINITY_QUANTUM_SCIENCE && node --test tests/test_core.js)
(cd INFINITY_DATA_INTELLIGENCE && node --test test.js)
(cd INFINITY_AUTONOMOUS_STUDIO && node --test tests/engine.test.mjs)
```

Executados em Node 20.19.2; total 30 testes passaram, mais verificações do runner desativado e renderização Chromium do Polyglot. Os testes exploratórios dos outros produtos não são parte de uma suíte de UI reproduzível incluída; ver RELATORIO_QUALIDADE.md.
