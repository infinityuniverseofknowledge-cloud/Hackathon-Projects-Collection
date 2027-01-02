'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const roomSource = fs.readFileSync(path.join(root, 'RoomStudio3D.html'), 'utf8');
let passed = 0;
function test(name, fn) { fn(); passed += 1; console.log('ok - ' + name); }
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
  const state = {
    clearCalls: 0, buildCalls: 0, updateCalls: 0, buildObjectCalls: 0, disposed: 0, toasts: [], fileReaders: [],
    sceneAddCalls: 0, sceneRemoveCalls: 0, objectAdds: 0, failFileReadCall: false, failFileReaderConstructor: false,
    failBuild: false, failSceneAddAfterAttach: false, failSceneRemoveAfterDetach: false,
    failObjectAddAfterAttachAt: null, failObjectRemoveBeforeDetachAt: null, failObjectRemoveAfterDetachAt: null, objectRemoves: 0, failDisposeOld: false, failDisposeAt: null
  };
  function makeGroup() {
    return {
      children: [], parent: null,
      add(child) {
        if (!this.children.includes(child)) this.children.push(child);
        child.parent = this;
        return this;
      },
      remove(child) {
        const index = this.children.indexOf(child);
        if (index !== -1) this.children.splice(index, 1);
        if (child.parent === this) child.parent = null;
        return this;
      }
    };
  }
  const initialRoom = makeGroup();
  initialRoom.add({ kind: 'previous-room-child' });
  const scene = makeGroup();
  const baseSceneAdd = scene.add.bind(scene);
  const baseSceneRemove = scene.remove.bind(scene);
  scene.add = function (child) {
    state.sceneAddCalls += 1;
    const failAfterAttach = state.failSceneAddAfterAttach;
    state.failSceneAddAfterAttach = false;
    baseSceneAdd(child);
    if (failAfterAttach) throw new Error('simulated scene add error');
    return this;
  };
  scene.remove = function (child) {
    state.sceneRemoveCalls += 1;
    const failAfterDetach = state.failSceneRemoveAfterDetach;
    state.failSceneRemoveAfterDetach = false;
    baseSceneRemove(child);
    if (failAfterDetach) throw new Error('simulated scene remove error');
    return this;
  };
  scene.add(initialRoom);
  state.initialRoom = initialRoom;
  state.scene = scene;

  const oldObject = { old: true };
  const APP = {
    roomW: 12, roomD: 12, roomH: 2.8,
    wallColor: '#e8e0d0', floorColor: '#8a6a3a', ceilColor: '#f0f0f0',
    player: {
      radius: 0.35, height: 1.6, yaw: 0, pitch: 0,
      pos: { x: 0, y: 1.6, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }
    },
    objects: [oldObject], selected: { old: true }
  };
  const objectsGroup = {
    children: [oldObject],
    add(object) {
      this.children.push(object);
      object.parent = this;
      state.objectAdds += 1;
      if (state.failObjectAddAfterAttachAt === state.objectAdds) throw new Error('simulated object group add error');
    },
    remove(object) {
      state.objectRemoves += 1;
      if (state.failObjectRemoveBeforeDetachAt === state.objectRemoves) throw new Error('simulated old object removal error');
      const index = this.children.indexOf(object);
      if (index !== -1) this.children.splice(index, 1);
      if (object.parent === this) object.parent = null;
      if (state.failObjectRemoveAfterDetachAt === state.objectRemoves) throw new Error('simulated removal error after detach');
    }
  };
  oldObject.parent = objectsGroup;
  function makeObject() {
    return {
      position: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      rotation: { y: 0 },
      scale: { set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
      userData: {}
    };
  }
  let context;
  context = {
    APP,
    BUILDERS: { box: true, chair: true, explode: true },
    FileReader: function () {
      if (state.failFileReaderConstructor) throw new Error('simulated FileReader constructor error');
      const reader = this;
      reader.result = null;
      reader.onload = null;
      reader.onerror = null;
      reader.readAsText = function (file) {
        reader.file = file;
        if (state.failFileReadCall) {
          state.failFileReadCall = false;
          throw new Error('simulated FileReader read error');
        }
      };
      state.fileReaders.push(reader);
    },
    Object,
    Array,
    Math,
    isFinite,
    roomGroup: initialRoom,
    THREE: { Group: makeGroup },
    scene,
    showToast(message) { state.toasts.push(message); },
    buildObject(def) {
      state.buildObjectCalls += 1;
      if (def.type === 'explode') throw new Error('simulated builder error');
      const object = makeObject();
      object.userData.def = def;
      return object;
    },
    clearRoomSilent() {
      state.clearCalls += 1;
      APP.objects.slice().forEach(function (object) { objectsGroup.remove(object); context.disposeNode(object); });
      APP.objects = [];
      APP.selected = null;
    },
    buildRoom() {
      state.buildCalls += 1;
      context.roomGroup.add({ kind: 'staged-room-child' });
      if (state.failBuild) throw new Error('simulated room builder error');
    },
    updateCount() { state.updateCalls += 1; },
    objectsGroup,
    disposeNode(object) {
      state.disposed += 1;
      if (state.failDisposeAt === state.disposed) throw new Error('simulated staged disposal error');
      if (state.failDisposeOld && object && object.old) throw new Error('simulated old object disposal error');
    }
  };
  installFunctions(context, roomSource, ['buildRoomTransaction', 'validateRoomData', 'queueRoomImportCleanup', 'rollbackStagedRoomObjects', 'applyRoomData', 'importRoomFile', 'escapeHTMLAttribute']);
  return { context, APP, state, objectsGroup };
}

