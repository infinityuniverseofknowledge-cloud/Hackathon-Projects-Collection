const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.resolve(__dirname, '../../Helix-PRO.html'), 'utf8');
const embeddedStart = 'function parseFASTQ(text){';
const embeddedEnd = '\nfunction parseGenBank(text){';
const embeddedAt = html.indexOf(embeddedStart);
const embeddedEndAt = embeddedAt < 0 ? -1 : html.indexOf(embeddedEnd, embeddedAt);
assert.notEqual(embeddedAt, -1, 'embedded parseFASTQ function must exist');
assert.notEqual(embeddedEndAt, -1, 'embedded parser end marker must exist');
const embeddedBox = { module: { exports: null } };
vm.runInNewContext(`${html.slice(embeddedAt, embeddedEndAt)}\nmodule.exports = parseFASTQ;`, embeddedBox, {
  filename: 'Helix-PRO.html#parseFASTQ',
});
const embeddedParser = (text) => JSON.parse(JSON.stringify(embeddedBox.module.exports(text)));

function loadModularParser() {
  const sourcePath = path.resolve(__dirname, '../lib/bio/parse/fastq.ts');
  const source = fs.readFileSync(sourcePath, 'utf8');
  const interfacePattern = /^export interface FastqRecord\s*\{[\s\S]*?^\}\s*/m;
  assert.match(source, interfacePattern, 'expected the reviewed FastqRecord interface');
  let runtime = source.replace(interfacePattern, '');
  const signature = 'export function parseFASTQ(text: string): FastqRecord[] {';
  assert.ok(runtime.includes(signature), 'expected the reviewed parseFASTQ signature');
  runtime = runtime.replace(signature, 'function parseFASTQ(text) {');
  runtime = runtime
    .replace(/: FastqRecord\[\]/g, '')
    .replace(/: string\[\]/g, '')
    .replace(/: number\[\]/g, '')
    .replace(/: string\b/g, '')
    .replace(/: number\b/g, '')
    .replace(/: never\b/g, '');
  assert.doesNotMatch(runtime, /\b(?:export|interface)\b|:\s*(?:FastqRecord|string|number|never)\b/,
    'type-only stripping did not cover the current source; use tsc/Vitest instead');
  const box = { module: { exports: null } };
  new vm.Script(`${runtime}\nmodule.exports = parseFASTQ;`, {
    filename: 'fastq.ts#type-stripped-smoke-only',
  }).runInNewContext(box);
  return (text) => JSON.parse(JSON.stringify(box.module.exports(text)));
}

const modularParser = loadModularParser();

function makeValidCorpus() {
  let state = 0x17dec202;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
  const alphabet = 'ACGTURYSWKMBDHVN';
  const wrap = (value, width) => {
    const result = [];
    for (let offset = 0; offset < value.length; offset += width) {
      result.push(value.slice(offset, offset + width));
    }
    return result;
  };
  const corpus = [];
  for (let sample = 0; sample < 500; sample += 1) {
    const eol = next() % 2 === 0 ? '\n' : '\r\n';
    const lines = [];
    const expected = [];
    const recordCount = 1 + (next() % 4);
    for (let record = 0; record < recordCount; record += 1) {
      const length = 1 + (next() % 128);
      let sequence = '';
      let qualities = '';
      for (let index = 0; index < length; index += 1) {
        const base = alphabet[next() % alphabet.length];
        sequence += next() % 2 === 0 ? base : base.toLowerCase();
        qualities += String.fromCharCode(33 + (next() % 94));
      }
      const title = `parity${sample}_${record} note${next() % 100000}`;
      lines.push(`@${title}`);
      lines.push(...wrap(sequence, 1 + (next() % 31)));
      lines.push(next() % 2 === 0 ? `+${title}` : '+');
      lines.push(...wrap(qualities, 1 + (next() % 37)));
      expected.push({
        id: title.split(/\s+/)[0],
        sequence: sequence.toUpperCase(),
        qualities,
        qscores: Array.from(qualities, (character) => character.charCodeAt(0) - 33),
      });
    }
    corpus.push({
      text: lines.join(eol) + (next() % 2 === 0 ? eol : ''),
      expected,
    });
  }
  return corpus;
}

test('modular and embedded parsers match generated FASTQ records', () => {
  for (const [index, sample] of makeValidCorpus().entries()) {
    assert.deepEqual(embeddedParser(sample.text), sample.expected, `embedded sample ${index}`);
    assert.deepEqual(modularParser(sample.text), sample.expected, `modular sample ${index}`);
  }
});

test('both parsers accept a repeated identifier with or without the optional description', () => {
  const fixtures = [
    '@read-17 description metadata\nAC\n+read-17\n!I\n',
    '@read-17 description metadata\nAC\n+read-17 description metadata\n!I\n',
  ];
  const expected = [{
    id: 'read-17',
    sequence: 'AC',
    qualities: '!I',
    qscores: [0, 40],
  }];
  for (const [index, text] of fixtures.entries()) {
    assert.deepEqual(embeddedParser(text), expected, `embedded fixture ${index}`);
    assert.deepEqual(modularParser(text), expected, `modular fixture ${index}`);
  }
});

test('both parsers reject malformed FASTQ fixtures', () => {
  const malformed = [
    'not-fastq\n',
    '@\nA\n+\n!\n',
    '@r\n+\n\n',
    '@r\nA*\n+\n!\n',
    '@r\nA\n!\n',
    '@r\nAA\n+\n!\n',
    '@r\nA\n+\n!!\n',
    '@r\nA\n+\n \n',
    '@r\nA\n+\né\n',
    '@r desc\nA\n+r other\n!\n',
    '@r\nA\n+\n',
    '@r\nA\n+\n!\n\n',
  ];
  for (const [index, text] of malformed.entries()) {
    assert.throws(() => embeddedParser(text), undefined, `embedded malformed fixture ${index}`);
    assert.throws(() => modularParser(text), undefined, `modular malformed fixture ${index}`);
  }
});
