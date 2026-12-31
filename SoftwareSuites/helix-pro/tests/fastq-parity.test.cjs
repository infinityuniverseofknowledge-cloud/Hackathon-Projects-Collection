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
  const pick = (limit) => Math.floor((next() / 0x100000000) * limit);
  const alphabet = 'ACGTURYSWKMBDHVN';
  const wrap = (value, width) => {
    const result = [];
    for (let offset = 0; offset < value.length; offset += width) {
      result.push(value.slice(offset, offset + width));
    }
    return result;
  };
  const corpus = [];
  for (let sample = 0; sample < 5000; sample += 1) {
    const eol = pick(2) === 0 ? '\n' : '\r\n';
    const lines = [];
    const expected = [];
    const recordCount = 1 + (pick(4));
    for (let record = 0; record < recordCount; record += 1) {
      const length = 1 + (pick(128));
      let sequence = '';
      let qualities = '';
      for (let index = 0; index < length; index += 1) {
        const base = alphabet[pick(alphabet.length)];
        sequence += pick(2) === 0 ? base : base.toLowerCase();
        qualities += String.fromCharCode(33 + (pick(94)));
      }
      const title = `parity${sample}_${record} note${pick(100000)}`;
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
    corpus.push({
      text: lines.join(eol) + (pick(2) === 0 ? eol : ''),
      expected,
    });
  }
  return corpus;
}

test('modular and embedded parsers match generated FASTQ records', () => {
  const corpus = makeValidCorpus();
  assert.deepEqual([...new Set(corpus.map((sample) => sample.expected.length))].sort((a, b) => a - b), [1, 2, 3, 4]);
  for (const [index, sample] of corpus.entries()) {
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
    title: 'read-17 description metadata',
    sequence: 'AC',
    qualities: '!I',
    qscores: [0, 40],
  }];
  for (const [index, text] of fixtures.entries()) {
    assert.deepEqual(embeddedParser(text), expected, `embedded fixture ${index}`);
    assert.deepEqual(modularParser(text), expected, `modular fixture ${index}`);
  }
});

test('both parsers preserve Illumina mate text in the full title, not in the read id', () => {
  const title = 'INST:1:FC:1:1101:12:13 2:Y:18:ATCACG';
  const text = `@${title}\nAC\n+${title}\n!!\n`;
  const expected = [{ id: 'INST:1:FC:1:1101:12:13', title, sequence: 'AC', qualities: '!!', qscores: [0, 0] }];
  assert.deepEqual(embeddedParser(text), expected);
  assert.deepEqual(modularParser(text), expected);
});

test('FASTQ import handoff keeps the title and canvas labels prefer it within bounded widths', () => {
  const handoffStart = html.indexOf('PRO.fastaRecords = recs.map(');
  const callbackStart = html.indexOf('function(r)', handoffStart);
  const callbackEnd = html.indexOf('});', callbackStart);
  assert.ok(handoffStart >= 0 && callbackStart > handoffStart && callbackEnd > callbackStart,
    'expected the reviewed FASTQ import handoff');
  const callbackSource = html.slice(callbackStart, callbackEnd + 1);
  const mapRecord = new vm.Script(`(${callbackSource})`, { filename: 'Helix-PRO.html#fastq-import-handoff' }).runInNewContext();
  const title = 'INST:1:FC:1:1101:12:13 2:Y:18:ATCACG';
  const handedOff = JSON.parse(JSON.stringify(mapRecord({ id: 'INST:1:FC:1:1101:12:13', title, sequence: 'AC', qualities: '!!' })));
  assert.deepEqual(handedOff, { id: 'INST:1:FC:1:1101:12:13', title, sequence: 'AC', qualities: '!!' });
  assert.ok(html.includes("ctx.fillText(r.title || r.id || '(no id)', 80, y, 250);"));
  assert.ok(html.includes('ctx.fillText(r.title || r.id, 60, y, 840);'));
});