function validRoom(overrides = {}) {
  return Object.assign({
    version: 2, roomW: 10, roomD: 12, roomH: 3,
    wallColor: '#ffffff', floorColor: '#123456', ceilColor: '#abcdef',
    player: { x: 0, z: 0, yaw: 1, pitch: 0.2 },
    objects: [{ def: { name: 'Cadeira', type: 'chair', color: '#aabbcc', w: 1, h: 1, d: 1 }, pos: [1, 0, 2], rotY: Math.PI / 4, scale: 1 }]
  }, overrides);
}

test('importação JSON válida aplica a sala e limpa o seletor de arquivo', () => {
  const { context, APP, state } = makeRoomContext();
  const input = { files: [{ name: 'room.json', size: 100 }], value: 'room.json' };
  context.importRoomFile({ target: input });
  assert.equal(state.fileReaders.length, 1);
  assert.equal(state.fileReaders[0].file.name, 'room.json');
  state.fileReaders[0].result = JSON.stringify(validRoom());
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 10);
  assert.equal(APP.objects.length, 1);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Importado');
});

test('falha ao construir objeto por arquivo preserva a sala anterior', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const previousObjects = APP.objects;
  const previousSelection = APP.selected;
  const previousRoomGroup = context.roomGroup;
  const input = { files: [{ name: 'builder-error.json', size: 100 }], value: 'builder-error.json' };
  context.importRoomFile({ target: input });
  state.fileReaders[0].result = JSON.stringify(validRoom({ objects: [{
    def: { name: 'Falha', type: 'explode', color: '#aabbcc', w: 1, h: 1, d: 1 },
    pos: [0, 0, 0], rotY: 0, scale: 1
  }] }));
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(APP.selected, previousSelection);
  assert.equal(context.roomGroup, previousRoomGroup);
  assert.deepEqual(objectsGroup.children, [previousObjects[0]]);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('falha ao reconstruir a sala durante importação por arquivo reverte o estado', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const previousObjects = APP.objects;
  const previousRoomGroup = context.roomGroup;
  const previousPlayer = { x: APP.player.pos.x, y: APP.player.pos.y, z: APP.player.pos.z };
  const input = { files: [{ name: 'room-build-error.json', size: 100 }], value: 'room-build-error.json' };
  state.failBuild = true;
  context.importRoomFile({ target: input });
  state.fileReaders[0].result = JSON.stringify(validRoom({ roomW: 9 }));
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(APP.selected.old, true);
  assert.equal(context.roomGroup, previousRoomGroup);
  assert.deepEqual(objectsGroup.children, [previousObjects[0]]);
  assert.deepEqual({ x: APP.player.pos.x, y: APP.player.pos.y, z: APP.player.pos.z }, previousPlayer);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('JSON malformado não altera a sala existente', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  const input = { files: [{ name: 'invalid.json', size: 10 }], value: 'invalid.json' };
  context.importRoomFile({ target: input });
  state.fileReaders[0].result = '{';
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('arquivo no limite exato de 2 MB é aceito', () => {
  const { context, APP, state } = makeRoomContext();
  const maxBytes = 2 * 1024 * 1024;
  const room = validRoom({ objects: [] });
  room.padding = '';
  const initial = JSON.stringify(room);
  room.padding = 'x'.repeat(maxBytes - initial.length);
  const text = JSON.stringify(room);
  assert.equal(text.length, maxBytes);
  const input = { files: [{ name: 'limit.json', size: maxBytes }], value: 'limit.json' };
  context.importRoomFile({ target: input });
  assert.equal(state.fileReaders.length, 1);
  state.fileReaders[0].result = text;
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 10);
  assert.equal(APP.objects.length, 0);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Importado');
});

test('metadados de tamanho inválidos são rejeitados antes de abrir o leitor', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  const input = { files: [], value: '' };
  for (const size of [NaN, Infinity, -1, 1.5, '12']) {
    input.files = [{ name: 'invalid-size.json', size }];
    input.value = 'invalid-size.json';
    context.importRoomFile({ target: input });
    assert.equal(input.value, '');
  }
  assert.equal(state.fileReaders.length, 0);
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(state.toasts.length, 5);
});

test('resultado do leitor não textual é recusado sem mutar a sala', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  const input = { files: [{ name: 'non-text.json', size: 20 }], value: 'non-text.json' };
  context.importRoomFile({ target: input });
  state.fileReaders[0].result = new ArrayBuffer(4);
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('resultado do leitor acima de 2 MB é recusado mesmo com tamanho declarado pequeno', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  const input = { files: [{ name: 'oversized.json', size: 10 }], value: 'oversized.json' };
  context.importRoomFile({ target: input });
  state.fileReaders[0].result = JSON.stringify(Object.assign(validRoom({ objects: [] }), { padding: 'x'.repeat(2 * 1024 * 1024) }));
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao importar JSON');
});

test('importação JSON acima de 2 MB é recusada antes de abrir o leitor', () => {
  const { context, APP, state } = makeRoomContext();
  const input = { files: [{ name: 'large.json', size: 2 * 1024 * 1024 + 1 }], value: 'large.json' };
  context.importRoomFile({ target: input });
  assert.equal(state.fileReaders.length, 0);
  assert.equal(APP.roomW, 12);
  assert.equal(input.value, '');
  assert.match(state.toasts.at(-1), /2 MB/);
});

test('callback atrasado de seleção anterior não sobrescreve importação nova', () => {
  const { context, APP, state } = makeRoomContext();
  const input = { files: [{ name: 'old.json', size: 100 }], value: 'old.json' };
  context.importRoomFile({ target: input });
  input.files = [{ name: 'new.json', size: 100 }];
  input.value = 'new.json';
  context.importRoomFile({ target: input });
  assert.equal(state.fileReaders.length, 2);
  state.fileReaders[0].result = JSON.stringify(validRoom({ roomW: 9 }));
  state.fileReaders[0].onload();
  assert.equal(APP.roomW, 12);
  state.fileReaders[1].result = JSON.stringify(validRoom({ roomW: 8 }));
  state.fileReaders[1].onload();
  assert.equal(APP.roomW, 8);
  assert.equal(input.value, '');
  assert.deepEqual(state.toasts, ['Importado']);
});

test('erro de leitura obsoleto não altera a seleção mais recente', () => {
  const { context, APP, state } = makeRoomContext();
  const input = { files: [{ name: 'old.json', size: 100 }], value: 'old.json' };
  context.importRoomFile({ target: input });
  input.files = [{ name: 'new.json', size: 100 }];
  input.value = 'new.json';
  context.importRoomFile({ target: input });
  state.fileReaders[0].onerror();
  assert.equal(APP.roomW, 12);
  assert.equal(input.value, 'new.json');
  assert.deepEqual(state.toasts, []);
  state.fileReaders[1].result = JSON.stringify(validRoom({ roomW: 8 }));
  state.fileReaders[1].onload();
  assert.equal(APP.roomW, 8);
  assert.equal(input.value, '');
  assert.deepEqual(state.toasts, ['Importado']);
});

test('erro de leitura assíncrona preserva a sala anterior', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  const input = { files: [{ name: 'broken.json', size: 100 }], value: 'broken.json' };
  context.importRoomFile({ target: input });
  state.fileReaders[0].onerror();
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao ler arquivo');
});

