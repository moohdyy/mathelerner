# Division und Addition — Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Trainer fragt neben Mal auch Geteilt (100 eigene Karten) und Plus (endlose Übung ohne Karten) ab, in beliebiger Kombination.

**Architecture:** `ML.pickQuestion()` zieht über alle gewählten Übungsarten, `ML.task()` beschreibt jede Aufgabe einheitlich; `index.html` rechnet und beschriftet nichts mehr selbst. Division nutzt Scheduler und Wertung unverändert auf einem eigenen Kartensatz. Addition kommt aus einem Generator und zählt nur einen Tageszähler.

**Tech Stack:** Reines JavaScript, `node --test`, Browser-Harness `test/browser/run.js`.

**Spec:** `docs/superpowers/specs/2026-12-28-division-addition-design.md`

## Global Constraints

- Nur `logic.js` und `index.html` werden ausgeliefert. Keine Abhängigkeit, keine `package.json`.
- `logic.js` fasst weder `window`, `document`, `localStorage`, `Date.now()` noch `Math.random()` an.
- `STATE_VERSION` bleibt 1. `profile.cards` enthält ausschließlich Mal-Karten.
- Gewertet wird allein in `submitAnswer`. Ein Moduswechsel wertet nichts.
- Bezeichner, Kommentare und Testnamen englisch; sichtbare Texte nur in `LOCALES`, deutsch mit echten Umlauten.
- Jeder Commit an `logic.js` oder `index.html` erhöht `ML.VERSION` genau einmal, auf den im Task genannten Wert.
- Vor jedem Commit grün: `node --test test/*.test.js` und `node test/browser/run.js`.
- Paket 1 (Task 1–2) im Worktree `division-addition`, Paket 2 (Task 3–4) in einem eigenen Worktree, abgezweigt vom fertigen Paket 1.

## Review Focus

1. Mal → Geteilt bei gleichem Kartenschlüssel `6x7`: Ein verspätetes Erkennungsergebnis der alten Aufgabe darf die neue nicht werten (Task 2).
2. Beschädigte oder unvollständige `divCards`: Die Seite lädt, heile Karten bleiben (Task 1).
3. Wechsel der Übungsart, während vorgelesen wird: Die alte Aufgabe verstummt, die neue wird erst nach dem Schließen des Menüs vorgelesen (Task 2).
4. Seite bleibt über Mitternacht offen: Der Plus-Zähler beginnt bei 0 (Task 3).
5. Profilwechsel auf ein Profil mit anderer Übungsart: Aufgabe, Menü und untere Zeile passen zum neuen Profil (Task 4).

---

## Paket 1 — Division

### Task 1: Aufgaben, Kartensatz und Auswahl in `logic.js`

**Files:** Modify `logic.js` · Create `test/modes.test.js` · Modify `test/storage.test.js`, `test/progress.test.js`, `test/i18n.test.js`

**Interfaces — Produces:**
- `ML.MODES = ['mul', 'div']`, `ML.CARD_MODES = ['mul', 'div']`
- `ML.normalizeModes(value) → string[]`: Reihenfolge von `MODES`, ohne Dubletten und Unbekanntes, leer oder kaputt heilt auf `['mul']`, immer ein neues Array
- `ML.toggleMode(modes, mode) → string[]`: letzte Übungsart bleibt stehen (wie `toggleRow`)
- `ML.task(mode, key, lang) → { id, mode, key, a, b, expected, text, spoken }`
- `ML.cardsFor(profile, mode) → Kartenobjekt`: `'div'` → `profile.divCards`, `'mul'` → `profile.cards`
- `ML.pickQuestion(profile, { now, recent, answered, refreshesShown, freeplay, rng }) → { mode, key, fromFreePlay } | null`; `recent` ist `{ mul: string[], div: string[] }`
- `ML.questionSelected(task, settings) → boolean`
- `ML.openTotal(profile) → number`: ausgewählte Karten mal gewählte Kartenarten
- `ML.cardViews(profile, now, lang, mode)`, `ML.cardView(card, key, now, lang, selected, mode)`; `mode` optional, Vorgabe `'mul'`
- `settings.modes`, `profile.divCards` in `newProfile` und `loadState`

