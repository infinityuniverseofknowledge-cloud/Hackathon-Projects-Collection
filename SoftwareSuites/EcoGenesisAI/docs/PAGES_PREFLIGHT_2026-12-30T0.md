# EcoGenesis Pages cache-aware preflight — 2026-12-30 T0

## Escopo e refs

- Trabalho somente de tooling, testes e documentação; `index.html` do produto não foi alterado.
- Base: head da PR #23, `0646199a8996b661e6cf592f984eb90827cbd82b` (`evolution/ecogenesis-pages-threeway-preflight-20261229t0`).
- Baseline `main`: `1a197177245769e28eed223cc41da51cb53242f1`.
- Candidato do HTML: head da PR #10, `017c4aef07b7d21b7f4b8339c0778eee8876eb1c`.

## Comparação remota observada

Em 2026-12-30 às 03:08:58 UTC (00:08:58 -03), o GET ao URL público `https://infinityuniverseofknowledge-cloud.github.io/Hackathon-Projects-Collection/SoftwareSuites/EcoGenesisAI/` respondeu HTTP 200 com 133.505 bytes e Git blob SHA `bc0ea13d10312519ab0df8a8207edc3297c529a3`. Isso coincide com o arquivo de `main`, não com o candidato: o head #10 contém 134.142 bytes, blob `0ecd19a5a59f0cd3d815e3d2601371cf531ca04b`. O head #23 também contém o mesmo blob candidato do #10.

O pedido já usou `Cache-Control: no-cache, max-age=0` e `Pragma: no-cache`; a resposta ainda informou `X-Cache: HIT`, `Age: 268`, `Cache-Control: max-age=600`, `Last-Modified: Sun, 13 Dec 2026 11:52:10 GMT` e `ETag: "6b1e86ea-20981"`. Portanto, pedidos de revalidação não forçaram uma leitura direta da origem nesta observação. Os cabeçalhos são apenas evidência diagnóstica, não prova de qual commit foi implantado.

## Mudança e evidência de testes

`compare_published_page.py` agora envia as diretivas de revalidação e pode capturar, de forma opcional, somente `Cache-Control`, `Age`, `ETag`, `Last-Modified` e `X-Cache`. Valores vazios, maiores que 256 caracteres ou com caracteres de controle são descartados; outros cabeçalhos (por exemplo `Set-Cookie`) nunca entram no relatório. A função mantém o retorno de bytes/SHA de duas posições para não quebrar os consumidores existentes. O CLI de três vias inclui o campo `published.cache_headers`, sem elevar esses metadados a uma decisão de proveniência.

- `python -m unittest discover -s tests -v`: 80 testes passaram.
- `node --test tests/test_html_validation.js`: 9/9 passaram.
- Os testes incluem checagem dos headers enviados, allowlist/limites de metadados, JSON no CLI e controle negativo de erro.
- A observação de rede foi um GET público, sem credenciais. Não foram usados browser, CI, merge, deploy ou alteração de configuração de Pages neste slot.

## Execução do CLI de três vias

Às aproximadamente 03:10 UTC, o CLI alterado fez GETs aos refs imutáveis e ao Pages público. Com arquivo local do candidato #10, alvo #10 e baseline `main`, retornou `PAGE_BYTES_MATCH_BASELINE_ONLY`, exit 1; `local.matches_target=true`, Pages igual à baseline e não ao alvo. No controle, com arquivo local de `main`, alvo `main` e baseline #10, retornou `PAGE_BYTES_MATCH_TARGET`, exit 0; bytes locais e publicados coincidiram com o alvo. Em ambas as leituras o Pages retornou blob `bc0ea13d10312519ab0df8a8207edc3297c529a3` (133.505 bytes) e `X-Cache: HIT`, `Age: 330`.

## Configuração de publicação ainda não confirmada

A PR #10 segue aberta em draft, sem merge, com base em `main` e alvo no commit candidato citado acima; a consulta de checks retornou zero check runs. `git ls-remote` não encontrou `gh-pages`; a API pública anônima para `GET /repos/{owner}/{repo}/pages` respondeu 404. Isso não identifica a configuração de origem de Pages. Não concluo se há cache obsoleto, source configurado em main/outro diretório ou outro fluxo; nenhuma configuração foi alterada. A PR #25 foi aberta como draft, empilhada sobre a #23: https://github.com/infinityuniverseofknowledge-cloud/Hackathon-Projects-Collection/pull/25.

Repetição do CLI às aproximadamente 03:11 UTC: candidato `PAGE_BYTES_MATCH_BASELINE_ONLY` / exit 1 e controle positivo `PAGE_BYTES_MATCH_TARGET` / exit 0, ambos com blob de main, `X-Cache: HIT`, `Age: 417`. Na validação posterior do head remoto imutável `8c31df6f461f70044a9fabfcc105b574f5c6abcb` (cerca de 03:16 UTC), o caso candidato retornou `Age: 0` e o controle `Age: 1`; ambos ainda tinham `X-Cache: HIT`, `Cache-Control: max-age=600`, o mesmo ETag e `Last-Modified` de 13/12. O conteúdo continuou igual a main e diferente do candidato. Valores Age são amostras por resposta, não uma garantia de bypass de cache nem prova de proveniência. Em um A/B separado (~03:19 UTC), GET sem diretivas e GET com `no-cache` retornaram corpo exatamente igual (133.505 bytes), mesmo ETag, Age 170 e `X-Cache: HIT`; portanto, neste teste controlado, os cabeçalhos não produziram bypass observável.

## Estado e limite operacional

O preflight continua a apontar divergência entre o candidato e o corpo servido; a comparação controla se o corpo coincide com o candidato ou com `main`, mas não identifica a origem do deployment. A publicação do HTML candidato permanece não realizada: a alteração funcional do produto segue em PR para revisão/aprovação, e este ciclo não publicou nem implantou nada. `GLOBAL_SOFTWARE_INNOVATION_LAB_EXECUTION_STATE.md` não existe nas refs consultadas; não foi criado. A anotação contínua fica em `INFINITY_GITHUB_EVOLUTION_STATE.md`.
