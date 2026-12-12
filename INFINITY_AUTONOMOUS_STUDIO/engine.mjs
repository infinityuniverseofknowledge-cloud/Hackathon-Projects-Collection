export const ENGINE_VERSION = 1;
export const NODE_TYPES = Object.freeze({
  input: { label: 'Entrada', ports: [] },
  constant: { label: 'Constante', ports: [] },
  add: { label: 'Somar', ports: ['a', 'b'] },
  multiply: { label: 'Multiplicar', ports: ['a', 'b'] },
  concat: { label: 'Concatenar', ports: ['a', 'b'] },
  compare: { label: 'Comparar', ports: ['a', 'b'] },
  'state.read': { label: 'Ler estado', ports: ['trigger'] },
  'state.write': { label: 'Gravar estado', ports: ['value'] },
  output: { label: 'Saída', ports: ['value'] }
});

export class GraphError extends Error {
  constructor(message, code = 'INVALID_GRAPH') { super(message); this.name = 'GraphError'; this.code = code; }
}
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => JSON.parse(JSON.stringify(value));
function equalJson(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b))
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((value, i) => equalJson(value, b[i]));
  const aKeys = Object.keys(a).sort(), bKeys = Object.keys(b).sort();
  return aKeys.length === bKeys.length && aKeys.every((key, i) => key === bKeys[i] && equalJson(a[key], b[key]));
}

export function validateGraph(graph) {
  if (!isObject(graph) || graph.version !== ENGINE_VERSION || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges))
    throw new GraphError('Formato inválido: esperados version, nodes e edges.');
  if (graph.nodes.length > 300 || graph.edges.length > 1000) throw new GraphError('Limite do projeto: 300 nós e 1.000 conexões.');
  const ids = new Set();
  for (const node of graph.nodes) {
    if (!isObject(node) || typeof node.id !== 'string' || !/^[a-zA-Z0-9_-]{1,48}$/.test(node.id)) throw new GraphError('ID de nó inválido.');
    if (ids.has(node.id)) throw new GraphError(`ID duplicado: ${node.id}`);
    ids.add(node.id);
    if (!Object.hasOwn(NODE_TYPES, node.type)) throw new GraphError(`Tipo não suportado: ${node.type}`);
    if (!isObject(node.config ?? {})) throw new GraphError(`Configuração inválida no nó ${node.id}.`);
    for (const coord of ['x', 'y']) if (node[coord] !== undefined && (!Number.isFinite(node[coord]) || Math.abs(node[coord]) > 100000)) throw new GraphError(`Posição inválida no nó ${node.id}.`);
  }
  const pairs = new Set();
  for (const edge of graph.edges) {
    if (!isObject(edge) || !ids.has(edge.from) || !ids.has(edge.to)) throw new GraphError('Conexão aponta para nó inexistente.');
    const target = graph.nodes.find(n => n.id === edge.to);
    if (typeof edge.toPort !== 'string' || !NODE_TYPES[target.type].ports.includes(edge.toPort)) throw new GraphError(`Porta inválida em ${edge.to}.`);
    const key = `${edge.to}:${edge.toPort}`;
    if (pairs.has(key)) throw new GraphError(`Porta ${edge.toPort} de ${edge.to} tem mais de uma origem.`);
    pairs.add(key);
  }
  topologicalOrder(graph);
  return true;
}

export function topologicalOrder(graph) {
  const nodes = graph.nodes;
  const indegree = new Map(nodes.map(n => [n.id, 0]));
  const outgoing = new Map(nodes.map(n => [n.id, []]));
  for (const e of graph.edges) {
    if (!indegree.has(e.from) || !indegree.has(e.to)) throw new GraphError('Conexão aponta para nó inexistente.');
    indegree.set(e.to, indegree.get(e.to) + 1);
    outgoing.get(e.from).push(e.to);
  }
  const ready = nodes.filter(n => indegree.get(n.id) === 0).map(n => n.id);
  const result = [];
  while (ready.length) {
    const id = ready.shift(); result.push(id);
    for (const next of outgoing.get(id)) {
      indegree.set(next, indegree.get(next) - 1);
      if (indegree.get(next) === 0) ready.push(next);
    }
  }
  if (result.length !== nodes.length) throw new GraphError('Ciclo detectado: o fluxo precisa ser acíclico.', 'CYCLE');
  return result;
}

