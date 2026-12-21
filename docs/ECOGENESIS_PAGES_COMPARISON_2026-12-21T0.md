# EcoGenesisAI: estado da publicação e auditoria do comparador — 2026-12-21 T0

## Escopo e estado observado

Auditoria em `infinityuniverseofknowledge-cloud/Hackathon-Projects-Collection`. O comparador foi alterado numa worktree e branch isoladas, `evolution/ecogenesis-api-redirect-guard-20261221t0`, a partir do ref `evolution/ecogenesis-publication-20261216t0`, SHA resolvido `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`. `main` observado: `1a197177245769e28eed223cc41da51cb53242f1`. A branch remota foi criada a partir desse ref e recebeu os commits `43a072d4b82fb504feb044fe6c3f1c2fd860a94b` (comparador) e `472480e69543c0b4eca197de73bf404a6baccbf0` (testes); alterações não foram integradas em `main` ou PRs existentes.

PR #10 continua aberto/draft, base `main`. As consultas GitHub discordaram sobre o head: `pull-request-read` informou `017c4aef07b7d21f6f6c56193a3dd8ad3e4ff093`, mas `get-commit` não encontrou esse SHA; `list-commits`, `get-commit` e a criação da branch a partir do ref resolveram o head como `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`. Os blobs atuais consultados do comparador e de seu teste são iguais aos arquivos-base locais. PR #4 também está aberto/draft, head `d047a8f74e17152ae37f6656259c4670f5fecb98`, com base `evolution/ecogenesis-html-validation-20261209t0` (`ea52a9702f058e23510d491bdf82f925006df5d9`). A consulta de check runs retornou zero para ambos; isso não é aprovação de CI. PR #4 altera também o comparador remoto e há trabalho local paralelo no checkout de #10. Este ciclo não editou nem atualizou esses PRs, nem `main`, nem configuração de Pages.

## Comparação remota repetida após a mudança

Executados os CLIs read-only da branch isolada, em 21/12:

- Conteúdo candidato `SoftwareSuites/EcoGenesisAI/index.html` vs Contents API na branch do PR #10: `MATCH`, Git blob `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`.
- HTML de `main` vs Contents API em `main`: `MATCH`, blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`.
- Candidato vs GitHub Pages em `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/`: `MISMATCH` esperado; Pages serviu blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`.
- `main` vs a mesma resposta de Pages: `MATCH`, o comparador saiu com código 0. O mismatch do candidato saiu com código 1, conforme o contrato do CLI.

Portanto, a página pública observada ainda serve os bytes de `main`, não o candidato de #10. Isso identifica a divergência, mas não prova qual configuração interna de Pages a causou. Nenhum merge, deployment ou publicação foi feito.

## Teste do artefato atualmente publicado

O navegador abriu a URL pública acima e mostrou `EcoGenesis AI — GAIA Edition`. Na aba Assess, foram inseridos apenas valores sintéticos finitos próximos de `Number.MAX_VALUE` em eletricidade, água, resíduos e transporte, com desvio de resíduos zero. Após calcular, a visualização mostrou `EMISSIONS —`, valores enormes no detalhamento e nenhuma mensagem visível de rejeição por faixa numérica. Não houve exceção JavaScript não tratada reportada. O teste foi feito na página atual, que os hashes identificam como `main`; não foi um teste de navegador do candidato.

A interação limitou-se ao formulário de avaliação; não usei Share, login ou ação de publicação. Não fiz captura abrangente de tráfego de rede. A página candidata não foi implantada para teste. As regressões locais de HTML/JavaScript são evidência distinta e não substituem navegador.

## Alteração técnica deste ciclo

`SoftwareSuites/EcoGenesisAI/compare_remote_file.py` agora usa um `HTTPRedirectHandler` que falha fechado: a consulta à Contents API não segue redirects e retorna `CompareError`. O opener padrão instala explicitamente o handler. Isso evita comparar conteúdo de outro destino como se fosse o arquivo solicitado. A resposta pública verificada não redirecionou; a mudança é uma defesa, não a causa do mismatch de Pages.

`tests/test_compare_remote_file.py` acrescenta regressões para a recusa de redirects 301, 302, 303, 307 e 308 para outro host e para a instalação do handler no opener padrão. Nenhuma dependência ou licença foi alterada.

## Verificações locais

Na worktree isolada, sobre o head remoto `017c4ae` mais este patch:

- `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v`: 54 testes aprovados, incluindo regressões para cinco códigos de redirect, erro CLI sem traceback e integração HTTP local.
- `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: 9 testes aprovados.
- `node --check SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: aprovado.
- `git diff --check`: aprovado.
- Teste de integração automatizado com `HTTPServer` local real: o opener padrão recusou 301, 302, 303, 307 e 308; em nenhum caso o endpoint redirecionado recebeu requisição.
- Comparadores API e Pages executados novamente após a mudança; resultados registrados acima.

Não foram executados CI remoto, build, instalação, teste de navegador do candidato, validação científica dos fatores, merge ou deployment. O scanner GitHub Advanced Security não está habilitado neste repositório; uma varredura heurística local dos diffs conhecidos não encontrou padrões de credenciais, mas não substitui o scanner oficial.

## PR do ciclo

[PR #14](https://github.com/infinityuniverseofknowledge-cloud/Hackathon-Projects-Collection/pull/14) está aberto em draft, empilhado sobre o ref do PR #10 (`evolution/ecogenesis-publication-20261216t0`), com head `evolution/ecogenesis-api-redirect-guard-20261221t0`. O draft não foi integrado; reconciliar o trabalho sobreposto do PR #4 antes de qualquer merge. A consulta de check runs do PR após a atualização retornou `total_count: 0`; isso não é aprovação de CI.

## Checkpoints existentes e limites

`GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não foi encontrado na raiz de `main`, no head #10 ou na branch do PR #2 consultada. `INFINITY_GITHUB_EVOLUTION_STATE.md` existe em branches paralelas #2 e #4 (SHAs consultados: `97da2cc564b96ab5a99da6a4474c755d5ff0a456` e `6d5f570d5ed1f6561e2b91cf6b57e4cab4a57e7a`); não foi alterado para evitar modificar checkpoints de outros PRs. Este arquivo é o checkpoint próprio do ciclo.

O PR #4 também contém uma versão do comparador e o PR #10 está sendo trabalhado em paralelo. Reconciliar esses diffs e o checkpoint local T1 antes de integrar qualquer patch. Os valores dos fatores EcoGenesis continuam demonstrativos; esta auditoria não confere validade científica ou regional.
