"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("./weather-core.js");

test("valida e normaliza nome de localidade", () => {
  assert.deepEqual(core.validatePlace("  Curitiba  "), { ok: true, value: "Curitiba" });
});

test("rejeita busca vazia, curta e acima do limite", () => {
  assert.equal(core.validatePlace("   ").ok, false);
  assert.equal(core.validatePlace("A").ok, false);
  assert.equal(core.validatePlace("x".repeat(81)).ok, false);
  assert.equal(core.validatePlace("x".repeat(80)).ok, true);
});

test("monta consulta de geocoding em português com máximo de cinco", () => {
  const url = new URL(core.buildGeocodingUrl("São Paulo, Brasil"));
  assert.equal(url.hostname, "geocoding-api.open-meteo.com");
  assert.equal(url.searchParams.get("name"), "São Paulo, Brasil");
  assert.equal(url.searchParams.get("count"), "5");
  assert.equal(url.searchParams.get("language"), "pt");
});

test("recusa texto inválido ao criar URL de geocoding", () => {
  assert.throws(() => core.buildGeocodingUrl(" "), /Digite uma cidade/);
});

test("monta previsão em Celsius, km/h, timezone automático e cinco dias", () => {
  const url = new URL(core.buildForecastUrl({ latitude: -27.5954, longitude: -48.548 }));
  assert.equal(url.hostname, "api.open-meteo.com");
  assert.equal(url.searchParams.get("timezone"), "auto");
  assert.equal(url.searchParams.get("forecast_days"), "5");
  assert.equal(url.searchParams.get("temperature_unit"), "celsius");
  assert.equal(url.searchParams.get("wind_speed_unit"), "kmh");
  assert.match(url.searchParams.get("daily"), /temperature_2m_max/);
});

test("recusa coordenadas ausentes e impossíveis", () => {
  assert.throws(() => core.buildForecastUrl({ latitude: null, longitude: 0 }), /coordenadas/);
  assert.throws(() => core.buildForecastUrl({ latitude: 91, longitude: 0 }), /coordenadas/);
  assert.throws(() => core.buildForecastUrl({ latitude: 0, longitude: -181 }), /coordenadas/);
});

test("traduz códigos meteorológicos e mantém fallback", () => {
  assert.equal(core.describeWeather(0), "Céu limpo");
  assert.equal(core.describeWeather("61"), "Chuva leve");
  assert.equal(core.describeWeather(999), "Condição não informada");
});

test("formata medidas e campos ausentes sem inventar zero", () => {
  assert.equal(core.formatTemperature(20.6), "21 °C");
  assert.equal(core.formatTemperature(null), "—");
  assert.equal(core.formatPercent(49.6), "50%");
  assert.equal(core.formatPercent(undefined), "—");
});

test("preserva o horário de parede retornado pelo fuso da localidade", () => {
  assert.equal(core.formatLocalDate("2027-01-02T12:30", "America/Sao_Paulo", { hour: "2-digit", minute: "2-digit", hour12: false }), "12:30");
  assert.equal(core.formatLocalDate("2027-01-02", "America/Sao_Paulo", { day: "2-digit", month: "2-digit" }), "02/01");
});

test("retorna traço para data ou fuso inválido", () => {
  assert.equal(core.formatLocalDate("2027-01-02", "Invalid/Zone", {}), "—");
  assert.equal(core.formatLocalDate("", "UTC", {}), "—");
});