test('exceção no construtor de FileReader é tratada e preserva a sala', () => {
  const { context, APP, state } = makeRoomContext();
  const previousObjects = APP.objects;
  state.failFileReaderConstructor = true;
  const input = { files: [{ name: 'broken.json', size: 100 }], value: 'broken.json' };
  assert.doesNotThrow(() => context.importRoomFile({ target: input }));
  assert.equal(APP.roomW, 12);
  assert.equal(APP.objects, previousObjects);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao ler arquivo');
});

test('exceção síncrona ao iniciar leitura limpa o seletor e mantém a sala', () => {
  const { context, APP, state } = makeRoomContext();
  state.failFileReadCall = true;
  const input = { files: [{ name: 'broken.json', size: 100 }], value: 'broken.json' };
  context.importRoomFile({ target: input });
  assert.equal(APP.roomW, 12);
  assert.equal(input.value, '');
  assert.equal(state.toasts.at(-1), 'Erro ao ler arquivo');
});

test('troca 3D bem-sucedida instala novo grupo e libera o anterior', () => {
  const { context, state } = makeRoomContext();
  const previous = state.initialRoom;
  context.buildRoomTransaction();
  assert.notEqual(context.roomGroup, previous);
  assert.equal(state.scene.children.length, 1);
  assert.equal(state.scene.children[0], context.roomGroup);
  assert.equal(previous.parent, null);
  assert.equal(state.disposed, 1);
});

test('falha na construção 3D restaura o grupo anterior e libera o staging', () => {
  const { context, state } = makeRoomContext();
  state.failBuild = true;
  assert.throws(() => context.buildRoomTransaction(), /simulated room builder error/);
  assert.equal(context.roomGroup, state.initialRoom);
  assert.deepEqual(state.scene.children, [state.initialRoom]);
  assert.equal(state.initialRoom.parent, state.scene);
  assert.equal(state.disposed, 1);
});

test('falha parcial ao adicionar novo grupo 3D não perde a sala anterior', () => {
  const { context, state } = makeRoomContext();
  state.failSceneAddAfterAttach = true;
  assert.throws(() => context.buildRoomTransaction(), /simulated scene add error/);
  assert.equal(context.roomGroup, state.initialRoom);
  assert.deepEqual(state.scene.children, [state.initialRoom]);
  assert.equal(state.initialRoom.parent, state.scene);
  assert.equal(state.disposed, 1);
});

test('falha ao remover grupo antigo restaura-o após a troca 3D', () => {
  const { context, state } = makeRoomContext();
  state.failSceneRemoveAfterDetach = true;
  assert.throws(() => context.buildRoomTransaction(), /simulated scene remove error/);
  assert.equal(context.roomGroup, state.initialRoom);
  assert.deepEqual(state.scene.children, [state.initialRoom]);
  assert.equal(state.initialRoom.parent, state.scene);
  assert.equal(state.disposed, 1);
});

test('falha de reconstrução da sala reverte dimensões, cores e posição do jogador', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const oldObjects = APP.objects;
  const oldSelected = APP.selected;
  state.failBuild = true;
  const payload = validRoom({ roomW: 9, roomD: 8, roomH: 3.2, wallColor: '#112233', player: { x: 1, z: -1, yaw: 2, pitch: -0.2 } });
  assert.throws(() => context.applyRoomData(payload), /simulated room builder error/);
  assert.equal(APP.roomW, 12);
  assert.equal(APP.roomD, 12);
  assert.equal(APP.roomH, 2.8);
  assert.equal(APP.wallColor, '#e8e0d0');
  assert.equal(APP.floorColor, '#8a6a3a');
  assert.equal(APP.ceilColor, '#f0f0f0');
  assert.deepEqual([APP.player.pos.x, APP.player.pos.y, APP.player.pos.z, APP.player.yaw, APP.player.pitch], [0, 1.6, 0, 0, 0]);
  assert.equal(APP.objects, oldObjects);
  assert.equal(APP.selected, oldSelected);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.updateCalls, 0);
  assert.deepEqual(objectsGroup.children, oldObjects);
  assert.equal(context.roomGroup, state.initialRoom);
  assert.deepEqual(state.scene.children, [state.initialRoom]);
  assert.equal(state.disposed, 2);
});

