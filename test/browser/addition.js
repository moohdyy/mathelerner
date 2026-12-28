// Addition: practice without cards and without a clock, alone and in the mix.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML, probe = window.__probe;
const byId = (id) => document.getElementById(id);
const snapshot = () => JSON.stringify([app.profile().cards, app.profile().divCards]);
// The counter as stored, without the day.
const counted = () => {
  const e = app.profile().practice.add;
  return JSON.stringify({ answered: e.answered, correct: e.correct });
};
const modeButton = (mode) => byId('mode-picker').querySelector(`button[data-mode="${mode}"]`);
const rangeButton = (n) => byId('range-picker').querySelector(`button[data-range="${n}"]`);

// One utterance at the level detector: loud, then quiet long enough for the
// hang time to elapse.
async function speakLevel(ms) {
  probe.level = 0.5;
  await sleep(ms);
  probe.level = 0.0;
  await sleep(700);
}

// The way a child does it: open the menu, change something, close it.
function inMenu(change) {
  app.openMenu();
  change();
  app.closeMenu();
}
// Draws until the question is of this kind.
function drawUntil(mode) {
  for (let i = 0; i < 200 && app.session.task.mode !== mode; i++) app.nextQuestion();
  return app.session.task.mode === mode;
}

app.profile().settings.thresholdMs = 1000;       // the overall deadline is 3000 ms

/* ---- the switch offers plus ---- */
app.openMenu();
modeButton('add')?.click();
if (app.modes().includes('add')) modeButton('mul').click();
app.closeMenu();
check('plus can be chosen in the menu',
      app.modes().join() === 'add' && app.session.task.mode === 'add'
        && byId('question').textContent === app.session.task.text,
      app.modes() + ': ' + byId('question').textContent);
app.setModes(['add']);
app.nextQuestion();

/* ---- no card, no clock ---- */
{
  const before = snapshot(), answers = app.profile().stats.totalAnswers;
  app.submitAnswer(app.session.expected, 500);
  app.submitAnswer(app.session.expected + 1, 500);
  const waits = app.session.awaitingAck
             && byId('feedback').textContent === app.ackFeedbackText();
  const line = byId('progress').textContent;
  byId('confirm').click();

  const id = app.session.task.id, still = app.clockRunning();
  const barHidden = byId('timerbar').offsetParent === null;
  await sleep(3400);                             // longer than the overall deadline
  const same = app.session.task.id === id && !app.session.awaitingAck;
  app.submitAnswer(app.session.expected);        // measured by itself: 3400 ms
  check('plus never touches a card',
        waits && snapshot() === before && counted() === '{"answered":3,"correct":2}'
          && app.profile().stats.totalAnswers === answers + 3,
        counted() + ', cards untouched=' + (snapshot() === before));
  check('a wrong plus answer is counted in the line at once',
        line === app.t('practice.today', { n: 2, correct: 1 }), line);

  app.setModes(['mul', 'add']);
  const drawn = drawUntil('mul');
  const runs = app.clockRunning(), barShown = byId('timerbar').offsetParent !== null;
  const both = byId('progress').textContent;
  drawUntil('add');
  check('plus has no clock, a card question in the mix has one',
        !still && barHidden && same && drawn && runs && barShown
          && !app.clockRunning() && byId('timerbar').offsetParent === null,
        `plus: clock=${still} bar hidden=${barHidden} same=${same};`
          + ` times: clock=${runs} bar shown=${barShown}`);
  check('the line joins cards and plus',
        both === app.t('trainer.progress', { n: ML.openCount(app.profile()), total: 100 })
          + ' · ' + app.t('practice.today', { n: 3, correct: 2 }), both);
}

/* ---- the page stays open past midnight ---- */
app.setModes(['add']);
app.nextQuestion();
{
  const kept = Object.assign({}, app.profile().practice.add);
  const real = Date.prototype.getDate, local = new Date(), two = (n) => String(n).padStart(2, '0');
  const day = (d) => local.getFullYear() + '-' + two(local.getMonth() + 1) + '-' + two(d);
  const today = real.call(local), next = today === 28 ? 27 : 28;
  Date.prototype.getDate = () => next;
  app.render();
  const empty = byId('progress').textContent;
  app.submitAnswer(app.session.expected);
  const entry = app.profile().practice.add;
  Date.prototype.getDate = real;
  check('the counter follows the local day while the page stays open',
        kept.day === day(today) && empty === app.t('practice.today', { n: 0, correct: 0 })
          && entry.day === day(next) && entry.answered === 1 && entry.correct === 1,
        kept.day + ' → ' + entry.day + ': ' + empty);
  app.profile().practice.add = kept;
}

