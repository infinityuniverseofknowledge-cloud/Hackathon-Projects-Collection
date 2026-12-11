const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const htmlPath = path.resolve(__dirname, '../../Helix-PRO.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const startMarker = 'function parseFASTQ(text){';
const endMarker = '\nfunction parseGenBank(text){';
const start = html.indexOf(startMarker);
const end = start < 0 ? -1 : html.indexOf(endMarker, start);

assert.notEqual(start, -1, 'embedded parseFASTQ function must exist');
assert.notEqual(end, -1, 'embedded parser end marker must exist');

const parserSource = html.slice(start, end);
const sandbox = { module: { exports: null } };
vm.runInNewContext(`${parserSource}\nmodule.exports = parseFASTQ;`, sandbox, {
  filename: 'Helix-PRO.html#parseFASTQ',
});
const parseInVm = sandbox.module.exports;
function parseFASTQ(text) {
  return JSON.parse(JSON.stringify(parseInVm(text)));
}

test('returns no records for empty input', () => {
  assert.deepEqual(parseFASTQ(''), []);
});

test('parses Phred+33 scores, including the printable range boundaries', () => {
  const records = parseFASTQ('@read1 description\nacgt\n+\n!~!~\n');
  assert.equal(records.length, 1);
  assert.equal(records[0].id, 'read1');
  assert.equal(records[0].sequence, 'ACGT');
  assert.equal(records[0].qualities, '!~!~');
  assert.deepEqual(records[0].qscores, [0, 93, 0, 93]);
});

test('maps every printable Sanger quality character to its Phred+33 score', () => {
  const qualities = Array.from({ length: 94 }, (_, index) => String.fromCharCode(33 + index)).join('');
  const records = parseFASTQ(`@all-scores\n${'A'.repeat(qualities.length)}\n+\n${qualities}`);
  assert.deepEqual(records[0].qscores, Array.from({ length: 94 }, (_, index) => index));
});

test('parses wrapped sequence and quality lines with a matching repeated title', () => {
  const records = parseFASTQ('@read 1 details\nACG\nTN\n+read 1 details\n!!\n###\n');
  assert.equal(records[0].id, 'read');
  assert.equal(records[0].sequence, 'ACGTN');
  assert.equal(records[0].qualities, '!!###');
  assert.deepEqual(records[0].qscores, [0, 0, 2, 2, 2]);
});

test('accepts IUPAC DNA/RNA symbols and normalizes sequence case', () => {
  const records = parseFASTQ('@iupac\nacgturyswkmbdhvn\n+\n!!!!!!!!!!!!!!!!\n');
  assert.equal(records[0].sequence, 'ACGTURYSWKMBDHVN');
});

test('parses multiple records and does not treat @ or + in quality as delimiters', () => {
  const records = parseFASTQ('@one\nACG\n+\n@+!\n@two\nTN\n+\nII\n');
  assert.equal(records.length, 2);
  assert.equal(records[0].qualities, '@+!');
  assert.deepEqual(records[0].qscores, [31, 10, 0]);
  assert.equal(records[1].sequence, 'TN');
});

test('accepts CRLF input and one terminal newline', () => {
  const records = parseFASTQ('@r\r\nAC\r\n+\r\nII\r\n');
  assert.equal(records.length, 1);
  assert.equal(records[0].sequence, 'AC');
  assert.deepEqual(records[0].qscores, [40, 40]);
});

test('rejects text outside a FASTQ record with record and line context', () => {
  assert.throws(() => parseFASTQ('@r\nA\n+\n!\ntrailing'), /FASTQ record 2, line 5/);
});

test('rejects missing or empty identifiers', () => {
  assert.throws(() => parseFASTQ('read\nA\n+\n!\n'), /expected an "@" title line/);
  assert.throws(() => parseFASTQ('@   \nA\n+\n!\n'), /non-empty read identifier/);
});

test('rejects empty sequence, missing separator, and mismatched repeated title', () => {
  assert.throws(() => parseFASTQ('@r\n+\n'), /sequence must not be empty/);
  assert.throws(() => parseFASTQ('@r\nACGT\n'), /missing "\+" separator/);
  assert.throws(() => parseFASTQ('@r description\nACGT\n+other\nIIII\n'), /does not match the header/);
});

test('rejects unsupported symbols and whitespace in sequence lines', () => {
  assert.throws(() => parseFASTQ('@r\nACXT\n+\nIIII\n'), /outside the supported IUPAC/);
  assert.throws(() => parseFASTQ('@r\nAC GT\n+\nIIIII\n'), /outside the supported IUPAC/);
});

test('rejects empty, short, and overlong quality strings', () => {
  assert.throws(() => parseFASTQ('@r\nAC\n+\n\nII'), /quality lines must not be empty/);
  assert.throws(() => parseFASTQ('@r\nACGT\n+\nIII\n'), /quality string is shorter/);
  assert.throws(() => parseFASTQ('@r\nACGT\n+\nIIIII\n'), /quality string is longer/);
});

test('rejects non-printable and non-ASCII quality characters', () => {
  assert.throws(() => parseFASTQ('@r\nA\n+\n \n'), /printable ASCII 33-126/);
  assert.throws(() => parseFASTQ('@r\nA\n+\n\u007f\n'), /printable ASCII 33-126/);
  assert.throws(() => parseFASTQ('@r\nA\n+\né\n'), /printable ASCII 33-126/);
});
