# EcoGenesis: publicação e comparação Pages — 2026-12-26 T0

## Escopo e refs observadas
- `main`: `1a197177245769e28eed223cc41da51cb53242f1`.
- PR #10, HTML candidato: `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`.
- PR #14: `54f936a07fa4f1e050b0135e720f9ad2bd07e63a`.
- PR #15, comparador testado: `a4863bf4397bd464afddfe013b276fcb51795844`; commits T0 posteriores alteram somente este checkpoint.
- PR #4 também está aberta/draft em `reconcile/ecogenesis-artifact-paths-20261209`, head `d047a8f74e17152ae37f6656259c4670f5fecb98`, base `evolution/ecogenesis-html-validation-20261209t0` em `ea52a9702f058e23510d491bdf82f925006df5d9` (não `main`). Deixada intacta.

## Comparação byte a byte executada
O `compare_published_page.py` de #15 foi carregado e executado contra `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/index.html`.

| Cópia local | Git blob local | Git blob Pages | Resultado |
|---|---|---|---|
| HTML candidato #10 | `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MISMATCH |
| HTML de `main` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MATCH |

Pages respondeu HTTP 200, `text/html; charset=utf-8`, 133.505 bytes, caminho final igual ao pedido e blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`. O candidato tem 134.142 bytes. A publicação ainda serve exatamente o HTML de `main`, não a correção staged na #10.

## Reprodução no navegador da versão publicada
Na página pública, eletricidade de 1.000 kWh e tamanho familiar `2,5` foram aceitos; o resultado exibiu tamanho 2, consumo de 500 kWh por pessoa e pontuação 48/100. Isso reproduz a truncagem de decimal na versão publicada. O navegador testou apenas Pages atual; o candidato não foi executado em navegador.

## Redirect e sobreposição
- Respostas HTTP simuladas no código #15: caminho final idêntico aceito; caminho irmão, outro host e URL com query rejeitados. Não são redirects reais observados no serviço.
- Testes do comparador Pages: pristine 16/16 passaram. Em cópia temporária, removi as duas verificações de identidade do caminho; 4 regressões falharam conforme esperado, incluindo sibling-path, separador codificado e URL final alterada.
- Testes do comparador Contents/API: pristine 15/15 passaram. Em cópia temporária, fiz o handler seguir redirects; 11 regressões falharam conforme esperado, cobrindo 301, 302, 303, 307 e 308. Nenhum mutante foi gravado no repositório.
- PR #4 e PR #10 compartilham sete caminhos de código/teste: `README.md`, `compare_remote_file.py`, `index.html`, `logic.py`, `test_compare_remote_file.py`, `test_html_validation.js` e `test_logic.py`. Os blobs de `index.html` (`0ecd19a…`), `logic.py` (`d233052…`) e `test_html_validation.js` (`fd442099…`) na #4 são iguais aos do candidato #10/#15. PR #15 também compartilha `compare_remote_file.py` e `test_compare_remote_file.py`; seu T0 usa um novo caminho de documentação. Nenhum desses caminhos de código foi alterado neste slot.
- O `compare_remote_file.py` antigo da #4 (blob `9df824b5…`) não tem handler anti-redirect; seus testes também não cobrem redirects. Em servidor local temporário, um 302 para `/target` com JSON Base64 e Git blob SHA válidos levou essa cópia a retornar `MATCH`. Simulação isolada, não ataque remoto; #4 permaneceu intocada. A suíte da versão nova #15 rejeita redirects sem verificação.

## Testes e limites
- No snapshot de código/testes `6aaa5e20d2ee666ae7ef7dc853feae20c2717d65` (commits posteriores só documentais), baixei 13 arquivos EcoGenesis, 418.101 bytes, para área temporária: `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v` — 58 passaram; `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js` — 9 passaram; `node --check` — exit 0. O caso `calculate preserves fractional household input instead of truncating it` passou. Sem instalar dependências; temporários removidos.
- A chamada direta não autenticada à GitHub REST API atingiu rate limit HTTP 403. A suíte usou arquivos raw do commit #15; o fetch/compare Pages foi ao vivo. A comparação ao vivo via Contents API não foi repetida neste slot.
- #10 continua draft sobre `main`, mergeable state `clean`, mas sem reviews nem check runs. #15 continua draft; mergeable state `unknown`, sem reviews nem check runs. Sem aprovação de CI.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não foi encontrado em `main`, #4-head, #10, #14, #15 ou #17. `INFINITY_GITHUB_EVOLUTION_STATE.md` está ausente em `main`, #10, #14 e #15; cópias divergentes existem na #4 (head SHA `6d5f570d5ed1f6561e2b91cf6b57e4cab4a57e7a`, base SHA `97da2cc564b96ab5a99da6a4474c755d5ff0a456`) e #17 (SHA `99a55ab1a635d94e498840669a134b3ab19d3093`). Nenhuma cópia compartilhada foi alterada; este documento é o checkpoint T0 específico da #15.
- Não houve merge, deploy ou alteração em `main`; a publicação permanece antiga e o candidato não foi publicado.