/* ---- the microphone hears nothing ---- */
app.setSttActive(true);
await sleep(400);
app.nextQuestion();
await sleep(300);
{
  const id = app.session.task.id, before = counted(), cards = snapshot();
  await speakLevel(300);
  await sleep(app.STT_SETTLE_MS + 400);
  const asked = byId('feedback').textContent;
  const kept = app.session.task.id === id && counted() === before && !app.clockRunning();
  probe.rec._say([String(app.session.expected)], true);
  await sleep(100);
  check('plus with a silent recogniser asks again',
        asked === app.t('mic.notUnderstood') && kept && app.session.task.id !== id
          && counted() === '{"answered":4,"correct":3}' && snapshot() === cards,
        asked + '; kept=' + kept + '; ' + counted());
}
app.setSttActive(false);

/* ---- the number ranges ---- */
app.setAddRanges([100]);
app.nextQuestion();
{
  const before = counted(), first = app.session.expected;
  inMenu(() => app.setAddRanges([20]));
  const second = app.session.expected, id = app.session.task.id;
  inMenu(() => app.setAddRanges([20, 100]));
  check('a range change drops only a question outside of it',
        first > 20 && second <= 20 && app.session.task.id === id && counted() === before,
        first + ' → ' + second + ' → ' + app.session.expected + ', ' + counted());
}

/* ---- the menu ---- */
app.openMenu();
{
  const shown = (id) => byId(id).offsetParent !== null;
  const parts = (modes) => {
    app.setModes(modes);
    return [shown('card-settings'), shown('add-settings')].join();
  };
  const seen = [parts(['add']), parts(['mul']), parts(['mul', 'add'])].join(' / ');
  check('the menu shows only what fits the selection',
        seen === 'false,true / true,false / true,true', seen);
  check('the menu names the practice of today',
        byId('practice-today').textContent === app.t('practice.today', { n: 4, correct: 3 }),
        byId('practice-today').textContent);

  const before = counted(), cards = snapshot(), hiddenAtFirst = byId('ranges-note').hidden;
  rangeButton(20).click();
  const one = app.profile().settings.addRanges.join();
  rangeButton(100).click();
  const noted = !byId('ranges-note').hidden
             && byId('ranges-note').textContent === app.t('ranges.lastOne');
  const kept = app.profile().settings.addRanges.join();
  rangeButton(20).click();
  check('the last range cannot be switched off',
        hiddenAtFirst && one === '100' && kept === '100' && noted
          && app.profile().settings.addRanges.join() === '20,100' && byId('ranges-note').hidden
          && rangeButton(20).getAttribute('aria-pressed') === 'true',
        one + ' → ' + kept + ': ' + byId('ranges-note').textContent);
  check('a tap on a range changes neither counter nor card nor clock',
        counted() === before && snapshot() === cards && !app.clockRunning(), counted());
}
app.closeMenu();

/* ---- nothing left to learn ---- */
{
  const kept = JSON.stringify(app.profile().cards);
  for (const key of Object.keys(app.profile().cards)) {
    Object.assign(app.profile().cards[key], { box: ML.BOX_MASTERED, due: Date.now() + 1e9 });
  }
  app.setModes(['mul']);
  app.nextQuestion();
  const doneShown = !byId('done').hidden;
  inMenu(() => app.setModes(['mul', 'add']));
  const kinds = new Set();
  for (let i = 0; i < 20; i++) { kinds.add(app.session.task?.mode); app.nextQuestion(); }
  check('mastered cards hand over to plus',
        doneShown && byId('done').hidden && !byId('trainer').hidden && [...kinds].join() === 'add',
        'done before=' + doneShown + ', then ' + [...kinds]);
  app.profile().cards = JSON.parse(kept);
}

/* ---- two profiles ---- */
app.setModes(['add']);
app.nextQuestion();
app.openMenu();
{
  const select = byId('profile-select'), first = select.value;
  const shown = (id) => byId(id).offsetParent !== null;
  const state = () => [app.session.task.mode, app.modes().join('+'),
    shown('card-settings'), shown('add-settings'),
    modeButton('add').getAttribute('aria-pressed')].join();
  byId('profile-name').value = 'Zwei';
  byId('profile-add').click();                   // a new profile starts with "times"
  const second = state(), secondLine = byId('progress').textContent;
  select.value = first;
  select.dispatchEvent(new Event('change'));
  check('switching the profile switches the selection',
        second === 'mul,mul,true,false,false' && state() === 'add,add,false,true,true'
          && secondLine === app.t('trainer.progress', { n: 100, total: 100 })
          && byId('progress').textContent === app.t('practice.today', { n: 4, correct: 3 }),
        second + ' (' + secondLine + ') → ' + state() + ' (' + byId('progress').textContent + ')');
}
app.closeMenu();

return { checks };
