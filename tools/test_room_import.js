'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const roomSource = fs.readFileSync(path.join(root, 'RoomStudio3D.html'), 'utf8');
let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('ok - ' + name);
}

function extractFunction(source, name) {
  const start = source.indexOf('function ' + name + '(');
  assert.notEqual(start, -1, 'missing function ' + name);
  const open = source.indexOf('{', start);
  assert.notEqual(open, -1, 'missing function body ' + name);
  let depth = 0;
  let quote = null;
  let escaped = false;
  let lineComment = false;
  let blockComment = false;
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (lineComment) {
      if (ch === '\n') lineComment = false;
      continue;
    }
    if (blockComment) {
      if (ch === '*' && next === '/') { blockComment = false; i += 1; }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '/' && next === '/') { lineComment = true; i += 1; continue; }
    if (ch === '/' && next === '*') { blockComment = true; i += 1; continue; }
    if (ch === '\'' || ch === '"' || ch === '`') { quote = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error('unterminated function ' + name);
}

function installFunctions(context, source, names) {
  vm.createContext(context);
  for (const name of names) vm.runInContext(extractFunction(source, name), context, { filename: name + '.js' });
  return context;
}

function makeRoomContext() {
  const state = { clearCalls: 0, buildCalls: 0, updateCalls: 0, buildObjectCalls: 0, disposed: 0, toasts: [] };
  const APP = {
    roomW: 12, roomD: 12, roomH: 2.8,
    wallColor: '#e8e0d0', floorColor: '#8a6a3a', ceilColor: '#f0f0f0',
    player: {
      radius: 0.35, height: 1.6, yaw: 0, pitch: 0,
      pos: { x: 0, y: 1.6, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
    },
    objects: [{ old: true }], selected: { old: true }
  };
  function makeObject() {
    return {
      position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      rotation: { y: 0 },
      scale: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      userData: {}
    };
  }
  const context = {
    APP,
    BUILDERS: { box: true, chair: true, explode: true },
    Object,
    Array,
    Math,
    isFinite,
    showToast(message) { state.toasts.push(message); },
    buildObject(def) {
      state.buildObjectCalls += 1;
      if (def.type === 'explode') throw new Error('simulated builder error');
      const object = makeObject();
      object.userData.def = def;
      return object;
    },
    clearRoomSilent() { state.clearCalls += 1; APP.objects = []; APP.selected = null; },
    buildRoom() { state.buildCalls += 1; },
    buildRoomTransaction() { state.buildCalls += 1; }, // actual transaction is tested separately
    updateCount() { state.updateCalls += 1; },
    objectsGroup: { add() {} },
    disposeNode() { state.disposed += 1; }
  };
  installFunctions(context, roomSource, ['validateRoomData', 'queueRoomImportCleanup', 'rollbackStagedRoomObjects', 'applyRoomData', 'importRoomFile', 'escapeHTMLAttribute']);
  return { context, APP, state };
}

function validRoom(overrides = {}) {
  return Object.assign({
    version: 2, roomW: 10, roomD: 12, roomH: 3,
    wallColor: '#ffffff', floorColor: '#123456', ceilColor: '#abcdef',
    player: { x: 0, z: 0, yaw: 1, pitch: 0.2 },
    objects: [{ def: { name: 'Cadeira', type: 'chair', color: '#aabbcc', w: 1, h: 1, d: 1 }, pos: [1, 0, 2], rotY: Math.PI / 4, scale: 1 }]
  }, overrides);
}

test('AABB rotacionada aceita limites exatos e rejeita avanço além das paredes', () => {
  const { context, state } = makeRoomContext();
  const side = 2 * Math.SQRT2;
  const objectAt = (x, z) => ({
    def: { name: 'Prisma', type: 'box', color: '#ffffff', w: 3, h: 4, d: 1 },
    pos: [x, 0, z], rotY: Math.PI / 4, scale: 1
  });
  const roomWith = object => validRoom({
    roomW: side, roomD: side, roomH: 4,
    player: { x: 0, z: 0 }, objects: [object]
  });

  // A 3x1 rectangle rotated 45° has sqrt(2) half-extents on both axes.
  // It exactly meets both walls and the ceiling in this room.
  const edgeRoom = roomWith(objectAt(0, 0));
  assert.equal(context.validateRoomData(edgeRoom).objects.length, 1);

  for (const outside of [objectAt(1e-6, 0), objectAt(0, 1e-6)]) {
    assert.throws(() => context.validateRoomData(roomWith(outside)), /outside the room/);
  }
  assert.throws(() => context.applyRoomData(roomWith(objectAt(1e-6, 0))), /outside the room/);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.buildObjectCalls, 0);
});

test('AABB rotacionada coincide com cantos em 180 casos determinísticos', () => {
  const { context } = makeRoomContext();
  const dimensions = [[1, 2], [2, 1], [3, 1], [7, 4], [20, 9]];
  const angles = [-Math.PI, -Math.PI / 2, -Math.PI / 4, -0.1, 0, Math.PI / 8,
    Math.PI / 4, Math.PI / 3, Math.PI / 2, Math.PI, 2 * Math.PI + 0.37, -10 * Math.PI - 0.9];
  const scales = [0.5, 1, 1.75];
  let cases = 0;

  for (const [w, d] of dimensions) {
    for (const rotY of angles) {
      for (const scale of scales) {
        const corners = [-1, 1].flatMap(sx => [-1, 1].map(sz => [sx * w / 2, sz * d / 2]));
        const halfX = Math.max(...corners.map(([x, z]) => Math.abs(x * Math.cos(rotY) - z * Math.sin(rotY)))) * scale;
        const halfZ = Math.max(...corners.map(([x, z]) => Math.abs(x * Math.sin(rotY) + z * Math.cos(rotY)))) * scale;
        const roomW = Math.max(2, 2 * (halfX + 0.25));
        const roomD = Math.max(2, 2 * (halfZ + 0.25));
        const roomH = 4 * scale;
        const makeRoom = (x, z) => validRoom({
          roomW, roomD, roomH, player: { x: 0, z: 0 },
          objects: [{ def: { name: 'Prisma', type: 'box', color: '#ffffff', w, h: 4, d },
            pos: [x, 0, z], rotY, scale }]
        });
        const wallX = roomW / 2 - halfX;
        const wallZ = roomD / 2 - halfZ;
        assert.equal(context.validateRoomData(makeRoom(wallX, 0)).objects.length, 1);
        assert.throws(() => context.validateRoomData(makeRoom(wallX + 1e-6, 0)), /outside the room/);
        assert.throws(() => context.validateRoomData(makeRoom(0, wallZ + 1e-6)), /outside the room/);
        cases += 1;
      }
    }
  }
  assert.equal(cases, 180);
});

test('Room JSON válido valida e aplica dimensões, jogador e objetos', () => {
  const { context, APP, state } = makeRoomContext();
  const normalized = context.validateRoomData(validRoom());
  assert.equal(normalized.objects.length, 1);
  assert.equal(normalized.objects[0].pos[0], 1);
  context.applyRoomData(validRoom());
  assert.equal(state.clearCalls, 0);
  assert.equal(state.disposed, 1);
  assert.equal(APP.selected, null);
  assert.equal(APP.objects[0].userData.def.name, 'Cadeira');
  assert.equal(state.buildCalls, 1);
  assert.equal(state.updateCalls, 1);
  assert.equal(APP.roomW, 10);
  assert.equal(APP.player.pos.z, 0);
  assert.equal(APP.objects.length, 1);
});

test('Room JSON rejeita payload inválido antes de limpar a sala', () => {
  const { context, APP, state } = makeRoomContext();
  const invalid = [
    null,
    { version: 99 },
    { roomW: 0 },
    { roomD: '12' },
    { roomH: Infinity },
    { wallColor: 'url(javascript:1)' },
    { objects: {} },
    { objects: new Array(257).fill({}) },
    { objects: [{ def: { type: 'constructor', name: 'x', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, 0, 0] }] },
    { objects: [{ def: { type: 'box', name: 'x', color: '#ffffff', w: 2, h: 1, d: 1 }, pos: [5.5, 0, 0] }] },
    { objects: [{ def: { type: 'box', name: 'x', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, -0.1, 0] }] },
    { objects: [{ def: { type: 'box', name: 'x', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, 3, 0] }] },
    { objects: [{ def: { type: 'box', name: 'x', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, 0, 0], scale: 0 }] },
    { objects: [{ def: { type: 'box', name: 'x', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, 0] }] },
    { player: { x: 6, z: 0 } }
  ];
  const before = { roomW: APP.roomW, roomD: APP.roomD, objects: APP.objects };
  for (const payload of invalid) assert.throws(() => context.applyRoomData(payload));
  assert.equal(state.clearCalls, 0);
  assert.equal(state.buildObjectCalls, 0);
  assert.equal(APP.roomW, before.roomW);
  assert.equal(APP.roomD, before.roomD);
  assert.equal(APP.objects, before.objects);
});

test('falha ao construir objeto mantém a sala e libera staging anterior', () => {
  const { context, APP, state } = makeRoomContext();
  const payload = validRoom({ objects: [
    { def: { name: 'Ok', type: 'box', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [0, 0, 0] },
    { def: { name: 'Falha', type: 'explode', color: '#ffffff', w: 1, h: 1, d: 1 }, pos: [1, 0, 0] }
  ] });
  assert.throws(() => context.applyRoomData(payload), /simulated builder error/);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.disposed, 1);
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects.length, 1);
});

