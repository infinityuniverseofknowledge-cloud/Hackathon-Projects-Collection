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

test('every inline Helix script parses as JavaScript', () => {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim());
  assert.ok(scripts.length > 0, 'the page must contain inline scripts');
  for (const [index, source] of scripts.entries()) {
    assert.doesNotThrow(() => new vm.Script(source, { filename: `Helix-PRO.html#script-${index}` }));
  }
});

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
  assert.equal(records[0].title, 'read1 description');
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

test('accepts the identifier alone when the optional description is omitted on the plus line', () => {
  const records = parseFASTQ('@read-17 description metadata\nAC\n+read-17\n!I\n');
  assert.equal(records[0].id, 'read-17');
  assert.equal(records[0].title, 'read-17 description metadata');
  assert.equal(records[0].sequence, 'AC');
  assert.equal(records[0].qualities, '!I');
  assert.deepEqual(records[0].qscores, [0, 40]);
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

test('preserves Illumina mate metadata in the full title without changing the read id', () => {
  const title = 'INST:1:FC:1:1101:12:13 2:Y:18:ATCACG';
  const records = parseFASTQ(`@${title}\nAC\n+${title}\n!!\n`);
  assert.equal(records[0].id, 'INST:1:FC:1:1101:12:13');
  assert.equal(records[0].title, title);
  assert.equal(records[0].sequence, 'AC');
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

test('preserves sequence and quality alignment across a fixed-seed wrapped corpus', () => {
  let state = 0x17dec202;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
  const pick = (limit) => Math.floor((next() / 0x100000000) * limit);
  const observedRecordCounts = new Set();
  const observedEols = new Set();
  const bases = 'ACGTURYSWKMBDHVN';
  const wrap = (value, width) => {
    const parts = [];
    for (let offset = 0; offset < value.length; offset += width) {
      parts.push(value.slice(offset, offset + width));
    }
    return parts;
  };

  for (let sample = 0; sample < 200; sample += 1) {
    const eol = pick(2) === 0 ? '\n' : '\r\n';
    observedEols.add(eol);
    const lines = [];
    const expected = [];
    const recordCount = 1 + pick(4);
    observedRecordCounts.add(recordCount);

    for (let record = 0; record < recordCount; record += 1) {
      const length = 1 + (pick(128));
      let sequence = '';
      let qualities = '';
      for (let index = 0; index < length; index += 1) {
        const base = bases[pick(bases.length)];
        sequence += pick(2) === 0 ? base : base.toLowerCase();
        qualities += String.fromCharCode(33 + (pick(94)));
      }
      const title = `sample${sample}_${record} note${pick(100000)}`;
      lines.push(`@${title}`);
      lines.push(...wrap(sequence, 1 + (pick(31))));
      lines.push(pick(2) === 0 ? `+${title}` : '+');
      lines.push(...wrap(qualities, 1 + (pick(37))));
      expected.push({
        id: title.split(/\s+/)[0],
        title,
        sequence: sequence.toUpperCase(),
        qualities,
        qscores: Array.from(qualities, (character) => character.charCodeAt(0) - 33),
      });
    }

    const text = lines.join(eol) + (pick(2) === 0 ? eol : '');
    assert.deepEqual(parseFASTQ(text), expected, `fixed-seed sample ${sample}`);
  }
  assert.deepEqual([...observedRecordCounts].sort((a, b) => a - b), [1, 2, 3, 4]);
  assert.equal(observedEols.size, 2);
});


test('keeps the visible Phred+33 assumption for an encoding-ambiguous quality byte', () => {
  const records = parseFASTQ('@offset-ambiguous\nA\n+\nh\n');
  // ASCII 104 is Q71 under Sanger/Phred+33 and Q40 under an offset-64 variant.
  assert.equal('h'.charCodeAt(0), 104);
  assert.equal(104 - 33, 71);
  assert.equal(104 - 64, 40);
  assert.deepEqual(records[0].qscores, [71]);
  assert.match(html, /Phred\+33 assumido/);
});