`id` ist über alle Übungsarten eindeutig, `key` ist nur der Kartenschlüssel. Das ist nötig, weil `index.html` verspätete Erkennungsergebnisse am Schlüssel der Aufgabe aussortiert.

- [ ] **Step 1: Tests schreiben**

```js
// test/modes.test.js
test('a division task is the inverse of its card key', () => {
  assert.deepStrictEqual(ML.task('div', '6x7', 'de'),
    { id: '42:7', mode: 'div', key: '6x7', a: 42, b: 7, expected: 6,
      text: '42 : 7', spoken: '42 geteilt durch 7' });
  const en = ML.task('div', '6x7', 'en');
  assert.strictEqual(en.text, '42 ÷ 7');
  assert.strictEqual(en.spoken, '42 divided by 7');
});
test('a multiplication task keeps its key as id', () => {
  assert.deepStrictEqual(ML.task('mul', '1x7', 'de'),
    { id: '1x7', mode: 'mul', key: '1x7', a: 1, b: 7, expected: 7,
      text: '1 × 7', spoken: 'ein mal 7' });
});
test('ids never collide between or within the card modes', () => {
  const ids = ['mul', 'div'].flatMap((m) =>
    ML.ALL_CARD_KEYS.map((k) => ML.task(m, k, 'de').id));
  assert.strictEqual(new Set(ids).size, 200);
});
test('a broken mode selection heals to multiplication, the last one stays on', () => {
  for (const v of [undefined, null, 'div', [], ['x'], {}]) {
    assert.deepStrictEqual(ML.normalizeModes(v), ['mul']);
  }
  assert.deepStrictEqual(ML.normalizeModes(['div', 'mul', 'div']), ['mul', 'div']);
  assert.deepStrictEqual(ML.toggleMode(['mul'], 'div'), ['mul', 'div']);
  assert.deepStrictEqual(ML.toggleMode(['mul', 'div'], 'mul'), ['div']);
  assert.deepStrictEqual(ML.toggleMode(['div'], 'div'), ['div']);
});
```

Dazu für `pickQuestion`, je 2000 Züge mit `Math.random`:
  - `'a mixed selection asks every chosen mode about equally often'`: beide Arten, je zwischen 800 und 1200.
  - `'an unselected mode never comes up'`: nur `['div']`.
  - `'a finished mode leaves the field to the other'`: alle Mal-Karten auf Box 3 mit `due` in der Zukunft, beide gewählt → immer `div`, nie `null`.
  - `'with everything mastered there is null, and free practice draws from the selection'`: beide fertig → `null`; mit `freeplay: true` kommen beide Arten vor, `fromFreePlay === true`, nur Karten aus `settings.rows`.
  - `'recent questions are kept apart per mode'`: Reihen `[6, 7]`, `recent.mul = ['6x7']` → `div` darf `6x7` ziehen, `mul` nicht.

`questionSelected`: falsch, wenn die Übungsart fehlt oder ein Faktor nicht in `rows` ist; bei Division zählen Ergebnis und Teiler, nicht der Dividend.

In `test/storage.test.js`, mit den dort üblichen Storage-Attrappen:
  - `'a state without the new fields keeps its cards and gains division'`: Stand ohne `modes` und `divCards`, mit `cards['7x8'].box = 2`. Nach `loadState`: Box weiter 2, `settings.modes` gleich `['mul']`, `divCards` hat 100 Schlüssel, alle Box 0.
  - `'damaged division cards heal one by one'`: `divCards` mit `'6x7'` in Box 3, `'2x2': null`, `'3x3': { box: 'x' }`, `'4x4'` fehlt. Danach: `6x7` weiter Box 3, die anderen drei gleich `ML.newCard()`. Auch `divCards: 'kaputt'` ergibt 100 neue Karten.

In `test/progress.test.js`:
  - `'counters add up over the chosen card modes'`: `divCards['6x7'].box = 3`. Mit `['mul', 'div']`: `openCount` 199, `openTotal` 200, `boxDistribution` `[199, 0, 0, 1]`; mit `['mul']`: 100, 100, `[100, 0, 0, 0]`. Die `div`-View `6x7` beginnt mit `42 : 7`.

In `test/i18n.test.js`: `spokenDivision` und `divideSign` je Paket als vorhanden prüfen.

