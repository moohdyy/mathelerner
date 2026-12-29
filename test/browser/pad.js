// The number pad on touch devices. Fingers and keys are real browser input,
// sent through the harness (`__cdp`): a synthetic Enter never clicks a button,
// and a synthetic click also hits a key that something else covers.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML, probe = window.__probe;
const byId = (id) => document.getElementById(id);
const waiting = {};
let lastCall = 0;
window.__cdpDone = (id, error) => waiting[id](error);
const cdp = async (method, params) => {
  const id = ++lastCall;
  const error = await new Promise(r => {
    waiting[id] = r;
    window.__cdp(JSON.stringify({ id, method, params }));
  });
  if (error) throw new Error(error);
};

const digit = (d) => document.querySelector(`#pad [data-digit="${d}"]`);
const answer = () => byId('answer').value;
const visible = (e) => !!e && e.getClientRects().length > 0;
const asked = () => app.session.currentKey;
const snapshot = () => JSON.stringify([app.profile().cards, app.profile().divCards,
                                       app.profile().practice, app.profile().stats]);
const seen = () => (app.profile().cards['7x8'] || { seen: 0 }).seen;

async function tap(e) {
  const r = e.getBoundingClientRect();
  await cdp('Input.dispatchTouchEvent', { type: 'touchStart',
    touchPoints: [{ x: r.left + r.width / 2, y: r.top + r.height / 2 }] });
  await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(40);
}
const KEYS = { Enter: ['Enter', 13, '\r'], Backspace: ['Backspace', 8] };
async function press(key) {
  const [code, vk, text] = KEYS[key] || ['Digit' + key, 48 + Number(key), key];
  const base = { key, code, windowsVirtualKeyCode: vk };
  await cdp('Input.dispatchKeyEvent',
            text ? { type: 'keyDown', text, ...base } : { type: 'rawKeyDown', ...base });
  await cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(20);
}
async function touchDevice(width, height) {
  await cdp('Emulation.setDeviceMetricsOverride',
            { width, height, deviceScaleFactor: 1, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await sleep(150);
}
async function mouseDevice() {
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  await cdp('Emulation.clearDeviceMetricsOverride', {});
  await sleep(150);
}
const isTouch = () => matchMedia('(hover: none) and (pointer: coarse)').matches;

function ask78() {
  // What was just answered is not drawn again until other answers follow.
  app.session.recent.mul = [];
  // And a mastered card not at all.
  app.profile().cards['7x8'] = Object.assign(ML.newCard(), app.profile().cards['7x8'], { box: 1 });
  do app.nextQuestion(); while (app.session.task.key !== '7x8');
}
app.profile().settings.thresholdMs = 30000;
app.setRows([7, 8]);

/* ---- without touch everything stays as it was ---- */
ask78();
check('without touch there is no pad, only the one button',
      !isTouch() && !visible(digit(5)) && !visible(byId('pad-back')) && visible(byId('confirm')),
      'touch=' + isTouch());
{
  const before = seen(), id = asked();
  await press('5'); await press('6');
  const typed = answer(), held = asked() === id && seen() === before;
  await press('Enter');
  check('without touch the typed answer counts only with Enter',
        typed === '56' && held && seen() === before + 1 && asked() !== id,
        typed + ', held=' + held + ', seen ' + before + ' → ' + seen());
}

/* ---- switching over while a question waits ---- */
ask78();
{
  const before = snapshot(), id = asked(), started = app.session.startedAt;
  await touchDevice(360, 640);
  check('the emulated device really is a touch device', isTouch(), isTouch());
  check('the pad appears without touching card, question or clock',
        visible(digit(5)) && visible(byId('pad-back')) && snapshot() === before
          && asked() === id && app.session.startedAt === started,
        'pad=' + visible(digit(5)));
  check('the field only displays: read-only and without focus',
        byId('answer').readOnly && document.activeElement !== byId('answer'),
        document.activeElement.id);
}

/* ---- fingers ---- */
{
  const before = seen(), id = asked(), answers = app.profile().stats.totalAnswers;
  await tap(digit(5));
  const half = answer() === '5' && asked() === id;
  await tap(digit(6));
  check('the last digit of the right answer moves on by itself',
        half && asked() !== id && seen() === before + 1
          && app.profile().stats.totalAnswers === answers + 1 && !app.session.awaitingAck,
        'half=' + half + ', seen ' + before + ' → ' + seen());
  check('the next question starts with an empty field and no keyboard',
        answer() === '' && document.activeElement !== byId('answer'),
        '"' + answer() + '", focus: ' + document.activeElement.id);
}
ask78();
{
  const before = snapshot(), id = asked();
  await tap(byId('confirm'));
  check('OK on an empty field does nothing', snapshot() === before && asked() === id, answer());
  await tap(digit(5)); await tap(digit(4));
  check('a wrong number grades nothing yet',
        answer() === '54' && snapshot() === before && asked() === id, answer());
  await tap(byId('pad-back'));
  const back = answer(), count = seen();
  await tap(digit(6));
  check('it can be corrected with the back key', back === '5' && seen() === count + 1
          && asked() !== id && !app.session.awaitingAck, back);
}
ask78();
{
  const id = asked();
  await tap(digit(5)); await tap(digit(4)); await tap(byId('confirm'));
  const wrong = app.session.awaitingAck && app.profile().cards['7x8'].box === 0
    && byId('confirm').textContent === app.t('trainer.next');
  const before = snapshot();
  await tap(digit(5)); await tap(byId('pad-back')); await tap(byId('pad-back')); await press('6');
  check('OK grades the wrong number, and the keys rest until "continue"',
        wrong && answer() === '54' && snapshot() === before && asked() === id,
        'wrong=' + wrong + ', "' + answer() + '"');
  check('the solution on touch does not mention Enter',
        byId('feedback').textContent === app.t('trainer.wrongTouch', { expected: 56 })
        && !byId('feedback').textContent.includes('Enter'), byId('feedback').textContent);
  await tap(byId('confirm'));
  check('"continue" brings a new question with an empty field',
        !app.session.awaitingAck && asked() !== id && answer() === ''
          && snapshot() === before, asked());
}

/* ---- an attached keyboard ---- */
ask78();
{
  const id = asked(), before = seen();
  await press('5'); await press('4'); await press('Backspace');
  const text = answer();
  await press('6');
  check('an attached keyboard types and moves on as well',
        text === '5' && seen() === before + 1 && asked() !== id, text);
}
ask78();
{
  await press('5'); await press('4'); await press('Enter');
  const wrong = app.session.awaitingAck, id = asked();
  await press('Enter');
  check('Enter confirms and continues', wrong && !app.session.awaitingAck && asked() !== id,
        'wrong=' + wrong);
}
ask78();
{
  const before = snapshot();
  digit(4).focus();
  await press('Enter');
  check('Enter on a focused digit presses this digit once',
        answer() === '4' && snapshot() === before && !app.session.awaitingAck, answer());
  byId('confirm').focus();
  await press('Enter');
  check('Enter on the focused OK confirms once', app.session.awaitingAck, app.session.awaitingAck);
  byId('confirm').blur();
}
ask78();
{
  await tap(digit(5)); await press('4'); await press('Enter');
  check('a tapped key does not capture the Enter of the keyboard',
        app.session.awaitingAck && answer() === '54', answer());
}

/* ---- the menu ---- */
ask78();
{
  const before = snapshot(), id = asked();
  app.openMenu();
  await press('5'); await press('6'); await press('Enter');
  const untouched = answer() === '' && snapshot() === before && asked() === id;
  byId('profile-name').focus();
  await press('5'); await press('6'); await press('Backspace');
  const name = byId('profile-name').value;
  byId('profile-name').value = '';
  const r = digit(5).getBoundingClientRect();
  const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  app.closeMenu();
  check('behind the open menu nothing is typed, a profile name still is',
        untouched && name === '5' && answer() === '', 'untouched=' + untouched + ', name=' + name);
  check('the menu covers the pad', byId('menu').contains(top), top && top.id);
  check('closing the menu does not focus the field',
        document.activeElement !== byId('answer'), document.activeElement.id);
}

/* ---- the microphone and division ---- */
app.setSttActive(true);
await sleep(50);
ask78();
{
  const before = seen(), id = asked();
  await tap(digit(5)); await tap(digit(6));
  check('the pad works while the microphone is on', seen() === before + 1 && asked() !== id,
        before + ' → ' + seen());
}
app.setSttActive(false);
app.setModes(['div']);
app.nextQuestion();
{
  const key = app.session.task.key, id = asked();
  const count = () => app.profile().divCards[key].seen;
  const before = count();
  for (const d of String(app.session.expected)) await tap(digit(d));
  check('division moves on by itself', count() === before + 1 && asked() !== id,
        before + ' → ' + count());
}

/* ---- plus ---- */
app.setModes(['add']);
app.nextQuestion();
{
  const cards = JSON.stringify(app.profile().cards);
  const before = app.profile().practice.add ? app.profile().practice.add.answered : 0;
  for (const d of String(app.session.expected)) await tap(digit(d));
  const e = app.profile().practice.add;
  check('plus counts exactly one exercise and no card',
        e.answered === before + 1 && JSON.stringify(app.profile().cards) === cards,
        before + ' → ' + e.answered);
}

/* ---- the completion screen: `display` must not beat `hidden` ---- */
app.setModes(['mul']);
app.setRows([7]);
{
  const kept = JSON.stringify(app.profile().cards);
  for (const key of ML.selectedCardKeys(app.profile().settings)) {
    Object.assign(app.profile().cards[key], { box: 3, due: Date.now() + 1e9 });
  }
  app.nextQuestion();
  const shown = [];
  for (const [w, h] of [[360, 640], [667, 375]]) {
    await touchDevice(w, h);
    shown.push(visible(byId('trainer')) || visible(byId('pad')) || visible(digit(5)));
  }
  await press('5');
  check('the completion screen hides trainer and pad, upright and sideways',
        !byId('done').hidden && !shown.includes(true) && answer() === '', shown);
  app.profile().cards = JSON.parse(kept);
  app.setRows(ML.ALL_ROWS.slice());
  app.openMenu();
  app.closeMenu();
}

/* ---- everything fits, in the fullest state there is ---- */
app.setModes(['mul', 'div', 'add', 'sub']);
for (const language of ML.LANGUAGE_ORDER) {
  app.profile().settings.lang = language;
  app.applyLanguage();
  for (const [w, h] of [[320, 568], [360, 640], [667, 375], [768, 1024], [1024, 768]]) {
    await touchDevice(w, h);
    app.setSttActive(true);
    // The widest question, waiting for "continue" after the deadline.
    app.nextQuestion();
    app.session.task = ML.task('div', '10x10', language);
    app.session.currentKey = app.session.task.id;
    app.session.expected = 10;
    byId('trainer').classList.remove('no-clock');
    app.relabelQuestion();
    const place = () => digit(1).getBoundingClientRect().top;
    const before = place();
    app.submitAnswer(null, 1, undefined, true);
    const moved = place() - before;
    await sleep(60);

    const page = document.scrollingElement;
    const problems = [];
    if (moved !== 0) problems.push('pad moved by ' + moved);
    if (page.scrollHeight > h || page.scrollWidth > w) {
      problems.push('page is ' + page.scrollWidth + '×' + page.scrollHeight);
    }
    const parts = ['toolbar', 'question', 'timerbar', 'mic-status', 'answer', 'feedback',
                   'pad', 'progress'].map(byId);
    parts.forEach((e, i) => {
      const r = e.getBoundingClientRect();
      if (r.height === 0) problems.push(e.id + ' is not shown');
      if (r.top < 0 || r.left < 0 || r.bottom > h || r.right > w) problems.push(e.id + ' leaves the screen');
      if (e.scrollWidth > Math.ceil(r.width) && e.id !== 'answer') problems.push(e.id + ' is cut off');
      parts.slice(i + 1).forEach((other) => {
        const o = other.getBoundingClientRect();
        if (r.left < o.right - .5 && o.left < r.right - .5 && r.top < o.bottom - .5
            && o.top < r.bottom - .5) problems.push(e.id + ' overlaps ' + other.id);
      });
    });
    document.querySelectorAll('#pad button').forEach((key) => {
      const r = key.getBoundingClientRect();
      if (r.height < 44 || r.width < 44) problems.push('key ' + key.textContent + ' is too small');
      if (key.scrollWidth > key.clientWidth) problems.push(key.textContent + ' does not fit its key');
    });
    const question = byId('question').getBoundingClientRect();
    if (question.height > parseFloat(getComputedStyle(byId('question')).fontSize) * 1.6) {
      problems.push('the question wraps');
    }
    if (w > h && digit(1).getBoundingClientRect().left < question.right) {
      problems.push('the pad is not beside the question');
    }
    check(`everything fits on ${w}×${h} (${language})`, problems.length === 0, problems.join('; '));
    app.setSttActive(false);
  }
}

/* ---- four digits: 1000 ---- */
// Sets up one fixed question by feeding the draw: mode, section, the big number
// and the first part.
function drawFixed(rolls) {
  const real = Math.random, queue = rolls.slice();
  Math.random = () => (queue.length ? queue.shift() : 0.5);
  try { app.nextQuestion(); } finally { Math.random = real; }
}
app.setAddSections([1000]);
app.setModes(['add']);
drawFixed([0, 0, 0.9999, 0.5]);
{
  const task = app.session.task, was = app.profile().practice.add.correct;
  check('the fixed question is 500 + 500', task.key === '500+500' && task.expected === 1000, task.key);
  await tap(digit(1)); await tap(digit(0)); await tap(digit(0));
  const three = answer() === '100' && asked() === task.id;
  await tap(digit(0));
  check('the fourth digit of a result of 1000 grades at once as right',
        three && asked() !== task.id && app.profile().practice.add.correct === was + 1,
        'three=' + three + ', correct ' + was + ' → ' + app.profile().practice.add.correct);
  // An unanswered question whose result none of the typed prefixes matches.
  drawFixed([0, 0, 0.9999, 0.5]);
  const open = app.session.task.id, sofar = app.profile().practice.add.answered;
  for (const d of [1, 2, 3, 4, 5]) await tap(digit(d));
  check('a fifth digit is not accepted: exactly four remain, nothing is graded',
        answer() === '1234' && asked() === open && app.profile().practice.add.answered === sofar,
        answer());
}

/* ---- a long question stays on one line ---- */
// 320 px wide is the narrowest phone; 568×320 is the same phone on its side.
async function layout(width, height, touch) {
  if (touch) await touchDevice(width, height);
  else {
    await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
    await cdp('Emulation.setDeviceMetricsOverride',
              { width, height, deviceScaleFactor: 1, mobile: false });
    await sleep(150);
  }
}
function oneLine() {
  const q = byId('question'), range = document.createRange();
  range.selectNodeContents(q);
  const rects = [...range.getClientRects()], box = range.getBoundingClientRect();
  const size = parseFloat(getComputedStyle(q).fontSize), problems = [];
  if (box.height > size * 1.6) problems.push('wraps');
  if (box.left < 0 || box.right > innerWidth) problems.push(`leaves the screen (${Math.round(box.left)}..${Math.round(box.right)} of ${innerWidth})`);
  if (q.scrollWidth > q.clientWidth) problems.push('is cut off');
  // Fitting by a hair is not fitting: another font or a wider glyph wraps it.
  // The question stands alone in the width, or in the left column beside the pad.
  const sideways = innerWidth > innerHeight && matchMedia('(hover: none)').matches;
  const room = sideways ? byId('pad').getBoundingClientRect().left - 16 - innerWidth * 0.05
                        : innerWidth - 32;
  if (box.width > room * 0.9) problems.push(`has no room to spare (${Math.round(room)}px)`);
  if (document.documentElement.scrollWidth > innerWidth) problems.push('the page scrolls sideways');
  return { problems, size, rects: rects.length, width: Math.round(box.width) };
}
const SIZES = {};
for (const [width, height, touch] of [[320, 568, true], [568, 320, true], [320, 568, false],
                                      [320, 640, false]]) {
  await layout(width, height, touch);
  const label = `${width}×${height}${touch ? ' touch' : ''}`;
  for (const [mode, section, rolls, key] of [
    ['sub', 1000, [0, 0, 0.9999, 0.2455], '1000-246'],
    ['add', 1000, [0, 0, 0.835, 0.5482], '467+385'],
    ['sub', 1000, [0, 0, 0.9999, 0.9999], '1000-999'],
    ['sub', 100, [0, 0, 0.9999, 0.9999], '100-99'],
    ['add', 10, [0, 0, 0, 0], '1+1']
  ]) {
    app.setAddSections([section]);
    app.setModes([mode]);
    drawFixed(rolls);
    const got = app.session.task.key, r = oneLine();
    SIZES[label + ' ' + key] = r.size;
    check(`${key} stands in one line on ${label}`,
          got === key && r.problems.length === 0,
          `${got}: ${r.problems.join('; ')} (${r.size}px, ${r.width}px wide)`);
  }
  const small = SIZES[label + ' 1+1'], big = SIZES[label + ' 1000-246'];
  check(`short questions keep their size, long ones get a smaller one on ${label}`,
        byId('question').classList.contains('long') === false && big < small,
        `short ${small}px, long ${big}px`);
}
app.setModes(['mul']);
app.setRows([7, 8]);
await mouseDevice();

/* ---- and back to a mouse ---- */
app.nextQuestion();
{
  const before = snapshot(), id = asked();
  await mouseDevice();
  check('back on a mouse the field takes the keyboard again',
        !isTouch() && !visible(digit(5)) && !byId('answer').readOnly
          && document.activeElement === byId('answer')
          && snapshot() === before && asked() === id,
        'touch=' + isTouch() + ', focus: ' + document.activeElement.id);
}

return { checks };