test('falha ao anexar objeto importado mantém intacta a sala anterior', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const oldObjects = APP.objects;
  const oldSelected = APP.selected;
  state.failObjectAddAfterAttachAt = 2;
  const payload = validRoom({
    roomW: 9, roomD: 8, roomH: 3.2, wallColor: '#112233', player: { x: 1, z: -1, yaw: 2, pitch: -0.2 },
    objects: [
      { def: { name: 'Cadeira', type: 'chair', color: '#aabbcc', w: 1, h: 1, d: 1 }, pos: [1, 0, 2], rotY: Math.PI / 4, scale: 1 },
      { def: { name: 'Mesa', type: 'box', color: '#123456', w: 0.5, h: 0.5, d: 0.5 }, pos: [-1, 0, -2], rotY: 0, scale: 1 }
    ]
  });
  assert.throws(() => context.applyRoomData(payload), /simulated object group add error/);
  assert.equal(APP.roomW, 12);
  assert.equal(APP.roomD, 12);
  assert.equal(APP.roomH, 2.8);
  assert.equal(APP.wallColor, '#e8e0d0');
  assert.deepEqual([APP.player.pos.x, APP.player.pos.y, APP.player.pos.z, APP.player.yaw, APP.player.pitch], [0, 1.6, 0, 0, 0]);
  assert.equal(APP.objects, oldObjects);
  assert.equal(APP.selected, oldSelected);
  assert.equal(state.buildCalls, 0);
  assert.equal(state.clearCalls, 0);
  assert.equal(state.updateCalls, 0);
  assert.deepEqual(objectsGroup.children, oldObjects);
  assert.equal(state.objectAdds, 2);
  assert.equal(state.disposed, 2);
});

test('falha ao liberar objeto anterior não desfaz importação concluída', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const oldObject = APP.objects[0];
  state.failDisposeOld = true;
  assert.doesNotThrow(() => context.applyRoomData(validRoom()));
  assert.equal(APP.roomW, 10);
  assert.equal(APP.objects.length, 1);
  assert.equal(APP.objects[0].userData.def.name, 'Cadeira');
  assert.equal(APP.selected, null);
  assert.equal(objectsGroup.children.length, 1);
  assert.equal(objectsGroup.children[0], APP.objects[0]);
  assert.equal(APP.pendingRoomImportCleanup.length, 1);
  assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
  assert.equal(state.updateCalls, 1);
  assert.match(state.toasts[state.toasts.length - 1], /cleanup/i);
  state.failDisposeOld = false;
  context.applyRoomData(validRoom({ objects: [] }));
  assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.equal(objectsGroup.children.length, 0);
  assert.equal(state.updateCalls, 2);
});

test('falha de remoção do objeto antigo fica pendente e é tentada novamente', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const oldObject = APP.objects[0];
  state.failObjectRemoveBeforeDetachAt = 1;
  assert.doesNotThrow(() => context.applyRoomData(validRoom()));
  assert.equal(APP.roomW, 10);
  assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
  assert.equal(oldObject.parent, objectsGroup);
  assert.equal(objectsGroup.children.length, 2);
  state.failObjectRemoveBeforeDetachAt = null;
  context.applyRoomData(validRoom({ objects: [] }));
  assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.equal(oldObject.parent, null);
  assert.equal(objectsGroup.children.length, 0);
});

test('falha após desanexar objeto antigo não aborta nova importação', () => {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const oldObject = APP.objects[0];
  state.failObjectRemoveAfterDetachAt = 1;
  assert.doesNotThrow(() => context.applyRoomData(validRoom()));
  assert.equal(APP.roomW, 10);
  assert.equal(APP.objects.length, 1);
  assert.equal(oldObject.parent, null);
  assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
  state.failObjectRemoveAfterDetachAt = null;
  context.applyRoomData(validRoom({ objects: [] }));
  assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.equal(objectsGroup.children.length, 0);
});


test('falhas de attach e detach em toda posição preservam e retomam rollback', () => {
 const template = validRoom().objects[0];
 const objectCount = 8;
 const entries = Array.from({ length: objectCount }, (_, index) => {
  const entry = JSON.parse(JSON.stringify(template));
  entry.def.name = 'staged-' + index;
  return entry;
 });
 for (let attachFailure = 1; attachFailure <= objectCount; attachFailure += 1) {
  for (let removeFailure = 1; removeFailure <= objectCount; removeFailure += 1) {
   const { context, APP, state, objectsGroup } = makeRoomContext();
   const oldObjects = APP.objects;
   state.failObjectAddAfterAttachAt = attachFailure;
   state.failObjectRemoveBeforeDetachAt = removeFailure;
   assert.throws(() => context.applyRoomData(validRoom({ objects: entries })), /simulated object group add error/);
   const expectedQueued = removeFailure <= attachFailure ? 1 : 0;
   const queued = Array.isArray(APP.pendingRoomImportCleanup) ? APP.pendingRoomImportCleanup : [];
   const stagedChildren = objectsGroup.children.filter(object => object !== oldObjects[0]);
   assert.equal(queued.length, expectedQueued, 'pending count at attach=' + attachFailure + ', detach=' + removeFailure);
   assert.equal(stagedChildren.length, expectedQueued, 'attached staged count at attach=' + attachFailure + ', detach=' + removeFailure);
   if (expectedQueued) assert.equal(queued[0], stagedChildren[0]);
   assert.equal(state.disposed, objectCount - expectedQueued);
   assert.equal(APP.objects, oldObjects);
   assert.equal(APP.roomW, 12);
   state.failObjectAddAfterAttachAt = null;
   state.failObjectRemoveBeforeDetachAt = null;
   context.applyRoomData(validRoom({ objects: [] }));
   assert.equal(APP.pendingRoomImportCleanup.length, 0);
   assert.equal(objectsGroup.children.length, 0);
   assert.equal(APP.objects.length, 0);
  }
 }
});

