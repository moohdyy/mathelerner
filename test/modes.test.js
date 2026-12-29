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
test('a task is selected by mode and by one of its card factors', () => {
  const s = { modes: ['div'], rows: [7] };
  const div = (key) => ML.questionSelected(ML.task('div', key, 'de'), s);
  assert.strictEqual(div('6x7'), true, '42 : 7, the divisor');
  assert.strictEqual(div('7x6'), true, '42 : 6, the result');
  assert.strictEqual(div('2x5'), false, '10 : 5');
  assert.strictEqual(ML.questionSelected(ML.task('mul', '6x7', 'de'), s), false);
  // The dividend does not count: 10 : 5 holds a ten, but no factor of ten.
  assert.strictEqual(ML.questionSelected(ML.task('div', '2x5', 'de'),
    { modes: ['div'], rows: [10] }), false);
});
test('the hard ones only reach every counter, the draw and the grid', () => {
  const p = profile(['mul', 'div'], ML.HARD_ROWS.slice());
  p.settings.rowsHard = true;
  const hard = (key) => key.split('x').every((n) => ML.HARD_ROWS.includes(Number(n)));
  assert.strictEqual(ML.openTotal(p), 72);
  assert.strictEqual(ML.openCount(p), 72);
  assert.deepStrictEqual(ML.boxDistribution(p), [72, 0, 0, 0]);
  assert.ok(draw(p).every((q) => hard(q.key)));
  assert.ok(ML.cardViews(p, NOW, 'de', 'div').every((v) => v.selected === hard(v.key)));
  assert.strictEqual(ML.questionSelected(ML.task('mul', '7x2', 'de'), p.settings), false);
  master(p.cards); master(p.divCards);
  assert.ok(draw(p, { freeplay: true }).every((q) => q.fromFreePlay && hard(q.key)));
});

