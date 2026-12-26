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
    clearCalls: 0, buildCalls: 0, updateCalls: 0, buildObjectCalls: 0, disposed: 0, toasts: [],
    sceneAddCalls: 0, sceneRemoveCalls: 0, objectAdds: 0,
    failBuild: false, failSceneAddAfterAttach: false, failSceneRemoveAfterDetach: false,
    failObjectAddAfterAttachAt: null, failObjectRemoveBeforeDetachAt: null, failObjectRemoveAfterDetachAt: null, objectRemoves: 0, failDisposeOld: false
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
      if (state.failDisposeOld && object && object.old) throw new Error('simulated old object disposal error');
    }
  };
  installFunctions(context, roomSource, ['buildRoomTransaction', 'validateRoomData', 'applyRoomData', 'importRoomFile', 'escapeHTMLAttribute']);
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

function validRoom(overrides = {}) {
  return Object.assign({
    version: 2, roomW: 10, roomD: 12, roomH: 3,
    wallColor: '#ffffff', floorColor: '#123456', ceilColor: '#abcdef',
    player: { x: 0, z: 0, yaw: 1, pitch: 0.2 },
    objects: [{ def: { name: 'Cadeira', type: 'chair', color: '#aabbcc', w: 1, h: 1, d: 1 }, pos: [1, 0, 2], rotY: Math.PI / 4, scale: 1 }]
  }, overrides);
}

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

console.log('Passed ' + passed + ' 3D transaction groups.');
