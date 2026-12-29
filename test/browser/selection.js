// Choosing by tapping: rows, hard ones only, kinds of exercise and the sections
// of plus — what a tap does, how it looks and what it must leave alone.
const checks = [];
const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: String(detail) });
const app = window.__app, ML = window.ML;
const byId = (id) => document.getElementById(id);
const settings = () => app.profile().settings;
const row = (n) => byId('row-picker').querySelector(`button[data-row="${n}"]`);
const section = (n) => byId('range-picker').querySelector(`button[data-range="${n}"]`);
const mode = (m) => byId('mode-picker').querySelector(`button[data-mode="${m}"]`);
const pickers = ['mode-picker', 'range-picker', 'row-picker'];
const buttons = () => pickers.flatMap((id) => [...byId(id).querySelectorAll('button')]);
const pressed = (id) => [...byId(id).querySelectorAll('button[aria-pressed="true"]')]
  .map((b) => b.dataset.row || b.dataset.range || b.dataset.mode).join();
const untouched = () => JSON.stringify([app.profile().cards, app.profile().divCards,
  app.profile().practice, app.profile().stats]);
const resting = () => document.querySelectorAll('#card-grids .card.resting').length;

/* ---- everything on at first, a tap picks ---- */
app.openMenu();
['div', 'add'].forEach((m) => mode(m).click());
check('at first "all" is on for the rows, the sections stop at 100 and 1000 is off',
      pressed('row-picker') === 'all' && pressed('range-picker') === '10,20,100'
        && pressed('mode-picker') === 'mul,div,add',
      [pressed('row-picker'), pressed('range-picker'), pressed('mode-picker')].join(' / '));
section(1000).click();
check('a tap on 1000 makes the sections "all"',
      pressed('range-picker') === 'all' && settings().addSections.join() === '10,20,100,1000',
      pressed('range-picker') + ' / ' + settings().addSections.join());
section(1000).click();
check('and from "all" the next tap on 1000 leaves 1000 alone',
      pressed('range-picker') === '1000' && settings().addSections.join() === '1000',
      pressed('range-picker'));
app.setAddSections([10, 20, 100]);
{
  const before = untouched(), seen = [];
  for (const n of [7, 8, 7, 8, 'hard', 7, 'all', 'all']) {
    row(n).click();
    seen.push(pressed('row-picker'));
  }
  check('tapping the numbers selects them',
        seen.join(' / ') === '7 / 7,8 / 8 / all / hard / 7 / all / all', seen.join(' / '));
  check('and grades nothing and starts no clock', untouched() === before && !app.clockRunning(),
        app.clockRunning());
  for (let n = 1; n <= 10; n++) row(n).click();
  check('every number tapped one by one is "all" again',
        pressed('row-picker') === 'all' && settings().rows.length === 10, pressed('row-picker'));
}

/* ---- grid, counts and hint follow the one rule ---- */
{
  const state = () => [resting(), document.querySelectorAll('.card-grid[data-mode=mul] thead .on').length,
    byId('rows-count').textContent === app.t('rows.count', { n: ML.openTotal(app.profile()), total: 200 }),
    byId('rows-hint').textContent === app.t(settings().rowsHard ? 'rows.hintHard' : 'rows.hint')].join();
  row(7).click();
  const seven = state();
  row('hard').click();
  const hard = state(), hardTotal = ML.openTotal(app.profile());
  row('all').click();
  check('grid, headings, count and hint follow the selection',
        seven === '162,1,true,true' && hard === '128,6,true,true' && hardTotal === 72
          && state() === '0,10,true,true',
        [seven, hard, state()].join(' / '));
}