- [ ] **Step 2: Fehlschlag sehen** — `node --test test/*.test.js`, erwartet: die neuen Tests scheitern, die alten 212 bestehen.
- [ ] **Step 3: Umsetzen**
  - Pakete: `divideSign` (`':'` / `'÷'`), `spokenDivision(a, b)`; beide in `REQUIRED_LOCALE_FIELDS`. `spokenQuestion` bleibt unverändert.
  - `loadState`: `divCards` über das vorhandene `healCards`, ein fehlendes oder kaputtes Objekt vorher durch `{}` ersetzen.
  - `pickQuestion`: gleichverteilt eine der gewählten Arten losen, `pickNext` auf deren Karten; liefert es `null`, unter den restlichen weiterlosen.
  - `VERSION = '1.0.10'`.
- [ ] **Step 4: Beide Suiten grün**
- [ ] **Step 5: Commit** — `Division als eigener Kartensatz in der Logik`

### Task 2: Auswahl Mal / Geteilt in `index.html`

**Files:** Modify `index.html`, `logic.js` (Texte, Version), `test/browser/run.js`, `README.md`, `CLAUDE.md` · Create `test/browser/modes.js`

**Interfaces**
- Consumes: alles aus Task 1.
- Produces: `session.task` (Ergebnis von `ML.task` oder `null`), `session.currentKey === session.task.id`; `modes()`, `setModes(next)`, beide in `window.__app`. DOM: `#mode-picker` mit `button[data-mode]`, `#modes-note`, `#card-settings` um alles, was nur zu Karten gehört, `#card-grids` mit einem `.card-grid[data-mode]` je gewählter Kartenart.

- [ ] **Step 1: Browser-Prüfungen schreiben** in `test/browser/modes.js`, eingetragen in `SCENARIOS` von `run.js` (jede Datei bekommt eine frische Seite):
  - `'division shows its sign and grades only its own cards'`: `setModes(['div'])`, Menü auf und zu, richtige Antwort über `submitAnswer(session.expected, 500)`. `#question` gleich `session.task.text` der gestellten Aufgabe, `divCards[key].box` steigt auf 1, `JSON.stringify(cards)` unverändert.
  - `'both modes come up when both are chosen'`: 40 Aufgaben über `nextQuestion()`, beide Arten kommen vor.
  - `'dropping a mode drops its waiting question ungraded'`: Mal-Aufgabe offen, im Menü nur Geteilt, schließen. `session.task.mode === 'div'`, beide Kartensätze unverändert.
  - `'adding a mode keeps the waiting question'`: Mal-Aufgabe offen, Geteilt dazu, schließen → dieselbe `session.task.id`.
  - `'a late result of the old mode grades nothing'`: Mal-Erkenner festhalten, auf Geteilt wechseln, mit Reihe `[7]` denselben `key` `7x7` erzwingen, dann `_say([...], true)` auf dem alten Erkenner. Keine `graded:`-Zeile, Karten unverändert.
  - `'a standing mistake survives the change'`: falsche Mal-Antwort, nur Geteilt wählen, schließen. `awaitingAck` noch `true`, Lösungstext steht; nach `#confirm` kommt eine Geteilt-Aufgabe.
  - `'the done screen gives way when a mode is added'`: ausgewählte Mal-Karten auf Box 3 mit `due` in der Zukunft, Fertig-Bildschirm, Geteilt dazu, schließen. `#done` verborgen, `currentKey` nicht `null`.
  - `'a change during a reading reads only the new question'`: `__probe.holdSpeech`, Menü auf, wechseln, schließen. `__probe.spoken` endet mit `session.task.spoken`, `startedAt === 0` bis `_finishSpeech()`.
  - `'the last mode cannot be switched off'`: Klick auf den einzigen aktiven Knopf → Auswahl unverändert, `#modes-note` sichtbar.
  - `'one grid per chosen card mode'`: bei beiden Arten zwei Raster mit je 100 Zellen, bei einer Art eines; ein Tipp auf eine Divisionszelle nennt sie in der `.card-detail` ihres Rasters.

