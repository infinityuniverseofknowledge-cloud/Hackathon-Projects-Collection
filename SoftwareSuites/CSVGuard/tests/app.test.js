"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const CSVGuard = require("../csvguard.js");

class MockElement {
  constructor() {
    this.value = "";
    this.files = [];
    this.hidden = false;
    this.textContent = "";
    this.children = [];
    this.listeners = new Map();
  }
  addEventListener(type, callback) { this.listeners.set(type, callback); }
  emit(type) { this.listeners.get(type)?.({ target: this }); }
  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
  focus() {}
}

class MockFileInput extends MockElement {
  constructor() { super(); this._value = ""; }
  get value() { return this._value; }
  set value(value) {
    this._value = value;
    if (value === "") this.files = [];
  }
  select(file) { this.files = [file]; this._value = file.name; }
}

function createHarness() {
  const ids = ["csv", "file", "status", "results", "issues", "summary", "overview", "issue-count", "clean", "analyze", "sample", "clear"];
  const elements = Object.fromEntries(ids.map((id) => [id, id === "file" ? new MockFileInput() : new MockElement()]));
  elements.results.hidden = true;
  elements.clean.hidden = true;
  const readers = [];
  class MockFileReader {
    constructor() { this.result = null; readers.push(this); }
    readAsText(file) { if (file.syncThrow) throw new Error("read failed"); }
    finish(text) { this.result = text; this.onload(); }
    fail() { this.onerror(); }
  }
  const document = {
    getElementById(id) {
      assert.ok(elements[id], `Unexpected element id: ${id}`);
      return elements[id];
    },
    createElement() { return new MockElement(); }
  };
  const source = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  vm.runInNewContext(source, { document, CSVGuard, FileReader: MockFileReader }, { filename: "app.js" });
  return { elements, readers };
}

test("editing analyzed text clears stale results and announces recheck", () => {
  const { elements } = createHarness();
  elements.csv.value = "h\n=1";
  elements.analyze.emit("click");
  assert.equal(elements.results.hidden, false);
  assert.equal(elements.issues.children.length, 1);

  elements.csv.value = "h\nsafe";
  elements.csv.emit("input");
  assert.equal(elements.results.hidden, true);
  assert.equal(elements.issues.children.length, 0);
  assert.equal(elements.summary.children.length, 0);
  assert.equal(elements["issue-count"].textContent, "");
  assert.match(elements.status.textContent, /verifique novamente/);
});

test("oversized file selection clears prior content and results", () => {
  const { elements } = createHarness();
  elements.csv.value = "h\n=1";
  elements.analyze.emit("click");
  elements.file.select({ name: "large.csv", size: 1_048_577 });
  elements.file.emit("change");

  assert.equal(elements.csv.value, "");
  assert.equal(elements.results.hidden, true);
  assert.equal(elements.issues.children.length, 0);
  assert.equal(elements.file.files.length, 0);
  assert.match(elements.status.textContent, /maior que 1 MiB/);
});

test("only the latest file selection may populate the text area", () => {
  const { elements, readers } = createHarness();
  const oldFile = { name: "old.csv", size: 20 };
  const newFile = { name: "new.csv", size: 20 };
  elements.file.select(oldFile);
  elements.file.emit("change");
  elements.file.select(newFile);
  elements.file.emit("change");

  readers[0].finish("old content");
  assert.equal(elements.csv.value, "");
  readers[1].finish("new content");
  assert.equal(elements.csv.value, "new content");
  assert.match(elements.status.textContent, /new\.csv/);
  assert.equal(elements.results.hidden, true);
});

test("manual edits cancel a pending file read", () => {
  const { elements, readers } = createHarness();
  elements.file.select({ name: "pending.csv", size: 20 });
  elements.file.emit("change");
  elements.csv.value = "manual text";
  elements.csv.emit("input");
  readers[0].finish("stale file content");

  assert.equal(elements.csv.value, "manual text");
  assert.equal(elements.file.files.length, 0);
  assert.equal(elements.results.hidden, true);
});

test("read errors discard the selected input and leave results hidden", () => {
  const { elements, readers } = createHarness();
  elements.csv.value = "old content";
  elements.analyze.emit("click");
  elements.file.select({ name: "broken.csv", size: 20 });
  elements.file.emit("change");
  readers[0].fail();

  assert.equal(elements.csv.value, "");
  assert.equal(elements.results.hidden, true);
  assert.equal(elements.file.files.length, 0);
  assert.match(elements.status.textContent, /Falha ao ler/);
});

test("decoded files over the text limit are discarded", () => {
  const { elements, readers } = createHarness();
  elements.file.select({ name: "expanded.csv", size: 2 });
  elements.file.emit("change");
  readers[0].finish("x".repeat(CSVGuard.DEFAULT_LIMITS.maxChars + 1));

  assert.equal(elements.csv.value, "");
  assert.equal(elements.file.files.length, 0);
  assert.equal(elements.results.hidden, true);
  assert.match(elements.status.textContent, /excede o limite/);
});
