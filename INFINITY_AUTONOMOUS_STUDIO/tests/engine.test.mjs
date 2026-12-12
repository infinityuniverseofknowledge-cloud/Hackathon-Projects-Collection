import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleProject, parseProject, runGraph, topologicalOrder, validateGraph } from '../engine.mjs';

test('example runs deterministically and traces values and state', () => {
  const g = exampleProject();
  const result = runGraph(g, { inputs: { a: 11, b: 4 }, initialState: { prior: true } });
  assert.equal(result.ok, true);
  assert.equal(result.outputs.result, 15);
  assert.equal(result.state.total, 15);
  assert.equal(result.state.prior, true);
  assert.deepEqual(result.order, ['inputA', 'inputB', 'sum', 'save', 'result']);
  assert.equal(result.trace.find(x => x.id === 'sum').value, 15);
});

test('uses defaults and handles non-numeric input as an execution error', () => {
  const g = exampleProject();
  assert.equal(runGraph(g).outputs.result, 12);
  const bad = runGraph(g, { inputs: { a: '7', b: 5 } });
  assert.equal(bad.ok, false); assert.match(bad.error, /dois números/); assert.equal(bad.trace.length, 2);
});

test('rejects directed cycles and multiple drivers for one port', () => {
  const g = { version: 1, nodes: [{ id: 'a', type: 'add', config: {} }, { id: 'b', type: 'add', config: {} }], edges: [{ from: 'a', to: 'b', toPort: 'a' }, { from: 'b', to: 'a', toPort: 'a' }] };
  assert.throws(() => validateGraph(g), /Ciclo/);
  const duplicate = { version: 1, nodes: [{ id: 'a', type: 'constant', config: { value: 1 } }, { id: 'b', type: 'output', config: {} }], edges: [{ from: 'a', to: 'b', toPort: 'value' }, { from: 'a', to: 'b', toPort: 'value' }] };
  assert.throws(() => validateGraph(duplicate), /mais de uma origem/);
});

test('rejects unsupported types, bad ports and missing endpoints', () => {
  assert.throws(() => validateGraph({ version: 1, nodes: [{ id: 'x', type: 'python', config: {} }], edges: [] }), /não suportado/);
  assert.throws(() => validateGraph({ version: 1, nodes: [{ id: 'x', type: 'constant', config: {} }, { id: 'y', type: 'output', config: {} }], edges: [{ from: 'x', to: 'y', toPort: 'script' }] }), /Porta inválida/);
  assert.throws(() => topologicalOrder({ nodes: [{ id: 'x' }], edges: [{ from: 'missing', to: 'x' }] }), /inexistente/);
});

test('dataflow supports concat, comparisons and state reads after writes', () => {
  const g = { version: 1, nodes: [
    { id: 'a', type: 'constant', config: { value: 'hello ' } }, { id: 'b', type: 'constant', config: { value: 'world' } },
    { id: 'join', type: 'concat', config: {} }, { id: 'write', type: 'state.write', config: { key: 'greeting' } },
    { id: 'read', type: 'state.read', config: { key: 'greeting' } }, { id: 'out', type: 'output', config: {} }
  ], edges: [{ from: 'a', to: 'join', toPort: 'a' }, { from: 'b', to: 'join', toPort: 'b' }, { from: 'join', to: 'write', toPort: 'value' }, { from: 'write', to: 'read', toPort: 'trigger' }, { from: 'read', to: 'out', toPort: 'value' }] };
  const r = runGraph(g); assert.equal(r.ok, true); assert.equal(r.outputs.out, 'hello world'); assert.equal(r.state.greeting, 'hello world');
});

test('compare rejects missing operands and treats JSON object key order as irrelevant', () => {
  const missing = { version: 1, nodes: [
    { id: 'a', type: 'input', config: {} }, { id: 'b', type: 'input', config: {} },
    { id: 'cmp', type: 'compare', config: { op: 'eq' } }
  ], edges: [{ from: 'a', to: 'cmp', toPort: 'a' }, { from: 'b', to: 'cmp', toPort: 'b' }] };
  const absent = runGraph(missing);
  assert.equal(absent.ok, false);
  assert.match(absent.error, /dois valores definidos/);

  const objects = { version: 1, nodes: [
    { id: 'a', type: 'constant', config: { value: { first: 1, second: [2, 3] } } },
    { id: 'b', type: 'constant', config: { value: { second: [2, 3], first: 1 } } },
    { id: 'cmp', type: 'compare', config: { op: 'eq' } },
    { id: 'out', type: 'output', config: {} }
  ], edges: [
    { from: 'a', to: 'cmp', toPort: 'a' }, { from: 'b', to: 'cmp', toPort: 'b' },
    { from: 'cmp', to: 'out', toPort: 'value' }
  ] };
  assert.equal(runGraph(objects).outputs.out, true);
});

test('blocks unsafe state keys and malformed imported JSON', () => {
  const g = { version: 1, nodes: [{ id: 'w', type: 'state.write', config: { key: '__proto__', value: 1 } }], edges: [] };
  const r = runGraph(g); assert.equal(r.ok, false); assert.match(r.error, /Chave de estado/);
  assert.throws(() => parseProject('{not json'), /JSON inválido/);
  assert.throws(() => parseProject(JSON.stringify({ version: 2, nodes: [], edges: [] })), /Formato inválido/);
});

test('JSON export/import roundtrip preserves the project', () => {
  const g = exampleProject(); const copy = parseProject(JSON.stringify(g));
  assert.deepEqual(copy, g); assert.equal(validateGraph(copy), true);
});
