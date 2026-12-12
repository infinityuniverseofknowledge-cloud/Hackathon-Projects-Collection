# Four Products — reconciliação do snapshot

Data da verificação: 2026-12-12. Repositório: `infinityuniverseofknowledge-cloud/Hackathon-Projects-Collection`.

## Histórico e árvore remota

- Branch original: `evolution/four-products-experimental-20261212`, HEAD `8c00ca5d36a3ad334782fc35f4e08b0e071b46d5`.
- `main`/merge-base: `62facd2eb0ff05c315dcc4262c63b49e0f1b1367`; a comparação mostra 12 commits à frente, 0 atrás e 12 arquivos adicionados. Os dez commits “Add experimental file 1–10” (03:11:48–03:12:30 UTC) adicionam, um por commit: evidências, README/relatório/motor/index/package/estilo/testes do Studio e README/app do Data Intelligence. Os outros dois commits adicionam o README geral e `app.mjs` do Studio. Nenhum deles cria Polyglot ou Quantum.
- Na árvore original, os únicos arquivos de Data Intelligence são `README.md` e `app.js`; os caminhos referidos pelo app/README (`index.html`, `engine.js`, `test.js`) não existem.
- Polyglot Lab e Quantum Science não têm diretórios nem arquivos na árvore do branch. Autonomous Studio contém editor, motor, relatório e uma suíte `node:test`.
- A árvore raiz não contém `LICENSE`, `COPYING` ou `NOTICE`. O README de Data Intelligence afirma que a autorização/licença de distribuição do código original está pendente. Nenhuma licença comercial é presumida.
- O único `.zip` encontrado nas árvores de `main` e do branch experimental é `SoftwareSuites/helix-pro.zip` (46.811 bytes; Git blob `2b58fb4ca8773ef623658c2977d8b5d6ba1bf8c1`; SHA-256 `44318bc2a1dbfbf18a6620949db26961c2518710f093fbdf2dfb1617be1904d7`). O arquivo íntegro contém 95 entradas e seu README o identifica como HELIX PRO, um workbench bioinformático Next.js com Stripe/Supabase; não é o pacote Four Products. Inspecionei apenas metadados, nomes e README; não executei o conteúdo. Não encontrei release/asset correspondente nem outro branch Four Products. A auditoria inicial não encontrou PR no branch original; depois foi aberto o PR #7 em rascunho contra ele. `main` segue em `62facd2`; nenhum merge ocorreu.

## Identidade dos arquivos comparados

Hashes Git de blob verificados na árvore-base e no branch remoto da proposta; os blobs de código/testes continuam iguais após os commits apenas documentais:

| Arquivo | Base `8c00ca5` | Proposta |
|---|---|---|
| `INFINITY_AUTONOMOUS_STUDIO/engine.mjs` | `fa7505ed8cd1f8b48fbd94f13afcd04ade0eec16` | `0f396ad9f2c2bf0967d0399ca5e8d75aebe8b7a3` |
| `INFINITY_AUTONOMOUS_STUDIO/tests/engine.test.mjs` | `185353f92f3b63f23dd1da9f7128523ff29cbee2` | `f17cd6de14669fff86db979c71d3f0a99bfb7110` |
| `EVIDENCIAS.md` | `0e7ef0777bc2d59285e4322adfe19b91b0896c1d` | `7143134474d53e31dec8bdc6a1b0d0786bd3b2f8` |
| `README_FOUR_PRODUCTS.md` | `35e6c45c26b1dbbd5f9337790dddc2707a6de4dc` | `3358232c4284aa52b91ca5d4204d2bac71ce1ccc` |

## Melhoria isolada e validada

No motor do Autonomous Studio, `compare(eq)` tratava dois valores `undefined` como iguais e comparava objetos por `JSON.stringify`, fazendo a igualdade depender da ordem das chaves. A correção exige operandos definidos e compara valores JSON recursivamente, sem depender da ordem de propriedades. Um novo teste cobre ambos os casos.

Validação executada no commit de código/testes `137f7e6` (sem mudanças nesses blobs nos commits documentais seguintes), Node.js v20.19.2: 8/8 testes `node:test`; `node --check` para `app.mjs` e `engine.mjs` passou. Não foi executado teste visual no navegador nem CI.

## Limite e próximo bloqueio

O rótulo “Four Products” ainda excede o conteúdo real. A evidência histórica de 30 testes e renderização do Polyglot não é reproduzível a partir da árvore atual: faltam os fontes e runners correspondentes. Data Intelligence não inicializa sem sua página e seu motor. Para completar os quatro produtos, é necessário recuperar os artefatos-fonte originais (ZIP ou cópia de trabalho) e reconciliar hashes antes de integrá-los. Não foram inventados os módulos ausentes nem alterada `main`; o candidato fica em branch isolada, sem merge ou publicação de produto.
