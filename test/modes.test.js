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