test('falha ao descartar objeto staging fica pendente e é tentada novamente', () => {
 const { context, APP, state, objectsGroup } = makeRoomContext();
 state.failBuild = true;
 state.failDisposeAt = 2;
 assert.throws(() => context.applyRoomData(validRoom()), /simulated room builder error/);
 assert.equal(APP.roomW, 12);
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 const pending = APP.pendingRoomImportCleanup[0];
 assert.equal(pending.parent, null, 'failed staging object is detached before deferred disposal');
 assert.equal(objectsGroup.children.includes(pending), false);
 assert.equal(state.disposed, 2);
 state.failBuild = false;
 state.failDisposeAt = null;
 context.applyRoomData(validRoom({ objects: [] }));
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(objectsGroup.children.length, 0);
});


test('arquivo informa quando rollback deixou limpeza pendente e o retry a resolve', () => {
 const { context, APP, state } = makeRoomContext();
 state.failObjectAddAfterAttachAt = 1;
 state.failObjectRemoveBeforeDetachAt = 1;
 const failedInput = { files: [{ name: 'partial-rollback.json', size: 100 }], value: 'partial-rollback.json' };
 context.importRoomFile({ target: failedInput });
 state.fileReaders.at(-1).result = JSON.stringify(validRoom());
 state.fileReaders.at(-1).onload();
 assert.equal(APP.roomW, 12);
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 assert.equal(state.toasts.at(-1), 'Erro ao importar JSON; limpeza pendente será repetida após uma importação bem-sucedida.');
 assert.equal(failedInput.value, '');
 const successInput = { files: [{ name: 'retry.json', size: 100 }], value: 'retry.json' };
 context.importRoomFile({ target: successInput });
 state.fileReaders.at(-1).result = JSON.stringify(validRoom({ objects: [] }));
 state.fileReaders.at(-1).onload();
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(state.toasts.at(-1), 'Importado');
});


test('falhas de descarte em cada uma das seis posições entram na fila e são retomadas', () => {
 for (let failedIndex = 1; failedIndex <= 6; failedIndex++) {
  const { context, APP, state, objectsGroup } = makeRoomContext();
  const template = validRoom().objects[0];
  const objects = Array.from({ length: 6 }, (_, index) => ({
   def: { ...template.def, name: `Cadeira ${index + 1}` },
   pos: [index / 10, 0, 2], rotY: template.rotY, scale: template.scale
  }));
  state.failBuild = true;
  state.failDisposeAt = failedIndex + 1; // a sala encenada é descartada antes do staging
  assert.throws(() => context.applyRoomData(validRoom({ objects })), /simulated room builder error/);
  assert.equal(APP.pendingRoomImportCleanup.length, 1);
  assert.equal(APP.pendingRoomImportCleanup[0].parent, null);
  assert.equal(APP.roomW, 12);
  state.failBuild = false;
  state.failDisposeAt = null;
  context.applyRoomData(validRoom({ objects: [] }));
  assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.equal(objectsGroup.children.length, 0);
 }
});

test('rollback falho repetido acumula dois objetos e a próxima importação limpa ambos', () => {
 const { context, APP, state, objectsGroup } = makeRoomContext();
 state.failObjectAddAfterAttachAt = 1;
 state.failObjectRemoveBeforeDetachAt = 1;
 assert.throws(() => context.applyRoomData(validRoom()), /simulated object group add error/);
 const first = APP.pendingRoomImportCleanup[0];
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 state.failObjectAddAfterAttachAt = state.objectAdds + 1;
 state.failObjectRemoveBeforeDetachAt = state.objectRemoves + 1;
 assert.throws(() => context.applyRoomData(validRoom()), /simulated object group add error/);
 assert.equal(APP.pendingRoomImportCleanup.length, 2);
 assert.notEqual(APP.pendingRoomImportCleanup[0], APP.pendingRoomImportCleanup[1]);
 assert.equal(first.parent, objectsGroup);
 state.failObjectAddAfterAttachAt = null;
 state.failObjectRemoveBeforeDetachAt = null;
 context.applyRoomData(validRoom({ objects: [] }));
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(objectsGroup.children.length, 0);
});


test('erro após desanexar staging mantém descarte adiado até o retry', () => {
 const { context, APP, state } = makeRoomContext();
 state.failObjectAddAfterAttachAt = 1;
 state.failObjectRemoveAfterDetachAt = 1;
 assert.throws(() => context.applyRoomData(validRoom()), /simulated object group add error/);
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 assert.equal(APP.pendingRoomImportCleanup[0].parent, null);
 assert.equal(state.disposed, 0);
 state.failObjectAddAfterAttachAt = null;
 state.failObjectRemoveAfterDetachAt = null;
 context.applyRoomData(validRoom({ objects: [] }));
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(state.disposed, 3);
});


test('retry cleanup detaches queued object from its current parent', () => {
 const { context, APP, state, objectsGroup } = makeRoomContext();
 state.failObjectAddAfterAttachAt = 1;
 state.failObjectRemoveBeforeDetachAt = 1;
 assert.throws(() => context.applyRoomData(validRoom()), /simulated object group add error/);
 const orphan = APP.pendingRoomImportCleanup[0];
 const otherGroup = {
  children: [],
  remove(object) { const index = this.children.indexOf(object); if (index !== -1) this.children.splice(index, 1); if (object.parent === this) object.parent = null; }
 };
 objectsGroup.remove(orphan);
 otherGroup.children.push(orphan);
 orphan.parent = otherGroup;
 state.failObjectAddAfterAttachAt = null;
 state.failObjectRemoveBeforeDetachAt = null;
 context.applyRoomData(validRoom({ objects: [] }));
 assert.equal(orphan.parent, null);
 assert.equal(otherGroup.children.length, 0);
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(objectsGroup.children.length, 0);
});

