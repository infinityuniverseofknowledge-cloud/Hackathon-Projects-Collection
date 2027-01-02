# EcoGenesis AI

Sustainability intelligence platform — assess your footprint, get recommendations, track goals. Runs entirely in the browser. No accounts, no tracking.

Author: Miqueias B Werlich
Challenge: Sustain-a-thon 2.0
License: MIT

## Como abrir no Android

1. Abra o app **Arquivos** do Android
2. Navegue até **Downloads** > **EcoGenesisAI**
3. Toque em **index.html**
4. Escolha abrir com **Chrome** (ou qualquer navegador)

Pronto. Funciona offline, sem servidor, sem instalação.

## Alternativa: servidor local (Termux)

Se preferir servir via HTTP:

    cd ~/storage/downloads/EcoGenesisAI
    python3 -m http.server 8000

Depois abra no Chrome: http://localhost:8000

## Recursos

- Assessment com validação completa
- Cálculo de emissões documentado
- Score 0-100 transparente
- Recomendações baseadas nos seus dados reais
- Metas com progresso e prazos
- Export CSV e JSON
- Persistência em localStorage
- Dados demo claramente rotulados
- Responsivo mobile

## Estrutura

    EcoGenesisAI/
      index.html                ← APP PRINCIPAL
      README.md
      logic.py                  ← espelho Python para testes
      compare_remote_file.py    ← comparação read-only com GitHub Contents API
      compare_published_page.py ← comparação read-only com GitHub Pages
      compare_release_state.py  ← preflight local/ref/Pages, sem deployment
      data/
        emission_factors.json
      tests/
        test_logic.py
        test_compare_remote_file.py
        test_compare_published_page.py
        test_compare_release_state.py
      docs/
        PAGES_PREFLIGHT_2026-12-29T0.md
        PAGES_PREFLIGHT_2026-12-30T0.md

## Testes (desenvolvimento, sem pacotes Python)

Da raiz do repositório, sem instalar pacotes:

    python3 -m unittest discover -s SoftwareSuites/EcoGenesisAI/tests -v
    node --test SoftwareSuites/EcoGenesisAI/tests/test_html_validation.js

O teste Node executa funções extraídas do HTML em contexto isolado, usa os fatores reais do arquivo e verifica o bloqueio do overflow no fluxo de `calculate()` com elementos simulados; também compila o bloco JavaScript sem executá-lo. Não testa DOM nem substitui testes em navegador. Os comandos foram verificados com Python 3.14.4 e Node.js 20.19.2.

## Comparação remota do HTML (desenvolvimento)

Para comparar uma cópia local com o arquivo na branch/commit indicado do GitHub, use o utilitário read-only:

    python3 SoftwareSuites/EcoGenesisAI/compare_remote_file.py \
      --local SoftwareSuites/EcoGenesisAI/index.html \
      --owner infinityuniverseofknowledge-cloud \
      --repo Hackathon-Projects-Collection \
      --ref 'evolution/ecogenesis-publication-20261216t0' \
      --path SoftwareSuites/EcoGenesisAI/index.html

`MATCH` retorna código 0; `MISMATCH`, 1; falha de API/validação, 2. O utilitário usa a API pública de conteúdo do GitHub sem credenciais e compara bytes e Git blob SHA; não altera o repositório. Ele não confirma que uma hospedagem implantou ou serve esse arquivo. A ferramenta é separada do HTML: o app continua sem chamadas de rede.

## Preflight de conteúdo publicado (desenvolvimento, read-only)

Para comparar uma cópia local com um commit candidato, um commit-base e o corpo atual do GitHub Pages em uma execução:

    python3 SoftwareSuites/EcoGenesisAI/compare_release_state.py \
      --local SoftwareSuites/EcoGenesisAI/index.html \
      --owner infinityuniverseofknowledge-cloud \
      --repo Hackathon-Projects-Collection \
      --path SoftwareSuites/EcoGenesisAI/index.html \
      --target-ref candidate-commit-sha \
      --baseline-ref baseline-commit-sha \
      --pages-url https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/

Prefira refs imutáveis (commit SHAs) ao registrar evidência. Código de saída 0 significa que os bytes locais, do alvo e do corpo lido de Pages coincidem; 1 significa divergência verificada; 2 significa falha de leitura, API ou validação. A saída declara se Pages coincide com o alvo, com a base ou com nenhum dos dois. As três leituras são sequenciais, não uma transação atômica; repita se houver deployment concorrente. O verificador prova igualdade de conteúdo, não qual ref/commit causou o deployment. O CLI usa os comparadores GET padrão e não faz deploy, merge nem grava no repositório; funções de callback injetadas por quem importa o módulo podem ter efeitos próprios e ficam fora dessa garantia. O preflight não é importado pelo app. O CLI envia `Cache-Control: no-cache, max-age=0` e `Pragma: no-cache` como pedidos de revalidação e, quando disponíveis, inclui uma allowlist de cabeçalhos de cache em `published.cache_headers`. São diagnósticos: um CDN ainda pode responder `HIT`, e esses cabeçalhos não identificam o commit implantado nem garantem uma leitura da origem.

## Metodologia

**Fatores são DEMO VALUES**, não constantes científicas.
- Eletricidade: 0.45 kg CO2e/kWh (média global ilustrativa)
- Água: 0.0003 kg CO2e/L
- Resíduos: 0.5 kg CO2e/kg (aterro)
- Transporte: 0.192 kg CO2e/km (carro médio)

Fórmula:

    estimated_emissions = activity_value * emission_factor

Score:

    energy = 100 - max(0, pp - 150) * 0.15
    water  = 100 - max(0, pp - 3000) * 0.008
    waste  = (diverted / total) * 100
    TOTAL = energy*0.35 + water*0.30 + waste*0.35

Benchmarks (150 kWh, 3000 L) são ilustrativos, não oficiais.

## Privacidade

- Zero chamadas de rede
- Zero API keys
- Zero telemetria
- Todos os dados ficam no localStorage do navegador

## Limitações

- Fatores são demos, não medições verificadas
- Score é indicador customizado, não certificação
- Água só conta tratamento + bombeamento
- Resíduos assumem aterro (reciclagem não modelada separadamente)
- Dados perdidos se limpar o navegador

## Licença

MIT
