'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const chessSource = fs.readFileSync(path.join(root, 'ChessStudio.html'), 'utf8');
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

function TestBoard() {
  this.squares = new Array(64).fill(0);
  this.turn = 1;
  this.castling = 0;
  this.epSquare = -1;
  this.halfmove = 0;
  this.fullmove = 1;
}
function nameToSquare(name) {
  return (8 - Number(name[1])) * 8 + name.charCodeAt(0) - 97;
}
const chess = installFunctions({ Board: TestBoard, nameToSquare }, chessSource, ['fenToBoard']);

const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
test('FEN inicial: peças, turno, roque e contadores', () => {
  const board = chess.fenToBoard(startFen);
  assert.equal(board.squares[0], -4);
  assert.equal(board.squares[4], -6);
  assert.equal(board.squares[60], 6);
  assert.equal(board.turn, 1);
  assert.equal(board.castling, 15);
  assert.equal(board.halfmove, 0);
  assert.equal(board.fullmove, 1);
});

test('FEN exige exatamente um rei de cada cor', () => {
  const invalidKingPositions = [
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w KQkq - 0 1',
    'rnbq1bnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/KNBQKBNR w KQkq - 0 1',
    'knbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    '8/8/8/8/8/8/8/8 w - - 0 1'
  ];
  for (const fen of invalidKingPositions) assert.throws(() => chess.fenToBoard(fen), undefined, fen);
  assert.doesNotThrow(() => chess.fenToBoard(startFen));
});

test('FEN com en passant válido para o turno, mesmo sem captura adjacente', () => {
  const board = chess.fenToBoard('r3k3/8/8/8/3pP3/8/8/4K2R b Kq e3 0 7');
  assert.equal(board.turn, -1);
  assert.equal(board.castling, 9);
  assert.equal(board.epSquare, nameToSquare('e3'));
  assert.equal(board.halfmove, 0);
  assert.equal(board.fullmove, 7);
  assert.doesNotThrow(() => chess.fenToBoard('4k3/8/8/4p3/8/8/8/4K3 w - e6 0 1'));
});

test('FEN rejeita en passant incompatível com o último lance', () => {
  const invalid = [
    '4k3/8/4N3/4p3/8/8/8/4K3 w - e6 0 1',
    '4k3/8/8/8/8/8/8/4K3 w - e6 0 1',
    '4k3/8/8/4P3/8/8/8/4K3 w - e6 0 1',
    '4k3/4n3/8/4p3/8/8/8/4K3 w - e6 0 1',
    '4k3/8/8/4p3/8/8/8/4K3 w - e6 1 1'
  ];
  for (const fen of invalid) assert.throws(() => chess.fenToBoard(fen), undefined, fen);
});

test('FEN rejeita campos, casas, metadados e contadores inválidos', () => {
  const invalid = [
    '8/8/8/8/8/8/8/8 w - -',
    startFen + ' extra',
    '8/8/8/8/8/8/8/8 x - - 0 1',
    '9/8/8/8/8/8/8/8 w - - 0 1',
    '8/8/8/8/8/8/8/8P w - - 0 1',
    '8/8/8/8/8/8/8/7 w - - 0 1',
    '8/8/8/8/8/8/8/0 w - - 0 1'.replace('8/8/8/8/8/8/8/8', '8/8/8/8/8/8/8/0'),
    '8/8/8/8/8/8/8/9 w - - 0 1'.replace('8/8/8/8/8/8/8/8', '8/8/8/8/8/8/8/9'),
    '11p5/8/8/8/8/8/8/8 w - - 0 1',
    '8/8/8/8/8/8/8/8 w - - 0 1'.replace('8/8/8/8/8/8/8/8', '8/8/8/8/8/8/8/X'),
    '8/8/8/8/8/8/8/8 w KK - 0 1',
    ...['8/8/8/8/8/8/8/8 w Kx - 0 1', '8/8/8/8/8/8/8/8 w qK - 0 1', startFen.padEnd(513, ' ')],
    '8/8/8/8/8/8/8/8 w - e3 0 1',
    '8/8/8/8/8/8/8/8 b - i3 0 1',
    '8/8/8/8/8/8/8/8 w - - -1 1',
    '8/8/8/8/8/8/8/8 w - - 0 0',
    '8/8/8/8/8/8/8/8 w - - 2x 1',
    '8/8/8/8/8/8/8/8 w - - 0 9007199254740992'
  ];
  for (const fen of invalid) assert.throws(() => chess.fenToBoard(fen), undefined, fen); assert.doesNotThrow(() => chess.fenToBoard(startFen.padEnd(512, ' ')));
  assert.throws(() => chess.fenToBoard(null));
});


test('FEN serializado preserva tabuleiro em 256 posições determinísticas', () => {
  let seed = 0x0f3a9c17;
  function random(limit) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % limit;
  }
  const pieceChar = { 1: 'p', 2: 'n', 3: 'b', 4: 'r', 5: 'q', 6: 'k' };
  for (let sample = 0; sample < 256; sample += 1) {
    const squares = new Array(64).fill(0);
    const whiteKing = random(64);
    let blackKing = random(64);
    while (blackKing === whiteKing) blackKing = random(64);
    squares[whiteKing] = 6;
    squares[blackKing] = -6;
    const values = [0, 0, 0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
    for (let i = 0; i < 64; i += 1) if (i !== whiteKing && i !== blackKing) squares[i] = values[random(values.length)];
    const ranks = [];
    for (let row = 0; row < 8; row += 1) {
      let text = '', empty = 0;
      for (let file = 0; file < 8; file += 1) {
        const value = squares[row * 8 + file];
        if (value === 0) { empty += 1; continue; }
        if (empty) { text += String(empty); empty = 0; }
        const piece = pieceChar[Math.abs(value)];
        text += value > 0 ? piece.toUpperCase() : piece;
      }
      if (empty) text += String(empty);
      ranks.push(text);
    }
    const turn = random(2) ? 'w' : 'b';
    const fen = ranks.join('/') + ` ${turn} - - 0 ${sample + 1}`;
    const parsed = chess.fenToBoard(fen);
    assert.deepEqual(Array.from(parsed.squares), squares, `board round-trip ${sample}`);
    assert.equal(parsed.turn, turn === 'w' ? 1 : -1, `turn round-trip ${sample}`);
    assert.equal(parsed.fullmove, sample + 1, `counter round-trip ${sample}`);
  }
});

console.log('Passed ' + passed + ' FEN parser groups.');
