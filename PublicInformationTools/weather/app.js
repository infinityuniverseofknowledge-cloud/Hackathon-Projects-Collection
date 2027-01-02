(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  function clearChildren(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }
  const form = $("search-form");
  const input = $("place-input");
  const searchButton = $("search-button");
  const statusBox = $("status");
  const picker = $("location-picker");
  const select = $("location-select");
  const weatherView = $("weather-view");
  const dailyList = $("daily-list");
  const hourlyList = $("hourly-list");
  let requestController;
  let requestSequence = 0;
  let matchedPlaces = [];

  function setStatus(title, message, kind) {
    statusBox.className = `status-card${kind ? ` ${kind}` : ""}`;
    clearChildren(statusBox);
    const icon = document.createElement("span");
    icon.className = "status-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = kind === "error" ? "!" : kind === "loading" ? "…" : "✓";
    const text = document.createElement("div");
    const heading = document.createElement("strong");
    heading.textContent = title;
    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    text.append(heading, paragraph);
    statusBox.append(icon, text);
  }

  async function fetchJson(url, signal) {
    const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!response.ok) {
      if (response.status === 429) throw new Error("A fonte recebeu muitas consultas. Aguarde um pouco e tente novamente.");
      throw new Error(`A fonte respondeu com erro HTTP ${response.status}. Tente novamente mais tarde.`);
    }
    let data;
    try { data = await response.json(); } catch (_) { throw new Error("A resposta da fonte não pôde ser lida. Tente novamente."); }
    if (data && data.error) throw new Error(data.reason || "A fonte não aceitou esta consulta.");
    return data;
  }

  function describeError(error) {
    if (error && error.name === "AbortError") return "A consulta demorou demais. Verifique a conexão e tente novamente.";
    if (error instanceof TypeError) return "Não foi possível conectar às APIs. Confira a internet e tente de novo.";
    return error && error.message ? error.message : "Algo deu errado na consulta. Tente novamente.";
  }

  function placeLabel(place) {
    return [place.name, place.admin1, place.country].filter(Boolean).filter((item, i, all) => all.indexOf(item) === i).join(", ");
  }

  function setLoading(loading) {
    searchButton.disabled = loading;
    searchButton.setAttribute("aria-busy", String(loading));
    $("button-label").textContent = loading ? "Buscando…" : "Buscar clima";
    input.disabled = loading;
  }

  function weatherSymbol(code) {
    const n = Number(code);
    if (n === 0 || n === 1) return "☀";
    if (n === 2) return "⛅";
    if (n === 3 || n === 45 || n === 48) return "☁";
    if (n >= 51 && n <= 67) return "🌧";
    if (n >= 71 && n <= 86) return "❄";
    if (n >= 95) return "⛈";
    return "◌";
  }

  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function renderForecast(place, data) {
    if (!data.current || !data.daily || !data.daily.time || !data.timezone) throw new Error("A previsão recebida está incompleta. Tente novamente.");
    const current = data.current;
    const timezone = data.timezone;
    $("current-heading").textContent = placeLabel(place);
    $("local-clock").textContent = `Horário local: ${WeatherCore.formatLocalDate(current.time, timezone, { hour: "2-digit", minute: "2-digit", hour12: false })}`;
    $("weather-symbol").textContent = weatherSymbol(current.weather_code);
    $("current-description").textContent = WeatherCore.describeWeather(current.weather_code);
    $("current-temperature").textContent = WeatherCore.formatTemperature(current.temperature_2m);
    $("apparent-temperature").textContent = WeatherCore.formatTemperature(current.apparent_temperature);
    $("humidity").textContent = WeatherCore.formatPercent(current.relative_humidity_2m);
    $("wind").textContent = typeof current.wind_speed_10m === "number" && Number.isFinite(current.wind_speed_10m) ? `${Math.round(current.wind_speed_10m)} km/h` : "—";
    $("precipitation").textContent = typeof current.precipitation === "number" && Number.isFinite(current.precipitation) ? `${current.precipitation.toLocaleString("pt-BR")} mm` : "—";
    $("data-time").textContent = `Condição atual para ${WeatherCore.formatLocalDate(current.time, timezone, { dateStyle: "medium", timeStyle: "short" })} (${timezone}).`;

    clearChildren(dailyList);
    for (let i = 0; i < data.daily.time.length; i++) {
      const card = node("article", "day-card");
      const date = data.daily.time[i];
      const name = node("p", "day-name", i === 0 ? "Hoje" : WeatherCore.formatLocalDate(date, timezone, { weekday: "long" }));
      const dateText = node("p", "day-date", WeatherCore.formatLocalDate(date, timezone, { day: "numeric", month: "short" }));
      const icon = node("div", "day-symbol", weatherSymbol((data.daily.weather_code && data.daily.weather_code[i])));
      icon.setAttribute("aria-hidden", "true");
      const condition = node("p", "day-condition", WeatherCore.describeWeather((data.daily.weather_code && data.daily.weather_code[i])));
      const temps = node("div", "day-temperatures");
      temps.append(node("span", "", WeatherCore.formatTemperature((data.daily.temperature_2m_max && data.daily.temperature_2m_max[i]))), node("span", "", WeatherCore.formatTemperature((data.daily.temperature_2m_min && data.daily.temperature_2m_min[i]))));
      const rain = node("p", "rain-chance", `Chuva ${WeatherCore.formatPercent((data.daily.precipitation_probability_max && data.daily.precipitation_probability_max[i]))}`);
      card.append(name, dateText, icon, condition, temps, rain);
      dailyList.append(card);
    }

    clearChildren(hourlyList);
    const hourly = data.hourly;
    if (hourly && hourly.time && hourly.time.length) {
      let start = hourly.time.findIndex((time) => time >= current.time.slice(0, 13));
      if (start < 0) start = 0;
      for (let i = start; i < Math.min(start + 6, hourly.time.length); i++) {
        const card = node("div", "hour-card");
        const time = node("time", "", WeatherCore.formatLocalDate(hourly.time[i], timezone, { hour: "2-digit", minute: "2-digit", hour12: false }));
        const temp = node("strong", "", WeatherCore.formatTemperature((hourly.temperature_2m && hourly.temperature_2m[i])));
        const rain = node("span", "", `Chuva ${WeatherCore.formatPercent((hourly.precipitation_probability && hourly.precipitation_probability[i]))}`);
        card.append(time, temp, rain);
        hourlyList.append(card);
      }
    }
    weatherView.hidden = false;
    statusBox.hidden = true;
  }

  async function loadForecast(place) {
    if (requestController) requestController.abort();
    const controller = new AbortController();
    requestController = controller;
    const sequence = ++requestSequence;
    const timer = setTimeout(() => controller.abort(), 15000);
    picker.hidden = true;
    weatherView.hidden = true;
    statusBox.hidden = false;
    setStatus("Carregando previsão", `Consultando Open-Meteo para ${placeLabel(place)}…`, "loading");
    setLoading(true);
    try {
      const data = await fetchJson(WeatherCore.buildForecastUrl(place), controller.signal);
      if (sequence === requestSequence) renderForecast(place, data);
    } catch (error) {
      if (sequence === requestSequence) setStatus("Não foi possível carregar", describeError(error), "error");
    } finally {
      clearTimeout(timer);
      if (sequence === requestSequence) setLoading(false);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const result = WeatherCore.validatePlace(input.value);
    if (!result.ok) {
      input.setAttribute("aria-invalid", "true");
      input.focus();
      picker.hidden = true;
      weatherView.hidden = true;
      statusBox.hidden = false;
      setStatus("Confira a localidade", result.message, "error");
      return;
    }
    input.removeAttribute("aria-invalid");
    if (requestController) requestController.abort();
    const controller = new AbortController();
    requestController = controller;
    const sequence = ++requestSequence;
    const timer = setTimeout(() => controller.abort(), 15000);
    picker.hidden = true;
    weatherView.hidden = true;
    statusBox.hidden = false;
    setLoading(true);
    setStatus("Procurando localidades", `Buscando “${result.value}”…`, "loading");
    try {
      const data = await fetchJson(WeatherCore.buildGeocodingUrl(result.value), controller.signal);
      if (sequence !== requestSequence) return;
      const places = Array.isArray(data.results) ? data.results : [];
      if (!places.length) {
        setStatus("Nenhum resultado", "Não encontramos essa localidade. Confira a grafia ou tente incluir o país.", "error");
      } else if (places.length === 1) {
        clearTimeout(timer);
        await loadForecast(places[0]);
      } else {
        clearChildren(select);
        for (const place of places) {
          const option = document.createElement("option");
          option.value = String(place.id);
          option.textContent = placeLabel(place);
          select.append(option);
        }
        matchedPlaces = places;
        picker.hidden = false;
        setStatus("Escolha uma correspondência", "A busca encontrou mais de um lugar com esse nome.", "");
      }
    } catch (error) {
      if (sequence === requestSequence) setStatus("Busca indisponível", describeError(error), "error");
    } finally {
      clearTimeout(timer);
      if (sequence === requestSequence) setLoading(false);
    }
  });

  $("load-location").addEventListener("click", () => {
    const place = matchedPlaces.find((item) => String(item.id) === select.value);
    if (place) loadForecast(place);
  });
})();