test('disposeNode libera recursos nos descendentes e deduplica materiais compartilhados', () => {
 const context = {};
 installFunctions(context, roomSource, ['disposeNode']);
 const counts = { geometry: 0, material: 0, sharedMaterial: 0 };
 const sharedMaterial = { dispose() { counts.sharedMaterial += 1; } };
 const root = {
  geometry: { dispose() { counts.geometry += 1; } },
  material: sharedMaterial,
  children: [{
   geometry: { dispose() { counts.geometry += 1; } },
   material: [sharedMaterial, { dispose() { counts.material += 1; } }],
   children: [{ geometry: { dispose() { counts.geometry += 1; } }, children: [] }]
  }]
 };
 context.disposeNode(root);
 assert.deepEqual(counts, { geometry: 3, material: 1, sharedMaterial: 1 });
});

test('importação libera recursos dos meshes internos do objeto anterior', () => {
 const { context, APP } = makeRoomContext();
 vm.runInContext(extractFunction(roomSource, 'disposeNode'), context);
 const counts = { geometry: 0, material: 0 };
 const old = APP.objects[0];
 old.children = [{
  geometry: { dispose() { counts.geometry += 1; } },
  material: { dispose() { counts.material += 1; } },
  children: []
 }];
 context.applyRoomData(validRoom({ objects: [] }));
 assert.deepEqual(counts, { geometry: 1, material: 1 });
 assert.equal(APP.objects.length, 0);
});

test('disposeNode libera os recursos de todos os builders reais com filhos', () => {
 const context = { THREE: { DoubleSide: 2 } };
 const resources = { geometry: [], material: [] };
 function makeTracked(kind) {
  return class {
   constructor(parameters) {
    this.parameters = parameters; this.disposeCalls = 0; this.normalComputations = 0;
    if (kind === 'geometry') {
     this.attributes = { position: { count: 4, getX(index) { return index / 4; }, setZ() {} } };
     this.computeVertexNormals = () => { this.normalComputations += 1; };
    }
    resources[kind].push(this);
   }
   dispose() { this.disposeCalls += 1; }
  };
 }
 function vector() {
  return { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } };
 }
 class FakeObject3D {
  constructor() { this.children = []; this.parent = null; this.position = vector(); this.rotation = vector(); this.scale = vector(); }
  add(child) { this.children.push(child); child.parent = this; return this; }
  translateX(distance) { this.position.x += distance; return this; }
 }
 class FakeGroup extends FakeObject3D {}
 class FakeMesh extends FakeObject3D {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
  clone() {
   const copy = new FakeMesh(this.geometry, this.material);
   copy.position.set(this.position.x, this.position.y, this.position.z);
   copy.rotation.set(this.rotation.x, this.rotation.y, this.rotation.z);
   copy.scale.set(this.scale.x, this.scale.y, this.scale.z);
   return copy;
  }
 }
 class FakePointLight extends FakeObject3D {}
 Object.assign(context.THREE, {
  Group: FakeGroup, Mesh: FakeMesh, PointLight: FakePointLight,
  BoxGeometry: makeTracked('geometry'), ConeGeometry: makeTracked('geometry'),
  CylinderGeometry: makeTracked('geometry'), PlaneGeometry: makeTracked('geometry'),
  SphereGeometry: makeTracked('geometry'), MeshBasicMaterial: makeTracked('material'),
  MeshStandardMaterial: makeTracked('material')
 });
 vm.createContext(context);
 const buildersStart = roomSource.indexOf('var BUILDERS = {');
 const buildersEnd = roomSource.indexOf('\n};', buildersStart);
 assert.notEqual(buildersStart, -1, 'missing production BUILDERS');
 assert.notEqual(buildersEnd, -1, 'unterminated production BUILDERS');
 vm.runInContext(roomSource.slice(buildersStart, buildersEnd + 3), context, { filename: 'BUILDERS.js' });
 vm.runInContext(extractFunction(roomSource, 'disposeNode'), context, { filename: 'disposeNode.js' });
 const names = Object.keys(context.BUILDERS);
 assert.ok(names.length > 0, 'no production builders found');
 for (const name of names) {
  const geometryStart = resources.geometry.length;
  const materialStart = resources.material.length;
  const object = context.BUILDERS[name]('#123456', [1.2, 1.6, 0.8]);
  context.disposeNode(object);
  for (const geometry of resources.geometry.slice(geometryStart)) assert.equal(geometry.disposeCalls, 1, name + ' geometry disposal');
  for (const material of resources.material.slice(materialStart)) assert.equal(material.disposeCalls, 1, name + ' material disposal');
 }
 assert.equal(names.length, 19, 'builder count changed; review this test');
});

test('disposeNode termina em grafo cíclico reconvergente e deduplica recursos', () => {
 const context = {};
 installFunctions(context, roomSource, ['disposeNode']);
 const disposed = [];
 const resource = name => ({ dispose() { disposed.push(name); } });
 const rootGeometry = resource('root geometry');
 const branchGeometry = resource('branch geometry');
 const leafGeometry = resource('leaf geometry');
 const rootMaterial = resource('root material');
 const sharedMaterial = resource('shared material');
 const reads = { root: 0, left: 0, right: 0, shared: 0 };
 const childLists = { root: [], left: [], right: [], shared: [] };
 const makeNode = (name, geometry, material) => ({
  geometry, material,
  get children() { reads[name] += 1; assert.ok(reads[name] <= 2, name + ' was revisited in cyclic traversal'); return childLists[name]; }
 });
 const root = makeNode('root', rootGeometry, rootMaterial);
 const left = makeNode('left', branchGeometry, sharedMaterial);
 const right = makeNode('right', branchGeometry, sharedMaterial);
 const shared = makeNode('shared', leafGeometry, sharedMaterial);
 childLists.root = [left, right];
 childLists.left = [shared];
 childLists.right = [shared];
 childLists.shared = [root, left];
 context.disposeNode(root);
 for (const count of Object.values(reads)) assert.ok(count <= 2);
 assert.deepEqual(disposed.sort(), ['branch geometry', 'leaf geometry', 'root geometry', 'root material', 'shared material'].sort());
});

