'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const chessSource = fs.readFileSync(path.join(root, 'ChessStudio.html'), 'utf8');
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

function TestBoard() {
  this.squares = new Array(64).fill(0);
  this.turn = 1;
  this.castling = 0;
  this.epSquare = -1;
  this.halfmove = 0;
  this.fullmove = 1;
}
TestBoard.prototype.kingInCheck = function () { return false; };
TestBoard.prototype.findKing = function () { return -1; };
function nameToSquare(name) {
  return (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;
}
const chess = installFunctions({ Board: TestBoard, nameToSquare }, chessSource, ['fenToBoard']);

const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
function makeFenUiContext(initialFen, inputId) {
  const expectedInputId = inputId || 'fenText';
  const state = { renderBoard: 0, renderRightPanel: 0, renderEditor: 0, updateStatus: 0, toasts: [], serializedBoard: null };
  const input = { value: initialFen };
  const oldBoard = { old: true };
  const GAME = {
    board: oldBoard, selected: 7, legalForSelected: [1], hint: { old: true },
    moveHistory: ['old move'], sanHistory: ['old san'], undos: ['old undo'], redoStack: ['old redo'],
    positionHistory: ['old position'], gameOver: true, result: '0-1', checkSquare: 23
  };
  const context = {
    Board: TestBoard,
    nameToSquare,
    GAME,
    $(id) { assert.equal(id, expectedInputId); return input; },
    boardToFEN(board) { state.serializedBoard = board; return 'normalized-fen'; },
    renderBoard() { state.renderBoard += 1; },
    renderRightPanel() { state.renderRightPanel += 1; },
    renderEditor() { state.renderEditor += 1; },
    updateStatus() { state.updateStatus += 1; },
    toast(message, kind) { state.toasts.push({ message, kind }); }
  };
  installFunctions(context, chessSource, ['fenToBoard', 'loadFEN', 'loadFENFromEditor']);
  return { context, GAME, input, oldBoard, state };
}

test('FEN inválido não substitui a posição nem limpa o estado do jogo', () => {
  const { context, GAME, input, oldBoard, state } = makeFenUiContext('8/8/8/8/8/8/8/8 w - - 0');
  const oldMoveHistory = GAME.moveHistory;
  const oldPositionHistory = GAME.positionHistory;
  context.loadFEN();
  assert.equal(GAME.board, oldBoard);
  assert.equal(GAME.selected, 7);
  assert.equal(GAME.moveHistory, oldMoveHistory);
  assert.equal(GAME.positionHistory, oldPositionHistory);
  assert.equal(state.renderBoard, 0);
  assert.equal(state.toasts.at(-1).kind, 'error');
  assert.match(state.toasts.at(-1).message, /^Invalid FEN:/);
  assert.equal(input.value, '8/8/8/8/8/8/8/8 w - - 0');
});

test('FEN Unicode inválido preserva jogo e editor', () => {
  const unicodeFen = 'K7/8/8/8/8/8/8/8 w - - 0 1';
  const game = makeFenUiContext(unicodeFen);
  const gameHistory = game.GAME.moveHistory;
  game.context.loadFEN();
  assert.equal(game.GAME.board, game.oldBoard);
  assert.equal(game.GAME.moveHistory, gameHistory);
  assert.equal(game.state.renderBoard, 0);
  assert.equal(game.state.toasts.at(-1).kind, 'error');
  assert.equal(game.input.value, unicodeFen);

  const editor = makeFenUiContext(unicodeFen, 'editorFen');
  editor.context.loadFENFromEditor();
  assert.equal(editor.GAME.board, editor.oldBoard);
  assert.equal(editor.state.renderEditor, 0);
  assert.equal(editor.state.toasts.at(-1).kind, 'error');
  assert.equal(editor.input.value, unicodeFen);
});

test('FEN válido passa pelo handler e reinicia o histórico da partida', () => {
  const { context, GAME, oldBoard, state } = makeFenUiContext(startFen);
  context.loadFEN();
  assert.notEqual(GAME.board, oldBoard);
  assert.equal(GAME.board.squares[0], -4);
  assert.equal(GAME.selected, null);
  assert.equal(GAME.moveHistory.length, 0);
  assert.equal(GAME.sanHistory.length, 0);
  assert.equal(GAME.positionHistory.length, 1);
  assert.equal(GAME.positionHistory[0], 'normalized-fen');
  assert.equal(state.serializedBoard, GAME.board);
  assert.equal(GAME.gameOver, false);
  assert.equal(state.renderBoard, 1);
  assert.equal(state.renderRightPanel, 1);
  assert.equal(state.updateStatus, 1);
  assert.equal(state.toasts.at(-1).message, 'FEN loaded');
});


test('FEN inválido no editor preserva a posição e informa o erro', () => {
  const { context, GAME, oldBoard, state } = makeFenUiContext('8/8/8/8/8/8/8/8 w - - 0', 'editorFen');
  context.loadFENFromEditor();
  assert.equal(GAME.board, oldBoard);
  assert.equal(state.renderEditor, 0);
  assert.equal(state.toasts.at(-1).kind, 'error');
  assert.match(state.toasts.at(-1).message, /^Invalid FEN:/);
});

test('FEN válido no editor substitui o tabuleiro e redesenha o editor', () => {
  const { context, GAME, oldBoard, state } = makeFenUiContext(startFen, 'editorFen');
  context.loadFENFromEditor();
  assert.notEqual(GAME.board, oldBoard);
  assert.equal(GAME.board.squares[0], -4);
  assert.equal(state.renderEditor, 1);
  assert.equal(state.toasts.at(-1).message, 'FEN loaded');
});

console.log('Passed ' + passed + ' FEN handler groups.');