- [ ] **Step 2: Fehlschlag sehen** — `node test/browser/run.js`
- [ ] **Step 3: Aufgabenfluss umstellen**
  - `nextQuestion`: `ML.pickQuestion`, dann `session.task = ML.task(...)`; `expected`, Fragetext und Vorlesetext kommen daraus. Im Fertig-Zustand `session.task = null`. `refreshesShown` steigt weiter nur bei Karten in Box 3 außerhalb des freien Übens.
  - `submitAnswer`: wertet `ML.cardsFor(p, session.task.mode)[session.task.key]`. `session.recent[task.mode]` hält `task.key`, gekürzt auf `ML.RECENT_MEMORY`.
  - `readQuestion`: `session.task.spoken`. `relabelQuestion` bildet `session.task` in der neuen Sprache neu und setzt auch den Fragetext, denn das Divisionszeichen hängt an der Sprache.
  - `closeMenu`: `ML.questionSelected(session.task, settings)` ersetzt `cardInRows`.
  - `setModes`: speichern; bei geänderter Auswahl `recent` und `freeplay` zurücksetzen; `renderMenu()` und `render()`. Rührt weder Karte noch Uhr an.
  - `render()` und `renderStats`: Gesamtzahl aus `ML.openTotal`.
- [ ] **Step 4: Menü**
  - Auswahl als erster Eintrag unter „Einstellungen“, Knöpfe mit `aria-pressed`, `min-height: 2.75rem`, im Stil von `#row-picker` (Selektor mit `#menu`).
  - `#card-settings` und `#card-grids` müssen selbst `display: flex; flex-direction: column; gap: 1.4rem` und volle Breite tragen, sonst verlieren die Kinder ihren Abstand.
  - Je Raster eine Überschrift mit dem Namen der Übungsart, das Zeichen in der Ecke; nur eine Zelle ist über alle Raster hinweg gewählt. Unter dem Divisionsraster `grid.divHint`. Die Langsamste-Liste umfasst alle gewählten Kartenarten.
  - Texte de / en: `menu.modes` „Übungsarten“ / „Practice“, `mode.mul` „Mal“ / „Times“, `mode.div` „Geteilt“ / „Divide“, `modes.lastOne` „Mindestens eine Übungsart muss ausgewählt bleiben.“ / „At least one kind of practice has to stay selected.“, `grid.divHint` „Zeile: Ergebnis, Spalte: Teiler.“ / „Row: result, column: divisor.“, `menu.allCards` neu „Alle Aufgaben“ / „All questions“, `rows.count` mit `{total}` statt fester 100 in beiden Formen (Zahl und Gesamtzahl über alle gewählten Kartenarten).
  - `VERSION = '1.1.0'`.
- [ ] **Step 5: Beide Suiten grün**, dazu Bildschirmfotos des Menüs mit beiden Arten bei 360 px und 1280 px Breite: kein Überlauf, Raster vollständig (`scrollHeight` gegen `clientHeight`).
- [ ] **Step 6: Dokumente** — README: Division und Kombination in Idee und Bedienung, „Keine Division“ streichen, „Alle 100 Aufgaben“ anpassen. CLAUDE.md: Testzahl, Harness-Datei `modes.js`, Regel „`id` ist eindeutig, `key` nicht“, `divCards` getrennt von `cards`.
- [ ] **Step 7: Commit** — `Umkehraufgaben: Geteilt als zweite Übungsart`

---

## Paket 2 — Addition

### Task 3: Generator und Tageszähler in `logic.js`

**Files:** Modify `logic.js`, `index.html` (nur falls nötig, damit „Plus“ noch nicht erscheint), `test/modes.test.js`, `test/storage.test.js`, `test/i18n.test.js`

**Interfaces — Produces:**
- `ML.MODES = ['mul', 'div', 'add']`; `CARD_MODES` bleibt
- `ML.ADD_RANGES = [20, 100]`; `ML.normalizeAddRanges(value) → number[]` (heilt auf beide); `ML.toggleAddRange(ranges, n) → number[]` (letzter bleibt)
- `ML.addRangeOf(sum) → 20 | 100`: 20 bis einschließlich 20, sonst 100
- `ML.pickAddition({ ranges, recent, rng }) → '47+38'`
- `ML.task('add', '47+38', lang)`: `id` und `key` `'47+38'`, `text` `'47 + 38'`, `spoken` `'47 plus 38'`, `expected` 85
- `ML.pickQuestion` kennt `'add'`; `recent.add`; `ML.questionSelected` prüft dort `addRangeOf(expected)` gegen `settings.addRanges`
- `ML.countPractice(entry, { day, correct }) → { day, answered, correct }` (neues Objekt)
- `ML.practiceToday(entry, day) → { answered, correct }`
- `settings.addRanges`, `profile.practice.add`