test('disposeNode percorre 64 grafos cíclicos determinísticos sem descarte duplicado', () => {
 const context = {};
 installFunctions(context, roomSource, ['disposeNode']);
 let seed = 0x51f15e;
 const random = max => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed % max; };
 for (let graphIndex = 0; graphIndex < 64; graphIndex += 1) {
  const count = 1 + graphIndex % 12;
  const reads = Array(count).fill(0);
  const edges = Array.from({ length: count }, () => []);
  const geometry = Array.from({ length: 4 }, () => ({ calls: 0, dispose() { this.calls += 1; } }));
  const materials = Array.from({ length: 5 }, () => ({ calls: 0, dispose() { this.calls += 1; } }));
  const nodes = Array.from({ length: count }, (_, index) => ({
   geometry: geometry[(index + graphIndex) % geometry.length],
   material: [materials[(index * 2) % materials.length], materials[(index * 2 + 1) % materials.length]],
   get children() { reads[index] += 1; assert.ok(reads[index] <= 2, 'generated graph did not terminate'); return edges[index]; }
  }));
  for (let index = 0; index < count; index += 1) {
   edges[index].push(nodes[(index + 1) % count]);
   const extraEdges = random(count + 1);
   for (let edge = 0; edge < extraEdges; edge += 1) edges[index].push(nodes[random(count)]);
  }
  context.disposeNode(nodes[0]);
  assert.ok(reads.every(value => value >= 1 && value <= 2));
  const expectedGeometry = new Set(nodes.map(node => node.geometry));
  const expectedMaterials = new Set(nodes.flatMap(node => node.material));
  for (const item of expectedGeometry) assert.equal(item.calls, 1);
  for (const item of expectedMaterials) assert.equal(item.calls, 1);
 }
});

test('disposeNode tenta os recursos restantes antes de relançar falha de dispose', () => {
 const context = {};
 installFunctions(context, roomSource, ['disposeNode']);
 const failure = new Error('simulated first geometry disposal error');
 const laterFailure = new Error('simulated later material disposal error');
 const disposed = [];
 const root = {
  geometry: { dispose() { disposed.push('root geometry'); throw failure; } },
  material: { dispose() { disposed.push('root material'); throw laterFailure; } },
  children: [{
   geometry: { dispose() { disposed.push('child geometry'); throw new Error('simulated second geometry disposal error'); } },
   material: [{ dispose() { disposed.push('child material'); } }, null],
   children: []
  }]
 };
 assert.throws(() => context.disposeNode(root), error => error === failure);
 assert.deepEqual(disposed, ['root geometry', 'child geometry', 'root material', 'child material']);
});

test('disposeNode cobre todas as máscaras de falha dos quatro recursos', () => {
 const context = {};
 installFunctions(context, roomSource, ['disposeNode']);
 for (let mask = 0; mask < 16; mask += 1) {
  const calls = [];
  const errors = [0, 1, 2, 3].map(index => new Error('mask ' + mask + ' resource ' + index));
  function tracked(name, index) {
   return { dispose() { calls.push(name); if (mask & (1 << index)) throw errors[index]; } };
  }
  const root = {
   geometry: tracked('root geometry', 0),
   material: tracked('root material', 2),
   children: [{ geometry: tracked('child geometry', 1), material: tracked('child material', 3), children: [] }]
  };
  const firstFailingIndex = [0, 1, 2, 3].find(index => mask & (1 << index));
  if (firstFailingIndex === undefined) assert.doesNotThrow(() => context.disposeNode(root));
  else assert.throws(() => context.disposeNode(root), error => error === errors[firstFailingIndex]);
  assert.deepEqual(calls, ['root geometry', 'child geometry', 'root material', 'child material']);
 }
});

test('importação mantém o commit e limpa recursos irmãos quando dispose antigo falha', () => {
 const { context, APP, state, objectsGroup } = makeRoomContext();
 vm.runInContext(extractFunction(roomSource, 'disposeNode'), context, { filename: 'disposeNode.js' });
 const oldObject = APP.objects[0];
 const failure = new Error('simulated persistent nested disposal error');
 const disposed = [];
 oldObject.geometry = { dispose() { disposed.push('root geometry'); throw failure; } };
 oldObject.material = { dispose() { disposed.push('root material'); } };
 oldObject.children = [{
  geometry: { dispose() { disposed.push('child geometry'); } },
  material: { dispose() { disposed.push('child material'); } },
  children: []
 }];
 assert.doesNotThrow(() => context.applyRoomData(validRoom()));
 assert.equal(APP.roomW, 10);
 assert.equal(APP.objects.length, 1);
 assert.equal(objectsGroup.children.length, 1);
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
 assert.deepEqual(disposed, ['root geometry', 'child geometry', 'root material', 'child material']);
 assert.match(state.toasts.at(-1), /cleanup/i);
});

