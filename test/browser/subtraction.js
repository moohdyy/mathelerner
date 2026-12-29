// Subtraction: practice without cards and without a clock, alone and in the mix.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML, probe = window.__probe;
const byId = (id) => document.getElementById(id);
const snapshot = () => JSON.stringify([app.profile().cards, app.profile().divCards]);
// A counter as stored, without the day.
const counted = (mode) => {
  const e = app.profile().practice[mode];
  return JSON.stringify({ answered: e.answered, correct: e.correct });
};
const barShown = () => byId('timerbar').offsetParent !== null
  && getComputedStyle(byId('timer-track')).visibility === 'visible';
const shown = (id) => byId(id).offsetParent !== null;

// Sets up one fixed question by feeding the draw: mode, section, first number,
// subtrahend. 52 − 17 within the section 21 to 100.
function drawFixed(rolls) {
  const real = Math.random, queue = rolls.slice();
  Math.random = () => (queue.length ? queue.shift() : 0.5);
  try { app.nextQuestion(); } finally { Math.random = real; }
}

app.profile().settings.thresholdMs = 1000;       // the overall deadline is 3000 ms
app.profile().settings.addSections = [100];
app.setModes(['sub']);
app.nextQuestion();

/* ---- a question reads as a difference ---- */
check('a subtraction question shows the minus sign',
      app.session.task.mode === 'sub' && byId('question').textContent === app.session.task.text
        && / \u2212 /.test(byId('question').textContent),
      byId('question').textContent);

/* ---- no card, no clock ---- */
{
  const before = snapshot();
  app.submitAnswer(app.session.expected, 500);
  app.submitAnswer(app.session.expected + 1, 500);
  byId('confirm').click();
  const id = app.session.task.id, still = app.clockRunning(), barHidden = !barShown();
  await sleep(3400);                             // longer than the overall deadline
  const same = app.session.task.id === id && !app.session.awaitingAck;
  check('minus never touches a card',
        snapshot() === before && counted('sub') === '{"answered":2,"correct":1}'
          && counted('add') === '{"answered":0,"correct":0}',
        counted('sub') + ' / ' + counted('add'));
  check('minus has no clock and no bar',
        !still && barHidden && same && !app.clockRunning()
          && byId('trainer').classList.contains('no-clock'),
        `clock=${still} bar hidden=${barHidden} same=${same}`);
}

/* ---- the line at the bottom and the menu ---- */
{
  app.setModes(['add', 'sub']);
  app.profile().practice.add = Object.assign(app.profile().practice.add, {
    day: app.profile().practice.sub.day, answered: 3, correct: 2 });
  app.render();
  const line = byId('progress').textContent;
  check('the line names plus and minus, joined',
        line === app.t('practice.add', { n: 3, correct: 2 }) + ' \u00b7 '
          + app.t('practice.sub', { n: 2, correct: 1 }), line);

  app.openMenu();
  const menuBoth = byId('practice-today').textContent;
  app.setModes(['sub']);
  const menuSub = byId('practice-today').textContent;
  app.setModes(['add']);
  const menuAdd = byId('practice-today').textContent;
  app.closeMenu();
  check('the menu has one line per chosen kind and none for the others',
        menuBoth.includes(app.t('practice.add', { n: 3, correct: 2 }))
          && menuBoth.includes(app.t('practice.sub', { n: 2, correct: 1 }))
          && menuSub === app.t('practice.sub', { n: 2, correct: 1 })
          && menuAdd === app.t('practice.add', { n: 3, correct: 2 }),
        [menuBoth, menuSub, menuAdd].join(' | '));
}

/* ---- the menu shows what fits ---- */
{
  app.setModes(['sub']);
  app.openMenu();
  const seen = [shown('add-settings'), shown('card-settings')].join();
  app.closeMenu();
  check('with minus alone the number range shows and the cards do not',
        seen === 'true,false', seen);
}

/* ---- the question said again is no answer ---- */
app.setModes(['sub']);
app.setSttActive(true);
await sleep(400);
drawFixed([0, 0, 0.39, 0.32]);
await sleep(300);
{
  const task = app.session.task, cards = snapshot(), n = counted('sub');
  check('the fixed question is 52 \u2212 17',
        task.mode === 'sub' && task.key === '52-17' && task.expected === 35, task.key);
  probe.rec._say(['52 minus 17'], true);
  await sleep(300);
  const waiting = app.session.task.id === task.id && counted('sub') === n;
  probe.rec._say(['35'], true);
  await sleep(300);
  check('"52 minus 17" is no answer, the following "35" is graded as right',
        waiting && counted('sub') === JSON.stringify({
          answered: JSON.parse(n).answered + 1, correct: JSON.parse(n).correct + 1 })
          && snapshot() === cards,
        `waiting=${waiting}, ${n} → ${counted('sub')}`);
}

/* ---- up to 1000 ---- */
{
  app.setAddSections([1000]);
  const bigger = { sub: 0, add: 0 };
  for (const m of ['sub', 'add']) {
    app.setModes([m]);
    for (let i = 0; i < 40; i++) {
      app.nextQuestion();
      const t = app.session.task, largest = m === 'sub' ? t.a : t.expected;
      if (largest > 100 && largest <= 1000 && t.b >= 1 && t.expected >= 1) bigger[m]++;
    }
  }
  check('with the section 1000 alone every question is above 100', bigger.sub === 40 && bigger.add === 40,
        JSON.stringify(bigger));
  app.setAddSections([100]);
  app.setModes(['sub']);
}

/* ---- the microphone hears nothing ---- */
async function failPass(error) {
  const rec = probe.rec;
  rec._fire('error', { error });
  rec._live = false;
  rec._fire('end');
  await sleep(30);
}
app.setSttActive(true);
await sleep(300);
app.nextQuestion();
await sleep(300);
{
  const id = app.session.task.id, before = counted('sub');
  for (let i = 0; i < 6; i++) await failPass('no-speech');
  check('six silences on minus leave the microphone on',
        app.stt.active && app.stt.started && app.session.task.id === id
          && counted('sub') === before,
        'active=' + app.stt.active + ': ' + byId('feedback').textContent);
}
app.setSttActive(false);

return { checks };
