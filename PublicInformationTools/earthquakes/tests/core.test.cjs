'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../core.js');

const valid = { startDate: '2026-12-01', endDate: '2026-12-02', minMagnitude: '2.5', limit: '100', orderBy: 'time' };
const feature = (overrides = {}) => ({
  type: 'Feature', id: 'us-test-1', properties: { place: '12 km ao norte', mag: 4.2, time: 1764633600000, url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1', tsunami: 0, felt: 3 },
  geometry: { type: 'Point', coordinates: [-70.25, -25.5, 18.2] }, ...overrides
});

test('constrói URL GeoJSON USGS com todos os filtros', () => {
  const url = new URL(core.buildApiUrl(valid));
  assert.equal(url.origin, 'https://earthquake.usgs.gov');
  assert.equal(url.pathname, '/fdsnws/event/1/query');
  assert.deepEqual(Object.fromEntries(url.searchParams), { format: 'geojson', starttime: valid.startDate, endtime: valid.endDate, minmagnitude: '2.5', limit: '100', orderby: 'time' });
});
test('aceita datas e limites nas bordas válidas', () => {
  assert.doesNotThrow(() => core.validateOptions({ ...valid, minMagnitude: '-2', limit: '1', orderBy: 'magnitude-asc' }));
  assert.doesNotThrow(() => core.validateOptions({ ...valid, minMagnitude: '10', limit: '500' }));
});
test('recusa intervalo invertido e data de calendário inexistente', () => {
  assert.throws(() => core.buildApiUrl({ ...valid, startDate: '2026-12-03' }), /anterior ou igual/);
  assert.throws(() => core.buildApiUrl({ ...valid, endDate: '2026-02-30' }), /não existe/);
});
test('recusa magnitudes, limites e ordenação fora dos parâmetros permitidos', () => {
  for (const options of [{ minMagnitude: 'NaN' }, { minMagnitude: '10.1' }, { limit: '0' }, { limit: '501' }, { orderBy: 'inject' }]) {
    assert.throws(() => core.buildApiUrl({ ...valid, ...options }));
  }
});
test('normaliza evento válido, coordenadas, magnitude e fonte', () => {
  const e = core.normalizeFeature(feature());
  assert.equal(e.id, 'us-test-1'); assert.equal(e.lat, -25.5); assert.equal(e.lon, -70.25);
  assert.equal(e.depth, 18.2); assert.equal(e.mag, 4.2); assert.equal(e.felt, 3); assert.match(e.url, /^https:\/\/earthquake\.usgs\.gov\//);
});
test('descarta registros incompletos ou coordenadas impossíveis', () => {
  assert.equal(core.normalizeFeature(null), null);
  assert.equal(core.normalizeFeature({ ...feature(), id: '' }), null);
  assert.equal(core.normalizeFeature({ ...feature(), geometry: { coordinates: [181, 0] } }), null);
  assert.equal(core.normalizeFeature({ ...feature(), geometry: { coordinates: [0, -91] } }), null);
});
test('descarta campos numéricos vazios ou nulos em GeoJSON malformado', () => {
  assert.equal(core.normalizeFeature(feature({ geometry: { type: 'Point', coordinates: [null, 0, 1] } })), null);
  assert.equal(core.normalizeFeature(feature({ properties: { ...feature().properties, mag: '' } })), null);
  assert.equal(core.normalizeFeature(feature({ properties: { ...feature().properties, time: '' } })), null);
});
test('permite fonte não confiável ausente sem criar link de fonte', () => {
  const e = core.normalizeFeature(feature({ properties: { ...feature().properties, url: 'javascript:alert(1)' } }));
  assert.equal(e.url, null);
});
test('valida coleção e descarta features malformadas sem falhar o lote', () => {
  const events = core.normalizeCollection({ type: 'FeatureCollection', features: [feature(), null, { id: 'bad' }] });
  assert.equal(events.length, 1); assert.equal(events[0].id, 'us-test-1');
  assert.throws(() => core.normalizeCollection({ features: [] }), /formato inesperado/);
});
test('formata magnitude, horário e link cartográfico', () => {
  assert.equal(core.formatMagnitude(3.4), 'Magnitude 3.4');
  assert.equal(core.formatMagnitude(null), 'Magnitude indisponível');
  assert.match(core.formatTime(1764633600000), /UTC$/);
  assert.match(core.mapUrl({ lat: -25.5, lon: -70.25 }), /^https:\/\/www\.openstreetmap\.org\//);
});
