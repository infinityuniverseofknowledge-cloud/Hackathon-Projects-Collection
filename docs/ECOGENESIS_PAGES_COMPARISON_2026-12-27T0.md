# EcoGenesis: comparação Pages e endurecimento de URL — 2026-12-27 T0

## Refs conferidas
- `main`: `1a197177245769e28eed223cc41da51cb53242f1`; HTML `index.html` blob `bc0ea13d10312519ab0df8a8207edc3297c529a3`.
- PR #10 (correção HTML candidata): `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`; HTML blob `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`.
- PR #15 (comparador): antes deste commit, head `e639ef374a4bd88020cbccffc48339034192547f`, base PR #14 `54f936a07fa4f1e050b0135e720f9ad2bd07e63a`.
- PR #10 e #15 permanecem drafts abertos. As consultas de status retornaram zero status checks e zero check runs; isso não é CI aprovada.

## Comparação remota repetida neste ciclo
URL: `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/`

O comparador da #15 fez duas requisições HTTPS read-only à página publicada e validou HTTP 200, `text/html`, tamanho limitado e bytes completos:

| Artefato local | Tamanho | Blob local | Blob Pages | Resultado |
|---|---:|---|---|---|
| Candidato #10 | 134.142 bytes | `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MISMATCH (exit 1 esperado) |
| HTML de `main` | 133.505 bytes | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | `bc0ea13d10312519ab0df8a8207edc3297c529a3` | MATCH (exit 0) |

A resposta Pages tinha 133.505 bytes e o mesmo Git blob de `main`. No navegador, testei **somente a página publicada**: eletricidade 1.000 kWh e tamanho familiar `2,5` ainda resultam em consumo por pessoa de aproximadamente 500 kWh e pontuação de energia 48/100. Isso reproduz o bug da versão publicada. O HTML candidato não foi testado em navegador.

## Correção de validação no comparador
Encontrei uma lacuna de preflight: caminhos URL com caracteres de controle/espaço codificados (`%00`, `%0A`, `%7F`, `%20`) eram decodificados depois da verificação de whitespace e podiam chegar ao opener/rede. Agora `_validate_pages_url` rejeita whitespace e controles também após a decodificação, antes de qualquer chamada de rede. A política de redirecionamento, host e caminho exato não foi afrouxada.

A regressão nova cobre os quatro casos e prova que o opener não é chamado. Controle negativo contra a versão original do head `e639ef3…` falhou nos quatro subcasos, como esperado; com a alteração, o teste passou.

## Testes executados neste ciclo
- `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v`: **59/59 passaram** (inclui a regressão nova).
- `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: **9/9 passaram**.
- `node --check` nos testes JavaScript e `python3 -m py_compile` nos módulos EcoGenesis: exit 0.
- Fuzz determinístico do validador: 50.000 caminhos adversariais, seed `20261227`; 2.789 aceitos e 47.211 rejeitados, invariantes de caminho seguro aprovadas.
- A suíte cobriu funções e validação JavaScript extraídas do HTML; isso não substitui teste de navegador do candidato. Sem dependências instaladas.

## Estado persistente e limites
`INFINITY_GITHUB_EVOLUTION_STATE.md` não existe em `main` nem na head da #15. Há cópias divergentes na branch da #4 (`reconcile/ecogenesis-artifact-paths-20261209`, blob `6d5f570d5ed1f6561e2b91cf6b57e4cab4a57e7a`) e na #17 (blob `99a55ab1a635d94e498840669a134b3ab19d3093`); não as alterei para evitar conflito entre PRs. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não foi encontrado em `main`, #15 ou #17. Este checkpoint datado mantém o resultado dentro do fluxo EcoGenesis da #15.

A correção HTML da #10 continua candidata e não está publicada. Nenhum merge, deploy, alteração em `main`, PR #4/#10/#14/#17/#19/#20, configuração Pages, dependência, licença ou produto publicado foi realizado. A publicação só poderá mudar após a revisão e integração autorizadas do candidato; não forcei essa ação.
