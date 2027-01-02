(function () {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  function clearChildren(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
  }
  let activeRequest = null;
  let requestSequence = 0;
  const form = $('#filters');
  const results = $('#results');
  const status = $('#status');
  const count = $('#result-count');
  const submit = $('#search-button');
  const core = window.QuakeCore;

  function localDate(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  }
  function setInitialDates() {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 7);
    $('#start-date').value = localDate(start);
    $('#end-date').value = localDate(end);
  }
  function setStatus(message, kind) {
    status.textContent = message;
    status.className = 'status' + (kind ? ' status--' + kind : '');
  }
  function addText(parent, tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = text;
    parent.appendChild(node);
    return node;
  }
  function makeLink(label, href, className) {
    const link = document.createElement('a');
    link.textContent = label;
    link.href = href;
    link.className = className || 'text-link';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function renderEvents(events) {
    clearChildren(results);
    count.textContent = events.length + (events.length === 1 ? ' evento' : ' eventos');
    if (events.length === 0) {
      addText(results, 'p', 'empty-state', 'Nenhum evento encontrado com esses filtros. Tente ampliar o período ou reduzir a magnitude mínima.');
      return;
    }
    const fragment = document.createDocumentFragment();
    events.forEach((event) => {
      const article = document.createElement('article');
      article.className = 'event-card';
      const heading = document.createElement('div');
      heading.className = 'event-card__heading';
      addText(heading, 'h2', 'event-card__place', event.place);
      addText(heading, 'span', 'magnitude', core.formatMagnitude(event.mag));
      article.appendChild(heading);
      const details = document.createElement('p');
      details.className = 'event-card__details';
      details.textContent = core.formatTime(event.time) + ' · ' + event.lat.toFixed(3) + '°, ' + event.lon.toFixed(3) + '°' + (event.depth === null ? '' : ' · profundidade ' + event.depth.toFixed(1) + ' km');
      article.appendChild(details);
      if (event.tsunami) addText(article, 'p', 'event-card__alert', 'O catálogo indica possível tsunami associado; consulte os avisos oficiais locais.');
      const links = document.createElement('div');
      links.className = 'event-card__links';
      links.appendChild(makeLink('Ver no mapa (OpenStreetMap)', core.mapUrl(event)));
      if (event.url) links.appendChild(makeLink('Fonte e detalhes USGS', event.url));
      article.appendChild(links);
      fragment.appendChild(article);
    });
    results.appendChild(fragment);
  }

  async function search() {
    if (activeRequest) activeRequest.abort();
    activeRequest = null;
    const sequence = ++requestSequence;
    let url;
    try {
      const options = {
        startDate: $('#start-date').value,
        endDate: $('#end-date').value,
        minMagnitude: $('#min-magnitude').value,
        limit: $('#limit').value,
        orderBy: $('#order-by').value
      };
      url = core.buildApiUrl(options);
    } catch (error) {
      setStatus(error.message, 'error');
      if (sequence === requestSequence) {
        activeRequest = null;
        submit.disabled = false;
        submit.textContent = 'Buscar terremotos';
      }
      return;
    }
    submit.disabled = true;
    submit.textContent = 'Consultando…';
    setStatus('Consultando o catálogo público do USGS…', 'loading');
    count.textContent = '';
    clearChildren(results);
    const controller = new AbortController();
    activeRequest = controller;
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(url, { headers: { Accept: 'application/geo+json, application/json' }, signal: controller.signal });
      if (!response.ok) throw new Error(response.status === 429 ? 'A fonte limitou consultas. Aguarde e tente novamente.' : 'A fonte respondeu com erro HTTP ' + response.status + '.');
      const data = await response.json();
      if (sequence !== requestSequence) return;
      const events = core.normalizeCollection(data);
      renderEvents(events);
      const metadata = data.metadata && Number.isFinite(Number(data.metadata.count)) ? ' · catálogo: ' + data.metadata.count : '';
      setStatus('Dados recebidos diretamente do USGS. Horários exibidos em UTC' + metadata + '.', 'success');
    } catch (error) {
      if (sequence !== requestSequence) return;
      let message = error.message || 'Falha inesperada na consulta.';
      if (error.name === 'AbortError') message = 'A consulta excedeu 20 segundos. Verifique a conexão e tente novamente.';
      else if (error instanceof TypeError) message = 'Não foi possível acessar o USGS. Verifique a conexão ou tente novamente mais tarde; o serviço pode estar indisponível ou bloquear a conexão do navegador.';
      clearChildren(results);
      count.textContent = '';
      setStatus(message, 'error');
    } finally {
      clearTimeout(timer);
      if (sequence === requestSequence) {
        activeRequest = null;
        submit.disabled = false;
        submit.textContent = 'Buscar terremotos';
      }
    }
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); search(); });
  setInitialDates();
  search();
})();
