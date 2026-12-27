/* Run with: node test.js */
const assert = require('assert');
const P = require('./core.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); }
  catch (err) { console.error('FAIL ' + name); console.error('     ' + err.message); process.exitCode = 1; }
}

test('a percentage becomes a decimal', () => {
  assert.strictEqual(P.toDecimal('12.5%').value, 0.125);
});

test('a space before the percent sign is fine', () => {
  assert.strictEqual(P.toDecimal('12.5 %').value, 0.125);
});

test('a comma decimal is read as a decimal comma', () => {
  assert.strictEqual(P.toDecimal('12,5 %').value, 0.125);
});

test('the word percent works too', () => {
  assert.strictEqual(P.toDecimal('75 percent').value, 0.75);
});

test('pct works too', () => {
  assert.strictEqual(P.toDecimal('75 pct.').value, 0.75);
});

test('a thousands separator is not a decimal comma', () => {
  assert.strictEqual(P.toDecimal('1,234.5%').value, 12.345);
});

test('a European thousands separator is dropped', () => {
  assert.strictEqual(P.toDecimal('1.234,5%').value, 12.345);
});

test('a fraction with a slash is a division', () => {
  assert.strictEqual(P.toDecimal('3/4').value, 0.75);
});

test('a ratio with a colon is a share of the whole', () => {
  assert.strictEqual(P.toDecimal('1:4').value, 0.2);
});

test('"one in four" is a quarter', () => {
  assert.strictEqual(P.toDecimal('1 in 4').value, 0.25);
});

test('a plain decimal is left alone', () => {
  const out = P.toDecimal('0.75');
  assert.strictEqual(out.value, 0.75);
  assert.strictEqual(out.kind, 'number');
});

test('a negative percentage keeps its sign', () => {
  assert.strictEqual(P.toDecimal('-5%').value, -0.05);
});

test('a bracketed percentage is negative, the way accounts write it', () => {
  assert.strictEqual(P.toDecimal('(12%)').value, -0.12);
});

test('a dash used as a minus is read as one', () => {
  assert.strictEqual(P.toDecimal('–5%').value, -0.05);
});

test('a zero on the bottom of a fraction is refused', () => {
  assert.match(P.toDecimal('1/0').reason, /bottom of the fraction is zero/);
});

test('a zero on the right of a ratio is allowed', () => {
  assert.strictEqual(P.toDecimal('1:0').value, 1);
});

test('words are refused with a reason', () => {
  assert.match(P.toDecimal('about a third').reason, /not a number/);
});

test('an empty cell is not a failure', () => {
  assert.strictEqual(P.toDecimal('').reason, 'empty');
});

test('the kind of each value is reported', () => {
  assert.strictEqual(P.toDecimal('40%').kind, 'percent');
  assert.strictEqual(P.toDecimal('1:3').kind, 'ratio');
  assert.strictEqual(P.toDecimal('1 in 3').kind, 'in');
  assert.strictEqual(P.toDecimal('2/5').kind, 'fraction');
});

test('trailing zeros are trimmed by default', () => {
  assert.strictEqual(P.formatNumber(0.5), '0.5');
  assert.strictEqual(P.formatNumber(0.25), '0.25');
});

test('a fixed number of decimals can be asked for', () => {
  assert.strictEqual(P.formatNumber(0.125, { decimals: 2 }), '0.13');
});

test('the percent output multiplies back up', () => {
  assert.strictEqual(P.formatNumber(0.125, { percent: true }), '12.5');
});

const ROWS = [
  ['name', 'share'],
  ['Ana', '12.5%'],
  ['Ben', '3/4'],
  ['Cara', '1:4'],
  ['Dan', '0.5'],
  ['Eve', ''],
  ['Fay', 'about a third']
];

test('the column is rewritten and the others are left alone', () => {
  const out = P.fixColumn(ROWS, { column: 1 });
  assert.deepStrictEqual(out.rows[1], ['Ana', '0.125']);
  assert.deepStrictEqual(out.rows[2], ['Ben', '0.75']);
  assert.deepStrictEqual(out.rows[1].length, 2);
});

test('a value it cannot read keeps its text and is reported', () => {
  const out = P.fixColumn(ROWS, { column: 1 });
  assert.strictEqual(out.rows[6][1], 'about a third');
  assert.strictEqual(out.failed.length, 1);
  assert.strictEqual(out.failed[0].row, 7);
});

test('empty cells are counted apart from failures', () => {
  const out = P.fixColumn(ROWS, { column: 1 });
  assert.strictEqual(out.empty, 1);
  assert.strictEqual(out.ok, 4);
});

test('changed and already-plain values are counted apart', () => {
  const out = P.fixColumn(ROWS, { column: 1 });
  assert.strictEqual(out.changed, 3);
  assert.strictEqual(out.already, 1);
});

test('the kinds are counted', () => {
  const out = P.fixColumn(ROWS, { column: 1 });
  assert.strictEqual(out.kinds.percent, 1);
  assert.strictEqual(out.kinds.fraction, 1);
  assert.strictEqual(out.kinds.ratio, 1);
  assert.strictEqual(out.kinds.number, 1);
});

test('a column that is not there is refused with a reason', () => {
  assert.match(P.fixColumn(ROWS, { column: 8 }).reason, /not in the file/);
});

test('the loaded file is not modified', () => {
  P.fixColumn(ROWS, { column: 1 });
  assert.strictEqual(ROWS[1][1], '12.5%');
});

test('a semicolon file is read as columns', () => {
  assert.deepStrictEqual(P.parseCsv('a;b\n1;2')[1], ['1', '2']);
});

test('quoted commas survive a round trip', () => {
  assert.strictEqual(P.parseCsv(P.toCsv([['a, b']]))[0][0], 'a, b');
});

test('an Arabic percent sign is a percent sign', () => {
  assert.strictEqual(P.toDecimal('\u0665\u0660\u066a').value, 0.5);
});

test('Arabic-Indic digits with an Arabic decimal mark', () => {
  assert.strictEqual(P.toDecimal('\u0661\u0662\u066b\u0665 %').value, 0.125);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = P.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = P.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
if (passed !== 35) { console.error('expected 35 checks, ran ' + passed); process.exitCode = 1; }