test('nome importado é escapado ao compor atributo HTML', () => {
  const { context } = makeRoomContext();
  assert.equal(context.escapeHTMLAttribute('"<img&\'x\'>'), '&quot;&lt;img&amp;&#39;x&#39;&gt;');
});

test('importador local lê JSON válido e sempre limpa o input', () => {
  const { context, APP, state } = makeRoomContext();
  function FakeFileReader() {}
  FakeFileReader.prototype.readAsText = function (file) {
    this.result = file.content;
    if (file.fail) this.onerror();
    else this.onload();
  };
  context.FileReader = FakeFileReader;
  const input = { files: [{ size: 12, content: JSON.stringify(validRoom()) }], value: 'selected' };
  context.importRoomFile({ target: input });
  assert.equal(input.value, '');
  assert.equal(APP.objects.length, 1);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.disposed, 1);
  assert.equal(state.toasts.at(-1), 'Importado');
});

test('importador rejeita arquivo excessivo ou JSON quebrado sem mutar sala', () => {
  const { context, APP, state } = makeRoomContext();
  function FakeFileReader() {}
  FakeFileReader.prototype.readAsText = function (file) { this.result = file.content; this.onload(); };
  context.FileReader = FakeFileReader;
  const originalObjects = APP.objects;
  const largeInput = { files: [{ size: 2 * 1024 * 1024 + 1, content: '{}' }], value: 'large' };
  context.importRoomFile({ target: largeInput });
  assert.equal(largeInput.value, '');
  assert.equal(state.clearCalls, 0);
  const brokenInput = { files: [{ size: 1, content: '{' }], value: 'broken' };
  context.importRoomFile({ target: brokenInput });
  assert.equal(brokenInput.value, '');
  assert.equal(state.clearCalls, 0);
  assert.equal(APP.objects, originalObjects);
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('importação mais recente vence leituras fora de ordem', () => {
  const { context, APP, state } = makeRoomContext();
  const pending = [];
  function QueuedFileReader() {}
  QueuedFileReader.prototype.readAsText = function (file) { this.result = file.content; pending.push(this); };
  context.FileReader = QueuedFileReader;
  const input = { files: [{ size: 12, content: JSON.stringify(validRoom({ roomW: 10 })) }], value: 'first' };
  context.importRoomFile({ target: input });
  input.files = [{ size: 12, content: JSON.stringify(validRoom({ roomW: 9 })) }];
  input.value = 'second';
  context.importRoomFile({ target: input });
  pending[1].onload();
  const appliedObjects = APP.objects;
  assert.equal(APP.roomW, 9);
  pending[0].onload();
  assert.equal(APP.roomW, 9);
  assert.equal(APP.objects, appliedObjects);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.disposed, 1);
  assert.equal(input.value, '');
});

test('erro de leitura não altera sala e limpa campo', () => {
  const { context, APP, state } = makeRoomContext();
  function FailedFileReader() {}
  FailedFileReader.prototype.readAsText = function () { this.onerror(); };
  context.FileReader = FailedFileReader;
  const oldObjects = APP.objects;
  const input = { files: [{ size: 12 }], value: 'selected' };
  context.importRoomFile({ target: input });
  assert.equal(input.value, '');
  assert.equal(APP.objects, oldObjects);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.toasts.at(-1), 'Erro ao ler arquivo');
});

console.log('Passed ' + passed + ' room JSON/file groups.');
