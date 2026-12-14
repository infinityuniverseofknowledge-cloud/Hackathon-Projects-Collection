# Auditoria de referências de licença npm — 2026-12-14 T3

## Base e achados
- A branch `evolution/npm-license-reference-audit-20261214t3` parte do head do PR #6 `8346ad74ac6fbb6db57dd7e4d548a0664fde2faa`. O PR #6 está empilhado sobre o PR #3 (`beef24b6e055af7d1ebcf892e0ce4f8f742fb649`); este PR também será empilhado sobre #6 para não duplicar os diffs anteriores.
- A árvore Git completa e não truncada desse commit contém 715 entradas, exatamente dois `package.json` e cinco caminhos `LICENSE`. Ambos os manifests npm declaram `SEE LICENSE IN LICENSE`; SHAs: Helix Pro `ad783881fd168c0a336d6c589f8d78423c733555`, Voltaic `ae6bad6c825b212d1a0367989ab1599b211b93c7`. Os caminhos de licença referenciados existem como blobs rastreados: `fae6de5fc87408e99f8a3cd2ad8b1280baa4c7cf` e `ae499f3c80495376d2c7711a93c9fd67addb850d`.
- Os manifests declaram 11/10 dependências de produção e 10/10 de desenvolvimento (Helix Pro / Voltaic). Não aparecem nomes comuns de lockfiles npm/Cargo nem arquivos `.github/workflows/` na árvore consultada; isso não prova ausência de formatos de lock não convencionais.
- Os dois textos `LICENSE` descrevem uma opção MIT para uso acadêmico/open-source e uma condição/licença comercial separada. Isso apenas registra a redação observada; não conclui compatibilidade, validade jurídica, SPDX ou liberação de direitos. Nenhum manifest, dependência, licença, preço ou produto foi alterado.

## Alteração
Adiciona `tools/npm_license_reference_audit.py`, scanner offline e sem dependências externas para `package.json` rastreados. Resolve apenas referências literais `SEE LICENSE IN <caminho relativo>` contra o índice Git; rejeita escapes da raiz, caminhos absolutos/Windows e componentes simbólicos no caminho do manifest; limita cada manifest a 512 KiB; identifica ausência, formato legado, JSON inválido/duplicado, formato não suportado, referência não rastreada e declarações que não são caminhos. Não baixa pacotes, não resolve dependências, não interpreta o texto de licença, não valida SPDX e não concede permissão.

## Validação e limites
- 21 testes Python `unittest` passaram em harness em memória sobre os mesmos fontes propostos, cobrindo limites de caminho/tamanho, symlinks, chaves JSON duplicadas, JSON inválido, saída CLI e as referências observadas.
- Não havia checkout local utilizável: o executor de shell não encontrou `/usr/bin/zsh` e o sandbox reportou 0 GB livres. A suíte não foi executada de um checkout clonado; CI e testes de navegador não foram executados. O CLI ainda precisa de execução em checkout real antes de merge.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não existe em `main`, PR #2, PR #3 ou PR #6. `INFINITY_GITHUB_EVOLUTION_STATE.md` existe em #2/#3/#6 e não em `main`; o checkpoint deste ciclo será acrescentado à cópia existente nesta branch.
- `main` e heads de PRs alheios não foram alterados; sem merge, deployment ou publicação de produto.
