# Infinity Four Products — estado experimental

**Este repositório não contém um pacote executável de quatro produtos nem um ZIP validado.** No commit auditado, dois produtos estão ausentes, um está incompleto e somente o motor do Autonomous Studio tem testes reproduzíveis nesta branch.

| Produto | O que existe nesta branch | Situação verificável |
|---|---|---|
| Polyglot Lab | Nenhum arquivo | Diretório e runner ausentes; execução de Python, SQL e Rust não está disponível. |
| Quantum Science | Nenhum arquivo | Diretório e testes ausentes; os quatro modelos anunciados não podem ser inspecionados nesta branch. |
| Data Intelligence | `README.md` e `app.js` | Incompleto e não executável: faltam `index.html`, `engine.js` (referenciado por `window.IUKEngine`) e `test.js`. |
| Autonomous Studio | HTML, CSS, app, motor e testes | A suíte do motor passa 8 testes; sintaxe validada. Não foi feito teste de interface em navegador. |

O Polyglot não executa JavaScript arbitrário; os motores Python/SQL/Rust não estão implementados. O Quantum Science, seus modelos e limites não foram validados neste snapshot. Não trate a descrição anterior nem um pacote externo não reconciliado como evidência de que esses produtos existem aqui.

## Reproduzir o que foi validado

Com Node.js 20 ou compatível, na pasta `INFINITY_AUTONOMOUS_STUDIO`:

```sh
node --test tests/engine.test.mjs
node --check app.mjs
node --check engine.mjs
```

Consulte [`EVIDENCIAS.md`](EVIDENCIAS.md) e [`FOUR_PRODUCTS_RECONCILIATION.md`](FOUR_PRODUCTS_RECONCILIATION.md) para escopo, hashes e limitações. Esta documentação não é anúncio de lançamento nem licença de distribuição. Não há publicação comercial autorizada por este pacote.
