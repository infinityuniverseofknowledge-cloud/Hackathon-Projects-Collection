# EcoGenesis Pages preflight — 2026-12-29 T0

## Escopo

Verificação read-only da publicação do HTML `SoftwareSuites/EcoGenesisAI/index.html`, usando commits imutáveis para `main` e o head do PR #10. Nenhuma alteração foi feita no HTML do produto, em `main`, nos PRs #10/#15, ou na configuração/deployment de Pages.

## Estado observado

- PR #10 está aberto em draft, head `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`, base `main`; 23 commits e 13 arquivos alterados. O diff consultado restringe-se ao HTML/lógica/README/testes EcoGenesis e quatro relatórios; nenhum arquivo de licença foi alterado. A verificação é do conteúdo, não uma aprovação do produto.
- PR #15 segue aberto em draft, head `438a825ae12c7937021af4a5eb8261481d1626d0`, empilhado sobre PR #14; não foi editado. As consultas de check runs para #10 e #15 retornaram zero; isso não é sinal de CI aprovado.
- `main` observado: `1a197177245769e28eed223cc41da51cb53242f1`.
- O commit-alvo do PR #10 contém 134.142 bytes, Git blob SHA `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`.
- O arquivo de `main` contém 133.505 bytes, Git blob SHA `bc0ea13d10312519ab0df8a8207edc3297c529a3`.
- O GitHub Pages respondeu à comparação remota e serviu 133.505 bytes com o mesmo blob de `main`, `bc0ea13d10312519ab0df8a8207edc3297c529a3`; o blob é diferente do PR #10.

## Reprodução do preflight

Com local=arquivo do PR #10, alvo=`017c4aef07b7d21b7f4b8339c0778eee8876eb1c`, base=`1a197177245769e28eed223cc41da51cb53242f1` e URL pública de EcoGenesis Pages:

- saída: `PAGE_BYTES_MATCH_BASELINE_ONLY`;
- `local.matches_target`: `true`;
- `published.matches_baseline`: `true`;
- `published.matches_target`: `false`;
- `all_bytes_match_target`: `false`;
- exit code: `1` (divergência de conteúdo verificada).

Na comparação controle com `main` como alvo, local e Pages coincidiram em bytes (exit code `0`). Isso não demonstra proveniência do deployment: apenas que o corpo lido de Pages é idêntico ao conteúdo de `main` na hora da leitura.

## Revisão adversarial

A revisão independente apontou que rótulos sobre “publicado” poderiam sugerir proveniência; foram substituídos por `PAGE_BYTES_MATCH_*` e `all_bytes_match_target`, que descrevem apenas igualdade dos bytes lidos. Também ficou explícito que callbacks Python injetáveis não são parte da garantia do CLI.

## Controle negativo do path guard

Usei uma resposta sintética 200 cujo URL final aponta para outro caminho dentro do mesmo repositório Pages. A versão original de `compare_published_page.py` no head do PR #10 aceitou o corpo `abc`; a versão do PR #15 rejeitou com `Published page redirect changed the requested path`. Isso verifica o motivo técnico do PR #15 sem mudar nem usar a publicação real como fixture.

## Mudança de engenharia

Adicionado `compare_release_state.py`, utilitário read-only de preflight em três vias. Ele chama os comparadores existentes para API Contents e Pages, valida os Git blob SHAs reportados, limita arquivos, recusa caminho local não regular, informa qual conteúdo o Pages iguala e falha fechado em dados/retornos inconsistentes. Exit codes: `0` conteúdo local/alvo/Pages igual; `1` mismatch confirmado; `2` erro de leitura/rede/API/validação. O campo `verification_scope` deixa explícito que as três leituras são sequenciais, não atômicas, e que o utilitário não comprova o ref que originou o deployment. O CLI usa os comparadores GET padrão; callbacks injetados são exclusivos de testes/chamadas Python e ficam fora da garantia read-only.

Nenhuma alteração foi feita no HTML, nem houve merge, publicação ou deployment. Na leitura observada, o corpo de Pages não igualava os bytes do candidato e igualava os bytes de `main`; nenhuma origem de deployment foi inferida. O PR #10 traz alteração funcional do produto; a política deste ciclo não autoriza publicá-la sem aprovação.

## Testes e observação do navegador

- Suíte Python completa no snapshot do PR #15 mais o utilitário novo: 77 testes passaram.
- `node --test tests/test_html_validation.js`: 9/9 passaram.
- `py_compile` dos módulos e testes: passou; `--help` do utilitário: exit 0; artefato local inexistente: falha fechada com exit 2 antes de rede. `git diff --check` passou no escopo de cinco arquivos staged para o patch.
- Browser smoke somente no Pages já publicado: documento carregou como “EcoGenesis AI — GAIA Edition”, navegação `Compare` exibiu “How You Compare”, console com 0 erros e 0 requisições falhas. Isso não testa a versão candidata do PR #10 nem substitui E2E completo.
- PRs #10 e #15: a consulta de check runs retornou 0; CI não foi confirmado.

## Checkpoints de estado

A busca recursiva da árvore completa encontrou `INFINITY_GITHUB_EVOLUTION_STATE.md` em PR #22, mas não em `main`, PR #10 ou PR #15. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não apareceu em nenhuma dessas refs; não foi criado. Este branch adiciona um checkpoint específico T0 sem copiar nem sobrescrever o histórico que permanece na branch do PR #22.
