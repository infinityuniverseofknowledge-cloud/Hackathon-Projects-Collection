"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

function extractFunction(name, nextFunction) {
  const startToken = `function ${name}(`;
  const endToken = `function ${nextFunction}(`;
  const start = html.indexOf(startToken);
  const end = html.indexOf(endToken, start + startToken.length);
  assert.notEqual(start, -1, `missing ${startToken} in EcoGenesis HTML`);
  assert.notEqual(end, -1, `missing ${endToken} after ${startToken}`);
  return html.slice(start, end).trim();
}

const validateSource = extractFunction("validate", "calcEmissions");
const readNumSource = extractFunction("readNum", "calculate");
const calculateSource = extractFunction("calculate", "clearForm");
const validate = vm.runInNewContext(`${validateSource}\nvalidate`);

function validInputs() {
  return {
    electricity_kwh: 100,
    water_liters: null,
    waste_kg: 20,
    waste_diverted_kg: 10,
    transport_km: null,
    household_size: 3,
  };
}

function errorsFor(inputs) {
  return Array.from(validate(inputs));
}

test("HTML validator accepts finite values and household boundaries", () => {
  for (const household_size of [1, 20]) {
    assert.deepEqual(errorsFor({ ...validInputs(), household_size }), []);
  }
});

test("HTML validator rejects non-finite, nonnumeric, and negative measurements", () => {
  const fields = [
    "electricity_kwh",
    "water_liters",
    "waste_kg",
    "waste_diverted_kg",
    "transport_km",
  ];
  for (const field of fields) {
    for (const value of [NaN, Infinity, -Infinity, "12"]) {
      const errors = errorsFor({ ...validInputs(), [field]: value });
      assert.ok(errors.some((error) => error.includes("finite number")), `${field}=${String(value)}`);
    }
    const errors = errorsFor({ ...validInputs(), [field]: -1 });
    assert.ok(errors.some((error) => error.includes("cannot be negative")), field);
  }
});

test("HTML validator requires a whole household size from 1 through 20", () => {
  for (const household_size of [0, 1.5, 21, NaN, Infinity, "2"]) {
    const errors = errorsFor({ ...validInputs(), household_size });
    assert.ok(errors.some((error) => error.includes("whole number")), String(household_size));
  }
});

test("HTML validator rejects diverted waste above total and empty assessments", () => {
  const wasteErrors = errorsFor({ ...validInputs(), waste_kg: 2, waste_diverted_kg: 3 });
  assert.ok(wasteErrors.some((error) => error.includes("cannot exceed")));

  const empty = {
    electricity_kwh: null,
    water_liters: null,
    waste_kg: null,
    waste_diverted_kg: null,
    transport_km: null,
    household_size: 1,
  };
  assert.ok(errorsFor(empty).some((error) => error.includes("at least one value")));
});

test("HTML number reader handles empty, decimal, scientific, and overflowing input", () => {
  const values = new Map([
    ["empty", ""],
    ["spaces", "  "],
    ["zero", "0"],
    ["decimal", "12.5"],
    ["scientific", "1e2"],
    ["overflow", "1e400"],
    ["bad", "abc"],
    ["numeric-prefix", "12abc"],
  ]);
  const readNum = vm.runInNewContext(
    `${readNumSource}\nreadNum`,
    { $: (id) => (values.has(id) ? { value: values.get(id) } : null) },
  );
  assert.equal(readNum("missing"), null);
  assert.equal(readNum("empty"), null);
  assert.equal(readNum("spaces"), null);
  assert.equal(readNum("zero"), 0);
  assert.equal(readNum("decimal"), 12.5);
  assert.equal(readNum("scientific"), 100);
  assert.ok(Number.isNaN(readNum("overflow")));
  assert.ok(Number.isNaN(readNum("bad")));
  assert.ok(Number.isNaN(readNum("numeric-prefix")));
});

test("calculate preserves fractional household input instead of truncating it", () => {
  const elements = {
    inEnergy: { value: "100" },
    inWater: { value: "" },
    inWaste: { value: "" },
    inDiverted: { value: "" },
    inTransport: { value: "" },
    inHousehold: { value: "2.5" },
    errors: { innerHTML: "", style: {} },
  };
  let captured;
  const calculate = vm.runInNewContext(
    `${readNumSource}\n${calculateSource}\ncalculate`,
    {
      $: (id) => elements[id],
      validate: (inputs) => {
        captured = inputs;
        return ["test sentinel"];
      },
      esc: (value) => value,
      playSound: () => {},
    },
  );

  calculate();
  assert.equal(captured.electricity_kwh, 100);
  assert.equal(captured.household_size, 2.5);
  assert.equal(elements.errors.style.display, "block");
});

test("full inline JavaScript block parses without executing browser code", () => {
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)];
  const executable = blocks.filter((match) => {
    const attributes = match[1];
    return !/\bsrc\s*=/i.test(attributes) && !/\btype\s*=\s*[\"']application\/json[\"']/i.test(attributes);
  });
  assert.equal(executable.length, 1, "expected one inline JavaScript block");
  assert.doesNotThrow(() => new vm.Script(executable[0][2], { filename: "EcoGenesisAI/index.html" }));
});
