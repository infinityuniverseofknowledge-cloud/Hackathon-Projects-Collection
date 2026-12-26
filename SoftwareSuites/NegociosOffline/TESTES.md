# Testes interativos — 26/12/2026

Escopo: rodada rápida em Chromium headless via CDP, páginas locais `file://`; testes reproduzíveis no navegador, não cobertura total. Os cinco HTMLs permaneceram sem alterações.

## Resultados

- **01 — Precificação:** valores iniciais conferiram (8 h × R$ 50, margem 30% → R$ 571,43). Com 10 h × R$ 80 + R$ 20 e margem 25%, conferiu R$ 1.093,33, custo R$ 820, margem R$ 273,33. Margem 90% foi rejeitada; estado restaurou após recarga; “Limpar” restaurou valores padrão.
- **02 — Fluxo de caixa:** saldo inicial R$ 100; entrada de R$ 100 e saída de R$ 25 em datas diferentes deram R$ 175, com ordenação por data e saldos corridos. Valor negativo foi rejeitado; excluir alterou total; CSV escapou descrição `=1+1` como `'=1+1`; importação de JSON válido substituiu os dados e recalculou R$ 17,25 (saldo R$ 10 + entrada R$ 7,25).
- **03 — Quadro de entregas:** criou entrega com cliente, data, prioridade alta e status “Em andamento”; busca filtrou; dados persistiram após recarga; remoção persistiu. Título `<img src=x onerror=alert(1)> tarefa` foi mostrado como texto, sem elemento `<img>` no DOM.
- **04 — Assinaturas:** EUR 30 trimestral e USD 120 anual produziram equivalentes mensais de € 10 e US$ 10 e anuais de € 120 e US$ 120; registro cancelado não entrou nos totais. Busca, persistência após recarga e CSV funcionaram.
- **05 — Matriz de decisão:** exemplo calculou 6,92/10 para ambas alternativas (empate); alternativa nova, edição de nome/pontuação, recarga e validação de soma de pesos zero funcionaram. Texto `<svg onload=alert(1)>` permaneceu literal; nenhum SVG foi criado.

## Segurança, console e limites

- Busca estática nos cinco arquivos não encontrou URLs `http(s)://`, `<script src>` ou `<link href>` remotos.
- Sem evidência de falha crítica de cálculo ou execução de HTML nos fluxos exercitados; não significa auditoria de segurança completa.
- O CSV de fluxo foi lido diretamente e confirmou a proteção contra fórmula. O download efetivo dos arquivos JSON não foi confirmado. A importação JSON válida foi exercitada no fluxo de caixa; importação de backup dos outros apps ficou fora desta rodada.
- A captura confiável de console/rede e o teste final de downloads foram interrompidos por timeout/perda da sessão CDP. Portanto, **não atesto console limpo nem ausência total de tráfego**.
- Sem mudanças nos HTMLs; apenas este relatório foi criado. Cobertura limitada aos cenários acima, sem testes móveis, impressão, armazenamento cheio, limites máximos ou fuzzing.

## Empacotamento posterior

Após os testes interativos, os apps 02 e 05 foram empacotados em HTMLs autocontidos com gzip e `DecompressionStream`. Em Node, o carregador descompactou cada arquivo e produziu texto idêntico ao HTML testado. Tentativas de executar os invólucros no Chromium não produziram DOM antes do timeout: funcionamento dos invólucros no navegador não está confirmado. Os apps 01, 03 e 04 não foram modificados.
