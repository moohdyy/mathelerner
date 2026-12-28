# Nummernblock für Handy und Tablet — Design

Datum: 2026-12-28 · Status: verbindlich, Umfang: kleine Änderung

## Absicht

Auf Touch-Geräten ersetzt ein eigener Nummernblock die Bildschirmtastatur. Die
richtige Antwort springt sofort weiter, ohne „OK“.

## Ansätze

| Ansatz | Abwägung |
|---|---|
| **Richtig springt sofort, falsch erst mit OK (gewählt)** | Vertipper sind korrigierbar. Dafür kann ein Kind innerhalb der Frist neu raten. |
| Werten, sobald genug Ziffern da sind | Kein Raten, aber ein Vertipper kostet die Karte ihre Box. |

## Verhalten

- **Wann:** `(hover: none) and (pointer: coarse)`, unabhängig von der
  Bildschirmgröße. Ein Wechsel im Betrieb wird übernommen, ohne Karte oder Uhr
  anzufassen. Sonst bleibt alles wie bisher, auch das Absenden mit Enter.
- **Tasten:** 1–9, darunter ⌫, 0, OK. ⌫ löscht die letzte Ziffer. Höchstens drei
  Ziffern, eine führende 0 wird ersetzt.
- **Richtig:** Sobald die Eingabe genau das Ergebnis ist, wird sie gewertet.
- **Falsch:** Nichts passiert, bis OK getippt wird oder die Gesamtfrist abläuft.
  OK bei leerer Eingabe tut nichts.
- **Nach einem Fehler:** Aus „OK“ wird „Weiter“. Ziffern und ⌫ tun dann nichts.
- **Keine Bildschirmtastatur** beim Üben. Eine angeschlossene Tastatur
  funktioniert weiter (Ziffern, Rücktaste, Enter) und springt ebenso weiter.
- Gilt für alle Übungsarten und bei aktivem Mikrofon.
- Gewertet wird allein über `submitAnswer`; Boxen und Zeiten bleiben unverändert.

## Umsetzung

- `logic.js`, rein: `ML.padPress(text, key)` → neuer Text, `key` ist `'0'`–`'9'`
  oder `'back'`, Unbekanntes lässt den Text stehen. `ML.typedMatches(text,
  expected)` → `true` nur bei reinen Ziffern mit genau diesem Wert.
- `index.html`: `#pad` umschließt Zifferntasten, `#pad-back` und das vorhandene
  `#confirm`. Es gibt nur diesen einen OK-Knopf; ohne Touch sind die anderen
  Tasten ausgeblendet und er sieht aus wie bisher.
- `#answer` bleibt die Anzeige, auf Touch mit `readOnly` und ohne Fokus. Alle
  Stellen, die es fokussieren, gehen über eine gemeinsame Funktion.
- Tastatur auf Touch: ein `keydown` am Dokument, nur bei geschlossenem Menü. Enter
  auf einem fokussierten Knopf löst nur diesen aus, nie doppelt.
- Tasten mindestens 44 px hoch, `touch-action: manipulation`. Alles passt ohne
  Scrollen auf 320×568 und 360×640, auch mit Mikrofonanzeige; im Querformat
  (667×375) steht der Block neben der Aufgabe. „Weiter“/„Continue“ passen in
  die Taste. Kein `z-index`, der das Menü durchbricht.
- Neuer Text `trainer.backspace`: „Letzte Ziffer löschen“ / “Delete last digit”.
- Version 1.4.0 (1.3.0 gehört dem Zweig `auswahl`). README und CLAUDE.md nachziehen.

## Prüfungen

- `test/pad.test.js`: Anhängen, Löschen (auch leer), Höchstlänge, führende 0,
  unbekannte Taste; „5“ passt nicht zu 56, „56“ passt, leer passt nie.
- Browser, `test/browser/pad.js` mit emuliertem Touch-Gerät: 5, 6 auf 7×8 → neue
  Aufgabe, Karte einmal gewertet; 5, 4 → nichts gewertet; dann ⌫, 6 → richtig;
  5, 4, OK → falsch, „Weiter“, Ziffern wirkungslos, Weiter → neue Aufgabe;
  Eingabe leer nach der neuen Aufgabe; Plus zählt genau eine Übung; Tastatur
  einschließlich Enter auf fokussierter Zifferntaste; hinter dem offenen Menü
  keine Eingabe, Profilname weiterhin tippbar; kein Überlauf in allen genannten
  Größen.
- Ohne Touch: Block unsichtbar, „56“ tippen wertet erst mit Enter.
- Bildschirmfotos hell und dunkel, hoch und quer.
