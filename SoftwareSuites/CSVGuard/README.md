# CSV Claro

Aplicativo local, sem dependências, para uma triagem rápida de CSVs de pequenos criadores: confere algumas inconsistências estruturais e destaca células com prefixos que podem ser interpretados como fórmulas por planilhas. Interface em português, responsiva e operável por teclado/leitor de tela.

## Executar

- Abra `index.html` em um navegador moderno. Não há servidor, instalação, conta ou conexão de rede necessária.
- Cole CSV ou selecione um arquivo de até 1 MiB; então escolha **Verificar CSV**.
- Use **Carregar exemplo** para uma demonstração sem arquivo externo.
- Testes (Node.js 18+; usa apenas módulos nativos): `node --test tests/*.test.js`

## O que verifica

- Sintaxe CSV delimitada por vírgulas: campos entre aspas, vírgulas e quebras de linha dentro de aspas, aspas escapadas (`""`), BOM inicial e finais de linha LF/CRLF/CR.
- Linhas com quantidade de colunas diferente do cabeçalho, cabeçalhos vazios/duplicados, linhas vazias e alguns caracteres de controle, inclusive o bloco C1.
- Prefixos `=`, `+`, `-` e `@` no início da célula, mesmo após espaços e controles C0/C1 (incluindo U+0085). É um alerta conservador: números negativos e outros dados legítimos podem ser sinalizados. A checagem não tenta reproduzir o comportamento de cada planilha.

## Limites e segurança

- Limites do parser: 1.048.576 caracteres, 20.000 linhas, 200 colunas por linha e 65.536 caracteres por campo. O seletor de arquivo também limita o tamanho a 1 MiB. O navegador lê o arquivo local; o código não faz requisições de rede, não persiste os dados e não os transmite.
- CSV malformado é rejeitado com erro; a gramática é deliberadamente estrita (por exemplo, não aceita espaços ou outro texto depois da aspa de fechamento). Não há suporte a delimitadores alternativos, formatos de planilha binários, codificações escolhidas pelo usuário ou conversões regionais.
- Os alertas não são correção nem sanitização. Esta ferramenta não oferece garantia de segurança, não detecta todas as fórmulas/injeções, não certifica arquivos e não substitui revisão manual ou controles do software de destino. Não abra dados não confiáveis em ambientes sensíveis com base apenas neste resultado.
- Todo o conteúdo analisado é considerado dado não confiável e mostrado com APIs de texto, sem interpretar HTML. Os alertas exibem no máximo 100 linhas de resultado, embora os totais considerem todos os itens.

## Estrutura

- `index.html` — página, estilos e interface acessível.
- `app.js` — eventos da interface e apresentação dos resultados.
- `csvguard.js` — parser CSV e regras de triagem, sem dependências.
- `tests/csvguard.test.js` — parser, limites e triagem, testados com `node:test`.
- `tests/app.test.js` — harness DOM mínimo para estado de resultados e leitura de arquivos; não substitui teste em navegador.
- `examples/demo.csv` — exemplo pequeno e não sensível para abrir/carregar.

Sem alegações de novidade ou certificação; é uma ferramenta utilitária com escopo explicitamente limitado.