export function runGraph(graph, { inputs = {}, initialState = {} } = {}) {
  try { validateGraph(graph); }
  catch (error) { return { ok: false, error: error.message, code: error.code ?? 'INVALID_GRAPH', trace: [], outputs: {}, state: {} }; }
  if (!isObject(inputs) || !isObject(initialState)) return { ok: false, error: 'inputs e initialState devem ser objetos JSON.', code: 'INVALID_CONTEXT', trace: [], outputs: {}, state: {} };
  const values = new Map();
  const state = Object.assign(Object.create(null), initialState);
  const outputs = Object.create(null);
  const trace = [];
  const edgesTo = new Map();
  for (const e of graph.edges) { if (!edgesTo.has(e.to)) edgesTo.set(e.to, new Map()); edgesTo.get(e.to).set(e.toPort, e.from); }
  const read = (node, port) => {
    const source = edgesTo.get(node.id)?.get(port);
    return source === undefined ? node.config?.[port] : values.get(source);
  };
  try {
    for (const id of topologicalOrder(graph)) {
      const node = graph.nodes.find(n => n.id === id);
      const c = node.config ?? {};
      let value;
      switch (node.type) {
        case 'input': value = Object.hasOwn(inputs, c.name ?? id) ? inputs[c.name ?? id] : c.default; break;
        case 'constant': value = c.value; break;
        case 'add': case 'multiply': {
          const a = read(node, 'a'), b = read(node, 'b');
          if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) throw new Error('Somar/multiplicar exige dois números finitos.');
          value = node.type === 'add' ? a + b : a * b;
          if (!Number.isFinite(value)) throw new Error('Resultado numérico fora do intervalo finito.');
          break;
        }
        case 'concat': { const a = read(node, 'a'), b = read(node, 'b'); if (a === undefined || b === undefined) throw new Error('Concatenar exige valores a e b.'); value = `${a}${b}`; break; }
        case 'compare': {
          const a = read(node, 'a'), b = read(node, 'b');
          if (a === undefined || b === undefined) throw new Error('Compare exige dois valores definidos.');
          if (!['eq', 'gt', 'gte'].includes(c.op ?? 'eq')) throw new Error('Operador compare deve ser eq, gt ou gte.');
          value = (c.op ?? 'eq') === 'eq' ? equalJson(a, b) : (c.op === 'gt' ? a > b : a >= b); break;
        }
        case 'state.read': value = Object.hasOwn(state, c.key ?? '') ? state[c.key ?? ''] : null; break;
        case 'state.write': {
          const key = c.key;
          if (typeof key !== 'string' || !key || key.length > 100 || ['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error('Chave de estado inválida.');
          value = read(node, 'value'); if (value === undefined) throw new Error('state.write precisa de uma conexão value ou config.value.');
          state[key] = value; break;
        }
        case 'output': value = read(node, 'value'); if (value === undefined) throw new Error('Saída exige uma conexão value ou config.value.'); outputs[id] = value; break;
        default: throw new Error('Tipo não suportado.');
      }
      values.set(id, value);
      trace.push({ id, type: node.type, value: value === undefined ? null : value, state: clone(state) });
    }
    return { ok: true, order: topologicalOrder(graph), trace, outputs: clone(outputs), state: clone(state) };
  } catch (error) {
    return { ok: false, error: error.message, code: 'EXECUTION_ERROR', trace, outputs: clone(outputs), state: clone(state) };
  }
}

export function parseProject(text) {
  if (typeof text !== 'string' || text.length > 1_000_000) throw new GraphError('Arquivo excede o limite de 1 MB.');
  let project;
  try { project = JSON.parse(text); } catch { throw new GraphError('JSON inválido.'); }
  validateGraph(project);
  return project;
}

export function exampleProject() {
  return { version: 1, name: 'Exemplo: soma com estado', nodes: [
    { id: 'inputA', type: 'input', config: { name: 'a', default: 7 }, x: 60, y: 90 },
    { id: 'inputB', type: 'input', config: { name: 'b', default: 5 }, x: 60, y: 280 },
    { id: 'sum', type: 'add', config: {}, x: 360, y: 165 },
    { id: 'save', type: 'state.write', config: { key: 'total' }, x: 650, y: 165 },
    { id: 'result', type: 'output', config: {}, x: 930, y: 165 }
  ], edges: [
    { from: 'inputA', to: 'sum', toPort: 'a' }, { from: 'inputB', to: 'sum', toPort: 'b' },
    { from: 'sum', to: 'save', toPort: 'value' }, { from: 'save', to: 'result', toPort: 'value' }
  ] };
}
