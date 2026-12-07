"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCSV, inspectCSV } = require("../csvguard.js");

test("parses commas, escaped quotes, and quoted multiline fields", () => {
  assert.deepEqual(parseCSV('name,note\r\n"Ava, Lee","say ""hello""\nagain"\r\n'), [
    ["name", "note"], ["Ava, Lee", 'say "hello"\nagain']
  ]);
});

test("accepts LF, CRLF, BOM and preserves trailing empty fields", () => {
  assert.deepEqual(parseCSV('\uFEFFa,b\nx,\r\n'), [["a", "b"], ["x", "" ]]);
});

test("reports unclosed quote as malformed", () => {
  assert.throws(() => parseCSV('a,b\n"unfinished,x'), SyntaxError);
});

test("rejects quote inside unquoted field and junk after a quoted field", () => {
  assert.throws(() => parseCSV('ab"c'), /Quote inside/);
  assert.throws(() => parseCSV('"a"x'), /after closing quote/);
});

test("handles empty input and final newline without inventing a row", () => {
  assert.deepEqual(parseCSV(""), []);
  assert.deepEqual(parseCSV("a,b\n1,2\n"), [["a", "b"], ["1", "2"]]);
});

test("enforces text, row, column and field limits", () => {
  assert.throws(() => parseCSV("abcd", { maxChars: 3 }), RangeError);
  assert.throws(() => parseCSV("a\n1\n2", { maxRows: 2 }), RangeError);
  assert.throws(() => parseCSV("a,b", { maxColumns: 1 }), RangeError);
  assert.throws(() => parseCSV("abcd", { maxFieldChars: 3 }), RangeError);
});

test("flags formula-like cells after leading whitespace and reports locations", () => {
  const report = inspectCSV(parseCSV("id,value\n1,  =SUM(A1)\n2,-99\n3,normal"));
  assert.equal(report.counts.review, 2);
  assert.deepEqual(report.issues.filter((x) => x.code === "formula-prefix").map((x) => `${x.column}${x.row}`), ["B2", "B3"]);
});

test("reports duplicate/blank headers, empty rows and inconsistent column counts", () => {
  const report = inspectCSV(parseCSV("name,Name,\nAda,ada\n,,\n"));
  assert.equal(report.counts.warning, 3); // duplicate, blank header, and empty row
  assert.equal(report.counts.error, 1);
  assert.equal(report.issues.find((x) => x.code === "column-count").row, 2);
});

test("does not treat formula-looking content as executable code", () => {
  const value = '=HYPERLINK("https://invalid.test","click")';
  const parsed = parseCSV(`note\n"${value.replaceAll('"', '""')}"`);
  assert.equal(parsed[1][0], value);
  assert.equal(inspectCSV(parsed).counts.review, 1);
});

test("flags unexpected control characters", () => {
  const report = inspectCSV([["name"], ["A\u0001B"]]);
  assert.equal(report.counts.warning, 1);
  assert.equal(report.issues[0].code, "control-character");
});


test("limits fail closed for invalid or excessive maxChars", () => {
 for (const maxChars of [NaN, Infinity, 0, -1, 1048577, 1.5]) assert.throws(() => parseCSV("a", {maxChars}), RangeError);
});
test("formula review flags Unicode whitespace before operators", () => {
 const report = inspectCSV(parseCSV("h\n\u00a0=1\n\u2003+2"));
 assert.equal(report.counts.review, 2);
});

test("flags C1 controls before formula-like characters", () => {
  const report = inspectCSV(parseCSV("h\n\u0085=1"));
  assert.equal(report.counts.review, 1);
  assert.equal(report.counts.warning, 1);
  assert.equal(report.issues.find((issue) => issue.code === "formula-prefix").row, 2);
});

test("round-trips deterministic adversarial quoted cells", () => {
  const values = ["", "plain", "a,b", 'say "hi"', "line one\nline two", "line one\rline two", "CRLF\r\nrow", "é🙂", "\uFEFFinside"];
  const rows = [["id", "payload", "extra"]];
  for (let i = 0; i < 96; i += 1) {
    rows.push([`row-${i}`, values[i % values.length], `${values[(i * 7 + 3) % values.length]}|${i}`]);
  }
  const encoded = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  assert.deepEqual(parseCSV(encoded), rows);
});

test("round-trips seeded mixed UTF-16 stress corpus", () => {
  let seed = 0x4f4d4547;
  const pick = (length) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % length;
  };
  const units = [0, 1, 9, 10, 13, 31, 34, 44, 61, 64, 95, 127, 128, 133, 159, 160, 0x1680, 0x2003, 0x2028, 0x2029, 0xfeff, 0xd800, 0xdc00, 0x00e9];
  const atoms = ["🙂", "a", "Z", "\u0000", "\u0085", "\u2028", "\uFEFF", '"', ",", "\r", "\n"];
  const rows = [["id", "a", "b", "c", "d", "e"]];
  for (let row = 0; row < 1200; row += 1) {
    const cells = [];
    for (let column = 0; column < 5; column += 1) {
      let cell = "";
      const length = pick(25);
      for (let i = 0; i < length; i += 1) {
        cell += pick(2) ? atoms[pick(atoms.length)] : String.fromCharCode(units[pick(units.length)]);
      }
      cells.push(cell);
    }
    rows.push([`r${row}`, ...cells]);
  }
  const encoded = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\r\n");
  assert.deepEqual(parseCSV(encoded), rows);
});
