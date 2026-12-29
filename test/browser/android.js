// Android hands the microphone to one listener only. Measured on a phone: with
// a second stream open the recogniser reported 'audiostart' and then nothing at
// all, without it every word arrived. The page therefore has to do without the
// level detector there — and still notice an utterance that gets lost.
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, probe = window.__probe;
const lines = [];
const realLog = console.log;
console.log = function (...a) { lines.push(a.join(' ')); realLog.apply(console, a); };
const since = (n) => lines.slice(n).join(' / ') || '(nothing logged)';

app.setSttActive(true);
await sleep(500);
check('no second microphone stream on Android',
      probe.openStreams === 0 && app.stt.active, 'open streams=' + probe.openStreams);

/* ---- the time runs up to the first result, not up to the final one ---- */
app.nextQuestion();
await sleep(400);
{
  const n = lines.length, value = String(app.session.expected);
  const start = app.session.startedAt;
  probe.rec._say([value], false);
  const heard = Date.now() - start;
  await sleep(1500);
  probe.rec._say([value], true);
  await sleep(200);
  const m = /graded: (\d+) .*, (\d+) ms of/.exec(since(n));
  check('an answer is graded with the time of its first result',
        m && m[1] === value && Math.abs(+m[2] - heard) < 200,
        'first result at ' + heard + ' ms; ' + since(n));
}

/* ---- a swallowed answer: speech starts, then nothing ever comes ---- */
app.nextQuestion();
await sleep(400);
{
  const n = lines.length, key = app.session.task.key;
  app.profile().cards[key].box = 3;
  probe.rec._fire('speechstart');
  await sleep(app.STT_SETTLE_MS + 500);
  check('a swallowed answer is reported and costs no box',
        since(n).includes('asking again') && !since(n).includes('graded:')
          && app.profile().cards[key].box === 3, since(n));
}

/* ---- the same on plus, where no deadline would ever report it ---- */
app.setModes(['add']);
app.nextQuestion();
await sleep(400);
{
  const n = lines.length;
  probe.rec._fire('speechstart');
  await sleep(app.STT_SETTLE_MS + 500);
  check('a swallowed answer is reported on plus too',
        app.session.task.mode === 'add' && since(n).includes('asking again'), since(n));
}
app.setSttActive(false);
console.log = realLog;
return { checks };
