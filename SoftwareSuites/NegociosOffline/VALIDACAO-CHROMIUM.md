# Validação dos aplicativos empacotados

Testes no Chromium 148, usando os mesmos blobs que estão na branch do PR #19:

- Fluxo de caixa: saldo inicial de 50, entrada de 100 e saída de 25 produziram 125; lançamentos persistiram após recarregar. Texto com marcação HTML foi exibido como texto. O CSV neutralizou o prefixo de fórmula testado; CSV e backup foram inspecionados como Blob.
- Matriz de decisão: alterações produziram notas 8,17/10 e 3,58/10; valores persistiram após recarregar. Marcação foi exibida como texto e o CSV neutralizou o prefixo de fórmula testado. CSV e backup foram inspecionados como Blob.
- Sem erros JavaScript ou solicitações externas observadas durante esses cenários.

Limitações: não foram testadas gravação física dos downloads nem importação de backups. O CSV do fluxo pode representar números negativos como texto. Os arquivos empacotados exigem suporte a DecompressionStream gzip. Os resultados não provam ausência de falhas nem lucratividade.

Esta validação posterior substitui a observação anterior em README.md e TESTES.md de que os pacotes ainda não tinham sido testados em navegador.