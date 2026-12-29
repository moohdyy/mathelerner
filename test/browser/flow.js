// Questions, menu and reading out — everything around the recogniser.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML, probe = window.__probe;
const cards = () => app.profile().cards;
const snapshot = () => JSON.stringify(cards());
const lines = [];
const realLog = console.log;
console.log = function (...a) { lines.push(a.join(' ')); realLog.apply(console, a); };

/* ---- the completion screen gives way to newly selected rows ---- */
app.setRows([7]);
for (const key of ML.selectedCardKeys(app.profile().settings)) {
  Object.assign(cards()[key], { box: 3, due: Date.now() + 1e9 });
}
app.nextQuestion();
const doneShown = !document.getElementById('done').hidden;
app.openMenu();
app.setRows([6, 7]);
app.closeMenu();
check('rows added on the completion screen bring a question',
      doneShown && app.session.currentKey !== null && document.getElementById('done').hidden,
      'done shown before=' + doneShown + ', question after=' + app.session.currentKey);

/* ---- the slowest list names only questions that are being asked ---- */
cards()['2x2'].bestMs = 9000;
app.renderStats();
check('a resting question is not listed among the slowest open ones',
      !document.getElementById('stats').textContent.includes('2 × 2'),
      document.getElementById('stats').textContent);
app.setRows(ML.ALL_ROWS.slice());

/* ---- reading out: the microphone stays shut while a question is read ---- */
document.getElementById('tts-toggle').click();     // unlocks and switches on
await sleep(50);
app.setSttActive(true);
await sleep(50);
probe.holdSpeech = true;
app.nextQuestion();
app.submitAnswer(app.session.expected, 500);       // typed while still being read
await sleep(800);                                  // the cancelled one reports late, the ping is over
check('a cancelled reading does not open the microphone into the next one',
      !app.stt.started && app.session.startedAt === 0,
      'listening=' + app.stt.started + ', startedAt=' + app.session.startedAt);
probe._finishSpeech();
await sleep(50);
check('the microphone opens once the question has been read',
      app.stt.started && app.session.startedAt > 0, 'listening=' + app.stt.started);

/* ---- a long reading is not cut off ---- */
// "977 minus 777" takes about five seconds at the speaking rate; the watchdog
// for an engine that never reports its end has to wait longer than that.
app.nextQuestion();
await sleep(5600);
check('past 5.5 s of speech the microphone is still shut and the clock stands',
      !app.stt.started && app.session.startedAt === 0,
      'listening=' + app.stt.started + ', startedAt=' + app.session.startedAt);
probe._finishSpeech();
await sleep(50);
check('and it opens when the long speech ends',
      app.stt.started && app.session.startedAt > 0, 'listening=' + app.stt.started);

/* ---- the menu during a reading ---- */
app.nextQuestion();
app.openMenu();
app.closeMenu();
await sleep(50);
check('the clock does not run while the question is still being read',
      app.session.startedAt === 0 && !app.clockRunning(),
      'startedAt=' + app.session.startedAt);
probe._finishSpeech();
await sleep(50);
check('and starts once it has been read', app.clockRunning(), app.session.startedAt);

app.openMenu();
let spoken = probe.spoken.length;
const name = document.getElementById('profile-name');
name.value = 'Zwei';
document.getElementById('profile-add').click();
app.profile().settings.tts = true;
document.getElementById('profile-select').dispatchEvent(new Event('change'));
await sleep(50);
check('nothing is read out behind the open menu', probe.spoken.length === spoken,
      probe.spoken.slice(spoken).join(' / '));
app.closeMenu();
await sleep(50);
check('the waiting question is read once the menu closes',
      probe.spoken.length === spoken + 1, probe.spoken.slice(spoken).join(' / '));
probe._finishSpeech();
await sleep(50);

/* ---- noise from before the question is not the child's end of speaking ---- */
app.nextQuestion();
probe.level = 0.5;                                 // the loudspeaker
await sleep(150);
probe.level = 0;
probe._finishSpeech();                             // clock starts inside the hang time
await sleep(1200);                                 // the child thinks
probe.rec._say(['x'], false);
probe.rec._say([String(app.session.expected)], true);
await sleep(50);
const graded = /, (\d+) ms of/.exec(lines.filter(l => l.includes('graded:')).pop() || '');
check('the measured time does not start from the app\'s own voice',
      graded && +graded[1] >= 1000, graded && graded[0]);
probe.holdSpeech = false;
app.profile().settings.tts = false;
app.nextQuestion();
await sleep(50);

/* ---- a deliberate stop grades nothing, whatever the engine reports ---- */
probe.quietAbort = true;
for (const [label, stop, resume] of [
  ['opening the menu', () => app.openMenu(), () => app.closeMenu()],
  ['switching the microphone off', () => app.setSttActive(false), () => app.setSttActive(true)]
]) {
  const before = snapshot();
  probe.rec._say([String(app.session.expected + 1)], false);   // still unfinished
  stop();
  await sleep(100);
  check(label + ' does not grade an unfinished utterance', snapshot() === before,
        lines.slice(-3).join(' / '));
  resume();
  await sleep(100);
}
probe.quietAbort = false;

/* ---- one microphone stream, however often the button is pressed ---- */
app.setSttActive(false);
probe.streamDelay = 200;
app.setSttActive(true);
app.setSttActive(false);
app.setSttActive(true);
await sleep(500);
check('hasty switching opens one stream only', probe.openStreams === 1, probe.openStreams);
app.setSttActive(false);
await sleep(50);
check('and switching off closes it', probe.openStreams === 0, probe.openStreams);

return { checks };
