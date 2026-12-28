const { test } = require('node:test');
const assert = require('node:assert');
const ML = require('../logic.js');

const NOW = 1_700_000_000_000;

test('a division task is the inverse of its card key', () => {
  assert.deepStrictEqual(ML.task('div', '6x7', 'de'),
    { id: '42:7', mode: 'div', key: '6x7', a: 42, b: 7, expected: 6,
      text: '42 : 7', spoken: '42 geteilt durch 7' });
  const en = ML.task('div', '6x7', 'en');
  assert.strictEqual(en.text, '42 ÷ 7');
  assert.strictEqual(en.spoken, '42 divided by 7');
});
test('a multiplication task keeps its key as id', () => {
  assert.deepStrictEqual(ML.task('mul', '1x7', 'de'),
    { id: '1x7', mode: 'mul', key: '1x7', a: 1, b: 7, expected: 7,
      text: '1 × 7', spoken: 'ein mal 7' });
});
test('ids never collide between or within the card modes', () => {
  const ids = ['mul', 'div'].flatMap((m) =>
    ML.ALL_CARD_KEYS.map((k) => ML.task(m, k, 'de').id));
  assert.strictEqual(new Set(ids).size, 200);
});
test('a broken mode selection heals to multiplication, the last one stays on', () => {
  for (const v of [undefined, null, 'div', [], ['x'], {}]) {
    assert.deepStrictEqual(ML.normalizeModes(v), ['mul']);
  }
  assert.deepStrictEqual(ML.normalizeModes(['div', 'mul', 'div']), ['mul', 'div']);
  assert.deepStrictEqual(ML.toggleMode(['mul'], 'div'), ['mul', 'div']);
  assert.deepStrictEqual(ML.toggleMode(['mul', 'div'], 'mul'), ['div']);
  assert.deepStrictEqual(ML.toggleMode(['div'], 'div'), ['div']);
});

function profile(modes, rows) {
  const p = ML.newProfile('T', NOW);
  p.settings.modes = modes;
  if (rows) p.settings.rows = rows;
  return p;
}
function master(cards) {
  for (const k of Object.keys(cards)) {
    Object.assign(cards[k], { box: 3, due: NOW + ML.DAY_MS });
  }
}
function draw(p, extra, n = 2000) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push(ML.pickQuestion(p, Object.assign({
      now: NOW, recent: { mul: [], div: [] }, answered: 0, refreshesShown: 0,
      freeplay: false, rng: Math.random }, extra)));
  }
  return out;
}

