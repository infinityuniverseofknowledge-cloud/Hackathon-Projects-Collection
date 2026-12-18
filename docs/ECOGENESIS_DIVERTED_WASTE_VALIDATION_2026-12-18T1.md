# EcoGenesis: entrada de resíduos — 2026-12-18 T1

## Escopo e segurança

Base revalidada: PR #10, branch `evolution/ecogenesis-publication-20261216t0`, head `ff7ff2985a0147a9d337f2af65bc327fff4bf858`. PR #4 permanece aberto sobreposto em outra branch (`d047a8f…`); PR #5 FASTQ continua no head `c309145…`. Os três estão em draft e sem check runs reportados. Foi criada apenas a branch candidata `evolution/ecogenesis-waste-pair-20261218t1`, diretamente sobre o head #10. `main` e os heads #4/#5/#10 não foram alterados.

## Achado reproduzido

No head #10, as duas validações aceitavam cada metade do dado de resíduos sozinha. `waste_diverted_kg=10` passava, mas a estimativa ignorava o valor e retornava emissões de resíduos iguais a 0. `waste_kg=10` também passava com reciclagem em branco e assumia 0 kg desviados, retornando 5 kg CO2e e score 0 com cobertura parcial de 35%. Esse zero implícito não distingue “não reciclado” de “não medido”. Os fatores continuam explicitamente demonstrativos/de baixa confiança; não foram recalibrados.

## Alteração candidata

A validação Python e a do formulário HTML exigem agora os dois valores para o mesmo período. Se nada foi desviado, o usuário informa 0. Um par completo ainda obedece a `desviado <= total`. Erro de validação ocorre antes de alterar o estado da avaliação. O hint da interface esclarece a entrada explícita de zero.

Arquivos alterados: `logic.py`, `index.html`, `tests/test_logic.py`, `tests/test_html_validation.js` e este checkpoint. Nenhum arquivo de licença, fator, preço, publicação ou configuração financeira foi tocado.

## Evidências

- Baseline: 47/47 testes Python e 9/9 testes Node.
- Candidato: 49/49 testes Python e 11/11 testes Node; sintaxe Python e JavaScript aprovada; o script inline executável do HTML foi verificado sintaticamente em Node VM.
- Comparação determinística de 20.000 entradas completas, com o formato real do formulário: validação Python/JS concordou em 20.000/20.000 casos.
- FASTQ, revalidado em separado no head #5: 16/16 testes Node passaram. O checkout remoto permanece no head publicado; sem Vitest, `tsc` ou CI reportado. A execução não foi teste de navegador.
- Diff: +67/−3 linhas; sem whitespace final nos trechos alterados. Fatores demonstrativos continuam sem verificação regional; não houve instalação, deployment nem publicação de produto.

## Estado do repositório

`GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não existe em `main` nem no head #5. `INFINITY_GITHUB_EVOLUTION_STATE.md` está no head #5 (blob `56c81dd…`), mas não em `main` ou no head #10. Para evitar conflito com o PR #5 concorrente, o checkpoint deste ciclo fica neste documento da branch EcoGenesis; nenhum histórico existente foi sobrescrito.
