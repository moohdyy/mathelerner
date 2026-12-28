// Choosing between multiplication and division, and combining them.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML, probe = window.__probe;
const byId = (id) => document.getElementById(id);
const cards = (mode) => ML.cardsFor(app.profile(), mode);
const snapshot = () => JSON.stringify([cards('mul'), cards('div')]);
const lines = [];
const realLog = console.log;
console.log = function (...a) { lines.push(a.join(' ')); realLog.apply(console, a); };

// The way a child does it: open the menu, change the selection, close it.
function chooseInMenu(modes) {
  app.openMenu();
  app.setModes(modes);
  app.closeMenu();
}
// Masters every selected card of both modes, except the one given. Returns the
// way back.
function masterSelected(except) {
  const kept = JSON.stringify([cards('mul'), cards('div')]);
  for (const mode of ['mul', 'div']) {
    for (const key of ML.selectedCardKeys(app.profile().settings)) {
      if (key === except) continue;
      Object.assign(cards(mode)[key], { box: ML.BOX_MASTERED, due: Date.now() + 1e9 });
    }
  }
  return () => {
    const [mul, div] = JSON.parse(kept);
    Object.assign(cards('mul'), mul);
    Object.assign(cards('div'), div);
  };
}
const modeButton = (mode) => byId('mode-picker').querySelector(`button[data-mode="${mode}"]`);

/* ---- a division question on screen and in the cards ---- */
chooseInMenu(['div']);
{
  const task = app.session.task;
  const before = JSON.stringify(cards('mul'));
  const shown = byId('question').textContent;
  const id = app.session.currentKey;
  app.submitAnswer(app.session.expected, 500);
  check('division shows its sign and grades only its own cards',
        task.mode === 'div' && id === task.id
          && shown === ML.task('div', task.key, app.lang()).text
          && cards('div')[task.key].box === 1 && JSON.stringify(cards('mul')) === before,
        shown + ' → box ' + cards('div')[task.key].box);
}

/* ---- a language change reaches the waiting question ---- */
{
  const task = app.session.task, language = byId('language'), was = app.lang();
  const other = was === 'de' ? 'en' : 'de';
  app.openMenu();
  language.value = other;
  language.dispatchEvent(new Event('change'));
  const want = ML.task('div', task.key, other);
  check('a language change swaps the division sign of the waiting question',
        want.text !== task.text && byId('question').textContent === want.text
          && app.session.task.spoken === want.spoken && app.session.currentKey === task.id,
        task.text + ' → ' + byId('question').textContent);
  language.value = was;
  language.dispatchEvent(new Event('change'));
  app.closeMenu();
}

/* ---- both together ---- */
chooseInMenu(['mul', 'div']);
{
  const seen = { mul: 0, div: 0 };
  for (let i = 0; i < 40; i++) { app.nextQuestion(); seen[app.session.task.mode]++; }
  check('both modes come up when both are chosen', seen.mul > 0 && seen.div > 0,
        JSON.stringify(seen));
}

/* ---- the waiting question after a change ---- */
app.setModes(['mul']);
app.nextQuestion();
{
  const before = snapshot(), id = app.session.task.id;
  chooseInMenu(['mul', 'div']);
  check('adding a mode keeps the waiting question', app.session.task.id === id,
        id + ' → ' + app.session.task.id);
  chooseInMenu(['div']);
  check('dropping a mode drops its waiting question ungraded',
        app.session.task.mode === 'div' && snapshot() === before,
        id + ' → ' + app.session.task.id);
}

/* ---- both modes share the card key, a late result must not ---- */
app.setModes(['mul']);
app.setRows([7]);
const restoreShared = masterSelected('7x7');      // so that both modes ask 7x7
app.nextQuestion();
app.setSttActive(true);
await sleep(50);
{
  const old = probe.rec, before = snapshot(), from = lines.length, id = app.session.task.id;
  chooseInMenu(['div']);
  await sleep(50);
  old._say(['49'], true);
  await sleep(50);
  check('a late result of the old mode grades nothing',
        id === '7x7' && app.session.task.key === '7x7' && app.session.task.mode === 'div'
          && probe.rec !== old && snapshot() === before
          && !lines.slice(from).some(l => l.includes('graded:')),
        lines.slice(from).join(' / '));
}
app.setSttActive(false);
restoreShared();
app.setRows(ML.ALL_ROWS.slice());

/* ---- a mistake that is still shown ---- */
app.setModes(['mul']);
app.nextQuestion();
{
  app.submitAnswer(app.session.expected + 1, 500);
  chooseInMenu(['div']);
  const waits = app.session.awaitingAck && app.session.task.mode === 'mul'
             && byId('feedback').textContent === app.ackFeedbackText();
  const text = byId('feedback').textContent;
  byId('confirm').click();
  check('a standing mistake survives the change',
        waits && !app.session.awaitingAck && app.session.task.mode === 'div',
        text + ' → ' + app.session.task.id);
}

