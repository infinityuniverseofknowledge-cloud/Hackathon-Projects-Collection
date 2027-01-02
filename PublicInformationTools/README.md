# Ferramentas de Informação Pública

Três aplicativos web independentes, em português, que consultam fontes públicas reais:

- **Clima**: busca de localidades e previsão do tempo pelo Open-Meteo.
- **Terremotos**: pesquisa de eventos e filtros pela USGS.
- **Pesquisa científica**: pesquisa de metadados de publicações pelo Crossref.

Abra `index.html` por um servidor HTTP(S) e escolha uma ferramenta. Por exemplo, para desenvolvimento local, execute `python3 -m http.server` nesta pasta e acesse o endereço local indicado. A mera presença dos arquivos no GitHub não significa que estejam implantados em um site público.

As consultas exigem internet e dependem de disponibilidade, políticas e limites de cada provedor. Os termos buscados e dados da consulta são enviados diretamente ao serviço correspondente. Os resultados não substituem orientações oficiais, alertas de segurança nem avaliação científica; links científicos não garantem acesso ao texto integral. Nenhuma ferramenta exige chave ou pacote adicional.

## Testes

Com Node.js instalado: `node --test weather/weather-core.test.js earthquakes/tests/core.test.cjs research/tests/core.test.mjs`. Testes unitários não substituem testes em dispositivos reais ou em todos os navegadores. Consulte os READMEs individuais para detalhes e limitações.
