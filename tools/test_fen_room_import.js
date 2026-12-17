'use strict';
const suites = [
  './test_fen_parser.js',
  './test_room_import.js',
  './test_fen_import_handlers.js',
  './test_room_import_transaction.js'
];
let groupCount = 0;
let suiteCount = 0;
const originalLog = console.log;
console.log = (...args) => {
  const summary = args.map(String).join(' ');
  const match = /^Passed (\d+) .+ groups\.$/.exec(summary);
  if (match) {
    groupCount += Number(match[1]);
    suiteCount += 1;
  }
  originalLog(...args);
};
try {
  for (const suite of suites) require(suite);
} finally {
  console.log = originalLog;
}
if (suiteCount !== suites.length) {
  throw new Error(`Expected ${suites.length} suite summaries, received ${suiteCount}`);
}
console.log(`Completed ${groupCount} offline test groups across ${suiteCount} suites.`);