test('importação descarta uma árvore real do builder e deduplica recursos clonados', () => {
 const { context, APP, objectsGroup } = makeRoomContext();
 const resources = { geometry: [], material: [] };
 function vector() { return { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } }; }
 class FakeObject3D {
  constructor() { this.children = []; this.parent = null; this.position = vector(); this.rotation = vector(); this.scale = vector(); this.userData = {}; }
  add(child) { if (!this.children.includes(child)) this.children.push(child); child.parent = this; return this; }
  remove(child) { const index = this.children.indexOf(child); if (index !== -1) this.children.splice(index, 1); if (child.parent === this) child.parent = null; return this; }
 }
 class FakeGroup extends FakeObject3D {}
 class FakeMesh extends FakeObject3D {
  constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
  clone() { const copy = new FakeMesh(this.geometry, this.material); copy.position.set(this.position.x, this.position.y, this.position.z); copy.rotation.set(this.rotation.x, this.rotation.y, this.rotation.z); copy.scale.set(this.scale.x, this.scale.y, this.scale.z); return copy; }
 }
 class FakeGeometry { constructor() { this.disposeCalls = 0; resources.geometry.push(this); } dispose() { this.disposeCalls += 1; } }
 class FakeMaterial { constructor() { this.disposeCalls = 0; resources.material.push(this); } dispose() { this.disposeCalls += 1; } }
 context.THREE = { Group: FakeGroup, Mesh: FakeMesh, BoxGeometry: FakeGeometry, MeshStandardMaterial: FakeMaterial };
 const buildersStart = roomSource.indexOf('var BUILDERS = {');
 const buildersEnd = roomSource.indexOf('\n};', buildersStart);
 assert.notEqual(buildersStart, -1, 'missing production BUILDERS');
 assert.notEqual(buildersEnd, -1, 'unterminated production BUILDERS');
 vm.runInContext(roomSource.slice(buildersStart, buildersEnd + 3), context, { filename: 'BUILDERS.js' });
 vm.runInContext(extractFunction(roomSource, 'buildObject'), context, { filename: 'buildObject.js' });
 vm.runInContext(extractFunction(roomSource, 'disposeNode'), context, { filename: 'disposeNode.js' });
 const def = { name: 'Sofá', type: 'sofa', color: '#123456', w: 1.8, h: 1, d: 0.9 };
 const oldObject = context.buildObject(def);
 APP.objects = [oldObject];
 objectsGroup.children = [oldObject];
 oldObject.parent = objectsGroup;
 const previousResources = resources.geometry.concat(resources.material);
 context.applyRoomData(validRoom({ objects: [{ def, pos: [0, 0, 0], rotY: 0, scale: 1 }] }));
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.equal(APP.objects.length, 1);
 assert.equal(objectsGroup.children.length, 1);
 for (const resource of previousResources) assert.equal(resource.disposeCalls, 1);
 for (const resource of resources.geometry.concat(resources.material).filter(resource => !previousResources.includes(resource))) assert.equal(resource.disposeCalls, 0);
});

test('retry cleanup repete descarte após falha e libera a fila', () => {
 const { context, APP } = makeRoomContext();
 vm.runInContext(extractFunction(roomSource, 'disposeNode'), context, { filename: 'disposeNode.js' });
 const oldObject = APP.objects[0];
 const calls = { rootGeometry: 0, childGeometry: 0, rootMaterial: 0, childMaterial: 0 };
 let fail = true;
 oldObject.geometry = { dispose() { calls.rootGeometry += 1; if (fail) throw new Error('temporary geometry disposal error'); } };
 oldObject.material = { dispose() { calls.rootMaterial += 1; } };
 oldObject.children = [{
  geometry: { dispose() { calls.childGeometry += 1; } },
  material: { dispose() { calls.childMaterial += 1; } },
  children: []
 }];
 context.applyRoomData(validRoom());
 assert.equal(APP.objects.length, 1);
 assert.equal(APP.pendingRoomImportCleanup.length, 1);
 assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
 assert.deepEqual(calls, { rootGeometry: 1, childGeometry: 1, rootMaterial: 1, childMaterial: 1 });
 fail = false;
 context.applyRoomData(validRoom({ objects: [] }));
 assert.equal(APP.objects.length, 0);
 assert.equal(APP.pendingRoomImportCleanup.length, 0);
 assert.deepEqual(calls, { rootGeometry: 2, childGeometry: 2, rootMaterial: 2, childMaterial: 2 });
});

test('importação conclui retry após cada máscara de falha dos recursos antigos', () => {
 for (let mask = 0; mask < 16; mask += 1) {
  const { context, APP, objectsGroup } = makeRoomContext();
  vm.runInContext(extractFunction(roomSource, 'disposeNode'), context, { filename: 'disposeNode.js' });
  const oldObject = APP.objects[0];
  const calls = [0, 0, 0, 0];
  let fail = true;
  function tracked(index) {
   return { dispose() { calls[index] += 1; if (fail && (mask & (1 << index))) throw new Error('mask ' + mask + ' resource ' + index); } };
  }
  oldObject.geometry = tracked(0);
  oldObject.material = tracked(2);
  oldObject.children = [{ geometry: tracked(1), material: tracked(3), children: [] }];
  assert.doesNotThrow(() => context.applyRoomData(validRoom()));
  assert.equal(APP.objects.length, 1);
  if (mask) {
   assert.equal(APP.pendingRoomImportCleanup.length, 1);
   assert.equal(APP.pendingRoomImportCleanup[0], oldObject);
  } else assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.deepEqual(calls, [1, 1, 1, 1]);
  fail = false;
  context.applyRoomData(validRoom({ objects: [] }));
  assert.equal(APP.objects.length, 0);
  assert.equal(objectsGroup.children.length, 0);
  assert.equal(APP.pendingRoomImportCleanup.length, 0);
  assert.deepEqual(calls, [1 + !!mask, 1 + !!mask, 1 + !!mask, 1 + !!mask]);
 }
});

console.log('Passed ' + passed + ' 3D transaction groups.');