- [ ] **Step 1: Tests schreiben**

```js
test('sums stay inside the chosen ranges and no summand is below one', () => {
  for (const [ranges, lo, hi] of [[[20], 2, 20], [[100], 21, 100], [[20, 100], 2, 100]]) {
    let min = Infinity, max = 0, small = 0;
    for (let i = 0; i < 5000; i++) {
      const t = ML.task('add', ML.pickAddition({ ranges, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= 1 && t.b >= 1);
      assert.strictEqual(t.expected, t.a + t.b);
      min = Math.min(min, t.expected); max = Math.max(max, t.expected);
      if (t.expected <= 20) small++;
    }
    assert.strictEqual(min, lo);
    assert.strictEqual(max, hi);
    if (ranges.length === 2) assert.ok(small > 2000 && small < 3000, 'both ranges equally often');
  }
});
test('a recent addition is not repeated', () => {
  const rolls = [0, 0, 0, 0, 0.5, 0.5];      // range, sum, summand: 1+1, then another
  const key = ML.pickAddition({ ranges: [20], recent: ['1+1'], rng: () => rolls.shift() });
  assert.notStrictEqual(key, '1+1');
});
test('a stuck rng still yields a question', () => {
  assert.strictEqual(ML.pickAddition({ ranges: [20], recent: ['1+1'], rng: () => 0 }), '1+1');
});
test('the daily counter starts over on a new day', () => {
  const e = ML.countPractice({ day: '2026-12-28', answered: 4, correct: 3 },
                             { day: '2026-12-28', correct: false });
  assert.deepStrictEqual(e, { day: '2026-12-28', answered: 5, correct: 3 });
  assert.deepStrictEqual(ML.practiceToday(e, '2026-12-29'), { answered: 0, correct: 0 });
  assert.deepStrictEqual(ML.countPractice(e, { day: '2026-12-29', correct: true }),
                         { day: '2026-12-29', answered: 1, correct: 1 });
});
```

Dazu:
  - `'three modes mix about equally'`: 3000 Züge, jede Art zwischen 800 und 1200.
  - `'with plus chosen the questions never run out'`: alle Karten gemeistert, `['mul', 'add']` → immer `add`, nie `null`, `fromFreePlay` falsch.
  - `'counters ignore plus'`: `['mul', 'add']` → `openTotal` 100; nur `['add']` → `openCount` und `openTotal` 0.
  - `test/storage.test.js`: Fehlendes oder kaputtes `practice` (`null`, `{ add: 'x' }`, `{ add: { day: 5, answered: NaN } }`) heilt auf `{ add: { day: '', answered: 0, correct: 0 } }`; `addRanges: [1000]` heilt auf `[20, 100]`; `cards` und `divCards` bleiben dabei unverändert.

- [ ] **Step 2: Fehlschlag sehen**
- [ ] **Step 3: Umsetzen** — je Versuch drei `rng()`-Aufrufe: Abschnitt, Summe, erster Summand aus `[1, Summe − 1]`; höchstens 20 Versuche gegen `recent`, danach den letzten nehmen. Paketfeld `spokenAddition(a, b)`, auch in `REQUIRED_LOCALE_FIELDS`. `VERSION = '1.1.2'`.
- [ ] **Step 4: Beide Suiten grün.** Das Menü bietet „Plus“ noch nicht an.
- [ ] **Step 5: Commit** — `Additionsaufgaben und Tageszähler in der Logik`

### Task 4: Plus in `index.html`

**Files:** Modify `index.html`, `logic.js` (Texte, Version), `test/browser/run.js`, `README.md`, `CLAUDE.md` · Create `test/browser/addition.js`

**Interfaces — Consumes:** alles aus Task 3, dazu `session.task`, `modes()`, `setModes()`, `#card-settings` aus Task 2. **Produces:** `setAddRanges(next)` in `window.__app`, DOM `#add-settings`, `#range-picker` mit `button[data-range]`, `#ranges-note`, `#practice-today`.

