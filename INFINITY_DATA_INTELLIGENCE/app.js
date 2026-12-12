'use strict';
(() => {
  const E = window.IUKEngine;
  const $ = id => document.getElementById(id);
  const state = { original: null, data: null, filename: 'dados', busy: false };
  const status = $('status');
  function setStatus(text, kind = 'info') { status.textContent = text; status.className = `status ${kind}`; }
  function node(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; }
  function cellText(v) { return v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v); }
  function pretty(n) { return n === null || n === undefined ? '—' : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 4 }); }
  function makeTable(headers, rows) {
    const table = node('table'), thead = node('thead'), tr = node('tr');
    headers.forEach(h => tr.append(node('th', h))); thead.append(tr); table.append(thead);
    const tbody = node('tbody'); rows.forEach(row => { const r = node('tr'); row.forEach(v => r.append(node('td', cellText(v)))); tbody.append(r); }); table.append(tbody); return table;
  }
  function replaceContents(el, child) { el.replaceChildren(child); }
  function fillColumnSelect() {
    const sel = $('column'); sel.replaceChildren();
    if (state.data) state.data.columns.forEach(c => { const o = node('option', c); o.value = c; sel.append(o); });
    const active = !!state.data; document.querySelectorAll('[data-needs-data]').forEach(el => el.disabled = !active);
  }
  function render() {
    const ds = state.data;
    $('workspace').hidden = !ds; $('welcome').hidden = !!ds;
    if (!ds) return;
    $('summary').textContent = `${ds.rows.length.toLocaleString('pt-BR')} linhas · ${ds.columns.length} colunas · arquivo: ${state.filename}`;
    fillColumnSelect();
    const prof = E.profile(ds);
    replaceContents($('profile'), makeTable(['Coluna','Tipo inferido','Ausentes','Únicos','N','Mínimo','Q1','Mediana','Média','Q3','Máximo','Desvio padrão'], prof.map(p => [p.name,p.type,p.missing,p.unique,p.stats?.n ?? '—',p.stats?.min ?? '—',pretty(p.stats?.q1),pretty(p.stats?.median),pretty(p.stats?.mean),pretty(p.stats?.q3),pretty(p.stats?.max),pretty(p.stats?.stddev)])));
    const dup = E.duplicates(ds); $('duplicateSummary').textContent = dup.count ? `${dup.count} linha(s) repetida(s); primeiras posições: ${dup.rows.slice(0, 20).map(x => `${x.row} (igual à ${x.first})`).join(', ')}${dup.count > 20 ? '…' : ''}.` : 'Nenhuma linha duplicada detectada.';
    const corrs = E.correlations(ds);
    replaceContents($('correlations'), corrs.length ? makeTable(['Variável A','Variável B','Pearson r','Pares completos (n)'], corrs.slice(0, 100).map(x => [x.a,x.b,pretty(x.r),x.n])) : node('p','Não há pares numéricos com ao menos 3 observações completas e variância.'));
    const preview = ds.rows.slice(0, 50).map(r => ds.columns.map(c => cellText(r[c])));
    replaceContents($('preview'), makeTable(ds.columns, preview));
    $('previewNote').textContent = ds.rows.length > 50 ? 'Prévia limitada às primeiras 50 linhas.' : `${ds.rows.length} linha(s) na prévia.`;
  }
  function reportError(err) { setStatus(err instanceof Error ? err.message : 'Erro inesperado. Nenhum dado foi enviado.', 'error'); }
  $('file').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (file.size > E.LIMITS.bytes) throw new Error('Arquivo acima do limite de 5 MiB.');
      if (!/\.(csv|json)$/i.test(file.name)) throw new Error('Formato não suportado. Selecione CSV ou JSON.');
      setStatus('Lendo localmente…');
      const text = await file.text();
      const parsed = E.parseImport(text, file.name);
      state.original = { columns: [...parsed.columns], rows: parsed.rows.map(r => ({...r})) };
      state.data = parsed; state.filename = file.name.replace(/\.(csv|json)$/i, '') || 'dados';
      render(); setStatus(`Importação concluída: ${parsed.rows.length.toLocaleString('pt-BR')} linhas e ${parsed.columns.length} colunas.`, 'success');
    } catch (err) { reportError(err); }
    finally { event.target.value = ''; }
  });
  $('operation').addEventListener('click', () => {
    if (!state.data) return;
    try {
      const col = $('column').value, op = $('operationType').value, value = $('fillValue').value;
      if (op === 'trim') state.data = E.trimColumn(state.data, col);
      else if (op === 'fill') state.data = E.fillMissing(state.data, col, value === '' ? null : value);
      else if (op === 'number') state.data = E.convertNumeric(state.data, col);
      else if (op === 'drop') state.data = E.dropColumn(state.data, col);
      else if (op === 'dedupe') state.data = E.removeDuplicates(state.data);
      render(); setStatus('Transformação aplicada em memória. O original pode ser restaurado.', 'success');
    } catch (err) { reportError(err); }
  });
  $('derive').addEventListener('click', () => {
    if (!state.data) return;
    try { state.data = E.deriveColumn(state.data, $('newName').value, $('formula').value); $('newName').value = ''; $('formula').value = ''; render(); setStatus('Coluna derivada criada com expressão aritmética segura.', 'success'); }
    catch (err) { reportError(err); }
  });
  $('removeDuplicates').addEventListener('click', () => {
    if (!state.data) return;
    try { const before = state.data.rows.length; state.data = E.removeDuplicates(state.data); render(); setStatus(`${before - state.data.rows.length} duplicata(s) removida(s).`, 'success'); } catch (err) { reportError(err); }
  });
  $('restore').addEventListener('click', () => { if (!state.original) return; state.data = { columns:[...state.original.columns], rows:state.original.rows.map(r => ({...r})) }; render(); setStatus('Versão original restaurada da memória desta sessão.', 'success'); });
  function download(format) {
    if (!state.data) return;
    try {
      const content = format === 'csv' ? E.exportCSV(state.data) : E.exportJSON(state.data);
      const blob = new Blob([content], { type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob), a = node('a'); a.href = url; a.download = `${state.filename}_analisado.${format}`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`Exportação ${format.toUpperCase()} preparada no seu navegador.`, 'success');
    } catch (err) { reportError(err); }
  }
  $('csvOut').addEventListener('click', () => download('csv'));
  $('jsonOut').addEventListener('click', () => download('json'));
  window.addEventListener('error', () => setStatus('Erro inesperado no app. Os dados permanecem apenas nesta sessão.', 'error'));
  window.addEventListener('unhandledrejection', () => setStatus('Falha ao ler ou processar o arquivo. Tente um arquivo menor ou verifique o formato.', 'error'));
  render();
})();
