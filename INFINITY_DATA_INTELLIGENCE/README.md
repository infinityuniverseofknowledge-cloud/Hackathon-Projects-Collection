# INFINITY DATA INTELLIGENCE

Aplicativo estático, responsivo e offline para análise exploratória de dados CSV e JSON. Não requer conta, instalação de pacote, servidor de análise, Python, SQL ou Rust. A página e seu motor JavaScript rodam no navegador; Node.js 20 é necessário apenas para repetir a suíte de testes.

## Como abrir

Abra `index.html` em um navegador moderno. Se o navegador bloquear arquivos locais, sirva **esta pasta** com um servidor estático local (`python3 -m http.server 8000`) e abra `http://localhost:8000`; o aplicativo não faz requisições externas. O app não usa dependências, bibliotecas, fontes remotas ou APIs de rede.

## Recursos

- Importa CSV (vírgula, ponto e vírgula, tabulação; BOM, aspas escapadas, delimitadores dentro de aspas, células multilinha e linhas curtas) e JSON como array de objetos ou objeto com array `data`.
- Perfil por coluna: tipo numérico/textual heurístico, ausentes, valores únicos e, quando numérica, N, mínimo, Q1, mediana, média, Q3, máximo e desvio padrão amostral.
- Detecta linhas duplicadas exatas; pode removê-las.
- Correlação de Pearson por pares com valores completos; número de pares informado, sem testes de significância e sem alegação causal.
- Transformações em memória: aparar espaços externos, preencher ausentes, conversão numérica estrita, remover coluna, remover duplicatas e restaurar a importação original.
- Coluna calculada com `+ - * /`, parênteses, números e referências a colunas entre crases. O parser é próprio e não executa JavaScript nem `eval`.
- Exporta CSV e JSON. Valores textuais perigosos no início do CSV são escapados com apóstrofo para reduzir execução acidental de fórmulas em planilhas; CSV exportado pode, por isso, diferir do texto importado nesse caso. JSON preserva o valor.
- Interface em português, responsiva, com tabelas roláveis, acessibilidade básica e mensagens de erro sem inserir conteúdo importado como HTML.

## Segurança e dados

O código não envia dados, não armazena arquivos, não usa cookies, analytics, armazenamento local ou servidor externo. O conteúdo permanece em memória durante a sessão; fechar ou atualizar a página o descarta. Importar e exportar são ações explícitas no navegador. Nenhuma transformação sobrescreve o arquivo de origem. O código trata os dados importados como texto/dados, não instruções; não execute arquivos de origem como código.

Limites fixos do motor: arquivo até 5 MiB, 50.000 linhas de dados, 200 colunas, 64 Ki caracteres por célula/campo e, para limitar custo no navegador, associações somente entre as primeiras 20 colunas numéricas detectadas (todos os registros disponíveis nessas colunas são considerados por par). A prévia mostra até 50 linhas e a tabela de correlação até 100 pares. Operações podem consumir memória proporcional ao conjunto importado.

## Estatística, limites e não alegações

A inferência numérica aceita somente representações decimais com ponto e expoente padrão; formatos localizados como `1.234,56` ficam como texto até serem tratados. O tipo numérico é heurístico. Quartis usam interpolação linear; o desvio padrão é amostral (`n−1`). Pearson é descritivo, sensível a outliers e confundidores, não informa causalidade, significância ou previsão. Colunas com menos de três pares completos ou variância zero não geram correlação. Datas são tratadas como texto; não há imputação estatística avançada, pesos, testes de hipótese, modelos preditivos, agrupamento, joins, SQL, execução Python/Rust, streaming de arquivos, validação de esquema ou garantia de adequação a uma finalidade regulada. Não substitui uma revisão estatística especializada.

## Testes reproduzíveis

Com Node.js 20 ou compatível, nesta pasta:

```sh
node --check engine.js
node --check app.js
node --test test.js
```

Os testes usam apenas `node:test` e cobrem parsing, limites, estatísticas, ausentes, duplicatas, correlação, transformações, parser aritmético, rejeição de código e exportação/mitigação de fórmulas CSV.

## Licença

- Licença de distribuição do código original pendente de decisão do titular; nenhum licenciamento MIT foi autorizado neste pacote.
- Dependências de terceiros: nenhuma incluída. O navegador e as APIs JavaScript padrão são fornecidos pelo ambiente do usuário e não são redistribuídos aqui.
- Não há dados de amostra de terceiros no pacote. Não há alegação de validação regulatória ou certificação de segurança.
