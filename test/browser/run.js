// Drives the page through headless Chrome over CDP. No dependency: the
// WebSocket is the one built into Node.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

// Without an argument the checks run against the worktree this file sits in —
// that is the normal case now that the harness lives in the repository.
const ROOT = process.argv[2] || path.resolve(__dirname, '..', '..');
const MOCKS = fs.readFileSync(path.join(__dirname, 'mocks.js'), 'utf8');

const SCENARIOS = [
  { file: 'scenario.js' },
  { file: 'flow.js' },
  { file: 'sound.js' },
  { file: 'modes.js' },
  { file: 'addition.js' },
  { file: 'subtraction.js' },
  { file: 'selection.js' },
  { file: 'pad.js' },
  { file: 'android.js', before: `
      Object.defineProperty(navigator, 'userAgent', { value:
        'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/152.0.0.0 Mobile' });` },
  { file: 'damaged.js', before: `
      localStorage.setItem('mathelerner.v1', JSON.stringify({
        version: 1, activeProfile: 'p1', profiles: { p1: {
          name: 'Test', created: 0,
          settings: { tts: false, stt: false, thresholdMs: null, lang: 'de' },
          stats: { sessions: 1, totalAnswers: 5 },
          cards: { '7x8': { box: 2, due: 0, refreshLevel: 0, seen: 4, correct: 3,
                            bestMs: 1500, lastMs: 1500 }, '2x2': null }
        } } }));` },
  { file: 'blocked.js', before: `
      Object.defineProperty(window, 'localStorage', {
        get() { throw new DOMException('denied', 'SecurityError'); } });` }
];

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, req.url === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, {
      'Content-Type': file.endsWith('.js') ? 'text/javascript' : 'text/html',
      'Cache-Control': 'no-store'
    }).end(data);
  });
});

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

// Chrome picks a free debugging port itself and writes it into its profile.
// Together with the free port of the server several runs — other worktrees,
// other sessions — can go on side by side without talking to each other's page.
async function cdpTargets(profileDir) {
  for (let i = 0; i < 60; i++) {
    try {
      const port = fs.readFileSync(path.join(profileDir, 'DevToolsActivePort'), 'utf8')
        .split('\n')[0];
      const r = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page');
      if (page) return page;
    } catch (e) { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('no CDP target');
}

function connect(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map();
  const consoleLines = [];
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.consoleAPICalled') {
      consoleLines.push(msg.params.args.map(a => a.value ?? a.description ?? '').join(' '));
    }
    // A scenario that needs real input or another device asks for it through
    // `__cdp` and gets the outcome through `__cdpDone` (see pad.js).
    if (msg.method === 'Runtime.bindingCalled') {
      const call = JSON.parse(msg.params.payload);
      send(call.method, call.params).then(() => null, (e) => e.message).then((error) =>
        send('Runtime.evaluate', {
          expression: `window.__cdpDone(${call.id}, ${JSON.stringify(error)})` }));
    }
  });
  const ready = new Promise(r => ws.addEventListener('open', r));
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const myId = ++id;
    pending.set(myId, (m) => m.error ? reject(new Error(method + ': ' + m.error.message))
                                     : resolve(m.result));
    ws.send(JSON.stringify({ id: myId, method, params }));
  });
  return { ready, send, consoleLines, close: () => ws.close() };
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-profile-'));
  const chrome = spawn('google-chrome', [
    '--headless=new', '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', `http://127.0.0.1:${server.address().port}/`
  ], { stdio: 'ignore' });

  let cdp;
  try {
    const target = await cdpTargets(profileDir);
    cdp = connect(target.webSocketDebuggerUrl);
    await cdp.ready;
    await cdp.send('Runtime.enable');
    await cdp.send('Runtime.addBinding', { name: '__cdp' });
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: MOCKS });
    const evaluate = async (expr) => {
      const r = await cdp.send('Runtime.evaluate', {
        expression: `(async () => { ${expr} })()`,
        awaitPromise: true, returnByValue: true
      });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description
                        || JSON.stringify(r.exceptionDetails));
      }
      return r.result.value;
    };

    // Every scenario gets a fresh page. `before` runs ahead of the page script
    // — that is the only moment at which a stored state can be damaged.
    const checks = [];
    for (const { file, before } of SCENARIOS) {
      const script = await cdp.send('Page.addScriptToEvaluateOnNewDocument',
                                    { source: before || '' });
      await evaluate('try { localStorage.clear(); } catch (e) {} window.__app = undefined;');
      await cdp.send('Page.reload', { ignoreCache: true });
      // Waiting for the page instead of sleeping a fixed span: on a cold Chrome
      // the old 1200 ms were not enough, and the run then failed with
      // "cannot read setSttActive of undefined" — a harness error that looks
      // exactly like a broken application.
      let ready = false;
      for (let i = 0; i < 100 && !ready; i++) {
        try { ready = await evaluate('return typeof window.__app === "object";'); }
        catch (e) { /* the reload tears the context down */ }
        if (!ready) await sleep(100);
      }
      let out;
      if (!ready) out = { checks: [{ name: 'the page starts', ok: false }] };
      else out = await evaluate(fs.readFileSync(path.join(__dirname, file), 'utf8'));
      console.log(file + '\n' + JSON.stringify(out, null, 2));
      checks.push(...out.checks);
      await cdp.send('Page.removeScriptToEvaluateOnNewDocument',
                     { identifier: script.identifier });
    }
    const bad = checks.filter(c => !c.ok);
    bad.forEach(c => console.log('FEHLER: ' + c.name + ' — ' + (c.detail || '')));
    console.log(bad.length === 0
      ? `\nALLE ${checks.length} PRUEFUNGEN BESTANDEN`
      : `\n${bad.length} VON ${checks.length} FEHLGESCHLAGEN`);
    process.exitCode = bad.length === 0 ? 0 : 1;
  } finally {
    if (cdp) cdp.close();
    // The profile is about 90 MB and /tmp usually lives in memory. Chrome keeps
    // writing until it is gone, so wait for that before deleting.
    if (chrome.exitCode === null && chrome.signalCode === null) {
      const gone = new Promise(r => chrome.once('exit', r));
      chrome.kill();
      await gone;
    }
    // Chrome's helper processes outlive it for a moment and still write: measured
    // as ENOTEMPTY in spite of maxRetries. A profile that stays behind must not
    // turn a green run into a hanging one, so this never throws.
    for (let i = 0; i < 25; i++) {
      try { fs.rmSync(profileDir, { recursive: true, force: true }); break; }
      catch (e) {
        if (i === 24) console.error('profile left behind: ' + profileDir + ' — ' + e.message);
        else await sleep(200);
      }
    }
    // server.close() only stops NEW connections; it waits for the open ones,
    // and one of Chrome's keep-alive sockets survives chrome.kill() long
    // enough to hold the process for ever. Measured: after the run the only
    // handle left is a single Socket, zero pending requests, and the run never
    // reaches its exit code. Every green run then looked like a failure,
    // because the only way out was to kill it from outside.
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();   // Node 18.2+
    }
    server.close();
  }
})().catch(e => { console.error('FEHLER:', e.message); process.exitCode = 2; });