- [ ] **Step 1: Browser-Prüfungen schreiben** in `test/browser/addition.js`:
  - `'plus never touches a card'`: Schwelle 1000 ms, eine richtige, eine falsche Antwort und eine richtige nach mehr als der dreifachen Schwelle. `cards` und `divCards` unverändert, Zähler `{ answered: 3, correct: 2 }`.
  - `'plus has no clock, a card question in the mix has one'`: bei Plus `clockRunning()` `false`, `#timerbar` verborgen, nach mehr als der Gesamtfrist steht dieselbe Aufgabe; kommt in der Mischung eine Mal-Aufgabe, läuft die Uhr und der Balken ist sichtbar.
  - `'plus with a silent recogniser asks again'`: Mikrofon an, `speakLevel(300)` (aus `scenario.js` übernehmen) ohne Ergebnis, `STT_SETTLE_MS + 400` warten. Meldung in `#feedback`, Aufgabe unverändert; ein danach gesprochenes richtiges Ergebnis zählt.
  - `'a range change drops only a question outside of it'`: nur Plus, Aufgabe über 20 offen, nur `[20]`, schließen → `session.expected <= 20`, Zähler unverändert; danach `[20, 100]` → Aufgabe bleibt.
  - `'the menu shows only what fits the selection'`: nur Plus → `#card-settings` verborgen, `#add-settings` sichtbar; nur Mal umgekehrt; gemischt beide sichtbar.
  - `'the last range cannot be switched off'`: Auswahl unverändert, `#ranges-note` sichtbar.
  - `'mastered cards hand over to plus'`: Mal und Plus, alle Mal-Karten gemeistert → `#done` bleibt verborgen, Aufgabe ist Plus.
  - `'switching the profile switches the selection'`: zweites Profil auf Mal, erstes auf Plus; nach dem Wechsel passen `session.task.mode`, `#progress` und Menü.
- [ ] **Step 2: Fehlschlag sehen**
- [ ] **Step 3: Umsetzen**
  - `nextQuestion`: `#timerbar` bei `'add'` verbergen, sonst zeigen.
  - `clockRunning()`: zusätzlich `session.task.mode !== 'add'`.
  - `submitAnswer`: dritte Weiche vor `gradeAnswer`: bei `'add'` nur `ML.countPractice` und `stats.totalAnswers++`.
  - `localDay()`: `YYYY-MM-DD` aus lokalem Jahr, Monat, Tag, nicht über `toISOString()` (das wäre UTC).
  - `render()`: Kartenteil, wenn eine Kartenart gewählt ist, Plus-Teil, wenn Plus gewählt ist, verbunden mit ` · `. Auch nach einer falschen Plus-Antwort aktuell.
  - `setAddRanges`: speichern, Menü und Zeile neu zeichnen; rührt weder Zähler noch Uhr an.
  - Texte de / en: `mode.add` „Plus“ / „Plus“, `menu.ranges` „Zahlenraum für Plus“ / „Number range for plus“, `range.20` „bis 20“ / „up to 20“, `range.100` „20 bis 100“ / „20 to 100“, `ranges.lastOne` „Mindestens ein Zahlenraum muss ausgewählt bleiben.“ / „At least one range has to stay selected.“, `practice.today` „Plus heute: {n}, davon {correct} richtig“ / „Plus today: {n}, {correct} correct“.
  - `VERSION = '1.2.0'`.
- [ ] **Step 4: Beide Suiten grün**, Bildschirmfotos von Trainer (Plus) und Menü (alle drei Arten), 360 px und 1280 px.
- [ ] **Step 5: Dokumente** — README: Plus, Zahlenräume, Mischung, Zählung. CLAUDE.md: Testzahl, `addition.js`, Regeln „Plus wertet nie eine Karte“ und „Plus hat keine Uhr“.
- [ ] **Step 6: Commit** — `Addition als Übung ohne Karten`

---

## Abschluss

- [ ] Gesamtprüfung des zusammengeführten Zweigs, beide Suiten auf diesem Stand.
- [ ] Mit echtem Mikrofon durch den Nutzer: kurze Divisionsergebnisse („sechs“, „eins“) und Plus.
- [ ] Merge und Push nach `main` erst auf ausdrückliche Ansage, danach Worktrees und Zweige abräumen.