test('both parsers keep the declared Phred+33 mapping for an ambiguous quality byte', () => {
  const text = '@offset-ambiguous\nA\n+\nh\n';
  const expected = [{ id: 'offset-ambiguous', title: 'offset-ambiguous', sequence: 'A', qualities: 'h', qscores: [71] }];
  assert.equal('h'.charCodeAt(0), 104);
  assert.equal(104 - 33, 71);
  assert.equal(104 - 64, 40);
  assert.deepEqual(embeddedParser(text), expected);
  assert.deepEqual(modularParser(text), expected);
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


test('bounded generated text preserves parser parity (not a format oracle)', (t) => {
  let state = 0x29a4c6e1;
  const next = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state; };
  const pick = (n) => Math.floor((next() / 0x100000000) * n);
  const alphabet = ['@', '+', 'A', 'C', 'T', 'N', '!', '~', ' ', '\t', '\r', '\u0085', 'é', '\u0000', '\uD800'];
  const endings = ['\n', '\r\n', '\r'];
  const outcome = (parser, text) => { try { return { ok: true, records: parser(text) }; } catch { return { ok: false }; } };
  let parsedByBoth = 0;
  for (let i = 0; i < 5000; i += 1) {
    const lineCount = pick(10);
    const lines = [];
    for (let line = 0; line < lineCount; line += 1) {
      let value = '';
      for (let char = 0, size = pick(10); char < size; char += 1) value += alphabet[pick(alphabet.length)];
      lines.push(value);
    }
    const eol = endings[pick(endings.length)];
    const text = lines.join(eol) + (pick(2) ? eol : '');
    const embedded = outcome(embeddedParser, text);
    const modular = outcome(modularParser, text);
    assert.equal(embedded.ok, modular.ok, `acceptance mismatch at generated input ${i}`);
    if (embedded.ok) {
      parsedByBoth += 1;
      assert.deepEqual(embedded.records, modular.records, `record mismatch at generated input ${i}`);
    }
  }
  t.diagnostic(`5,000 bounded generated text inputs; ${parsedByBoth} parsed by both implementations.`);
});


test('both parsers reject non-IUPAC punctuation and control bytes in sequence data', () => {
  const malformed = '@bad\n~@C\t@~@\n+\n!!!!!!!\n';
  assert.throws(() => embeddedParser(malformed));
  assert.throws(() => modularParser(malformed));
});
test('both parsers map all printable Sanger quality bytes and reject adjacent boundaries', () => {
  const qualities = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).join('');
  const sequence = 'A'.repeat(qualities.length);
  const text = `@all-94\n${sequence}\n+\n${qualities}\n`;
  const expected = [{
    id: 'all-94',
    title: 'all-94',
    sequence,
    qualities,
    qscores: Array.from({ length: 94 }, (_, i) => i)
  }];
  assert.deepEqual(embeddedParser(text), expected);
  assert.deepEqual(modularParser(text), expected);
  for (const code of [32, 127]) {
    const invalid = `@boundary-${code}\nA\n+\n${String.fromCharCode(code)}\n`;
    assert.throws(() => embeddedParser(invalid));
    assert.throws(() => modularParser(invalid));
  }
});


test('exhaustively checks the declared ASCII IUPAC and Phred+33 boundaries', () => {
  const allowed = 'ACGTURYSWKMBDHVNacgturyswkmbdhvn';
  for (let code = 0; code <= 127; code += 1) {
    const symbol = String.fromCharCode(code);
    const input = `@r\n${symbol}\n+\n!`;
    if (allowed.includes(symbol)) {
      const expected = [{ id: 'r', title: 'r', sequence: symbol.toUpperCase(), qualities: '!', qscores: [0] }];
      assert.deepEqual(embeddedParser(input), expected, `embedded IUPAC ASCII ${code}`);
      assert.deepEqual(modularParser(input), expected, `modular IUPAC ASCII ${code}`);
    } else {
      assert.throws(() => embeddedParser(input), undefined, `embedded rejects sequence ASCII ${code}`);
      assert.throws(() => modularParser(input), undefined, `modular rejects sequence ASCII ${code}`);
    }
  }
  for (const symbol of allowed) {
    for (let code = 0; code <= 127; code += 1) {
      const quality = String.fromCharCode(code);
      const input = `@r\n${symbol}\n+\n${quality}`;
      if (code >= 33 && code <= 126) {
        const expected = [{ id: 'r', title: 'r', sequence: symbol.toUpperCase(), qualities: quality, qscores: [code - 33] }];
        assert.deepEqual(embeddedParser(input), expected, `embedded quality ASCII ${code} for ${symbol}`);
        assert.deepEqual(modularParser(input), expected, `modular quality ASCII ${code} for ${symbol}`);
      } else {
        assert.throws(() => embeddedParser(input), undefined, `embedded rejects quality ASCII ${code} for ${symbol}`);
        assert.throws(() => modularParser(input), undefined, `modular rejects quality ASCII ${code} for ${symbol}`);
      }
    }
  }
  for (const symbol of ['K', 'ſ', 'ı', 'İ', 'µ', 'Ω']) {
    const input = `@r\n${symbol}\n+\n!`;
    assert.throws(() => embeddedParser(input), undefined, `embedded rejects Unicode lookalike ${symbol}`);
    assert.throws(() => modularParser(input), undefined, `modular rejects Unicode lookalike ${symbol}`);
  }
});
