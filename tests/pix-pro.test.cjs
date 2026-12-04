const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const htmlPath = path.join(__dirname, '..', 'SoftwareSuites', 'pix-pro.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const start = html.indexOf('function crc16(str){');
const end = html.indexOf('\nfunction build(){', start);
assert.notEqual(start, -1, 'CRC/TLV/payload core is present');
assert.notEqual(end, -1, 'core ends before DOM-dependent UI code');
const core = html.slice(start, end);
const context = { TextEncoder, globalThis: {} };
vm.runInNewContext(`${core}\nglobalThis.pix={crc16,tlv,buildPix};`, context);
const { crc16, tlv, buildPix } = context.globalThis.pix;

const recipient = { key: '+5511999999999', name: 'JOÃO', city: 'SÃO PAULO', txid: '***', desc: '' };

test('CRC16-CCITT retains the standard ASCII check vector', () => {
  assert.equal(crc16('123456789'), '29B1');
});

test('CRC16 processes UTF-8 bytes for Portuguese text', () => {
  assert.equal(crc16('JOÃO'), '74FF');
});

test('TLV lengths count UTF-8 bytes and reject values over 99 bytes', () => {
  assert.equal(tlv('59', 'JOÃO'), '5905JOÃO');
  assert.equal(tlv('01', 'x'.repeat(99)), `0199${'x'.repeat(99)}`);
  assert.throws(() => tlv('01', 'x'.repeat(100)), /excede 99 bytes/);
});

test('generated payload carries byte lengths and a matching CRC', () => {
  const payload = buildPix({ ...recipient, amount: '12.5' });
  assert.ok(payload.includes('5905JOÃO'));
  assert.ok(payload.includes('6010SÃO PAULO'));
  assert.ok(payload.includes('540512.50'));
  assert.equal(payload.slice(-4), crc16(payload.slice(0, -4)));
});

test('invalid or oversized amounts are rejected instead of silently omitted', () => {
  for (const amount of ['0', '-1', '1.234', '1e3', '10000000000']) {
    assert.throws(() => buildPix({ ...recipient, amount }), undefined, `amount ${amount}`);
  }
  assert.doesNotThrow(() => buildPix({ ...recipient, amount: '9999999999.99' }));
  assert.ok(!buildPix({ ...recipient, amount: '' }).includes('540'));
});