/* ---- the completion screen ---- */
app.setModes(['mul']);
app.setRows([7]);
{
  const restore = masterSelected();
  Object.assign(cards('div')['7x7'], { box: 0, due: 0 });     // division has one left
  app.nextQuestion();
  const doneShown = !byId('done').hidden && app.session.task === null;
  chooseInMenu(['mul', 'div']);
  check('the done screen gives way when a mode is added',
        doneShown && byId('done').hidden && app.session.currentKey !== null,
        'done shown before=' + doneShown + ', question after=' + app.session.currentKey);
  restore();
}
app.setRows(ML.ALL_ROWS.slice());

/* ---- a change while a question is being read ---- */
app.setModes(['mul']);
byId('tts-toggle').click();                        // unlocks and switches on
await sleep(50);
{
  probe.holdSpeech = true;
  app.nextQuestion();
  const from = probe.spoken.length;
  chooseInMenu(['div']);
  await sleep(50);                                 // the cancelled one reports late
  const read = probe.spoken.slice(from), stopped = app.session.startedAt === 0;
  probe._finishSpeech();
  await sleep(50);
  check('a change during a reading reads only the new question',
        read.length === 1 && read[0] === app.session.task.spoken
          && app.session.task.mode === 'div' && stopped && app.session.startedAt > 0,
        read.join(' / ') + ', clock stopped=' + stopped);
  probe.holdSpeech = false;
}
byId('tts-toggle').click();

/* ---- the picker ---- */
app.openMenu();
{
  const before = snapshot();
  const hiddenAtFirst = byId('modes-note').hidden;
  modeButton('div').click();
  check('the last mode cannot be switched off',
        hiddenAtFirst && app.modes().join() === 'div' && !byId('modes-note').hidden
          && byId('modes-note').textContent === app.t('modes.lastOne')
          && modeButton('div').getAttribute('aria-pressed') === 'true',
        app.modes() + ': ' + byId('modes-note').textContent);
  modeButton('mul').click();
  check('a tap adds the other mode and changes neither card nor clock',
        app.modes().join() === 'mul,div' && byId('modes-note').hidden
          && modeButton('mul').getAttribute('aria-pressed') === 'true'
          && snapshot() === before && !app.clockRunning(),
        app.modes());
}

/* ---- the grids ---- */
{
  const grids = () => [...document.querySelectorAll('#card-grids .card-grid')];
  const shape = () => grids().map(g => g.dataset.mode + ':' + g.querySelectorAll('.card').length);
  const both = shape().join();
  // Row 6, column 7 — the result and the divisor of 42 : 7.
  const cell = (g) => g.querySelectorAll('.card')[5 * 10 + 6];
  cell(grids()[0]).click();
  cell(grids()[1]).click();
  const line = (g) => String(g.querySelector('.card-detail')?.textContent);
  const detail = line(grids()[1]), other = line(grids()[0]);
  const selected = document.querySelectorAll('#card-grids .card.selected').length;
  const counted = byId('rows-count').textContent;
  modeButton('div').click();
  check('one grid per chosen card mode',
        both === 'mul:100,div:100' && shape().join() === 'mul:100'
          && detail.startsWith(ML.task('div', '6x7', app.lang()).text) && selected === 1
          && other === app.t('grid.hint'),
        both + ' → ' + shape() + '; ' + detail + '; selected=' + selected + '; other: ' + other);
  check('the counts cover all chosen card modes',
        counted === app.t('rows.count', { n: 200, total: 200 })
          && byId('rows-count').textContent === app.t('rows.count', { n: 100, total: 100 }),
        counted + ' → ' + byId('rows-count').textContent);
}

/* ---- a tap must not move the grids under the finger ----
   Measured with the longest sentence there is, on the narrowest phones. */
{
  const menu = byId('menu'), was = app.lang(), card = cards('mul')['10x10'];
  const kept = Object.assign({}, card);
  Object.assign(card, { box: ML.BOX_MASTERED, seen: 14, correct: 13, bestMs: 10500,
                        due: Date.now() + 30 * ML.DAY_MS });
  app.profile().settings.lang = 'de';
  app.setRows([2, 3]);
  app.setModes(['mul', 'div']);
  const moved = [];
  for (const width of [360, 320]) {
    menu.style.width = width + 'px';
    menu.style.padding = '6vh 18px';
    app.renderMenu();
    const [mul, div] = document.querySelectorAll('#card-grids .card-grid');
    const top = () => Math.round(div.getBoundingClientRect().top + menu.scrollTop);
    const at = [top()];
    mul.querySelectorAll('.card')[99].click();
    at.push(top());
    div.querySelectorAll('.card')[56].click();
    at.push(top());
    moved.push(width + ' px: ' + at.join(' → ') + (new Set(at).size === 1 ? '' : ' MOVED'));
  }
  menu.style.width = menu.style.padding = '';
  Object.assign(card, kept);
  app.profile().settings.lang = was;
  app.setRows(ML.ALL_ROWS.slice());
  app.setModes(['mul']);
  check('a tap leaves the division grid where it was', !moved.join().includes('MOVED'),
        moved.join('; '));
}

