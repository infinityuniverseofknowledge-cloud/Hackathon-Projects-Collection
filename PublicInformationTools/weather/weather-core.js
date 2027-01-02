(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.WeatherCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
  const WEATHER = {
    0: "Céu limpo", 1: "Predominantemente limpo", 2: "Parcialmente nublado", 3: "Encoberto",
    45: "Nevoeiro", 48: "Nevoeiro com geada",
    51: "Garoa leve", 53: "Garoa moderada", 55: "Garoa intensa",
    56: "Garoa congelante leve", 57: "Garoa congelante intensa",
    61: "Chuva leve", 63: "Chuva moderada", 65: "Chuva intensa",
    66: "Chuva congelante leve", 67: "Chuva congelante intensa",
    71: "Neve leve", 73: "Neve moderada", 75: "Neve intensa", 77: "Grãos de neve",
    80: "Pancadas leves", 81: "Pancadas moderadas", 82: "Pancadas violentas",
    85: "Pancadas de neve leves", 86: "Pancadas de neve intensas",
    95: "Trovoada", 96: "Trovoada com granizo leve", 99: "Trovoada com granizo intenso"
  };

  function validatePlace(value) {
    const place = String(value == null ? "" : value).trim();
    if (!place) return { ok: false, message: "Digite uma cidade ou localidade." };
    if (place.length < 2) return { ok: false, message: "Digite pelo menos 2 caracteres." };
    if (place.length > 80) return { ok: false, message: "Use no máximo 80 caracteres." };
    return { ok: true, value: place };
  }

  function buildGeocodingUrl(place) {
    const check = validatePlace(place);
    if (!check.ok) throw new Error(check.message);
    const url = new URL(GEO_URL);
    url.search = new URLSearchParams({ name: check.value, count: "5", language: "pt", format: "json" }).toString();
    return url.toString();
  }

  function buildForecastUrl(place) {
    const hasCoordinates = place && place.latitude !== null && place.latitude !== "" && place.longitude !== null && place.longitude !== "";
    const latitude = hasCoordinates ? Number(place.latitude) : NaN;
    const longitude = hasCoordinates ? Number(place.longitude) : NaN;
    if (!hasCoordinates || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      throw new Error("Localidade inválida: coordenadas ausentes ou fora do intervalo.");
    }
    const url = new URL(FORECAST_URL);
    url.search = new URLSearchParams({
      latitude: String(place.latitude), longitude: String(place.longitude),
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m",
      hourly: "temperature_2m,precipitation_probability,weather_code",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset",
      timezone: "auto", forecast_days: "5", temperature_unit: "celsius", wind_speed_unit: "kmh"
    }).toString();
    return url.toString();
  }

  function describeWeather(code) {
    return Object.prototype.hasOwnProperty.call(WEATHER, Number(code)) ? WEATHER[Number(code)] : "Condição não informada";
  }

  function isNumericValue(value) {
    return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
  }

  function formatTemperature(value) {
    return isNumericValue(value) ? `${Math.round(Number(value))} °C` : "—";
  }

  function formatPercent(value) {
    return isNumericValue(value) ? `${Math.round(Number(value))}%` : "—";
  }

  function formatLocalDate(value, timeZone, options) {
    if (!value || !timeZone) return "—";
    try {
      // Open-Meteo's timezone=auto times are local wall-clock strings without an offset.
      // Interpret those as UTC solely for formatting so the browser's own zone cannot shift them.
      const localWallTime = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/.test(value);
      let parseValue = value;
      if (localWallTime) {
        parseValue = value.length === 10 ? `${value}T12:00:00Z` : `${value}${value.length === 16 ? ":00" : ""}Z`;
      }
      const date = new Date(parseValue);
      if (Number.isNaN(date.getTime())) return "—";
      new Intl.DateTimeFormat("pt-BR", { timeZone }).format(date); // validate the source's timezone even for local wall-clock strings
      const compatibleOptions = { ...options };
      if (compatibleOptions.dateStyle) {
        const dateStyle = compatibleOptions.dateStyle;
        delete compatibleOptions.dateStyle;
        if (dateStyle === "medium") Object.assign(compatibleOptions, { year: "numeric", month: "short", day: "numeric" });
      }
      if (compatibleOptions.timeStyle) {
        const timeStyle = compatibleOptions.timeStyle;
        delete compatibleOptions.timeStyle;
        if (timeStyle === "short") Object.assign(compatibleOptions, { hour: "2-digit", minute: "2-digit" });
      }
      return new Intl.DateTimeFormat("pt-BR", { timeZone: localWallTime ? "UTC" : timeZone, ...compatibleOptions }).format(date);
    } catch (_) { return "—"; }
  }

  return { GEO_URL, FORECAST_URL, validatePlace, buildGeocodingUrl, buildForecastUrl, describeWeather, formatTemperature, formatPercent, formatLocalDate };
});