test('sums stay inside the chosen sections and no summand is below one', () => {
  for (const [sections, lo, hi] of [[[10], 2, 10], [[20], 11, 20], [[100], 21, 100],
                                    [[10, 20, 100], 2, 100]]) {
    let min = Infinity, max = 0;
    const seen = { 10: 0, 20: 0, 100: 0 };
    for (let i = 0; i < 6000; i++) {
      const t = ML.task('add', ML.pickAddition({ sections, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= 1 && t.b >= 1);
      assert.strictEqual(t.expected, t.a + t.b);
      min = Math.min(min, t.expected); max = Math.max(max, t.expected);
      seen[t.expected <= 10 ? 10 : t.expected <= 20 ? 20 : 100]++;
    }
    assert.strictEqual(min, lo);
    assert.strictEqual(max, hi);
    for (const s of sections) {
      const share = seen[s] / 6000 * sections.length;
      assert.ok(share > 0.85 && share < 1.15, 'about equally often: ' + JSON.stringify(seen));
    }
  }
});
test('a recent addition is not repeated', () => {
  const rolls = [0, 0, 0, 0, 0.5, 0.5];      // section, sum, summand: 1+1, then another
  const key = ML.pickAddition({ sections: [10], recent: ['1+1'], rng: () => rolls.shift() });
  assert.notStrictEqual(key, '1+1');
});
test('a stuck rng still yields a question', () => {
  assert.strictEqual(ML.pickAddition({ sections: [10], recent: ['1+1'], rng: () => 0 }), '1+1');
});
test('an addition task reads as a sum', () => {
  assert.deepStrictEqual(ML.task('add', '47+38', 'de'),
    { id: '47+38', mode: 'add', key: '47+38', a: 47, b: 38, expected: 85,
      text: '47 + 38', spoken: '47 plus 38' });
  assert.strictEqual(ML.task('add', '47+38', 'en').spoken, '47 plus 38');
});
test('addition sections heal to the default, sorted and without duplicates', () => {
  for (const v of [undefined, null, [], [500], 'x', {}]) {
    assert.deepStrictEqual(ML.normalizeAddSections(v), [10, 20, 100]);
  }
  assert.deepStrictEqual(ML.DEFAULT_ADD_SECTIONS, [10, 20, 100]);
  assert.deepStrictEqual(ML.ADD_SECTIONS, [10, 20, 100, 1000]);
  assert.deepStrictEqual(ML.normalizeAddSections([1000, 10]), [10, 1000]);
  assert.deepStrictEqual(ML.normalizeAddSections([100, 10, 100]), [10, 100]);
  assert.notStrictEqual(ML.normalizeAddSections(undefined), ML.DEFAULT_ADD_SECTIONS);
  assert.deepStrictEqual([2, 10, 11, 20, 21, 100].map(ML.addSectionOf),
    [10, 10, 20, 20, 100, 100]);
});
test('an addition is selected by mode and by the section of its sum', () => {
  const s = { modes: ['add'], addSections: [20] };
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+11', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+12', 'de'), s), false);
  assert.strictEqual(ML.questionSelected(ML.task('add', '5+5', 'de'), s), false);
  assert.strictEqual(ML.questionSelected(ML.task('add', '9+11', 'de'),
    { modes: ['mul'], addSections: [20] }), false);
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

test('a subtraction task reads as a difference', () => {
  assert.deepStrictEqual(ML.task('sub', '52-17', 'de'),
    { id: '52-17', mode: 'sub', key: '52-17', a: 52, b: 17, expected: 35,
      text: '52 − 17', spoken: '52 minus 17' });
  assert.strictEqual(ML.task('sub', '52-17', 'en').spoken, '52 minus 17');
});
test('the first number stays inside the section and the result is at least one', () => {
  for (const [sections, lo, hi] of [[[10], 2, 10], [[20], 11, 20], [[100], 21, 100]]) {
    let min = Infinity, max = 0;
    for (let i = 0; i < 3000; i++) {
      const t = ML.task('sub', ML.pickSubtraction({ sections, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= lo && t.a <= hi && t.b >= 1 && t.expected >= 1);
      min = Math.min(min, t.a); max = Math.max(max, t.a);
    }
    assert.strictEqual(min, lo);
    assert.strictEqual(max, hi);
  }
});
test('subtraction draws in the order of addition, from one shared helper', () => {
  const rolls = () => { const r = [0.3, 0.6, 0.9]; return () => r.shift(); };
  const add = ML.pickAddition({ sections: [100], recent: [], rng: rolls() });
  const sub = ML.pickSubtraction({ sections: [100], recent: [], rng: rolls() });
  // section, then the sum / first number (69), then the second draw (62)
  assert.strictEqual(add, '62+7');
  assert.strictEqual(sub, '69-62');
});
test('a recent subtraction is not repeated, a stuck rng still yields one', () => {
  const rolls = [0, 0, 0, 0, 0.5, 0.5];
  assert.notStrictEqual(
    ML.pickSubtraction({ sections: [10], recent: ['2-1'], rng: () => rolls.shift() }), '2-1');
  assert.strictEqual(ML.pickSubtraction({ sections: [10], recent: ['2-1'], rng: () => 0 }), '2-1');
});
test('a subtraction is selected by its first number, not by its result', () => {
  const s = { modes: ['sub'], addSections: [100] };
  assert.strictEqual(ML.questionSelected(ML.task('sub', '52-47', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('sub', '20-3', 'de'), s), false);
  assert.strictEqual(ML.questionSelected(ML.task('sub', '52-47', 'de'),
    { modes: ['add'], addSections: [100] }), false);
});
test('minus has no cards', () => {
  assert.deepStrictEqual(ML.cardsFor(profile(['mul', 'sub']), 'sub'), {});
  assert.deepStrictEqual(['mul', 'div', 'add', 'sub'].map(ML.isPractice), [false, false, true, true]);
  assert.deepStrictEqual(ML.MODES, ['mul', 'div', 'add', 'sub']);
  assert.deepStrictEqual(ML.PRACTICE_MODES, ['add', 'sub']);
  assert.strictEqual(ML.openTotal(profile(['mul', 'sub'])), 100);
  assert.strictEqual(ML.openCount(profile(['sub'])), 0);
});
test('four modes mix about equally', () => {
  const r = draw(profile(['mul', 'div', 'add', 'sub']), {}, 4000);
  for (const m of ['mul', 'div', 'add', 'sub']) {
    const n = r.filter((q) => q.mode === m).length;
    assert.ok(n > 800 && n < 1200, m + ': ' + n);
  }
});
test('after mastered cards only minus goes on', () => {
  const p = profile(['mul', 'sub']);
  master(p.cards);
  const r = draw(p, { recent: { mul: [] } });
  assert.ok(r.every((q) => q !== null && q.mode === 'sub' && q.fromFreePlay === false));
  assert.ok(r.every((q) => ML.questionSelected(ML.task('sub', q.key, 'de'), p.settings)));
});
test('a recent subtraction in the session is not asked again', () => {
  const rolls = [0, 0, 0, 0, 0, 0.5, 0.5];   // mode, then 2-1 (recent), then another
  const q = ML.pickQuestion(profile(['sub']), { now: NOW, recent: { sub: ['2-1'] },
    answered: 0, refreshesShown: 0, freeplay: false, rng: () => rolls.shift() });
  assert.strictEqual(q.mode, 'sub');
  assert.notStrictEqual(q.key, '2-1');
});

test('the largest section holds 101 to 1000', () => {
  assert.deepStrictEqual([100, 101, 1000].map(ML.addSectionOf), [100, 1000, 1000]);
  for (const [mode, pick] of [['add', ML.pickAddition], ['sub', ML.pickSubtraction]]) {
    for (let i = 0; i < 3000; i++) {
      const t = ML.task(mode, pick({ sections: [1000], recent: [], rng: Math.random }), 'de');
      const largest = mode === 'add' ? t.expected : t.a;
      assert.ok(largest >= 101 && largest <= 1000 && t.b >= 1 && t.expected >= 1);
    }
  }
});
