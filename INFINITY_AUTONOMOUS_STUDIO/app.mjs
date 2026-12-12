import { NODE_TYPES, exampleProject, parseProject, runGraph, validateGraph } from './engine.mjs';
const $ = id => document.getElementById(id);
const STORE_KEY = 'infinity-autonomous-studio.project.v1';
let project = exampleProject();
let selectedId = null;
const defaults = {
  input: { name: 'input', default: '' }, constant: { value: 0 }, add: {}, multiply: {}, concat: {}, compare: { op: 'eq' },
  'state.read': { key: 'key' }, 'state.write': { key: 'key', value: '' }, output: { value: '' }
};

function safeSave() {
  try { validateGraph(project); localStorage.setItem(STORE_KEY, JSON.stringify(project)); $('saveState').textContent = 'Salvo localmente'; }
  catch { $('saveState').textContent = 'Alteração não salva'; }
}
function refresh() {
  $('projectName').value = project.name ?? 'Fluxo sem título';
  renderCanvas(); renderOptions(); renderInspector();
}
function renderCanvas() {
  const layer = $('nodesLayer'), svg = $('edgesSvg'); layer.replaceChildren(); svg.replaceChildren();
  for (const e of project.edges) {
    const from = project.nodes.find(n => n.id === e.from), to = project.nodes.find(n => n.id === e.to);
    if (!from || !to) continue;
    const x1 = (from.x ?? 40) + 220, y1 = (from.y ?? 40) + 60, x2 = to.x ?? 40, y2 = (to.y ?? 40) + 60;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x2 - 60} ${y2}, ${x2} ${y2}`); path.setAttribute('class', 'edge'); svg.append(path);
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text'); label.setAttribute('x', String((x1 + x2) / 2)); label.setAttribute('y', String((y1 + y2) / 2 - 8)); label.setAttribute('class', 'edge-label'); label.textContent = e.toPort; svg.append(label);
  }
  for (const node of project.nodes) {
    const card = document.createElement('article'); card.className = `node-card${selectedId === node.id ? ' selected' : ''}`; card.style.left = `${node.x ?? 40}px`; card.style.top = `${node.y ?? 40}px`; card.dataset.id = node.id;
    const top = document.createElement('div'); top.className = 'node-top';
    const type = document.createElement('span'); type.className = 'node-type'; type.textContent = NODE_TYPES[node.type]?.label ?? node.type;
    const id = document.createElement('span'); id.className = 'node-id'; id.textContent = node.id; top.append(type, id);
    const desc = document.createElement('p'); desc.className = 'node-desc'; desc.textContent = brief(node);
    const connected = project.edges.filter(e => e.to === node.id).map(e => e.toPort);
    const ports = document.createElement('span'); ports.className = 'port-list'; ports.textContent = NODE_TYPES[node.type].ports.length ? `Entradas: ${NODE_TYPES[node.type].ports.map(p => connected.includes(p) ? `● ${p}` : `○ ${p}`).join(' · ')}` : 'Sem portas de entrada';
    card.append(top, desc, ports); card.addEventListener('click', () => { selectedId = node.id; renderCanvas(); renderInspector(); });
    card.addEventListener('pointerdown', ev => {
      if (ev.button !== 0 || ev.target.closest('button')) return;
      const sx = ev.clientX, sy = ev.clientY, ox = node.x ?? 40, oy = node.y ?? 40;
      card.setPointerCapture(ev.pointerId);
      const move = e => { node.x = Math.max(0, Math.min(1150, ox + e.clientX - sx)); node.y = Math.max(0, Math.min(740, oy + e.clientY - sy)); card.style.left = `${node.x}px`; card.style.top = `${node.y}px`; renderCanvasEdgesOnly(); };
      const up = () => { card.removeEventListener('pointermove', move); card.removeEventListener('pointerup', up); safeSave(); };
      card.addEventListener('pointermove', move); card.addEventListener('pointerup', up, { once: true });
    });
    layer.append(card);
  }
}
function renderCanvasEdgesOnly() {
  const svg = $('edgesSvg'); svg.replaceChildren();
  for (const e of project.edges) {
    const from = project.nodes.find(n => n.id === e.from), to = project.nodes.find(n => n.id === e.to); if (!from || !to) continue;
    const x1 = (from.x ?? 40) + 220, y1 = (from.y ?? 40) + 60, x2 = to.x ?? 40, y2 = (to.y ?? 40) + 60;
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', `M ${x1} ${y1} C ${x1 + 60} ${y1}, ${x2 - 60} ${y2}, ${x2} ${y2}`); path.setAttribute('class', 'edge'); svg.append(path);
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text'); label.setAttribute('x', String((x1 + x2) / 2)); label.setAttribute('y', String((y1 + y2) / 2 - 8)); label.setAttribute('class', 'edge-label'); label.textContent = e.toPort; svg.append(label);
  }
}
function brief(n) {
  const c = n.config ?? {};
  if (n.type === 'input') return `Nome: ${c.name ?? n.id} · padrão: ${JSON.stringify(c.default ?? null)}`;
  if (n.type === 'constant') return `Valor: ${JSON.stringify(c.value ?? null)}`;
  if (n.type.startsWith('state.')) return `Chave: ${c.key ?? '(não definida)'}`;
  if (n.type === 'compare') return `Operador: ${c.op ?? 'eq'}`;
  return 'Processamento determinístico';
}
function renderOptions() {
  const typeSelect = $('newType'); typeSelect.replaceChildren();
  for (const [key, meta] of Object.entries(NODE_TYPES)) { const o = new Option(meta.label, key); typeSelect.add(o); }
  for (const id of ['edgeFrom', 'edgeTo']) {
    const select = $(id); select.replaceChildren();
    for (const n of project.nodes) select.add(new Option(`${n.id} · ${NODE_TYPES[n.type].label}`, n.id));
  }
  updatePorts();
}
function updatePorts() {
  const target = project.nodes.find(n => n.id === $('edgeTo').value); const port = $('edgePort'); port.replaceChildren();
  for (const p of NODE_TYPES[target?.type]?.ports ?? []) port.add(new Option(p, p));
  $('connectButton').disabled = !port.options.length || project.nodes.length < 2;
}
function renderInspector() {
  const node = project.nodes.find(n => n.id === selectedId);
  $('inspectorEmpty').hidden = !!node; $('inspector').hidden = !node;
  if (node) { $('nodeId').value = node.id; $('nodeType').value = NODE_TYPES[node.type].label; $('nodeConfig').value = JSON.stringify(node.config ?? {}, null, 2); }
}
function addNode() {
  const type = $('newType').value, idBase = type.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'node'; let id = idBase, i = 2;
  while (project.nodes.some(n => n.id === id)) id = `${idBase}${i++}`;
  project.nodes.push({ id, type, config: structuredClone(defaults[type]), x: 50 + ((project.nodes.length * 95) % 1050), y: 50 + ((project.nodes.length * 73) % 700) });
  selectedId = id; safeSave(); refresh();
}
function showRun(result) {
  $('runStatus').textContent = result.ok ? 'Concluído' : `Erro · ${result.code}`; $('runStatus').className = `status-pill ${result.ok ? 'good' : 'bad'}`;
  $('resultSummary').textContent = result.ok ? `Saídas: ${JSON.stringify(result.outputs)} · Estado final: ${JSON.stringify(result.state)}` : result.error;
  const list = $('traceList'); list.replaceChildren();
  for (const row of result.trace) { const item = document.createElement('article'); item.className = 'trace-item'; const title = document.createElement('strong'); title.textContent = `${row.id} · ${NODE_TYPES[row.type]?.label ?? row.type}`; const val = document.createElement('code'); val.textContent = JSON.stringify(row.value); const state = document.createElement('small'); state.textContent = `estado: ${JSON.stringify(row.state)}`; item.append(title, val, state); list.append(item); }
}
function run() {
  let inputs, initialState;
  try { inputs = JSON.parse($('inputsJson').value); initialState = JSON.parse($('stateJson').value); }
  catch { showRun({ ok: false, code: 'INVALID_JSON', error: 'Entradas e estado precisam ser JSON válidos.', trace: [] }); return; }
  showRun(runGraph(project, { inputs, initialState }));
}
$('projectName').addEventListener('input', () => { project.name = $('projectName').value.slice(0, 80); safeSave(); });
$('addNode').addEventListener('click', addNode); $('edgeTo').addEventListener('change', updatePorts);
$('connectButton').addEventListener('click', () => {
  const edge = { from: $('edgeFrom').value, to: $('edgeTo').value, toPort: $('edgePort').value };
  try { const candidate = { ...project, edges: [...project.edges, edge] }; validateGraph(candidate); project = candidate; safeSave(); refresh(); }
  catch (e) { alert(e.message); }
});
$('removeEdge').addEventListener('click', () => { const to = $('edgeTo').value; project.edges = project.edges.filter(e => e.to !== to); safeSave(); refresh(); });
$('applyConfig').addEventListener('click', () => {
  try { const config = JSON.parse($('nodeConfig').value); if (!config || Array.isArray(config) || typeof config !== 'object') throw Error('A configuração deve ser um objeto JSON.');
    const node = project.nodes.find(n => n.id === selectedId); node.config = config; validateGraph(project); safeSave(); refresh(); }
  catch (e) { alert(`Configuração não aplicada: ${e.message}`); }
});
$('deleteNode').addEventListener('click', () => { if (!selectedId) return; project.nodes = project.nodes.filter(n => n.id !== selectedId); project.edges = project.edges.filter(e => e.from !== selectedId && e.to !== selectedId); selectedId = null; safeSave(); refresh(); });
$('runButton').addEventListener('click', run); $('runSide').addEventListener('click', run);
$('exportButton').addEventListener('click', () => { const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${(project.name || 'fluxo').replace(/[^a-z0-9_-]/gi, '_')}.json`; a.click(); URL.revokeObjectURL(a.href); });
$('importButton').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async e => { const file = e.target.files?.[0]; if (!file) return; try { const next = parseProject(await file.text()); project = next; selectedId = null; safeSave(); refresh(); } catch (err) { alert(`Importação recusada: ${err.message}`); } e.target.value = ''; });
$('newProject').addEventListener('click', () => { if (!confirm('Criar um fluxo vazio? O projeto local atual será substituído.')) return; project = { version: 1, name: 'Novo fluxo', nodes: [], edges: [] }; selectedId = null; safeSave(); refresh(); });
$('edgeFrom').addEventListener('change', () => {});
try { const saved = localStorage.getItem(STORE_KEY); if (saved) project = parseProject(saved); } catch { $('saveState').textContent = 'Projeto salvo inválido; exemplo carregado'; }
refresh();
