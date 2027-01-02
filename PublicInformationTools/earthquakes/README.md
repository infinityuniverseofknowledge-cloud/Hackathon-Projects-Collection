# Terremotos — consulta pública USGS

Aplicativo web estático, em português e sem bibliotecas externas. Abra `index.html` em um navegador com internet; a página consulta a API GeoJSON do USGS diretamente. Não há servidor, conta, chave ou armazenamento local.

## Filtros

Período (datas inclusivas da API), magnitude mínima entre -2 e 10, limite de 1 a 500 registros e ordenação por horário ou magnitude.

## Testes

Com Node.js 20 ou compatível, na pasta deste projeto:

```sh
node --test tests/core.test.cjs
```

## Limitações

Depende da disponibilidade, revisão e política de acesso/CORS do endpoint público USGS e da conectividade do dispositivo. Resultados limitam-se ao máximo selecionado e não representam necessariamente todos os eventos. Horários são apresentados em UTC. O mapa abre no OpenStreetMap, e os detalhes abrem a página-fonte do USGS quando fornecida. Não é serviço de alerta sísmico, não substitui autoridades, não fornece previsão e não garante integridade/completude além do catálogo consultado.
