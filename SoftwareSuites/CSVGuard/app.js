(function () {
  "use strict";
  const input = document.getElementById("csv");
  const file = document.getElementById("file");
  const status = document.getElementById("status");
  const results = document.getElementById("results");
  const issueBody = document.getElementById("issues");
  const MAX_FILE_BYTES = 1_048_576;
  const sample = 'name,email,note\r\n"Ava, Lee",ava@example.test,"line one\nline two"\r\nMika,mika@example.test,=1+1\r\nNoah,noah@example.test,-12';

  function setStatus(message) { status.textContent = message; }
  function invalidateResults() {
    results.hidden = true;
    document.getElementById("summary").replaceChildren();
    issueBody.replaceChildren();
    document.getElementById("issue-count").textContent = "";
    document.getElementById("clean").hidden = true;
  }
  function addMetric(label, value) {
    const box = document.createElement("div"); box.className = "metric";
    const strong = document.createElement("strong"); strong.textContent = String(value);
    const caption = document.createElement("span"); caption.textContent = label;
    box.append(strong, caption); document.getElementById("summary").append(box);
  }
  function render(report) {
    document.getElementById("summary").replaceChildren();
    addMetric("Linhas de dados", report.dataRows);
    addMetric("Colunas", report.columns);
    addMetric("Erros estruturais", report.counts.error);
    addMetric("Avisos", report.counts.warning);
    addMetric("Células para revisar", report.counts.review);
    const overview = document.getElementById("overview");
    overview.textContent = report.headers.length ? `Cabeçalhos: ${report.headers.map((h) => h || "(vazio)").join(" · ")}` : "O arquivo não contém linhas CSV.";
    issueBody.replaceChildren();
    const visible = report.issues.slice(0, 100);
    for (const issue of visible) {
      const tr = document.createElement("tr");
      const kind = document.createElement("td");
      const badge = document.createElement("span"); badge.className = `badge ${issue.severity}`;
      badge.textContent = issue.severity === "error" ? "Erro" : issue.severity === "warning" ? "Aviso" : "Revisar";
      kind.append(badge);
      const cell = document.createElement("td"); cell.textContent = issue.column ? `${issue.column}${issue.row}` : `Linha ${issue.row}`;
      const detail = document.createElement("td"); detail.textContent = issue.message;
      tr.append(kind, cell, detail); issueBody.append(tr);
    }
    const countLine = report.issues.length > visible.length
      ? `Exibindo ${visible.length} de ${report.issues.length} itens; os totais incluem todos.`
      : `${report.issues.length} item(ns) encontrado(s).`;
    document.getElementById("issue-count").textContent = countLine;
    document.getElementById("clean").hidden = report.issues.length !== 0;
    results.hidden = false;
  }
  function analyze() {
    const text = input.value;
    if (text.length > CSVGuard.DEFAULT_LIMITS.maxChars) {
      results.hidden = true; setStatus("Texto excede o limite de 1 MiB. Reduza o conteúdo e tente novamente."); return;
    }
    try {
      const parsed = CSVGuard.parseCSV(text);
      render(CSVGuard.inspectCSV(parsed));
      setStatus(`Verificação concluída: ${parsed.length} linha(s) interpretada(s).`);
    } catch (error) {
      results.hidden = true;
      setStatus(error instanceof SyntaxError ? `CSV malformado: ${error.message}` : `Não foi possível analisar: ${error.message}`);
    }
  }
  document.getElementById("analyze").addEventListener("click", analyze);
  document.getElementById("sample").addEventListener("click", () => {
    input.value = sample; file.value = ""; invalidateResults();
    setStatus("Exemplo carregado. Selecione Verificar CSV."); input.focus();
  });
  document.getElementById("clear").addEventListener("click", () => {
    input.value = ""; file.value = ""; invalidateResults();
    setStatus("Conteúdo removido desta página."); input.focus();
  });
  input.addEventListener("input", () => {
    const hadResults = !results.hidden;
    if (file.files && file.files.length) file.value = "";
    invalidateResults();
    if (hadResults) setStatus("Conteúdo alterado; verifique novamente.");
  });
  file.addEventListener("change", () => {
    const selected = file.files && file.files[0];
    if (!selected) return;
    input.value = "";
    invalidateResults();
    if (selected.size > MAX_FILE_BYTES) {
      file.value = "";
      setStatus("Arquivo maior que 1 MiB; nenhum conteúdo foi carregado.");
      return;
    }
    const reader = new FileReader();
    const isCurrentSelection = () => file.files && file.files[0] === selected;
    reader.onerror = () => {
      if (!isCurrentSelection()) return;
      input.value = ""; file.value = ""; invalidateResults();
      setStatus("Falha ao ler o arquivo local.");
    };
    reader.onload = () => {
      if (!isCurrentSelection()) return;
      const text = String(reader.result || "");
      if (text.length > CSVGuard.DEFAULT_LIMITS.maxChars) {
        input.value = ""; file.value = ""; invalidateResults();
        setStatus("Texto decodificado excede o limite; conteúdo descartado.");
      } else {
        input.value = text;
        setStatus(`Arquivo carregado: ${selected.name}. Selecione Verificar CSV.`);
      }
    };
    try {
      reader.readAsText(selected);
    } catch {
      if (isCurrentSelection()) {
        input.value = ""; file.value = "";
        setStatus("Falha ao ler o arquivo local.");
      }
    }
  });
})();