/* ---- the look agrees with aria-pressed, in every group ---- */
{
  const page = getComputedStyle(byId('menu')).backgroundColor;
  const text = getComputedStyle(byId('menu')).color;
  const wrong = () => buttons().filter((b) => {
    const on = b.getAttribute('aria-pressed') === 'true';
    const style = getComputedStyle(b), mark = getComputedStyle(b, '::before');
    const ticked = mark.content.includes('✓') && mark.visibility === 'visible';
    const filled = style.backgroundColor === text && style.color === page;
    const open = style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.color === text
              && style.borderStyle === 'solid';
    return on ? !(ticked && filled) : ticked || !open;
  }).map((b) => b.textContent);
  const sizes = () => buttons().map((b) => {
    const r = b.getBoundingClientRect();
    return [r.width, r.height, Math.round(r.left)].join('x');
  });
  const small = buttons().filter((b) => b.offsetWidth < 44 || b.offsetHeight < 44);
  const at = [wrong()], first = sizes();
  row(7).click(); row(10).click(); section(10).click(); mode('div').click();
  at.push(wrong());
  const second = sizes();
  row('hard').click(); section(20).click();
  at.push(wrong());
  const third = sizes();
  check('tick and fill agree with aria-pressed', at.every((w) => w.length === 0),
        JSON.stringify(at));
  check('no button changes its size or its place',
        first.join() === second.join() && second.join() === third.join(), first.join(' '));
  check('every button is big enough for a finger', small.length === 0 && buttons().length === 21,
        small.map((b) => b.textContent) + ' of ' + buttons().length);
  row('all').click(); section('all').click(); mode('div').click();
}

/* ---- the keyboard focus stays on the tapped button ---- */
{
  const lost = [];
  for (const b of [row(7), row('hard'), row('all'), section(10), section('all'),
                   mode('div'), mode('div')]) {
    b.focus();
    b.click();
    if (document.activeElement !== b || !b.isConnected) lost.push(b.textContent);
  }
  check('the focus stays on the tapped button', lost.length === 0, 'lost on: ' + lost);
}

/* ---- a language change reaches the buttons ---- */
{
  const language = byId('language'), was = app.lang();
  language.value = was === 'de' ? 'en' : 'de';
  language.dispatchEvent(new Event('change'));
  check('a language change relabels the buttons',
        row('all').textContent === ML.t(language.value, 'rows.all')
          && row('hard').textContent === ML.t(language.value, 'rows.hard')
          && row(7).getAttribute('aria-label') === ML.t(language.value, 'rows.rowLabel', { n: 7 })
          && section(10).textContent === ML.t(language.value, 'range.10')
          && section(1000).textContent === ML.t(language.value, 'range.1000')
          && mode('div').textContent === ML.t(language.value, 'mode.div'),
        row('all').textContent + ', ' + section(10).textContent);
  language.value = was;
  language.dispatchEvent(new Event('change'));
}

/* ---- the waiting question ---- */
app.setModes(['mul']);
app.closeMenu();
{
  for (let i = 0; i < 500 && app.session.task.key !== '7x2'; i++) app.nextQuestion();
  const before = untouched(), at = [app.session.task.key];
  app.openMenu(); row(7).click(); app.closeMenu();
  at.push(app.session.task.key);
  app.openMenu(); row('hard').click(); app.closeMenu();
  at.push(app.session.task.key);
  check('a change drops the waiting question only when it no longer fits',
        at[0] === '7x2' && at[1] === '7x2' && at[2] !== '7x2'
          && ML.questionSelected(app.session.task, settings()) && untouched() === before
          && app.clockRunning(),
        at.join(' → '));
}

/* ---- another profile brings its own selection ---- */
app.openMenu();
{
  const select = byId('profile-select'), first = select.value;
  byId('profile-name').value = 'Zwei';
  byId('profile-add').click();
  const fresh = pressed('row-picker');
  select.value = first;
  select.dispatchEvent(new Event('change'));
  check('a profile switch brings its own selection',
        fresh === 'all' && pressed('row-picker') === 'hard', fresh + ' → ' + pressed('row-picker'));
}
app.closeMenu();

return { checks };
