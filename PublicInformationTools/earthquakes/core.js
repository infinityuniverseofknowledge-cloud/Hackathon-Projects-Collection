(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.QuakeCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const ENDPOINT = 'https://earthquake.usgs.gov/fdsnws/event/1/query';
  const MAX_LIMIT = 500;

  function validateOptions(options) {
    const o = options || {};
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if (!datePattern.test(o.startDate || '') || !datePattern.test(o.endDate || '')) {
      throw new Error('Informe datas válidas no formato AAAA-MM-DD.');
    }
    const start = new Date(o.startDate + 'T00:00:00Z');
    const end = new Date(o.endDate + 'T00:00:00Z');
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== o.startDate ||
        !Number.isFinite(end.getTime()) || end.toISOString().slice(0, 10) !== o.endDate) {
      throw new Error('Uma das datas não existe.');
    }
    if (start > end) throw new Error('A data inicial deve ser anterior ou igual à final.');
    const minMagnitude = Number(o.minMagnitude);
    if (!Number.isFinite(minMagnitude) || minMagnitude < -2 || minMagnitude > 10) {
      throw new Error('A magnitude mínima deve estar entre -2 e 10.');
    }
    const limit = Number(o.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
      throw new Error('O limite deve estar entre 1 e 500 eventos.');
    }
    if (!['time', 'time-asc', 'magnitude', 'magnitude-asc'].includes(o.orderBy)) {
      throw new Error('Ordenação inválida.');
    }
    return { startDate: o.startDate, endDate: o.endDate, minMagnitude, limit, orderBy: o.orderBy };
  }

  function buildApiUrl(options) {
    const o = validateOptions(options);
    const url = new URL(ENDPOINT);
    url.search = new URLSearchParams({
      format: 'geojson', starttime: o.startDate, endtime: o.endDate,
      minmagnitude: String(o.minMagnitude), limit: String(o.limit), orderby: o.orderBy
    }).toString();
    return url.toString();
  }

  function normalizeFeature(feature) {
    if (!feature || typeof feature !== 'object' || typeof feature.id !== 'string' || !feature.id.trim()) return null;
    const p = feature.properties;
    const g = feature.geometry;
    if (!p || !g || !Array.isArray(g.coordinates) || g.coordinates.length < 2) return null;
    const rawLon = g.coordinates[0];
    const rawLat = g.coordinates[1];
    const rawDepth = g.coordinates.length > 2 && g.coordinates[2] !== null ? g.coordinates[2] : null;
    if (typeof rawLat !== 'number' || typeof rawLon !== 'number') return null;
    const lon = rawLon;
    const lat = rawLat;
    const depth = rawDepth;
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return null;
    if (depth !== null && (typeof depth !== 'number' || !Number.isFinite(depth))) return null;
    const mag = p.mag === null || p.mag === undefined ? null : p.mag;
    if (mag !== null && (typeof mag !== 'number' || !Number.isFinite(mag))) return null;
    const time = p.time === null || p.time === undefined ? null : p.time;
    if (time !== null && (typeof time !== 'number' || !Number.isFinite(time))) return null;
    return {
      id: feature.id, place: typeof p.place === 'string' && p.place.trim() ? p.place : 'Localização não informada',
      mag, time, lat, lon, depth,
      url: typeof p.url === 'string' && /^https:\/\/earthquake\.usgs\.gov\//.test(p.url) ? p.url : null,
      tsunami: p.tsunami === 1, felt: Number.isFinite(Number(p.felt)) ? Number(p.felt) : null
    };
  }

  function normalizeCollection(data) {
    if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      throw new Error('A resposta recebida da fonte tem formato inesperado.');
    }
    return data.features.map(normalizeFeature).filter(Boolean);
  }

  function formatMagnitude(value) {
    return value === null ? 'Magnitude indisponível' : 'Magnitude ' + value.toFixed(1);
  }
  function formatTime(value) {
    if (value === null) return 'Horário não informado';
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('pt-BR', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC'
    }).format(date) + ' UTC' : 'Horário não informado';
  }
  function mapUrl(event) {
    return 'https://www.openstreetmap.org/?mlat=' + encodeURIComponent(event.lat) + '&mlon=' + encodeURIComponent(event.lon) + '#map=6/' + encodeURIComponent(event.lat) + '/' + encodeURIComponent(event.lon);
  }
  return { ENDPOINT, MAX_LIMIT, validateOptions, buildApiUrl, normalizeFeature, normalizeCollection, formatMagnitude, formatTime, mapUrl };
});
