# EcoGenesis: publicação e comparação Pages — 2026-12-26 T0

## Escopo e refs observadas
- `main`: `1a197177245769e28eed223cc41da51cb53242f1`.
- PR #10, HTML candidato: `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`.
- PR #14: `54f936a07fa4f1e050b0135e720f9ad2bd07e63a`.
- PR #15, código comparador: `a4863bf4397bd464afddfe013b276fcb51795844`; commit T0 apenas documental depois.
- PR #4 também está aberta/draft e empilhada em outra base; deixada intacta. Nenhum código ou ref de #4 foi alterado.

## Comparação byte a byte executada
O comparador `compare_published_page.py` da branch #15 foi carregado e executado contra a URL pública `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/index.html`.

| Cópia local | Git blob local | Git blob Pages | Resultado |
|---|---|---|---|
| HTML candidato PR #10 | `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MISMATCH |
| HTML de `main` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MATCH |

A resposta Pages foi confirmada em navegador: HTTP 200, `text/html; charset=utf-8`, 133.505 bytes, caminho final igual ao solicitado e Git blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. O candidato tem 134.142 bytes. Portanto, Pages ainda serve exatamente o HTML de `main`, não a correção staged na #10.

## Reprodução no navegador da versão publicada
Na página pública atual, entrada de eletricidade de 1.000 kWh e tamanho familiar `2,5` foi aceita; o resultado exibiu tamanho 2, consumo de 500 kWh por pessoa e pontuação 48/100. Isso reproduz a truncagem de decimal na versão publicada. O navegador testou apenas Pages atual; o candidato da #10 não foi executado em navegador.

## Guarda de redirect
Teste local com respostas simuladas contra o código da #15: caminho final idêntico aceito; redirect para caminho irmão, outro host ou URL com query rejeitado. São casos de teste do validador, não redirects reais observados no serviço.

## Estado, testes e limites
- Reexecutei da branch #15 no head `6aaa5e20d2ee666ae7ef7dc853feae20c2717d65` (antes deste adendo documental): 13 arquivos do EcoGenesis, 418.101 bytes; `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v`: 58 passaram; `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: 9 passaram; `node --check` do teste Node: exit 0. Inclui regressão explícita de entrada familiar decimal. Sem instalar dependências.
- A coleta direta da GitHub REST API atingiu rate limit HTTP 403 ao recuperar arquivos para uma tentativa anterior. Para a suíte, usei os arquivos raw do commit #15 e uma área temporária removida ao fim. A comparação Pages e a reprodução no navegador também foram executadas.
- A suíte não executou o HTML candidato em navegador e não é CI remota. #10 e #15 permanecem draft, sem reviews nem check runs observados. Não houve merge, deploy ou alteração em `main`.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não foi encontrado em `main`, #4-head, #10, #14, #15 ou #17. `INFINITY_GITHUB_EVOLUTION_STATE.md` está ausente em `main`, #10, #14 e #15; há cópias divergentes na #4 (head SHA `6d5f570d5ed1f6561e2b91cf6b57e4cab4a57e7a`, base SHA `97da2cc564b96ab5a99da6a4474c755d5ff0a456`) e na #17 (SHA `99a55ab1a635d94e498840669a134b3ab19d3093`). Para evitar conflito entre ciclos, nenhuma dessas cópias foi modificada. Este arquivo é o checkpoint T0 específico da #15.