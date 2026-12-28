# Division und Addition — Umsetzungsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Der Trainer fragt neben Mal auch Geteilt (100 eigene Karten) und Plus (endlose Übung ohne Karten) ab.

**Architecture:** `ML.task()` beschreibt jede Aufgabe einheitlich; `index.html` rechnet und beschriftet nichts mehr selbst. Division nutzt Scheduler und Wertung unverändert auf einem eigenen Kartensatz. Addition kommt aus einem Generator und zählt nur einen Tageszähler.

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

### Task 1: Aufgaben und Kartensatz der Division in `logic.js`

**Files:** Modify `logic.js` · Create `test/modes.test.js` · Modify `test/storage.test.js`, `test/progress.test.js`, `test/i18n.test.js`

**Interfaces — Produces:**
- `ML.MODES = ['mul', 'div']`, `ML.normalizeMode(value) → string` (heilt auf `'mul'`)
- `ML.task(mode, key, lang) → { id, mode, key, a, b, expected, text, spoken }`
- `ML.cardsFor(profile, mode) → Kartenobjekt`: `'div'` → `profile.divCards`, `'mul'` → `profile.cards`
- `settings.mode`, `profile.divCards` in `newProfile` und `loadState`
- `cardView(card, key, now, lang, selected, mode)`; `mode` optional, Vorgabe `'mul'`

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
test('an unknown mode heals to multiplication', () => {
  for (const v of [undefined, null, 'x', 3]) assert.strictEqual(ML.normalizeMode(v), 'mul');
  assert.strictEqual(ML.normalizeMode('div'), 'div');
});
```

In `test/storage.test.js`, mit den dort üblichen Storage-Attrappen:
  - `'a state without the new fields keeps its cards and gains division'`: Stand ohne `mode` und `divCards`, mit `cards['7x8'].box = 2`. Nach `loadState`: Box weiter 2, `settings.mode === 'mul'`, `divCards` hat 100 Schlüssel, alle Box 0.
  - `'damaged division cards heal one by one'`: `divCards` mit `'6x7'` in Box 3, `'2x2': null`, `'3x3': { box: 'x' }`, `'foo': {}`, `'4x4'` fehlt. Danach: `6x7` weiter Box 3, die anderen drei gleich `ML.newCard()`, `foo` weg, 100 Schlüssel.

In `test/progress.test.js`:
  - `'counters and views follow the active mode'`: `mode = 'div'`, `divCards['6x7'].box = 3`, `cards` unberührt. `openCount` 99, `boxDistribution` `[99, 0, 0, 1]`, die Beschreibung der View `6x7` beginnt mit `42 : 7`; mit `mode = 'mul'` ist `openCount` 100.

In `test/i18n.test.js`: `spokenDivision` und `divideSign` je Paket als vorhanden prüfen.

- [ ] **Step 2: Fehlschlag sehen** — `node --test test/*.test.js`, erwartet: die neuen Tests scheitern, die alten 212 bestehen.
- [ ] **Step 3: Umsetzen**
  - Pakete: `divideSign` (`':'` / `'÷'`), `spokenDivision(a, b)`; beide in `REQUIRED_LOCALE_FIELDS`. `spokenQuestion` bleibt unverändert.
  - `loadState`: `divCards` neu aufbauen über `ALL_CARD_KEYS`; eine Karte gilt als heil, wenn sie ein Objekt mit ganzzahliger `box` von 0 bis 3 ist, sonst `newCard()`.
  - `openCount`, `boxDistribution`, `cardViews`: Karten über `cardsFor(profile, normalizeMode(settings.mode))`.
  - `VERSION = '1.0.10'`.
- [ ] **Step 4: Beide Suiten grün**
- [ ] **Step 5: Commit** — `Division als eigener Kartensatz in der Logik`

### Task 2: Umschalter Mal / Geteilt in `index.html`

**Files:** Modify `index.html`, `logic.js` (Texte, Version), `test/browser/modes.js`, `README.md`, `CLAUDE.md`

**Interfaces**
- Consumes: alles aus Task 1.
- Produces: `session.task` (Ergebnis von `ML.task` oder `null`), `session.currentKey === session.task.id`; `mode()`, `setMode(next)`, `questionStale() → boolean`; alle drei plus `session` in `window.__app`. DOM: `#mode-picker` mit `button[data-mode]`, `#card-settings` um alles, was nur zu Karten gehört.

- [ ] **Step 1: Browser-Prüfungen schreiben**, in einer neuen Datei `test/browser/modes.js`, eingetragen in `SCENARIOS` von `run.js` (jede Datei bekommt eine frische Seite):
  - `'division shows its sign and grades only its own cards'`: `setMode('div')`, Menü auf und zu, richtige Antwort über `submitAnswer(session.expected, 500)`. `#question` gleich `session.task.text` der gestellten Aufgabe, `divCards[key].box` steigt auf 1, `JSON.stringify(cards)` unverändert.
  - `'a mode change drops the waiting question ungraded'`: Mal-Aufgabe offen, im Menü auf Geteilt, schließen. `session.task.mode === 'div'`, beide Kartensätze unverändert.
  - `'a late result of the old mode grades nothing'`: Mal-Erkenner festhalten, auf Geteilt wechseln, Zufall so festlegen, dass derselbe `key` gezogen wird, dann `_say([...], true)` auf dem alten Erkenner. Keine `graded:`-Zeile, Karten unverändert.
  - `'a standing mistake survives the mode change'`: falsche Mal-Antwort, wechseln, schließen. `awaitingAck` noch `true`, Lösungstext steht; nach `#confirm` kommt eine Geteilt-Aufgabe.
  - `'the done screen gives way after a mode change'`: ausgewählte Karten auf Box 3 mit `due` in der Zukunft, Fertig-Bildschirm, dann Wechsel, schließen. `#done` verborgen, `currentKey` nicht `null`.

  - `'a mode change during a reading reads only the new question'`: `__probe.holdSpeech`, Menü auf, wechseln, schließen. `__probe.spoken` endet mit `session.task.spoken`, `startedAt === 0` bis `_finishSpeech()`.

- [ ] **Step 2: Fehlschlag sehen** — `node test/browser/run.js`
- [ ] **Step 3: Aufgabenfluss umstellen**
  - `nextQuestion`: Karten aus `ML.cardsFor(profile(), mode())`, dann `session.task = ML.task(...)`; `expected`, Fragetext und Vorlesetext kommen daraus. Im Fertig-Zustand `session.task = null`.
  - `submitAnswer`: wertet `ML.cardsFor(p, session.task.mode)[session.task.key]`. `session.recent` hält `task.key`.
  - `readQuestion`: `session.task.spoken`, nach einem Sprachwechsel neu über `ML.task` gebildet. `relabelQuestion` setzt auch den Fragetext neu, denn das Divisionszeichen hängt an der Sprache.
  - `questionStale()`: Übungsart weicht ab oder Karte nicht mehr in den Zahlenreihen.
  - `closeMenu`: ohne offene Fehleranzeige zieht `questionStale()` eine neue Aufgabe; der Fall `currentKey === null` ist dort schon behandelt.
  - `setMode`: speichern; `recent`, `answered`, `refreshesShown`, `freeplay` zurücksetzen; `renderMenu()` und `render()`. Rührt weder Karte noch Uhr an.
- [ ] **Step 4: Menü**
  - Umschalter als erster Eintrag unter „Einstellungen“, Knöpfe mit `aria-pressed`, `min-height: 2.75rem`, im Stil von `#row-picker` (Selektor mit `#menu`).
  - `#card-settings` muss selbst `display: flex; flex-direction: column; gap: 1.4rem` und volle Breite tragen, sonst verlieren die Kinder ihren Abstand.
  - Raster-Ecke und Langsamste-Liste: Zeichen und Text aus der Übungsart. Beide lesen `ML.cardsFor`.
  - Texte: `menu.mode` „Übungsart“ / „Practice“, `mode.mul` „Mal“ / „Times“, `mode.div` „Geteilt“ / „Divide“; `grid.divHint` „Zeile: Ergebnis, Spalte: Teiler. Tippe eine Aufgabe an, um zu sehen, wie sie steht.“ / „Row: result, column: divisor. Tap a question to see how it is doing.“
  - `VERSION = '1.1.0'`.
- [ ] **Step 5: Beide Suiten grün**, dazu Bildschirmfotos des Menüs bei 360 px und 1280 px Breite: kein Überlauf, Raster vollständig (`scrollHeight` gegen `clientHeight`).
- [ ] **Step 6: Dokumente** — README: Division in Idee und Bedienung, „Keine Division“ streichen. CLAUDE.md: Testzahl, Regel „`id` ist eindeutig, `key` nicht“, `divCards` getrennt von `cards`.
- [ ] **Step 7: Commit** — `Umkehraufgaben: Geteilt als zweite Übungsart`

---

## Paket 2 — Addition

### Task 3: Generator und Tageszähler in `logic.js`

**Files:** Modify `logic.js`, `test/modes.test.js`, `test/storage.test.js`, `test/i18n.test.js`

**Interfaces — Produces:**
- `ML.MODES = ['mul', 'div', 'add']`; `ML.ADD_RANGES = [20, 100]`; `ML.normalizeAddRange(value) → number` (heilt auf 100)
- `ML.pickAddition({ range, recent, rng }) → '47+38'`
- `ML.task('add', '47+38', lang)`: `id` und `key` `'47+38'`, `text` `'47 + 38'`, `spoken` `'47 plus 38'`, `expected` 85
- `ML.countPractice(entry, { day, correct }) → { day, answered, correct }` (neues Objekt)
- `ML.practiceToday(entry, day) → { answered, correct }`
- `settings.addRange`, `profile.practice.add`; `ML.cardsFor(profile, 'add') → {}`

- [ ] **Step 1: Tests schreiben**

```js
test('sums stay inside the range and no summand is below one', () => {
  for (const range of ML.ADD_RANGES) {
    let min = Infinity, max = 0;
    for (let i = 0; i < 5000; i++) {
      const t = ML.task('add', ML.pickAddition({ range, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= 1 && t.b >= 1);
      assert.strictEqual(t.expected, t.a + t.b);
      min = Math.min(min, t.expected); max = Math.max(max, t.expected);
    }
    assert.strictEqual(min, range / 10);
    assert.strictEqual(max, range);
  }
});
test('a recent addition is not repeated', () => {
  const rolls = [0, 0, 0.5, 0.5];            // first pair gives 1+1, then another
  const key = ML.pickAddition({ range: 20, recent: ['1+1'], rng: () => rolls.shift() });
  assert.notStrictEqual(key, '1+1');
});
test('a stuck rng still yields a question', () => {
  assert.strictEqual(ML.pickAddition({ range: 20, recent: ['1+1'], rng: () => 0 }), '1+1');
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

`test/storage.test.js`: Fehlendes oder kaputtes `practice` (`null`, `{ add: 'x' }`, `{ add: { day: 5, answered: NaN } }`) heilt auf `{ add: { day: '', answered: 0, correct: 0 } }`; `addRange: 1000` heilt auf 100; `cards` und `divCards` bleiben dabei unverändert.

- [ ] **Step 2: Fehlschlag sehen**
- [ ] **Step 3: Umsetzen** — Summe gleichverteilt aus `[range / 10, range]`, erster Summand aus `[1, Summe − 1]`, je ein `rng()`-Aufruf in dieser Reihenfolge; höchstens 20 Versuche gegen `recent`, danach die letzte nehmen. Paketfeld `spokenAddition(a, b)`, auch in `REQUIRED_LOCALE_FIELDS`. `VERSION = '1.1.1'`.
- [ ] **Step 4: Beide Suiten grün.** Prüfen, dass der Umschalter „Plus“ noch nicht anbietet (er listet bis Task 4 fest `mul` und `div`).
- [ ] **Step 5: Commit** — `Additionsaufgaben und Tageszähler in der Logik`

### Task 4: Plus in `index.html`

**Files:** Modify `index.html`, `logic.js` (Texte, Version), `test/browser/modes.js`, `README.md`, `CLAUDE.md`

**Interfaces — Consumes:** alles aus Task 3, dazu `session.task`, `mode()`, `setMode()`, `questionStale()`, `#card-settings` aus Task 2. **Produces:** `setAddRange(n)` in `window.__app`, DOM `#add-settings`, `#range-picker` mit `button[data-range]`, `#practice-today`.

- [ ] **Step 1: Browser-Prüfungen schreiben**
  - `'plus never touches a card'`: Schwelle 1000 ms, eine richtige, eine falsche Antwort und eine nach mehr als der dreifachen Schwelle. `cards` und `divCards` unverändert, Zähler `{ answered: 3, correct: 2 }`.
  - `'plus has no clock'`: `clockRunning()` ist `false`, `#timerbar` verborgen, nach mehr als der Gesamtfrist steht dieselbe Aufgabe.
  - `'plus with a silent recogniser asks again'`: Mikrofon an, `speakLevel(300)` ohne Ergebnis, `STT_SETTLE_MS + 400` warten. Meldung in `#feedback`, Aufgabe unverändert; ein danach gesprochenes richtiges Ergebnis zählt.
  - `'a range change drops the waiting question'`: 100 → 20, schließen, `session.expected <= 20`, Zähler unverändert.
  - `'the menu shows only what fits the mode'`: bei Plus `#card-settings` verborgen und `#add-settings` sichtbar, bei Mal umgekehrt.
  - `'switching the profile switches the mode'`: zweites Profil auf Mal, erstes auf Plus; nach dem Wechsel passen `session.task.mode`, `#progress` und Menü.
- [ ] **Step 2: Fehlschlag sehen**
- [ ] **Step 3: Umsetzen**
  - `nextQuestion`: bei `'add'` Schlüssel aus `ML.pickAddition`, nie Fertig-Bildschirm, `fromFreePlay = false`; `session.addRange` festhalten. `#timerbar` verbergen.
  - `clockRunning()`: zusätzlich `session.task.mode !== 'add'`.
  - `submitAnswer`: dritte Weiche vor `gradeAnswer`: bei `'add'` nur `ML.countPractice` und `stats.totalAnswers++`.
  - `localDay()`: `YYYY-MM-DD` aus lokalem Jahr, Monat, Tag, nicht über `toISOString()` (das wäre UTC).
  - `questionStale()`: bei Plus zählt der Zahlenraum statt der Zahlenreihen.
  - `render()`: bei Plus `practice.today`.
  - Menü: Umschalter über `ML.MODES`; Texte `mode.add` „Plus“ / „Plus“, `menu.range` „Zahlenraum“ / „Number range“, `range.upTo` „bis {n}“ / „up to {n}“, `practice.today` „Heute: {n} Aufgaben, {correct} richtig“ (Einzahl „Heute: 1 Aufgabe, {correct} richtig“) / „Today: {n} questions, {correct} correct“ („Today: 1 question, …“).
  - `VERSION = '1.2.0'`.
- [ ] **Step 4: Beide Suiten grün**, Bildschirmfotos von Trainer und Menü bei Plus, 360 px und 1280 px.
- [ ] **Step 5: Dokumente** — README: Plus samt Zählung. CLAUDE.md: Testzahl, Regeln „Plus wertet nie eine Karte“ und „Plus hat keine Uhr“.
- [ ] **Step 6: Commit** — `Addition als Übung ohne Karten`

---

## Abschluss

- [ ] Gesamtprüfung des zusammengeführten Zweigs, beide Suiten auf diesem Stand.
- [ ] Mit echtem Mikrofon durch den Nutzer: kurze Divisionsergebnisse („sechs“, „eins“) und Plus.
- [ ] Merge und Push nach `main` erst auf ausdrückliche Ansage, danach Worktrees und Zweige abräumen.
