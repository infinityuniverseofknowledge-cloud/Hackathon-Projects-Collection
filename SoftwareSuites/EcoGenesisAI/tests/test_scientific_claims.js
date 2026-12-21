"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const notice = html.match(/<strong>Scientific integrity\.<\/strong>[\s\S]*?<\/div>/);
const limitations = html.match(/<div class="card"><div class="card-title">Limitations<\/div>[\s\S]*?<\/ul><\/div>/);

test("grid-intensity methodology is scoped and directly cited", () => {
  assert.ok(notice, "missing scientific-integrity notice");
  assert.ok(limitations, "missing limitations section");
  assert.doesNotMatch(
    notice[0],
    /\b(?:up to|as much as)\s+\d+(?:\.\d+)?\s*(?:x|×)/i,
    "avoid an uncited universal numeric multiplier",
  );
  assert.match(notice[0], /Electricity-grid CO₂ intensity varies by region and time/);
  assert.match(notice[0], /a single grid multiplier does not apply universally/);
  assert.match(
    notice[0],
    /href="https:\/\/www\.iea\.org\/commentaries\/real-time-data-can-help-to-track-and-reduce-emissions-from-electricity-sector"/,
  );
  assert.match(notice[0], /rel="noopener noreferrer"/);
  assert.doesNotMatch(
    limitations[0],
    /\b\d+(?:\.\d+)?\s*(?:x|×)\s*\+?/i,
    "avoid an uncited numeric regional multiplier",
  );
  assert.match(
    limitations[0],
    /Demo factors are not location- or time-specific; electricity-grid emissions vary across regions and time/,
  );
});
