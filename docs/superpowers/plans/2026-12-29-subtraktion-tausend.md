# Subtraktion und Zahlenraum bis 1000 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Minus als vierte Übungsart und ein Zahlenraum 100 bis 1000 für Plus und Minus.

**Architecture:** Minus folgt dem Weg von Plus: ausgewürfelte Aufgaben, Tageszähler, keine Karte, keine Uhr. Alle Abfragen `mode === 'add'` werden zu `ML.isPractice(mode)`. Der Zahlenraum ist ein vierter Wert in `ADD_SECTIONS`, die Vorgabe wird davon getrennt.

**Tech Stack:** Reines JavaScript in `logic.js` und `index.html`, Node-Testrunner, eigener Chrome-Harness.

**Spec:** `docs/superpowers/specs/2026-12-29-subtraktion-tausend-design.md`

## Global Constraints

- Keine Abhängigkeit, kein Build. `logic.js` bleibt CommonJS und fasst weder Uhr, Zufall noch DOM an.
- Code, Kommentare und Testnamen Englisch; sichtbare Texte nur in `LOCALES`, mit echten Umlauten.
- `STATE_VERSION` bleibt 1. `submitAnswer` bleibt die einzige wertende Stelle.
- Jeder Commit, der `index.html` oder `logic.js` ändert, erhöht `ML.VERSION` genau einmal — hier je Paket ein Commit.
- Suiten: `node --test test/*.test.js` und `node test/browser/run.js`. Beide müssen grün sein.
- Jedes Paket in eigenem Worktree und mit frischem Agenten; Paket 2 zweigt von Paket 1 ab.

## Review Focus

1. Der Erkenner schreibt „1.000“: heute wird daraus 1 und 0, die richtige Antwort gälte als falsch → Task 2, Parser-Test.
2. Ein bestehendes Profil auf „Alle“ (`[10, 20, 100]`) darf nach dem Update nichts über 100 bekommen → Task 2, Storage-Test.
3. `1000 − 246` läuft auf schmalen Handys aus dem Bild → Task 2, Browser-Prüfung bei 320 px.
4. Ein Kind spricht „52 minus 17“ nach und überlegt: darf nicht als 17 zählen → Task 1, Browser-Prüfung.
5. Langes Überlegen oder Stille bei Minus darf weder werten noch das Mikrofon abschalten → Task 1, Browser-Prüfung.

---

### Task 1: Minus (1.5.0)

**Worktree:** `.claude/worktrees/minus`, Zweig `minus` (besteht)

**Files:**
- Modify: `logic.js` (Sprachpakete, `MODES`, `pickAddition`, `cardsFor`, `task`, `questionSelected`, `pickQuestion`, `newPractice`, `loadState`, Exporte)
- Modify: `index.html` (jede Stelle mit `'add'`, `plusChosen`, `practiceText`, `#practice-today`, `#add-settings`)
- Test: `test/modes.test.js`, `test/storage.test.js`; Create: `test/browser/subtraction.js`, eingetragen in `test/browser/run.js`
- Docs: `README.md`, `CLAUDE.md`

**Interfaces — Produces:**
- `ML.MODES = ['mul', 'div', 'add', 'sub']`, `ML.PRACTICE_MODES = ['add', 'sub']`, `ML.isPractice(mode) -> boolean`
- `ML.pickSubtraction({ sections, recent, rng }) -> '52-17'`; gleiche Reihenfolge der Zufallszahlen wie `pickAddition`: Abschnitt, erste Zahl, zweite Zahl aus `[1, erste − 1]`. Die gemeinsame Ziehung nicht verdoppeln.
- `profile.practice = { add: Entry, sub: Entry }`
- Paketfunktion `spokenSubtraction(a, b)` (auch in die Pflichtliste bei `logic.js:39`); Texte `mode.sub`, `practice.add`, `practice.sub` (ersetzen `practice.today`), `menu.ranges` = „Zahlenraum für Plus und Minus“

- [ ] **Step 1: Fehlschlagende Logik-Tests schreiben**

