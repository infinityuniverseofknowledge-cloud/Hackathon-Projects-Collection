import test from "node:test";
import assert from "node:assert/strict";
import { API_ENDPOINT, MAX_OFFSET, MAX_PAGE, PAGE_SIZE, buildApiUrl, normalizeWork, parseCrossrefResponse, safeHttpsUrl } from "../core.mjs";

test("buildApiUrl codifica consulta e paginação dentro do endpoint fixo", () => {
  const url = new URL(buildApiUrl("  graph theory & trees ", 3));
  assert.equal(url.origin + url.pathname, API_ENDPOINT);
  assert.equal(url.searchParams.get("query"), "graph theory & trees");
  assert.equal(url.searchParams.get("rows"), String(PAGE_SIZE));
  assert.equal(url.searchParams.get("offset"), "20");
  assert.match(url.searchParams.get("select"), /DOI/);
});

test("rejeita busca curta, longa, páginas inválidas e offset além do limite Crossref", () => {
  assert.throws(() => buildApiUrl("x"), RangeError);
  assert.throws(() => buildApiUrl("x".repeat(161)), RangeError);
  assert.throws(() => buildApiUrl("ok", 0), RangeError);
  assert.throws(() => buildApiUrl("ok", 1.5), RangeError);
  assert.equal(MAX_PAGE, 1001);
  assert.equal(MAX_OFFSET, 10000);
  assert.equal(new URL(buildApiUrl("ok", MAX_PAGE)).searchParams.get("offset"), "10000");
  assert.throws(() => buildApiUrl("ok", MAX_PAGE + 1), /limite de offset/);
});

test("normaliza metadados, autores, data e DOI", () => {
  const got = normalizeWork({
    DOI: "10.1234/example.2", title: ["  Estudo útil  "],
    author: [{ given: "Ana", family: "Silva" }, { family: "Oliveira" }],
    published: { "date-parts": [[2024, 5, 9]] },
    "container-title": ["Revista X"], publisher: "Editora", type: "journal-article",
    "is-referenced-by-count": 12, URL: "https://api.crossref.org/works/10.1234/example.2"
  });
  assert.equal(got.title, "Estudo útil");
  assert.deepEqual(got.authors, ["Ana Silva", "Oliveira"]);
  assert.equal(got.date, "09/05/2024");
  assert.equal(got.year, "2024");
  assert.equal(got.url, "https://doi.org/10.1234/example.2");
  assert.equal(got.citations, 12);
});

test("rejects impossible calendar days and safely normalizes malformed items", () => {
  assert.equal(normalizeWork({ published: { "date-parts": [[2024, 2, 30]] } }).date, null);
  assert.equal(normalizeWork({ published: { "date-parts": [[2024, 2, 29]] } }).date, "29/02/2024");
  assert.equal(normalizeWork(null).title, "Título não informado");
});

test("não cria link para protocolo ou DOI não validado", () => {
  assert.equal(safeHttpsUrl("javascript:alert(1)"), null);
  assert.equal(safeHttpsUrl("http://example.org"), null);
  assert.equal(safeHttpsUrl("https://crossref.org@evil.example/paper"), null);
  assert.equal(normalizeWork({ DOI: "javascript:bad", URL: "javascript:bad" }).url, null);
  assert.equal(safeHttpsUrl("https://example.org/paper"), "https://example.org/paper");
});

test("lida com campos faltantes e data inválida", () => {
  const got = normalizeWork({ title: [], published: { "date-parts": [[2020, 13]] } });
  assert.equal(got.title, "Título não informado");
  assert.equal(got.date, null);
  assert.deepEqual(got.authors, []);
});

test("valida formato de resposta e normaliza lista", () => {
  assert.deepEqual(parseCrossrefResponse({ message: { "total-results": 1, items: [{ title: ["A"] }] } }), {
    items: [normalizeWork({ title: ["A"] })], total: 1
  });
  assert.throws(() => parseCrossrefResponse({ message: { items: [] } }), TypeError);
});
