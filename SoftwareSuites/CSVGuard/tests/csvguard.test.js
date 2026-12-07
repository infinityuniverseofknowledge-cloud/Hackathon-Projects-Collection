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
