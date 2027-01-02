import { buildApiUrl, MAX_PAGE, PAGE_SIZE, parseCrossrefResponse } from "./core.mjs";

function clearChildren(element) {
  while (element.firstChild) element.removeChild(element.firstChild);
}

const form = document.querySelector("#search-form");
const input = document.querySelector("#query");
const submit = document.querySelector("#submit");
const status = document.querySelector("#status");
const count = document.querySelector("#count");
const results = document.querySelector("#results");
const pagination = document.querySelector("#pagination");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const pageLabel = document.querySelector("#page-label");

let currentQuery = "";
let currentPage = 1;
let activeRequest = null;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function addMeta(card, label, value) {
  if (!value) return;
  const p = document.createElement("p");
  p.className = "meta";
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  p.append(strong, document.createTextNode(value));
  card.append(p);
}

function renderWork(work) {
  const item = document.createElement("li");
  const card = document.createElement("article");
  card.className = "result-card";
  const heading = document.createElement("h3");
  heading.textContent = work.title;
  card.append(heading);
  addMeta(card, "Autores", work.authors.length ? work.authors.join(", ") : null);
  addMeta(card, "Data", work.date);
  addMeta(card, "Periódico ou fonte", work.source);
  addMeta(card, "Editora", work.publisher);
  addMeta(card, "Tipo", work.type);
  addMeta(card, "Citações registradas no Crossref", work.citations == null ? null : String(work.citations));
  if (work.doi) addMeta(card, "DOI", work.doi);
  if (work.url) {
    const link = document.createElement("a");
    link.className = "doi-link";
    link.href = work.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = work.doi ? "Abrir registro via DOI" : "Abrir registro";
    link.setAttribute("aria-label", `${link.textContent}: ${work.title}`);
    card.append(link);
  }
  item.append(card);
  return item;
}

async function search(page = 1) {
  const query = currentQuery;
  if (activeRequest) activeRequest.abort();
  const controller = new AbortController();
  activeRequest = controller;
  const timeout = setTimeout(() => controller.abort(), 20000);
  submit.disabled = true;
  previous.disabled = true;
  next.disabled = true;
  pagination.hidden = true;
  count.textContent = "";
  clearChildren(results);
  setStatus("Consultando o Crossref…");

  try {
    const response = await fetch(buildApiUrl(query, page), {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      if (response.status === 429) throw new Error("O Crossref limitou temporariamente as consultas. Aguarde um pouco e tente novamente.");
      if (response.status >= 500) throw new Error("O Crossref está indisponível ou apresentou uma falha. Tente novamente mais tarde.");
      throw new Error(`O Crossref respondeu com erro HTTP ${response.status}.`);
    }
    const data = parseCrossrefResponse(await response.json());
    if (activeRequest !== controller) return;
    currentPage = page;
    count.textContent = `${data.total.toLocaleString("pt-BR")} registro(s) informado(s) pelo Crossref`;
    for (const work of data.items) results.append(renderWork(work));
    if (data.items.length === 0) {
      setStatus(data.total === 0 ? "Nenhum registro encontrado. Tente outros termos." : "Nenhum registro foi retornado nesta página.");
    } else {
      const limitNotice = data.total > MAX_PAGE * PAGE_SIZE
        ? ` A paginação por offset desta ferramenta termina na página ${MAX_PAGE}; resultados posteriores não são acessíveis aqui.`
        : "";
      setStatus(`Exibindo ${data.items.length} registro(s) nesta página. Os metadados podem estar incompletos.${limitNotice}`);
    }
    const pages = Math.min(Math.ceil(data.total / PAGE_SIZE), MAX_PAGE);
    pagination.hidden = pages <= 1;
    pageLabel.textContent = `Página ${page} de ${pages}`;
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
  } catch (error) {
    if (activeRequest !== controller) return;
    if (error.name === "AbortError") {
      setStatus("A consulta demorou demais. Verifique sua conexão e tente novamente.", true);
    } else if (error instanceof TypeError && /fetch|network|failed/i.test(error.message)) {
      setStatus("Não foi possível conectar ao Crossref. Verifique a conexão; um bloqueio CORS ou indisponibilidade também pode impedir a consulta.", true);
    } else {
      setStatus(error.message || "Falha inesperada ao consultar o Crossref.", true);
    }
    pagination.hidden = true;
  } finally {
    clearTimeout(timeout);
    if (activeRequest === controller) {
      submit.disabled = false;
      activeRequest = null;
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const query = input.value.trim();
  if (query.length < 2 || query.length > 160) {
    if (activeRequest) activeRequest.abort();
    activeRequest = null;
    submit.disabled = false;
    clearChildren(results);
    count.textContent = "";
    pagination.hidden = true;
    setStatus("Informe de 2 a 160 caracteres para pesquisar.", true);
    input.focus();
    return;
  }
  currentQuery = query;
  currentPage = 1;
  void search(1);
});
previous.addEventListener("click", () => {
  if (currentPage > 1) void search(currentPage - 1);
});
next.addEventListener("click", () => void search(currentPage + 1));
