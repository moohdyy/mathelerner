// A stored state with a missing threshold, a missing and a broken card.
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, p = app.profile();
check('a damaged state still asks questions', app.session.currentKey !== null,
      app.session.currentKey);
check('the healthy card keeps its box', p.cards['7x8'].box === 2, p.cards['7x8'].box);
check('all 100 cards are back', Object.keys(p.cards).length === 100 && p.cards['2x2'],
      Object.keys(p.cards).length);
check('the threshold is usable', app.thresholdMs() === window.ML.DEFAULT_THRESHOLD_MS,
      app.thresholdMs());
return { checks };
