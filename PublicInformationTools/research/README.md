# Pesquisa científica (Crossref)

Aplicação web estática, independente e sem bibliotecas externas: HTML, CSS e JavaScript nativos. Pesquisa metadados por consulta na API pública do Crossref; não requer chave.

## Uso

Sirva esta pasta por um servidor HTTP estático e abra `index.html`. Por usar módulos JavaScript e `fetch`, a abertura direta como `file://` pode ser bloqueada pelo navegador. A hospedagem deve permitir chamadas do navegador à API Crossref (CORS).

## Testes

Requer Node.js com suporte a `node:test` (Node 18+ recomendado); não instala dependências:

```sh
node --test tests/core.test.mjs
```

## Escopo e limites

- Consulta `https://api.crossref.org/works`, 10 registros por página. A paginação por offset do Crossref termina no offset 10.000 (página 1001); esta ferramenta não usa cursor para avançar além desse limite.
- A cobertura depende dos metadados depositados no Crossref. A consulta e o total informado não significam que todos os trabalhos publicados estejam indexados.
- Exibe metadados e link HTTPS do DOI/registro quando disponível; não fornece nem promete texto integral de acesso aberto.
- Metadados, presença no índice e contagem de citações não atestam revisão por pares, qualidade ou validade científica.
- Requer conexão com a internet. Limites de uso, indisponibilidade, bloqueios CORS ou alterações na API podem impedir a consulta.
- A busca é transmitida ao Crossref. Não inclua dados privados nos termos.
