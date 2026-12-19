# EcoGenesis — checkpoint de publicação (slot 2026-12-16T0)

## Evidência remota
- `main` foi observado em `1a197177245769e28eed223cc41da51cb53242f1`.
- Em `main`, `SoftwareSuites/EcoGenesisAI/index.html` tem 133.505 bytes e Git blob SHA-1 `bc0ea13d10312519ab0df8a8207edc3297c529a3`.
- PR #4 continua draft. Seu head é `d047a8f74e17152ae37f6656259c4670f5fecb98` (`reconcile/ecogenesis-artifact-paths-20261209`) e sua base é `evolution/ecogenesis-html-validation-20261209t0`, não `main`. O HTML candidato tem 134.142 bytes e Git blob SHA-1 `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`.
- A URL Pages `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/` respondeu HTTP 200 com 133.505 bytes. Seu Git blob SHA-1 coincide exatamente com `main` e difere do candidato do PR #4.
- A comparação remota read-only foi executada contra os refs: candidato vs branch do PR #4 deu `MATCH`/código 0; candidato vs `main` deu `MISMATCH`/código 1, com os hashes acima. O resultado diferente é esperado: demonstra a divergência, não uma falha de teste.

## Alteração isolada
A branch `evolution/ecogenesis-publication-20261216t0` foi criada a partir do `main` observado para transportar somente a alteração relevante do EcoGenesis e suas verificações, sem os commits empilhados de PR #4. O diff contra `main` contém oito caminhos: HTML, espelho de lógica Python, README, testes Python/Node, comparador remoto e este checkpoint. As validações de entradas não finitas/overflow foram preservadas; fatores ilustrativos, alegações e licenças não foram alterados; apenas mensagens de validação do formulário mudaram. Nenhum pacote foi adicionado.

## Testes executados no head da branch
- `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v`: 36/36 passaram.
- `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: 9/9 passaram.
- CLI do comparador: `MATCH` contra a própria branch; `MISMATCH` esperado contra `main`.
- Ensaio diferencial pontual, não versionado, entre o JS do HTML e `logic.py`: 245 entradas aleatórias/de borda/inválidas; validade concordou em todas, e nos 232 casos aceitos emissões, score e coverage tiveram 0 divergências observadas. Não substitui teste de browser e não foi adicionado à suíte permanente.
- O teste Node executa código extraído em contexto isolado e não equivale a teste visual/DOM em navegador. Não foi executado teste visual do app, build/CI remoto ou confirmação de deployment.

## Limites e preservação
- Varri `main` e as heads das PRs abertas #1–10: `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não apareceu em nenhuma. `INFINITY_GITHUB_EVOLUTION_STATE.md` não aparece em `main` nem nas heads #1, #7 e #10; aparece em #2, #3, #4, #5, #6, #8 e #9, com versões de tamanhos diferentes. Mantive essas branches intactas e não copiei o estado compartilhado para a proposta main-based, evitando conflito entre ciclos. Este arquivo é o checkpoint escopado deste slot.
- A API de configuração Pages não permitiu confirmar a origem de publicação; a comparação prova apenas o conteúdo servido no momento da leitura.
- `main`, PR #4 e PRs anteriores foram mantidos intactos. Nenhum merge, deployment ou publicação de produto foi feito. Esta branch e seu PR ficam draft para revisão humana.
