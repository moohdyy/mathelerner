# Auswahl zum Antippen und Zahlenraum bis 10 — Design

Datum: 2026-12-28 · Status: verbindlich, Umfang: kleine Änderung
Ersetzt im Design „Division und Addition“ die UND-Regel der Zahlenreihen und die
Zahlenräume.

## Absicht

Anfangs ist alles an; wer nur die 7er-Reihe üben will, muss neun Knöpfe
abwählen. Künftig heißt Antippen **auswählen**. Gewähltes ist auf einen Blick zu
erkennen. Dazu kommt für Plus der Zahlenraum bis 10.

## Ansätze

| Ansatz | Abwägung |
|---|---|
| **Knopf „Alle“, erster Tipp wählt nur dieses (gewählt)** | Ein Tipp für die 7er-Reihe. Dafür ändert sich die Reihen-Regel. |
| Nur deutlichere Häkchen | Kleiner Eingriff, das Abwählen bleibt. |

## Verhalten

- **Zahlenreihen und Zahlenraum:** Vorne steht „Alle“. Ist „Alle“ an, sind die
  einzelnen Knöpfe aus. Der erste Tipp wählt nur dieses, weitere nehmen dazu,
  nochmal tippen entfernt. Ist nichts mehr oder alles einzeln gewählt, gilt
  wieder „Alle“. Ein Tipp auf das aktive „Alle“ ändert nichts.
- **Reihen-Regel:** Eine Aufgabe kommt dran, wenn **eine** ihrer beiden Zahlen
  gewählt ist. Beim Teilen zählen Teiler und Ergebnis, nicht der Dividend.
- **„Nur schwere“** ist ein eigener Zustand neben „Alle“: Beide Zahlen müssen aus
  3, 4, 6, 7, 8, 9 sein (36 Aufgaben). Die einzelnen Knöpfe sind dabei aus; ein
  Tipp auf eine Zahl beginnt eine neue Auswahl mit nur dieser.
- **Übungsarten** bleiben Schalter ohne „Alle“, mindestens eine bleibt an.
- **Zahlenräume nach der Summe:** bis 10 (2–10), 10 bis 20 (11–20), 20 bis 100
  (21–100). Gewählte Abschnitte kommen gleich oft dran.
- **Aussehen:** Gewähltes ist mit der Textfarbe gefüllt, die Schrift in der
  Hintergrundfarbe, davor ein ✓. Nicht Gewähltes ist ein heller, durchgezogener
  Umriss in voller Textfarbe — es ist wählbar, nicht gesperrt. Die Knöpfe
  behalten beim Umschalten ihre Breite. Gilt für alle vier Gruppen, hell und
  dunkel. Nie Farbe allein: das ✓ trägt die Aussage mit, `aria-pressed` ebenso.
- Kein Fokusverlust: Nach dem Antippen bleibt der Fokus auf dem Knopf.

## Daten

`STATE_VERSION` bleibt 1. Karten und Zähler bleiben unberührt.

| Feld | Inhalt | alter Stand |
|---|---|---|
| `settings.rows` | gewählte Zahlen; alle zehn heißt „Alle“ | bleibt |
| `settings.rowsHard` | `true` nur bei „nur schwere“, dann ist `rows` = `HARD_ROWS` | fehlt es: `true`, wenn `rows` genau `HARD_ROWS` ist, sonst `false` |
| `settings.addSections` | Teilmenge von `10, 20, 100`; alle drei heißt „Alle“ | fehlt es: aus `addRanges` — 20 wird `10, 20`, 100 bleibt; ohne `addRanges` alle |

`addSections` ist ein neuer Name, weil 20 in `addRanges` „2 bis 20“ hieß und
jetzt „11 bis 20“. `addRanges` wird danach entfernt. Kaputte Werte heilen auf
„Alle“ bzw. `false`. `rowsHard: true` mit anderen `rows` heilt auf `false`.

Bewusst in Kauf genommen: Wer bisher etwa 1 und 10 abgewählt hatte, sieht sie
durch die neue Regel wieder als zweite Zahl.

## Umsetzung

- `cardSelected`, `selectedCardKeys`, `pickNext`, `questionSelected` und alle
  Zähler bekommen die Regel über **eine** Stelle; keine zweite Auslegung in
  `index.html`. Raster: ruhend ist, was nach der Regel nicht drankommt; die
  Kopfzahlen heben die gewählten Zahlen hervor, bei „Alle“ alle zehn, bei „nur
  schwere“ die sechs.
- Das Antippen ist eine reine Funktion in `logic.js`, gemeinsam für Reihen und
  Zahlenräume (Auswahl, Gesamtliste, Wert).
- `#rows-note`, `#ranges-note` und ihre Texte entfallen.
- Texte de / en: `rows.all` „Alle“ / „All“ (auch für die Zahlenräume),
  `rows.hard` „nur schwere“ / „hard ones only“, `range.10` „bis 10“ / „up to 10“,
  `range.20` „10 bis 20“ / „10 to 20“, `range.100` „20 bis 100“ / „20 to 100“,
  `rows.hint` „Tippe an, was du üben willst. Eine Aufgabe kommt dran, wenn eine
  ihrer Zahlen ausgewählt ist. Beim Teilen zählen der Teiler und das Ergebnis.“ /
  “Tap what you want to practise. A question comes up when one of its numbers is
  selected. For division the divisor and the result count.”,
  `rows.hintHard` „Es kommen nur Aufgaben dran, in denen beide Zahlen schwer
  sind: 3, 4, 6, 7, 8 oder 9.“ / “Only questions in which both numbers are hard
  ones come up: 3, 4, 6, 7, 8 or 9.”
- Version 1.3.0. README, CLAUDE.md und die Reihen-Regel in der alten Spec
  nachziehen — in CLAUDE.md steht die UND-Regel ausdrücklich als Regel.

## Prüfungen

- Reihen: 7 allein ergibt 19 Aufgaben je Übungsart, 7 und 8 zusammen 36, „nur
  schwere“ 36, Alle 100. Bei Geteilt mit 7: `42 : 7` und `42 : 6` ja, `10 : 5` nein.
- Antippen: Alle → 7 → 7, 8 → 8 → Alle; alle einzeln → Alle; schwer → 7.
- Alte Stände: `[2…9]`, `HARD_ROWS`, `addRanges` `[20]`, `[100]`, beide, kaputt.
- Plus: Grenzen 2–10, 11–20, 21–100, bei drei Abschnitten etwa gleich oft.
- Browser: eine Auswahländerung wertet nichts und verwirft nur unpassende
  Aufgaben; ✓ und Füllung stimmen mit `aria-pressed` überein; Fokus bleibt;
  Breite bleibt. Bildschirmfotos 360 und 1280 px, hell und dunkel.
