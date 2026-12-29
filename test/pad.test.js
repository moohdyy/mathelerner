const { test } = require('node:test');
const assert = require('node:assert');
const ML = require('../logic.js');

test('a digit is appended to what is already typed', () => {
  assert.strictEqual(ML.padPress('', '5'), '5');
  assert.strictEqual(ML.padPress('5', '6'), '56');
  assert.strictEqual(ML.padPress('10', '0'), '100');
});

test('back removes the last digit and copes with an empty field', () => {
  assert.strictEqual(ML.padPress('56', 'back'), '5');
  assert.strictEqual(ML.padPress('5', 'back'), '');
  assert.strictEqual(ML.padPress('', 'back'), '');
});

test('four digits are the limit', () => {
  assert.strictEqual(ML.padPress('100', '0'), '1000');
  assert.strictEqual(ML.padPress('1000', '7'), '1000');
});

test('a leading zero gives way to the next digit', () => {
  assert.strictEqual(ML.padPress('0', '7'), '7');
  assert.strictEqual(ML.padPress('0', '0'), '0');
});

test('an unknown key leaves the text alone', () => {
  for (const key of ['x', '', '12', 'Enter', null, undefined, 5]) {
    assert.strictEqual(ML.padPress('5', key), '5', 'key: ' + JSON.stringify(key));
  }
});

test('typed digits match only as the complete value', () => {
  assert.strictEqual(ML.typedMatches('5', 56), false);
  assert.strictEqual(ML.typedMatches('56', 56), true);
  assert.strictEqual(ML.typedMatches('561', 56), false);
});

test('nothing but digits ever matches', () => {
  for (const text of ['', ' ', '56x', '5.6', '-56', '56.0', null, undefined]) {
    assert.strictEqual(ML.typedMatches(text, 56), false, 'text: ' + JSON.stringify(text));
  }
  assert.strictEqual(ML.typedMatches('', 0), false, 'empty is not zero');
});