test('a mixed selection asks every chosen mode about equally often', () => {
  const r = draw(profile(['mul', 'div']));
  for (const m of ['mul', 'div']) {
    const n = r.filter((q) => q.mode === m).length;
    assert.ok(n > 800 && n < 1200, m + ': ' + n);
  }
});
test('an unselected mode never comes up', () => {
  assert.ok(draw(profile(['div'])).every((q) => q.mode === 'div'));
});
test('a finished mode leaves the field to the other', () => {
  const p = profile(['mul', 'div']);
  master(p.cards);
  assert.ok(draw(p).every((q) => q !== null && q.mode === 'div'));
});
test('with everything mastered there is null, and free practice draws from the selection', () => {
  const p = profile(['mul', 'div'], [2, 3]);
  master(p.cards); master(p.divCards);
  assert.ok(draw(p).every((q) => q === null));
  const r = draw(p, { freeplay: true });
  assert.ok(r.every((q) => q.fromFreePlay === true));
  assert.ok(r.some((q) => q.mode === 'mul') && r.some((q) => q.mode === 'div'));
  assert.ok(r.every((q) => ML.questionSelected(ML.task(q.mode, q.key, 'de'), p.settings)));
});
test('recent questions are kept apart per mode', () => {
  const p = profile(['mul', 'div'], [6, 7]);
  const r = draw(p, { recent: { mul: ['6x7'], div: [] } });
  assert.ok(r.some((q) => q.mode === 'div' && q.key === '6x7'));
  assert.ok(!r.some((q) => q.mode === 'mul' && q.key === '6x7'));
});
test('a task is selected by mode and by both card factors', () => {
  const s = { modes: ['div'], rows: [6, 7] };
  assert.strictEqual(ML.questionSelected(ML.task('div', '6x7', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('mul', '6x7', 'de'), s), false);
  // 42 : 7 has the dividend 42, which is not a row; the card factors decide
  assert.strictEqual(ML.questionSelected(ML.task('div', '6x6', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('div', '6x8', 'de'), s), false);
  assert.strictEqual(ML.questionSelected(ML.task('div', '8x6', 'de'), s), false);
});

test('sums stay inside the chosen ranges and no summand is below one', () => {
  for (const [ranges, lo, hi] of [[[20], 2, 20], [[100], 21, 100], [[20, 100], 2, 100]]) {
    let min = Infinity, max = 0, small = 0;
    for (let i = 0; i < 5000; i++) {
      const t = ML.task('add', ML.pickAddition({ ranges, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= 1 && t.b >= 1);
      assert.strictEqual(t.expected, t.a + t.b);
      min = Math.min(min, t.expected); max = Math.max(max, t.expected);
      if (t.expected <= 20) small++;
    }
    assert.strictEqual(min, lo);
    assert.strictEqual(max, hi);
    if (ranges.length === 2) assert.ok(small > 2000 && small < 3000, 'both ranges equally often');
  }
});
test('a recent addition is not repeated', () => {
  const rolls = [0, 0, 0, 0, 0.5, 0.5];      // range, sum, summand: 1+1, then another
  const key = ML.pickAddition({ ranges: [20], recent: ['1+1'], rng: () => rolls.shift() });
  assert.notStrictEqual(key, '1+1');
});
test('a stuck rng still yields a question', () => {
  assert.strictEqual(ML.pickAddition({ ranges: [20], recent: ['1+1'], rng: () => 0 }), '1+1');
});
test('an addition task reads as a sum', () => {
  assert.deepStrictEqual(ML.task('add', '47+38', 'de'),
    { id: '47+38', mode: 'add', key: '47+38', a: 47, b: 38, expected: 85,
      text: '47 + 38', spoken: '47 plus 38' });
  assert.strictEqual(ML.task('add', '47+38', 'en').spoken, '47 plus 38');
});
test('addition ranges heal to both and the last one stays on', () => {
  for (const v of [undefined, null, [], [1000], 'x', {}]) {
    assert.deepStrictEqual(ML.normalizeAddRanges(v), [20, 100]);
  }
  assert.deepStrictEqual(ML.normalizeAddRanges([100, 20, 100]), [20, 100]);
  assert.deepStrictEqual(ML.toggleAddRange([20, 100], 20), [100]);
  assert.deepStrictEqual(ML.toggleAddRange([100], 100), [100]);
  assert.deepStrictEqual(ML.toggleAddRange([100], 20), [20, 100]);
  assert.strictEqual(ML.addRangeOf(20), 20);
  assert.strictEqual(ML.addRangeOf(21), 100);
});
test('an addition is selected by mode and by the range of its sum', () => {
  const s = { modes: ['add'], addRanges: [20] };
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+11', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+12', 'de'), s), false);
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+11', 'de'),
    { modes: ['mul'], addRanges: [20] }), false);
});
test('three modes mix about equally', () => {
  const r = draw(profile(['mul', 'div', 'add']), {}, 3000);
  for (const m of ['mul', 'div', 'add']) {
    const n = r.filter((q) => q.mode === m).length;
    assert.ok(n > 800 && n < 1200, m + ': ' + n);
  }
});
test('with plus chosen the questions never run out', () => {
  const p = profile(['mul', 'add']);
  master(p.cards);
  const r = draw(p, { recent: { mul: [] } });
  assert.ok(r.every((q) => q !== null && q.mode === 'add' && q.fromFreePlay === false));
  assert.ok(r.every((q) => ML.questionSelected(ML.task('add', q.key, 'de'), p.settings)));
});
test('counters ignore plus', () => {
  assert.strictEqual(ML.openTotal(profile(['mul', 'add'])), 100);
  const only = profile(['add']);
  assert.strictEqual(ML.openCount(only), 0);
  assert.strictEqual(ML.openTotal(only), 0);
});
test('the daily counter starts over on a new day', () => {
  const e = ML.countPractice({ day: '2026-12-28', answered: 4, correct: 3 },
                             { day: '2026-12-28', correct: false });
  assert.deepStrictEqual(e, { day: '2026-12-28', answered: 5, correct: 3 });
  assert.deepStrictEqual(ML.practiceToday(e, '2026-12-29'), { answered: 0, correct: 0 });
  assert.deepStrictEqual(ML.practiceToday(e, '2026-12-28'), { answered: 5, correct: 3 });
  assert.deepStrictEqual(ML.countPractice(e, { day: '2026-12-29', correct: true }),
                         { day: '2026-12-29', answered: 1, correct: 1 });
});
test('plus has no cards, so it can never reach one of multiplication', () => {
  const p = profile(['mul', 'add']);
  assert.deepStrictEqual(ML.cardsFor(p, 'add'), {});
  ML.cardsFor(p, 'add')['7x8'] = 'stray';
  assert.deepStrictEqual(ML.cardsFor(p, 'add'), {}, 'a fresh object each time');
  assert.strictEqual(ML.cardsFor(p, 'mul'), p.cards);
  assert.notStrictEqual(p.cards['7x8'], 'stray');
});
