# Tempo ao redor

Consulta meteorológica estática, responsiva e em português. Sem bibliotecas, instalação, chave de API ou servidor próprio.

## Executar

Sirva esta pasta por HTTP(S) (não abra somente como `file://`, pois o navegador pode bloquear chamadas externas). Em um ambiente com Python 3:

```sh
python3 -m http.server 8000
```

Abra `http://localhost:8000/`. O navegador precisa de acesso à internet para consultar as APIs.

## Dados e atribuição

- Busca de localidades: Open-Meteo Geocoding API (`geocoding-api.open-meteo.com`).
- Condições atuais, horários e previsão diária: Open-Meteo Forecast API (`api.open-meteo.com`).
- Unidades mostradas: °C, km/h, mm e porcentagem; o fuso vem da resposta da API.
- O rodapé da aplicação atribui e vincula as fontes. Resultados e previsões dependem da disponibilidade e dos dados oferecidos pelos provedores.

## Testes

Sem dependências adicionais, com Node.js:

```sh
node --test weather-core.test.js
node --check app.js
node --check weather-core.js
```