/* ---- the slowest list ---- */
{
  cards('div')['6x7'].bestMs = 9000;
  const text = ML.task('div', '6x7', app.lang()).text;
  app.renderStats();
  const without = byId('stats').textContent.includes(text);
  app.setModes(['mul', 'div']);
  check('the slowest list covers the chosen modes only',
        !without && byId('stats').textContent.includes(text), byId('stats').textContent);
}
app.closeMenu();

/* ---- free practice across both modes ---- */
app.setRows([7]);
{
  const restore = masterSelected();
  app.nextQuestion();
  const doneShown = !byId('done').hidden;
  byId('freeplay').click();
  const before = snapshot(), seen = { mul: 0, div: 0 };
  for (let i = 0; i < 40; i++) {
    seen[app.session.task.mode]++;
    if (i % 2) { app.submitAnswer(app.session.expected, 500); continue; }
    app.submitAnswer(app.session.expected + 1, 500);
    byId('confirm').click();
  }
  check('free practice across both modes grades nothing',
        doneShown && seen.mul > 0 && seen.div > 0 && snapshot() === before,
        JSON.stringify(seen));
  restore();
}
app.setRows(ML.ALL_ROWS.slice());

/* ---- a standing division mistake through a language change ---- */
app.setModes(['div']);
app.nextQuestion();
{
  const id = app.session.task.id, key = app.session.task.key;
  const language = byId('language'), was = app.lang(), other = was === 'de' ? 'en' : 'de';
  app.submitAnswer(app.session.expected + 1, 500);
  const before = snapshot();
  app.openMenu();
  language.value = other;
  language.dispatchEvent(new Event('change'));
  app.closeMenu();
  check('a language change keeps a standing division mistake',
        app.session.awaitingAck && app.session.currentKey === id && snapshot() === before
          && byId('question').textContent === ML.task('div', key, other).text
          && byId('feedback').textContent
             === ML.t(other, 'trainer.wrong', { expected: app.session.expected }),
        byId('question').textContent + ' / ' + byId('feedback').textContent);
  app.openMenu();
  language.value = was;
  language.dispatchEvent(new Event('change'));
  app.closeMenu();
  byId('confirm').click();
}

/* ---- two profiles with different selections ---- */
app.openMenu();
{
  const select = byId('profile-select'), first = select.value;
  const state = () => app.session.task.mode + '|' + app.modes().join()
    + '|' + ['mul', 'div'].map((m) => modeButton(m).getAttribute('aria-pressed')).join()
    + '|' + [...document.querySelectorAll('#card-grids .card-grid')].map((g) => g.dataset.mode)
    + '|' + (byId('question').textContent === app.session.task.text);
  byId('profile-name').value = 'Zwei';
  byId('profile-add').click();                     // a new profile starts with "times"
  const second = state();
  select.value = first;
  select.dispatchEvent(new Event('change'));
  check('a profile switch brings its own kind of question and menu',
        second === 'mul|mul|true,false|mul|true' && state() === 'div|div|false,true|div|true',
        second + ' → ' + state());
}
app.closeMenu();

/* ---- the question said again before the answer ---- */
async function speakLevel(ms) {
  probe.level = 0.5;
  await sleep(ms);
  probe.level = 0.0;
  await sleep(700);                                // hang time 400 ms + slack
}
app.setModes(['div']);
do app.nextQuestion();                             // one that does not hold its result
while ([app.session.task.a, app.session.task.b].includes(app.session.expected));
app.setSttActive(true);
await sleep(400);
app.session.startedAt = Date.now();
app.rearmDeadline();
{
  const task = app.session.task, expected = app.session.expected;
  Object.assign(cards('div')[task.key], { box: 1 });
  const before = snapshot(), from = lines.length, start = app.session.startedAt;
  await speakLevel(300);
  probe.rec._say([task.spoken], true);
  await sleep(800);
  const untouched = snapshot() === before && app.session.currentKey === task.id
    && !app.session.awaitingAck && !lines.slice(from).some(l => l.includes('graded:'));
  check('the question said again grades nothing', untouched,
        task.spoken + ': ' + lines.slice(from).join(' / '));
  const answerFrom = Date.now() - start;
  await speakLevel(300);
  probe.rec._say([String(expected)], true);
  await sleep(50);
  const graded = /graded: (\d+) .*, (\d+) ms of/.exec(
    lines.slice(from).filter(l => l.includes('graded:')).pop() || '');
  check('the answer after it is graded, timed from its own end',
        graded && +graded[1] === expected && +graded[2] > answerFrom
          && cards('div')[task.key].box === 2,
        (graded && graded[0]) + ', answer began at ' + answerFrom + ' ms, box '
          + cards('div')[task.key].box);
}
app.setSttActive(false);

return { checks };
