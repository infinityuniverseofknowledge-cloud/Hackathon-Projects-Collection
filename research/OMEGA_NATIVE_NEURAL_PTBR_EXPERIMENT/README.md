# OMEGA Native Neural — experimento PT-BR

**Status: experimento de pesquisa; não é um assistente útil validado e não substitui o OMEGA original nem a versão v1.1.**

Este diretório contém um HTML autônomo com um pequeno Transformer causal experimental, tokenizer e pesos embutidos. O arquivo foi preservado sem modificações em relação ao candidato local.

## Limitações verificadas

- Treino de pesquisa: 102 exemplos sintéticos; 13 exemplos mantidos para teste. Os exemplos não passaram por revisão humana.
- O modelo tem 14.044 parâmetros.
- O relatório registra queda de entropia cruzada no conjunto de teste, mas isso não demonstrou capacidade conversacional.
- As gerações qualitativas reservadas são texto incoerente em português. Portanto, não se deve apresentar este artefato como um assistente funcional.
- A execução em navegador real não foi validada neste artefato.
- Este não é o modelo Aira-2 e não contém seus pesos.

## Arquivos

- `OMEGA_NATIVE_NEURAL_PTBR_EXPERIMENT.html` — artefato experimental autocontido.
- `ptbr_neural_html_artifact_report.json` — dados do experimento, métricas e exemplos qualitativos.

O branch é isolado; nada foi mesclado à branch principal.