```js
test('a subtraction task reads as a difference', () => {
  assert.deepStrictEqual(ML.task('sub', '52-17', 'de'),
    { id: '52-17', mode: 'sub', key: '52-17', a: 52, b: 17, expected: 35,
      text: '52 − 17', spoken: '52 minus 17' });
});
test('the first number stays inside the section and the result is at least one', () => {
  for (const [sections, lo, hi] of [[[10], 2, 10], [[20], 11, 20], [[100], 21, 100]]) {
    for (let i = 0; i < 3000; i++) {
      const t = ML.task('sub', ML.pickSubtraction({ sections, recent: [], rng: Math.random }), 'de');
      assert.ok(t.a >= lo && t.a <= hi && t.b >= 1 && t.expected >= 1);
    }
  }
});
test('a subtraction is selected by its first number, not by its result', () => {
  const s = { modes: ['sub'], addSections: [100] };
  assert.strictEqual(ML.questionSelected(ML.task('sub', '52-47', 'de'), s), true);
  assert.strictEqual(ML.questionSelected(ML.task('sub', '20-3', 'de'), s), false);
});
test('minus has no cards', () => {
  assert.deepStrictEqual(ML.cardsFor(profile(['mul', 'sub']), 'sub'), {});
  assert.deepStrictEqual(['mul', 'div', 'add', 'sub'].map(ML.isPractice), [false, false, true, true]);
});
```

  Dazu: vier Übungsarten mischen etwa gleich oft; nach gemeisterten Karten geht es mit `['mul', 'sub']` nur mit Minus weiter; eine jüngste Minus-Aufgabe wiederholt sich nicht. In `storage.test.js`: ein Stand mit `practice: { add: {…, answered: 4, correct: 3} }` ohne `sub` lädt mit unverändertem `add` und leerem `sub`; Karten unverändert.

- [ ] **Step 2: Laufen lassen** — `node --test test/*.test.js`, erwartet: die neuen Tests schlagen fehl.
- [ ] **Step 3: `logic.js` umsetzen**, `VERSION` auf `1.5.0`. Danach Step-2-Befehl: grün.
- [ ] **Step 4: Browser-Prüfungen in `test/browser/subtraction.js` schreiben**, im Aufbau von `addition.js`:
  - richtige und falsche Antwort: `cards` und `divCards` unverändert, `practice.sub` zählt 2/1, `practice.add` unverändert
  - `clockRunning()` ist `false`, der Balken unsichtbar, nach 3400 ms bei Schwelle 1000 steht dieselbe Aufgabe
  - `['add', 'sub']`: die Zeile unten ist `practice.add` + ` · ` + `practice.sub`; im Menü steht je gewählter Übungsart eine Zeile, eine nicht gewählte fehlt
  - `['sub']`: `#add-settings` sichtbar, `#card-settings` verborgen
  - finales Segment „52 minus 17“ zur Aufgabe `52-17`: keine Wertung; danach „35“: gewertet als richtig. Die Aufgabe dafür fest stellen, nicht würfeln.
  - sechsmal `no-speech`: Mikrofon bleibt an, dieselbe Aufgabe
- [ ] **Step 5: Laufen lassen** — `node test/browser/run.js`, erwartet: die neuen Prüfungen schlagen fehl.
- [ ] **Step 6: `index.html` umsetzen.** Kein `=== 'add'` und kein `!== 'add'` bleibt übrig (`grep -n "'add'" index.html` zeigt keinen Vergleich mehr).
- [ ] **Step 7: Doku.** README: Minus neben Plus, Nicht-Ziel entfernen, falls genannt. CLAUDE.md: Regeln zu Plus auf Plus und Minus ausweiten, Testzahl und Dateiliste nachziehen.
- [ ] **Step 8: Beide Suiten grün, dann ein Commit** „Minus als vierte Übungsart“.

---

### Task 2: Zahlenraum bis 1000 (1.6.0)

**Worktree:** `.claude/worktrees/tausend`, Zweig `tausend`, abgezweigt von `minus`

**Files:**
- Modify: `logic.js` (`ADD_SECTIONS`, `addSectionOf`, `normalizeAddSections`, Zahlwörter, `parseNumbers`, `MAX_TYPED_DIGITS`, `DEFAULT_SETTINGS`, Texte)
- Modify: `index.html` (Schriftgröße langer Aufgaben)
- Test: `test/modes.test.js`, `test/storage.test.js`, `test/parser.test.js`, `test/pad.test.js`, `test/browser/subtraction.js`, `test/browser/selection.js`, `test/browser/addition.js`
- Docs: `README.md`, `CLAUDE.md`

