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
  const parked = Object.assign({}, cards('mul')['7x7']);
  Object.assign(cards('mul')['7x7'], { box: ML.BOX_MASTERED, due: Date.now() + 1e9 });
  app.nextQuestion();
  const doneShown = !byId('done').hidden && app.session.task === null;
  chooseInMenu(['mul', 'div']);
  check('the done screen gives way when a mode is added',
        doneShown && byId('done').hidden && app.session.currentKey !== null,
        'done shown before=' + doneShown + ', question after=' + app.session.currentKey);
  cards('mul')['7x7'] = parked;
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
  const detail = byId('card-detail').textContent;
  const selected = document.querySelectorAll('#card-grids .card.selected').length;
  const counted = byId('rows-count').textContent;
  modeButton('div').click();
  check('one grid per chosen card mode',
        both === 'mul:100,div:100' && shape().join() === 'mul:100'
          && detail.startsWith(ML.task('div', '6x7', app.lang()).text) && selected === 1,
        both + ' → ' + shape() + '; ' + detail + '; selected=' + selected);
  check('the counts cover all chosen card modes',
        counted === app.t('rows.count', { n: 200, total: 200 })
          && byId('rows-count').textContent === app.t('rows.count', { n: 100, total: 100 }),
        counted + ' → ' + byId('rows-count').textContent);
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

return { checks };
