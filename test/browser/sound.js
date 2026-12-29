// The two tones after an answer: heard only while reading out is on, and never
// in the way of the reading, the clock or the microphone.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, probe = window.__probe;
const ttsButton = document.getElementById('tts-toggle');
const take = () => probe.tones.splice(0).map(n => n.freq).join();
const PING = '988,1319', BUZZ = '330,233';
const wrong = () => app.submitAnswer(app.session.expected + 1, 500);
const right = () => app.submitAnswer(app.session.expected, 500);

/* ---- silent while reading out is off ---- */
right();
wrong();
app.nextQuestion();
check('no tone while reading out is off', probe.tones.length === 0, take());

/* ---- a stored setting without a gesture stays silent too ---- */
app.profile().settings.tts = true;
right();
check('no tone before the browser has been unlocked', probe.tones.length === 0, take());
app.profile().settings.tts = false;

/* ---- right: ping, then the question, then the microphone ---- */
ttsButton.click();
await sleep(50);
app.setSttActive(true);
await sleep(50);
probe.holdSpeech = true;
let spoken = probe.spoken.length;
right();
check('a right answer pings', probe.tones.map(n => n.freq).join() === PING,
      probe.tones.map(n => n.freq).join());
take();
await sleep(200);
check('the question waits for the ping, clock and microphone with it',
      probe.spoken.length === spoken && app.session.startedAt === 0 && !app.stt.started,
      'spoken=' + (probe.spoken.length - spoken) + ', startedAt=' + app.session.startedAt
      + ', listening=' + app.stt.started);
await sleep(600);
check('then it is read once, microphone still shut',
      probe.spoken.length === spoken + 1 && !app.stt.started && app.session.startedAt === 0,
      'spoken=' + (probe.spoken.length - spoken) + ', listening=' + app.stt.started);
probe._finishSpeech();
await sleep(50);
check('and the microphone opens after the reading',
      app.stt.started && app.session.startedAt > 0, app.stt.started);

/* ---- not understood is not a wrong answer ---- */
app.retryUnderstood();
check('a recognition failure stays silent', probe.tones.length === 0, take());
await sleep(50);

/* ---- wrong and time up: buzzer ---- */
wrong();
let heard = take();
check('a wrong answer buzzes', heard === BUZZ, heard);
app.nextQuestion();
await sleep(800);
probe._finishSpeech();
app.submitAnswer(null, 99999, app.thresholdMs(), true);
heard = take();
check('the expired deadline buzzes', heard === BUZZ, heard);
app.nextQuestion();
await sleep(800);
probe._finishSpeech();

/* ---- the menu opened during the ping ---- */
spoken = probe.spoken.length;
right();
app.openMenu();
await sleep(700);
check('nothing is read behind a menu opened during the ping',
      probe.spoken.length === spoken, probe.spoken.length - spoken);
app.closeMenu();
await sleep(50);
check('and the question is read once it closes',
      probe.spoken.length === spoken + 1, probe.spoken.length - spoken);
probe._finishSpeech();
await sleep(50);
take();

/* ---- reading out switched off during the ping ---- */
spoken = probe.spoken.length;
right();
ttsButton.click();
await sleep(700);
check('switching off during the ping cancels the reading and starts the clock',
      probe.spoken.length === spoken && app.session.startedAt > 0,
      'spoken=' + (probe.spoken.length - spoken) + ', startedAt=' + app.session.startedAt);
take();
ttsButton.click();
probe._finishSpeech();
await sleep(50);

/* ---- a blocked audio output costs the tone and nothing else ---- */
probe.audioState = 'suspended';
spoken = probe.spoken.length;
right();
check('without audio output the question is read at once',
      probe.tones.length === 0 && probe.spoken.length === spoken + 1,
      'tones=' + probe.tones.length + ', spoken=' + (probe.spoken.length - spoken));
probe.audioState = 'throws';
const answered = app.session.answered;
wrong();
check('a throwing audio engine does not stop the grading',
      app.session.awaitingAck && app.session.answered === answered + 1, app.session.answered);

return { checks };
