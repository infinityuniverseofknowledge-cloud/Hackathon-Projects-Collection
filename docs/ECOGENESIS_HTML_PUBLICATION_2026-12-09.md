# EcoGenesis HTML: validação e comparação remota — 2026-12-09

## Escopo e baseline

- Repositório: `infinityuniverseofknowledge-cloud/Hackathon-Projects-Collection`.
- Refs consultadas antes da escrita: `main` em `62facd2eb0ff05c315dcc4262c63b49e0f1b1367`; PR #1 em `c23db41fceb0ccd7e7fbe9dcdeb8fd2e1330f5b5`; PR #2 em `35346d851902168c686e881c4e1bc664b98bda21`; PR #3 em `beef24b6e055af7d1ebcf892e0ce4f8f742fb649`. A branch legada `eco/static-site-20261208` aponta para o mesmo SHA do PR #2 e não tem PR próprio.
- Em `main` e na base do PR #2, `SoftwareSuites/EcoGenesisAI/index.html` ainda aponta para o blob `bc0ea13d10312519ab0df8a8207edc3297c529a3` (133.505 bytes). Os dois backups HTML têm blobs próprios; `index.html.v3.backup` é exatamente o blob antigo. O inventário remoto consultado não mostra cópia EcoGenesis na raiz.
- A lógica e os testes-base da cópia local coincidem com a base do PR #2: `logic.py` SHA `c37c0eaa40a3b652c7df2e0b59720712764c596e` e `tests/test_logic.py` SHA `df0a5e6112727d5315f6d31393b6742d3a569806`. A adaptação abaixo não altera `logic.py`.
- `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não existe na raiz de `main` nem na base do PR #2; não foi inventado. `INFINITY_GITHUB_EVOLUTION_STATE.md` existe na base do PR #2, SHA `97da2cc564b96ab5a99da6a4474c755d5ff0a456`, mas nenhum dos quatro commits auditados o alterou; não houve checkpoint aditivo nesse arquivo.
- A branch isolada `evolution/ecogenesis-html-validation-20261209t0` foi criada a partir do SHA do PR #2. O checkout de trabalho compartilhado já tinha mudanças preexistentes; os arquivos deste patch foram montados e testados numa cópia separada. Não houve reset, force-push ou escrita em `main`/branches dos PRs #1–#3.

## Origem do checkpoint e reconciliação

A cadeia remota confirmada pela API é linear: `23b8cab` (pai `35346d8`) → `8fd76a3` → `e502909` → `ea52a97`. O primeiro commit colocou por engano no diretório raiz o relatório, os dois arquivos de teste e o README EcoGenesis; também substituiu temporariamente o README e o `index.html` da raiz. Apesar da mensagem mencionar `docs/ECOGENESIS_HTML_PUBLICATION_2026-12-09.md`, o relatório estava na raiz. `8fd76a3` alterou somente `SoftwareSuites/EcoGenesisAI/README.md`; `e502909` alterou somente o HTML da suíte. `ea52a97` restaurou o README e o HTML da raiz aos blobs exatos da base (`8fe689…` e `287edb…`), sem tocar a suíte EcoGenesis.

No head `ea52a97`, os testes/documento continuavam mal posicionados: o comando Python descobria **0 testes** e o comando Node falhava porque o arquivo não existia no caminho documentado. A reconciliação nesta branch move o teste Node para `SoftwareSuites/EcoGenesisAI/tests/`, aplica ao `tests/test_logic.py` existente o adaptador `unittest` sem remover nenhum dos 26 casos, e coloca o relatório em `docs/`. As cópias raiz são removidas somente após verificar os blobs de destino. Os comandos documentados agora passam: **26/26 Python e 7/7 Node**. O hash do HTML EcoGenesis corrigido permanece `a00ebb…`; `main` continua no HTML anterior `bc0ea1…`. Não foi executado navegador físico nem houve merge, publicação ou alteração de `main`/PRs existentes.

O arquivo `INFINITY_GITHUB_EVOLUTION_STATE.md` permaneceu no blob `97da2c…`; nenhum dos commits do checkpoint o alterou. A afirmação anterior de que recebera um checkpoint foi corrigida neste relatório.

## Alterações propostas

- `SoftwareSuites/EcoGenesisAI/index.html`: rejeita valores não numéricos e não finitos; exige tamanho de domicílio inteiro entre 1 e 20; compara desperdício desviado apenas quando ambos os valores são finitos; converte entradas numéricas completas em vez de aceitar prefixos via `parseFloat`; trata string vazia ou só com espaços como ausente e preserva domicílio fracionário para a validação rejeitar, sem truncar por `parseInt`.
- `SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js`: 7 testes Node nativos extraem e testam validação/parsing e compilam o bloco inline inteiro com `vm.Script`, sem executar o código de interface.
- `SoftwareSuites/EcoGenesisAI/tests/test_logic.py`: adaptador pequeno para descobrir com `unittest` os casos existentes e as verificações adicionais de finitude, inteiros e entradas enormes.
- `SoftwareSuites/EcoGenesisAI/README.md`: documenta comandos sem dependências adicionais e explicita que parse em VM não substitui teste de navegador.
- `INFINITY_GITHUB_EVOLUTION_STATE.md`: corrige o estado antigo de publicação e aponta para este relatório.

## Verificação

Comandos executados da raiz da cópia do repositório, sem instalar pacotes:

```text
python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v
node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js
```

Resultado: **26/26 testes Python** e **7/7 testes Node** passaram, inclusive compilação do script inline completo. O controle negativo executado sobre o HTML original de `main` (`index.html` SHA `bc0ea13…`) falhou intencionalmente em 4 dos 7 casos: finitude/tipos, tamanho inteiro, parsing numérico completo e preservação do valor fracionário. Isso confirma que os novos testes detectam regressões presentes na linha-base; não é uma falha da versão candidata.

Ambiente usado: Python 3.14.4 e Node.js 20.19.2. Não foram executados testes em navegador, acessibilidade, build, instalação de dependências ou comparação visual; o comportamento real de DOM/renderização permanece por verificar.

## Limites e publicação

O registro do ciclo anterior dizia que uma tentativa de publicação fora recusada, mas a resposta exata da ferramenta não foi preservada; portanto, a causa do bloqueio não está confirmada. A comparação deste ciclo prova que os refs remotos consultados ainda apontavam para o HTML original, não por que a tentativa falhou. Nenhum merge, deploy, mudança de visibilidade ou lançamento de produto foi feito.


## Aditivo 2026-12-10: overflow agregado e comparação de refs

A verificação das refs remotas confirmou `main` em `62facd2eb0ff05c315dcc4262c63b49e0f1b1367` e o HTML da suíte em `bc0ea13d10312519ab0df8a8207edc3297c529a3`. A branch-base EcoGenesis do PR #4 está em `ea52a9702f058e23510d491bdf82f925006df5d9`; antes deste patch, o head remoto de PR #4 era `1c82ad7476dc358607eb2f1cf07723779e60b486` e o HTML candidato tinha blob `a00ebb7677d003983471f370d116836449867631`. PR #4 é draft aberto, baseado em `evolution/ecogenesis-html-validation-20261209t0`; PRs #1–#3 e `main` não foram modificados por este ciclo. O `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` continua ausente em `main` e nessa base; o checkpoint existente `INFINITY_GITHUB_EVOLUTION_STATE.md` está na base do PR #4. PR #3 altera uma cópia separada desse checkpoint; as alterações deste ciclo ficam em linhas independentes daquelas mudanças.

Um teste adversarial novo mostrou um caso não coberto antes: valores individualmente finitos (`Number.MAX_VALUE`/`sys.float_info.max`) para eletricidade, água, resíduos e transporte passavam pela validação, mas o total agregado virava `Infinity` no JavaScript e `inf` no Python. A validação agora calcula o resultado estimado apenas após a checagem de entradas e rejeita componentes ou total não finitos com mensagem explícita, sem impor um limite arbitrário a medições cujo resultado ainda seja representável. Testes de regressão foram acrescentados aos dois runtimes. O harness Node passou a extrair os fatores diretamente do HTML (evitando cópias divergentes) e testa o caminho de `calculate()` com elementos simulados: mostra a mensagem e mantém o estado sem avaliação; ainda não é um teste de DOM ou navegador.

Após a alteração, passaram `python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v` (**27/27**), `node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js` (**9/9**), `node --check SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js` e `git diff --check`. Não foram instalados pacotes. A suíte Node testa funções extraídas e sintaxe do JavaScript inline; **não** testa DOM, navegador, acessibilidade ou renderização. Também não foram auditadas a validade científica dos fatores demonstrativos, direitos de distribuição, build integral, implantação ou lançamento. O candidato permanece em PR draft para revisão humana; `main` permanece no blob antigo e nada foi mesclado.

O trecho histórico acima registra os resultados e o estado do ciclo de 09/12. Este aditivo substitui os totais antigos para o head atual; não transforma os resultados anteriores em evidência de navegador nem em autorização de publicação.
