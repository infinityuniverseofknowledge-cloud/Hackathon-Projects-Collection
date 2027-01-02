export const API_ENDPOINT = "https://api.crossref.org/works";
export const PAGE_SIZE = 10;
export const MAX_OFFSET = 10000;
export const MAX_PAGE = Math.floor(MAX_OFFSET / PAGE_SIZE) + 1;

export function buildApiUrl(query, page = 1) {
  const clean = String(query == null ? "" : query).trim();
  if (clean.length < 2 || clean.length > 160) {
    throw new RangeError("A busca precisa ter entre 2 e 160 caracteres.");
  }
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) throw new RangeError(`Página inválida: use de 1 a ${MAX_PAGE} (limite de offset do Crossref).`);
  const url = new URL(API_ENDPOINT);
  url.searchParams.set("query", clean);
  url.searchParams.set("rows", String(PAGE_SIZE));
  url.searchParams.set("offset", String((page - 1) * PAGE_SIZE));
  url.searchParams.set("select", "DOI,title,author,published,published-print,published-online,type,container-title,publisher,is-referenced-by-count,URL");
  return url.toString();
}

export function safeHttpsUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.toString() : null;
  } catch {
    return null;
  }
}

function dateFromParts(parts) {
  const values = parts && parts["date-parts"] && parts["date-parts"][0];
  if (!Array.isArray(values) || !Number.isInteger(values[0])) return null;
  const [year, month, day] = values;
  if (month == null) return String(year);
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (day != null && !Number.isInteger(day)) return null;
  const februaryDays = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  const daysInMonth = [31, februaryDays, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day != null && (day < 1 || day > daysInMonth[month - 1])) return null;
  return `${String(day == null ? 1 : day).padStart(2, "0")}/${String(month).padStart(2, "0")}/${year}`;
}

export function normalizeWork(work = {}) {
  work = work && typeof work === "object" ? work : {};
  const title = Array.isArray(work.title) ? work.title[0] : "";
  const authors = Array.isArray(work.author)
    ? work.author.map((author) => [author && author.given, author && author.family].filter(Boolean).join(" ").trim()).filter(Boolean).slice(0, 8)
    : [];
  const doi = typeof work.DOI === "string" && /^10\.\d{4,9}\/\S+$/i.test(work.DOI.trim()) ? work.DOI.trim() : null;
  const issued = dateFromParts(work.published != null ? work.published : (work["published-print"] != null ? work["published-print"] : work["published-online"]));
  const source = Array.isArray(work["container-title"]) ? work["container-title"][0] : null;
  const doiUrl = doi ? `https://doi.org/${doi.split("/").map(encodeURIComponent).join("/")}` : null;
  const recordUrl = safeHttpsUrl(work.URL);
  return {
    title: typeof title === "string" && title.trim() ? title.trim() : "Título não informado",
    authors,
    doi,
    url: doiUrl || recordUrl,
    year: issued ? issued.slice(-4) : null,
    date: issued,
    source: typeof source === "string" && source.trim() ? source.trim() : null,
    publisher: typeof work.publisher === "string" && work.publisher.trim() ? work.publisher.trim() : null,
    type: typeof work.type === "string" ? work.type : null,
    citations: Number.isInteger(work["is-referenced-by-count"]) ? work["is-referenced-by-count"] : null,
  };
}

export function parseCrossrefResponse(payload) {
  const message = payload && payload.message;
  if (!message || !Array.isArray(message.items) || !Number.isSafeInteger(message["total-results"]) || message["total-results"] < 0) {
    throw new TypeError("A resposta da API não tem o formato esperado.");
  }
  return {
    items: message.items.map(normalizeWork),
    total: message["total-results"],
  };
}
