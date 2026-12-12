const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const htmlPath = path.resolve(__dirname, '../EduForge.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const helperMatch = html.match(/\/\* CSV EXPORT HELPERS BEGIN \*\/[\s\S]*?\/\* CSV EXPORT HELPERS END \*\//);
assert.ok(helperMatch, 'shared CSV helper markers must exist in EduForge.html');

function loadHelpers(extra = {}) {
  const context = { ...extra };
  vm.runInNewContext(helperMatch[0], context, { filename: 'EduForge.html:csv-helpers' });
  return context;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  assert.equal(quoted, false, 'CSV must not end inside a quoted field');
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const { csvCell, rowsToCSV } = loadHelpers();

test('quotes a cell and doubles embedded quotes', () => {
  assert.equal(csvCell('Ada, "A"'), '"Ada, ""A"""');
});

test('serializes rows with quoted fields and LF record separators', () => {
  assert.equal(
    rowsToCSV([['Student ID', 'Name'], ['7', 'Ada, "A"']]),
    '"Student ID","Name"\n"7","Ada, ""A"""'
  );
});

test('neutralizes common and full-width spreadsheet formula prefixes in strings', () => {
  for (const value of ['=1+1', '+SUM(A1:A2)', '-1+2', '@SUM(1,1)', '\uFF1D1+1', '\uFF0BSUM(1,1)', '\uFF0D1+2', '\uFF20SUM(1,1)']) {
    assert.equal(csvCell(value), '"\'' + value + '"', value);
  }
});

test('neutralizes formula prefixes after whitespace and leading control characters', () => {
  for (const value of [' =1+1', '\t=1+1', '\r\n@SUM(1,1)', '\u0000+1', '\u00a0=1', '\ufeff@x', '\u3000\uFF1D1+1', '\ttext', ' \ttext', '\rtext', '\ntext']) {
    assert.equal(csvCell(value), '"\'' + value + '"', JSON.stringify(value));
  }
});

test('leaves ordinary text and leading whitespace alone', () => {
  for (const value of ['Alice Example', ' alice@example.com', 'Grade 10', '0.0']) {
    assert.equal(csvCell(value), '"' + value + '"');
  }
});

test('does not rewrite numeric values, including negative numbers', () => {
  assert.equal(csvCell(-1), '"-1"');
  assert.equal(csvCell(0), '"0"');
  assert.equal(csvCell(12.5), '"12.5"');
});

test('serializes nullish cells as empty fields', () => {
  assert.equal(csvCell(null), '""');
  assert.equal(csvCell(undefined), '""');
});

test('keeps commas, quotes, CRLF, and embedded newlines inside quoted cells', () => {
  const value = 'line 1, "quoted"\r\nline 2';
  assert.equal(csvCell(value), '"line 1, ""quoted""\r\nline 2"');
  assert.equal(rowsToCSV([[value, 'next']]), '"line 1, ""quoted""\r\nline 2","next"');
});

test('embedded quote and delimiter payload stays in one CSV cell', () => {
  const payload = '",=HYPERLINK("target","label")';
  const output = rowsToCSV([[payload, 'safe-next-cell']]);
  assert.deepEqual(parseCsv(output), [[payload, 'safe-next-cell']]);
});

test('round-trips mixed Unicode and structural characters without shifting cells', () => {
  const input = [
    ['Name', 'Student ID', 'Note'],
    ['Zoë, 李', 'safe', 'line 1\r\nline 2'],
    ['"Quoted"', '=SUM(1,1)', 'comma, inside'],
    ['Tab', '\t@macro', -1]
  ];
  const expected = [
    ['Name', 'Student ID', 'Note'],
    ['Zoë, 李', 'safe', 'line 1\r\nline 2'],
    ['"Quoted"', "'=SUM(1,1)", 'comma, inside'],
    ['Tab', "'\t@macro", '-1']
  ];
  assert.deepEqual(parseCsv(rowsToCSV(input)), expected);
});

test('applies the same policy to header and data values', () => {
  assert.equal(rowsToCSV([['=header'], ['@data']]), '"\'=header"\n"\'@data"');
});

test('deterministic adversarial corpus preserves CSV quoting and neutralizes formula starts', () => {
  const prefixes = ['=', '+', '-', '@', '\uFF1D', '\uFF0B', '\uFF0D', '\uFF20', '\t', '\r', '\n', ' \t=', '\r\n@', '\u0000+', '\u00a0=', '\ufeff-'];
  const tails = ['1+1', 'SUM(A1:A2)', 'SUM("a,b")', 'first\nsecond,"quoted"'];
  for (let i = 0; i < 10000; i += 1) {
    const value = prefixes[i % prefixes.length] + tails[(i * 7) % tails.length] + String(i);
    const expected = '"\'' + value.replace(/"/g, '""') + '"';
    assert.equal(csvCell(value), expected, 'case ' + i);
  }
});

test('download helper preserves filename, MIME type, content, and click behavior', () => {
  const captured = {};
  const anchor = { click() { captured.clicked = true; } };
  class FakeBlob {
    constructor(parts, options) {
      captured.blobText = parts.join('');
      captured.blobType = options.type;
    }
  }
  const context = loadHelpers({
    Blob: FakeBlob,
    document: { createElement(tag) { captured.tag = tag; return anchor; } },
    URL: { createObjectURL(blob) { captured.object = blob; return 'blob:test'; } }
  });
  context.downloadCSV([['=1+1']], 'grades-test.csv');
  assert.equal(captured.blobText, '"\'=1+1"');
  assert.equal(captured.blobType, 'text/csv');
  assert.equal(captured.tag, 'a');
  assert.equal(anchor.href, 'blob:test');
  assert.equal(anchor.download, 'grades-test.csv');
  assert.equal(captured.clicked, true);
});

test('both grade and attendance exporters use the shared download helper', () => {
  const grades = html.match(/function exportGradesCSV\(\)\{([\s\S]*?)\n\}/);
  const attendance = html.match(/function exportAttendanceCSV\(\)\{([\s\S]*?)\n\}/);
  assert.ok(grades, 'grade export function must exist');
  assert.ok(attendance, 'attendance export function must exist');
  assert.match(grades[1], /downloadCSV\(rows,'grades-/);
  assert.match(attendance[1], /downloadCSV\(rows,'attendance-/);
  assert.doesNotMatch(grades[1], /rows\.map\(/);
  assert.doesNotMatch(attendance[1], /rows\.map\(/);
});

test('actual grade and attendance exporters neutralize data before download', () => {
  const captures = [];
  let current;
  const anchor = {
    click() {
      captures.push({ ...current, href: anchor.href, filename: anchor.download });
    }
  };
  class FakeBlob {
    constructor(parts, options) {
      this.text = parts.join('');
      this.type = options.type;
    }
  }
  const context = loadHelpers({
    Blob: FakeBlob,
    document: { createElement(tag) { current = { tag }; return anchor; } },
    URL: { createObjectURL(blob) { current.blobText = blob.text; current.blobType = blob.type; return 'blob:edu-test'; } },
    State: { grades: [], attendance: [] },
    GradebookFilter: { course: 'c1' },
    AttendanceFilter: { course: 'c1' },
    findCourse: () => ({ id: 'c1', code: 'CS1' }),
    studentsInCourse: () => [{ id: 's1', studentId: '=2+2', name: 'Ada, "A"' }],
    studentAverage: () => 95,
    grade: () => 'A',
    attendanceRate: () => 100,
    today: () => '2026-12-12',
    toast() {}
  });
  const grades = html.match(/function exportGradesCSV\(\)\{[\s\S]*?\n\}/);
  const attendance = html.match(/function exportAttendanceCSV\(\)\{[\s\S]*?\n\}/);
  assert.ok(grades, 'grade exporter source must exist');
  assert.ok(attendance, 'attendance exporter source must exist');
  vm.runInNewContext(grades[0] + '\n' + attendance[0], context, { filename: 'EduForge.html:exporters' });
  context.exportGradesCSV();
  context.exportAttendanceCSV();
  assert.equal(captures.length, 2);
  assert.equal(captures[0].filename, 'grades-CS1-2026-12-12.csv');
  assert.equal(captures[1].filename, 'attendance-CS1-2026-12-12.csv');
  assert.deepEqual(parseCsv(captures[0].blobText)[1].slice(0, 2), ["'=2+2", 'Ada, "A"']);
  assert.deepEqual(parseCsv(captures[1].blobText)[1].slice(0, 2), ["'=2+2", 'Ada, "A"']);
  assert.equal(captures[0].blobType, 'text/csv');
  assert.equal(captures[1].blobType, 'text/csv');
});
