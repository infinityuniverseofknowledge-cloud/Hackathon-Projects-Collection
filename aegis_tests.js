const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const html = fs.readFileSync(__dirname + '/AegisControl.html', 'utf8');
function extractFunction(name) {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}', 'm');
  const match = html.match(re);
  assert(match, 'function ' + name + ' exists');
  return match[0];
}
const keysMatch = html.match(/var AEGIS_STORAGE_KEYS = (\[[^;]+\]);/);
assert(keysMatch, 'explicit project storage allowlist exists');
const context = { Number, Math };
vm.createContext(context);
vm.runInContext('var AEGIS_STORAGE_KEYS = ' + keysMatch[1] + ';\n' +
  extractFunction('clearAegisStorage') + '\n' + extractFunction('calculateOrbitPreflight'), context);
const calc = context.calculateOrbitPreflight;
let result = calc(7000, 0.01, 6378.137);
assert.equal(result.state, 'ok');
assert(Math.abs(result.perigeeAltitudeKm - 551.863) < 0.002, 'perigee altitude matches geometry');
assert(Math.abs(result.apogeeAltitudeKm - 691.863) < 0.002, 'apogee altitude matches geometry');
assert.equal(calc(6300, 0, 6378.137).state, 'danger', 'intersecting circular orbit flagged');
assert.equal(calc(6498.136, 0, 6378.137).state, 'warn', 'low-perigee screening threshold flagged');
assert.equal(calc(7000, 1, 6378.137).state, 'invalid', 'parabolic/unbound eccentricity rejected');
assert.equal(calc(NaN, 0.1, 6378.137).state, 'invalid', 'non-finite input rejected');
const removed = [];
const store = { removeItem: key => removed.push(key) };
context.clearAegisStorage(store);
assert.deepEqual(Array.from(removed), ['aegis-notebook'], 'clear removes only known Aegis project key');
assert(html.includes('localStorage.clear()') === false, 'global storage clear eliminated');
assert(html.includes('SIMULATION ONLY:') && html.includes('No spacecraft or ground equipment is connected'), 'persistent simulation warning is visible');
assert(html.includes('Local command-demo only') && html.includes('SYNTHETIC TELEMETRY STREAM') && html.includes('Synthetic demo only; no live sensor connection.'), 'telemetry and commands explicitly marked synthetic across sections');
console.log('PASS: 14 assertions; orbit preflight geometry, invalid/impact/low orbits, scoped storage and visible simulation labels.');