**Interfaces**
- Consumes: `ML.pickSubtraction`, `ML.isPractice`, `spokenSubtraction` aus Task 1
- Produces: `ML.ADD_SECTIONS = [10, 20, 100, 1000]`, `ML.DEFAULT_ADD_SECTIONS = [10, 20, 100]`; Text `range.1000` = „100 bis 1000“ / „100 to 1000“

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```js
// parser.test.js
test('a thousand is understood in words and with a group separator', () => {
  for (const s of ['tausend', 'eintausend', 'ein tausend', '1000', '1.000']) {
    assert.deepStrictEqual(ML.parseNumbers(s, 'de'), [1000], s);
  }
  for (const s of ['one thousand', 'a thousand', '1000', '1,000']) {
    assert.deepStrictEqual(ML.parseNumbers(s, 'en'), [1000], s);
  }
  assert.deepStrictEqual(ML.parseNumbers('1.000 minus 246', 'de'), [1000, 246]);
  assert.deepStrictEqual(ML.parseNumbers('a hundred and five', 'en'), [105]);
  assert.deepStrictEqual(ML.parseNumbers('two hundred and five', 'en'), [205]);
});
// modes.test.js
test('the largest section holds 101 to 1000', () => {
  assert.deepStrictEqual([100, 101, 1000].map(ML.addSectionOf), [100, 1000, 1000]);
  for (const [mode, pick] of [['add', ML.pickAddition], ['sub', ML.pickSubtraction]]) {
    for (let i = 0; i < 3000; i++) {
      const t = ML.task(mode, pick({ sections: [1000], recent: [], rng: Math.random }), 'de');
      const largest = mode === 'add' ? t.expected : t.a;
      assert.ok(largest >= 101 && largest <= 1000 && t.b >= 1 && t.expected >= 1);
    }
  }
});
// storage.test.js: the default never reaches 1000
//   newProfile, a stored [10, 20, 100], a missing, an empty and a broken value
//   all load as [10, 20, 100]; a stored [1000] stays [1000]
// pad.test.js: padPress('100', '0') === '1000', padPress('1000', '7') === '1000'
```

  Bestehende Tests, die `1000` als kaputten Wert oder drei Ziffern als Grenze benutzen, anpassen: kaputter Wert ist jetzt `[500]`. `tapSelection` des letzten Knopfs ergibt alle vier Abschnitte.

- [ ] **Step 2: Laufen lassen** — `node --test test/*.test.js`, erwartet: die neuen Tests schlagen fehl.
- [ ] **Step 3: `logic.js` umsetzen**, `VERSION` auf `1.6.0`. `normalizeAddSections` heilt auf `DEFAULT_ADD_SECTIONS`. Das Trennzeichen folgt aus dem Paket (`decimal` ist `,` → Gruppe `.`, sonst umgekehrt) und gilt nur vor genau drei Ziffern. „hundred …“ ohne „one“ entsteht in `extraForms` des englischen Pakets wie im deutschen; `a` bleibt draußen. Danach grün.
- [ ] **Step 4: Browser-Prüfungen schreiben**
  - Vorgabe eines neuen Profils: die Knöpfe 10, 20 und 100 sind an, „Alle“ und 1000 aus; ein Tipp auf 1000 macht daraus „Alle“
  - `setAddSections([1000])`, Minus: die Aufgabe hat eine erste Zahl über 100
  - bei 320 px Breite (`#trainer` so schmal stellen oder Gerät emulieren wie `pad.js`), mit und ohne Touch: `1000 − 246` und `467 + 385` stehen in einer Zeile, `#question` ragt nicht über den Rand, `document.documentElement.scrollWidth <= innerWidth`
  - Touch: 1, 0, 0, 0 getippt auf eine Aufgabe mit Ergebnis 1000 wertet sofort als richtig
  - Bestehende Prüfungen in `selection.js` und `addition.js`, die „Alle“ als Vorgabe oder drei Abschnitte annehmen, an die Spec anpassen
- [ ] **Step 5: Laufen lassen** — `node test/browser/run.js`, erwartet: die neuen Prüfungen schlagen fehl.
- [ ] **Step 6: `index.html` umsetzen**: kleinere Schrift nur für Aufgaben, die sonst nicht passen; kurze Aufgaben behalten ihre Größe.
- [ ] **Step 7: Doku.** README: Zahlenräume, Vorgabe, „Plus bis 100“ berichtigen. CLAUDE.md: `ADD_SECTIONS` gegen `DEFAULT_ADD_SECTIONS`, Trennzeichen im Parser, Testzahl, neue Spec unter „Dokumente“.
- [ ] **Step 8: Beide Suiten grün, dann ein Commit** „Zahlenraum bis 1000 für Plus und Minus“.

---

### Abschluss

- [ ] `tausend` gegen `main` als Ganzes prüfen lassen, Befunde beheben, nach `main` mergen, beide Suiten auf dem gemergten Stand, Worktrees und Zweige entfernen. Push nur auf Ansage.
