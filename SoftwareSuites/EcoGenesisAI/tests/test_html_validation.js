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

const factorsSource = html.match(/var FACTORS = \{[\s\S]*?\n\};/);
assert.ok(factorsSource, "missing emission factors in EcoGenesis HTML");
const validateSource = extractFunction("validate", "calcEmissions");
const calcEmissionsSource = extractFunction("calcEmissions", "calcScore");
const readNumSource = extractFunction("readNum", "calculate");
const calculateSource = extractFunction("calculate", "clearForm");
const validate = vm.runInNewContext(
  `${factorsSource[0]}\n${validateSource}\n${calcEmissionsSource}\nvalidate`,
);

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

test("HTML validator rejects finite measurements whose combined emissions overflow", () => {
  const huge = Number.MAX_VALUE;
  const overflowing = {
    electricity_kwh: huge,
    water_liters: huge,
    waste_kg: huge,
    waste_diverted_kg: 0,
    transport_km: huge,
    household_size: 1,
  };
  assert.ok(errorsFor(overflowing).some((error) => error.includes("supported numeric range")));
  assert.deepEqual(errorsFor({ ...validInputs(), electricity_kwh: huge }), []);
});

test("calculate displays aggregate overflow and leaves assessment state untouched", () => {
  const huge = String(Number.MAX_VALUE);
  const elements = {
    inEnergy: { value: huge },
    inWater: { value: huge },
    inWaste: { value: huge },
    inDiverted: { value: "0" },
    inTransport: { value: huge },
    inHousehold: { value: "1" },
    errors: { innerHTML: "", style: {} },
  };
  const state = { inputs: null, emissions: null, score: null, recommendations: [], history: [] };
  const calculate = vm.runInNewContext(
    `${factorsSource[0]}\n${readNumSource}\n${validateSource}\n${calcEmissionsSource}\n${calculateSource}\ncalculate`,
    { $: (id) => elements[id], state, esc: (value) => value, playSound: () => {} },
  );

  calculate();

  assert.equal(elements.errors.style.display, "block");
  assert.match(elements.errors.innerHTML, /supported numeric range/);
  assert.equal(state.inputs, null);
  assert.equal(state.emissions, null);
  assert.equal(state.history.length, 0);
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

test("HTML validator requires total waste when diverted waste is provided", () => {
  for (const waste_diverted_kg of [0, 10]) {
    const errors = errorsFor({ ...validInputs(), waste_kg: null, waste_diverted_kg });
    assert.ok(errors.some((error) => error.includes("requires total waste")), String(waste_diverted_kg));
    const omitted = { waste_diverted_kg, household_size: 1 };
    assert.ok(errorsFor(omitted).some((error) => error.includes("requires total waste")), "omitted total");
  }
  for (const waste_kg of [0, 10]) {
    const errors = errorsFor({ ...validInputs(), waste_kg, waste_diverted_kg: null });
    assert.ok(errors.some((error) => error.includes("requires a diverted amount")), String(waste_kg));
  }
  assert.deepEqual(errorsFor({ ...validInputs(), waste_kg: 0, waste_diverted_kg: 0 }), []);
});

test("calculate rejects unpaired waste inputs and leaves assessment state untouched", () => {
  for (const [waste, diverted, expected] of [
    ["", "10", /requires total waste/],
    ["10", "", /requires a diverted amount/],
  ]) {
    const elements = {
      inEnergy: { value: "" },
      inWater: { value: "" },
      inWaste: { value: waste },
      inDiverted: { value: diverted },
      inTransport: { value: "" },
      inHousehold: { value: "1" },
      errors: { innerHTML: "", style: {} },
    };
    const state = { inputs: null, emissions: null, score: null, recommendations: [], history: [] };
    const calculate = vm.runInNewContext(
      `${factorsSource[0]}\n${readNumSource}\n${validateSource}\n${calcEmissionsSource}\n${calculateSource}\ncalculate`,
      { $: (id) => elements[id], state, esc: (value) => value, playSound: () => {} },
    );

    calculate();

    assert.equal(elements.errors.style.display, "block");
    assert.match(elements.errors.innerHTML, expected);
    assert.equal(state.inputs, null);
    assert.equal(state.emissions, null);
    assert.equal(state.history.length, 0);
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
