const { test } = require('node:test');
const assert = require('node:assert');
const ML = require('../logic.js');

test('there are ten rows and a set of hard ones for the quick choice', () => {
  assert.deepStrictEqual(ML.ALL_ROWS, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepStrictEqual(ML.HARD_ROWS, [3, 4, 6, 7, 8, 9]);
});

test('a missing or broken selection heals to all rows', () => {
  for (const broken of [undefined, null, 'alle', {}, [], [0], [11], ['x'], [2.5], [NaN]]) {
    assert.deepStrictEqual(ML.normalizeRows(broken), ML.ALL_ROWS,
      'broken value: ' + JSON.stringify(broken));
  }
});

test('a selection is sorted, deduplicated and stripped of nonsense', () => {
  assert.deepStrictEqual(ML.normalizeRows([7, 3, 7, 0, 11, 3]), [3, 7]);
  assert.deepStrictEqual(ML.normalizeRows(['7', 3]), [3, 7], 'digit strings count');
});

test('normalizeRows never hands back the caller its own array', () => {
  const rows = [3, 4];
  assert.notStrictEqual(ML.normalizeRows(rows), rows);
  assert.notStrictEqual(ML.normalizeRows(undefined), ML.ALL_ROWS, 'no reference to the constant');
});

const HARD = { rows: ML.HARD_ROWS, rowsHard: true };

test('a card is asked when one of its factors is selected', () => {
  assert.ok(ML.cardSelected(7, 3, { rows: [7] }));
  assert.ok(ML.cardSelected(3, 7, { rows: [7] }), 'both directions are treated alike');
  assert.ok(ML.cardSelected(7, 7, { rows: [7] }));
  assert.ok(!ML.cardSelected(3, 4, { rows: [7] }));
});

test('with the hard ones only, both factors have to be hard', () => {
  assert.ok(ML.cardSelected(7, 3, HARD));
  assert.ok(!ML.cardSelected(7, 2, HARD));
  assert.ok(!ML.cardSelected(10, 7, HARD));
});

test('the size of the selection', () => {
  const size = (settings) => ML.selectedCardKeys(settings).length;
  assert.strictEqual(size({ rows: [7] }), 19);
  assert.strictEqual(size({ rows: [7, 8] }), 36);
  assert.strictEqual(size(HARD), 36);
  assert.strictEqual(size({ rows: ML.ALL_ROWS }), 100);
});

test('the six hard numbers tapped one by one are not the hard ones only', () => {
  // 10 x 7 holds a selected number; only the two pairings of 1, 2, 5, 10 are out.
  assert.strictEqual(
    ML.selectedCardKeys({ rows: ML.HARD_ROWS, rowsHard: false }).length, 100 - 16);
});

test('the selected keys keep the order of the full pool', () => {
  const keys = ML.selectedCardKeys({ rows: [7] });
  assert.deepStrictEqual(keys, ML.ALL_CARD_KEYS.filter((k) => keys.includes(k)));
  assert.deepStrictEqual(keys.slice(0, 2), ['1x7', '2x7']);
});

test('a broken selection selects every card instead of none', () => {
  assert.strictEqual(ML.selectedCardKeys(undefined).length, 100);
  assert.strictEqual(ML.selectedCardKeys({}).length, 100);
  assert.strictEqual(ML.selectedCardKeys({ rows: [] }).length, 100);
});

test('hard ones only is a state of its own, valid only with the hard rows', () => {
  assert.strictEqual(ML.hardOnly(HARD), true);
  assert.strictEqual(ML.hardOnly({ rows: ML.HARD_ROWS, rowsHard: false }), false);
  assert.strictEqual(ML.hardOnly({ rows: [7], rowsHard: true }), false);
  assert.strictEqual(ML.hardOnly({ rows: ML.ALL_ROWS, rowsHard: true }), false);
  assert.strictEqual(ML.hardOnly({ rows: ML.HARD_ROWS }), true, 'a state from before the field');
  for (const bad of [null, 'true', 1, {}]) {
    assert.strictEqual(ML.hardOnly({ rows: ML.HARD_ROWS, rowsHard: bad }), false);
  }
});

test('a tap selects: all, one, more, fewer and back to all', () => {
  const tap = (selection, n) => ML.tapSelection(selection, ML.ALL_ROWS, n);
  assert.deepStrictEqual(tap(ML.ALL_ROWS, 7), [7]);
  assert.deepStrictEqual(tap([7], 8), [7, 8]);
  assert.deepStrictEqual(tap([8], 7), [7, 8], 'sorted');
  assert.deepStrictEqual(tap([7, 8], 7), [8]);
  assert.deepStrictEqual(tap([8], 8), ML.ALL_ROWS);
  assert.deepStrictEqual(tap([1, 2, 3, 4, 5, 6, 7, 8, 9], 10), ML.ALL_ROWS);
  assert.deepStrictEqual(tap(tap(ML.ALL_ROWS, 7), 7), ML.ALL_ROWS);
});

test('the same tap serves the addition sections', () => {
  const tap = (selection, n) => ML.tapSelection(selection, ML.ADD_SECTIONS, n);
  assert.deepStrictEqual(tap([10, 20, 100], 10), [20, 100]);
  assert.deepStrictEqual(tap([10], '100'), [10, 100], 'digit strings count');
  assert.deepStrictEqual(tap([10, 100], 20), [10, 20, 100]);
  assert.deepStrictEqual(tap([10], 10), [10, 20, 100, 1000], 'the last one off is all four');
  assert.deepStrictEqual(tap([10, 20, 100], 1000), [10, 20, 100, 1000]);
  assert.deepStrictEqual(tap(ML.ADD_SECTIONS, 1000), [1000], 'from all the first tap leaves one');
});

test('no single number is chosen under "all" and under the hard ones', () => {
  assert.deepStrictEqual(ML.singleRows({ rows: ML.ALL_ROWS }), []);
  assert.deepStrictEqual(ML.singleRows(HARD), []);
  assert.deepStrictEqual(ML.singleRows({ rows: [7, 8] }), [7, 8]);
  assert.deepStrictEqual(ML.singleRows({ rows: ML.HARD_ROWS, rowsHard: false }), ML.HARD_ROWS);
  assert.deepStrictEqual(ML.tapSelection(ML.singleRows(HARD), ML.ALL_ROWS, 7), [7],
    'a tap starts anew from the hard ones');
});

test('tapping something impossible changes nothing', () => {
  assert.deepStrictEqual(ML.tapSelection([3, 7], ML.ALL_ROWS, 11), [3, 7]);
  assert.deepStrictEqual(ML.tapSelection(ML.ALL_ROWS, ML.ALL_ROWS, 'x'), ML.ALL_ROWS);
});

test('tapping leaves the given arrays untouched', () => {
  const rows = [3, 7];
  ML.tapSelection(rows, ML.ALL_ROWS, 5);
  assert.deepStrictEqual(rows, [3, 7]);
  assert.notStrictEqual(ML.tapSelection([7], ML.ALL_ROWS, 7), ML.ALL_ROWS);
});
