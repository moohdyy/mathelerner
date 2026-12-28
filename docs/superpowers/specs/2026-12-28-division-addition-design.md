# Division und Addition — Design

Datum: 2026-12-28
Status: verbindlich; Reihen-Regel und Zahlenräume ersetzt durch
`2026-12-28-auswahl-design.md` und hier nachgezogen

## Absicht

Der Trainer fragt neben dem Einmaleins auch die Umkehraufgaben (`42 : 7`) und
Additionen bis 100 ab. Die Division wird auswendig gelernt wie das Einmaleins.
Bei der Addition — und später der Subtraktion — geht es **nur um die Übung,
nicht um das Abhaken konkreter Aufgaben**.

## Ziele

- Drei Übungsarten: Mal, Geteilt, Plus. **Beliebig kombinierbar**, pro Profil gespeichert.
- Division mit eigenem Lernfortschritt, nach denselben Regeln wie das Einmaleins.
- Addition als endlose Übung, Zahlenräume „bis 10“, „10 bis 20“ und „20 bis 100“, ebenfalls kombinierbar.
- Bestehender Fortschritt bleibt vollständig erhalten.

## Nicht-Ziele

- Subtraktion und der Zahlenraum bis 1000: später. Das Design lässt Platz dafür.
- Getrennte Zahlenreihen für Mal und Geteilt, Division mit Rest, Aufgaben mit 0.
- Eine Auswertung, welche Additionen schwerfallen.
- Ein neuer App-Name; der Titel bleibt „Einmaleins“.

**Misslungen wäre es**, wenn eine Plus-Aufgabe je eine Karte verändert oder ein
Kind durch das Update Fortschritt verliert.

## Ansätze

| Ansatz | Abwägung |
|---|---|
| **A: Zufallsaufgaben (gewählt)** | Einfach, entspricht „nur Übung“. Merkt nicht, was schwerfällt. |
| B: Zufall mit Fehlerquote je Aufgabentyp | Übt gezielter, braucht mehr Logik und ist schwerer zu durchschauen. Lässt sich auf A aufsetzen. |
| Eine Karte je Additionsaufgabe | Verworfen: 4.950 Karten, „alles gemeistert“ wäre unerreichbar. |

Weil Plus keine Boxen kennt, braucht auch der Zahlenraum bis 1000 keine eigene
Punktewertung.

## Verhalten

| | Mal | Geteilt | Plus |
|---|---|---|---|
| Aufgaben | 100 Karten | 100 eigene Karten | ausgewürfelt |
| Boxen, Auffrischung | ja | ja, wie Mal | nein |
| Zahlenreihen-Auswahl | ja | ja, dieselbe | nein |
| Timer und Gesamtfrist | ja | ja, dieselbe Schwelle | nein |
| Zeile unten | noch n von m offen | noch n von m offen (gemeinsam mit Mal) | Plus heute: n, davon k richtig |
| Fertig-Bildschirm | nur ohne Plus | nur ohne Plus | nie |

- **Geteilt:** `42 : 7` kommt dran, wenn 6 **oder** 7 ausgewählt ist, bei „nur
  schwere“ nur, wenn beide schwer sind.
- **Plus, falsche Antwort:** Lösung zeigen, mit „Weiter“ zur nächsten Aufgabe.
- **Mischung:** Unter den gewählten Übungsarten, die gerade etwas zu fragen
  haben, wird gleichverteilt gelost. Sonst verdrängte eine die anderen.
- **Alles gemeistert:** Ist Plus gewählt, geht es mit Plus weiter. Der
  Fertig-Bildschirm und das freie Weiterüben kommen nur ohne Plus.
- **Zahlenräume** sind Abschnitte nach der Summe: „bis 10“ heißt 2 bis 10,
  „10 bis 20“ heißt 11 bis 20, „20 bis 100“ heißt 21 bis 100. Gewählte Abschnitte kommen gleich oft dran.
- **Änderung der Auswahl** im Menü: Passt die wartende Aufgabe nicht mehr dazu,
  wird sie ungewertet verworfen und beim Schließen kommt eine neue. Eine offene
  Fehleranzeige bleibt stehen, bis sie bestätigt ist.
- **Mindestens eine** Übungsart bleibt immer gewählt. Ist kein Zahlenraum mehr
  gewählt, gilt wieder „Alle“.

### Menü

Der Umschalter steht oben in den Einstellungen:

```
Übungsarten   [✓ Mal]  [✓ Geteilt]  [  Plus]

wenn Mal oder Geteilt gewählt ist:   wenn Plus gewählt ist:
  Zeitschwelle                         Zahlenraum  [✓ Alle] [bis 10] [10 bis 20] [20 bis 100]
  Zahlenreihen (gemeinsam)             Plus heute: 24, davon 21 richtig
  Fortschritt, Boxen
  je Übungsart ein Raster
```

Was zu keiner gewählten Übungsart gehört, ist ausgeblendet. Im Raster der Division steht
die Zeile für das Ergebnis und die Spalte für den Teiler.

## Umsetzung

Weiterhin nur `logic.js` und `index.html`, keine Abhängigkeit.

### Daten

`STATE_VERSION` bleibt 1. Fehlende oder kaputte Felder heilt `loadState`:

| Feld | Inhalt | heilt auf |
|---|---|---|
| `settings.modes` | Teilmenge von `'mul'`, `'div'`, `'add'` | `['mul']` |
| `settings.addSections` | Teilmenge von `10`, `20`, `100` | `[10, 20, 100]` |
| `divCards` | 100 Karten, Schlüssel `Ergebnis x Teiler` | je fehlender Karte eine neue |
| `practice.add` | `{ day, answered, correct }` | leer |

`cards` bleibt allein dem Einmaleins vorbehalten: `pickNext` läuft über alle
Schlüssel der übergebenen Karten, Divisionskarten darin würden sich mischen.

### `logic.js`

- Eine reine Funktion beschreibt eine Aufgabe aus Übungsart und Schlüssel:
  Operanden, Ergebnis, sichtbarer Text, gesprochener Text. Sie ersetzt alle
  Stellen in `index.html`, die heute selbst `a × b` bilden oder ausrechnen.
- Eine reine Funktion zieht die nächste Aufgabe über alle gewählten
  Übungsarten; `pickNext` bleibt je Kartensatz unverändert.
- Plus-Generator mit `opts.rng`: erst den Abschnitt, dann die Summe daraus, dann
  den ersten Summanden aus `[1, Summe − 1]`, jeweils gleichverteilt. Keine der
  letzten drei Plus-Aufgaben wiederholt sich.
- Tageszähler: Der lokale Kalendertag kommt als Parameter herein; ein neuer Tag
  beginnt bei 0.
- `openCount` und `boxDistribution` summieren über die gewählten Kartenarten,
  `cardViews` liefert das Raster einer Übungsart.
- Sprachpakete: Divisionszeichen (`:` deutsch, `÷` englisch), gesprochene
  Formen („42 geteilt durch 7“, „47 plus 38“) und die neuen Menütexte.

### `index.html`

- `submitAnswer` bleibt die einzige Stelle, die wertet. Bei Plus zählt sie die
  Übung und ruft `gradeAnswer` **nicht** auf.
- `clockRunning()` liefert bei Plus `false`; damit laufen weder Balken noch
  Frist. Der Balken ist ausgeblendet.
- Die Aufgabe merkt sich ihre Übungsart selbst. Gewertet wird nach dieser, nicht
  nach der gerade eingestellten.
- Eine geänderte Übungsart setzt `recent` und `freeplay` zurück.
- `stats.totalAnswers` und `stats.sessions` zählen über alle Übungsarten.

### Spracheingabe

- Plus hat keine Frist, also ruft niemand `settleForDeadline()`. Eine
  verschluckte Antwort meldet die Nachfrist nach dem Sprechende
  („Nicht verstanden — bitte nochmal“); getippt werden kann immer.
- Die nachgesprochene Aufgabe ist keine Antwort: Besteht das Gehörte genau aus
  den beiden Zahlen der Aufgabe, wird nichts gewertet und weiter zugehört.
  Sonst fiele die Karte bei „70 geteilt durch 7“ auf Box 0.
- Ausnahme: Kommt das Ergebnis in der Aufgabe selbst vor (`36 : 6`, `1 × 7`),
  gilt das Nachsprechen als richtig. Das wird hingenommen: Dieser Fehler geht
  zugunsten des Kindes.
- Divisionsergebnisse sind kurze Wörter, die Chrome öfter verschluckt. Die
  vorhandenen Schutzregeln gelten unverändert; mit echtem Mikrofon nachprüfen.

## Pakete

1. **Division** samt Auswahl Mal/Geteilt, auch gemischt — Version 1.1.0
2. **Addition** — Version 1.2.0

Jedes Paket: Tests zuerst, dann beide Suiten grün, `README.md` und `CLAUDE.md`
nachgezogen. Der README-Satz „Keine Division“ entfällt mit Paket 1.

## Prüfungen, die nicht fehlen dürfen

- Ein alter Stand ohne die neuen Felder lädt mit unveränderten Karten.
- Eine Divisionsantwort lässt `cards` unberührt, eine Mal-Antwort `divCards`.
- Eine Plus-Antwort verändert keine Karte, auch nicht nach langer Wartezeit.
- Plus: Summe immer in einem gewählten Abschnitt, kein Summand unter 1.
- Gemischt: jede gewählte Übungsart kommt vor, keine nicht gewählte.
- Browser: Auswahl in jede Richtung ändern, auch vom Fertig-Bildschirm und bei offener
  Fehleranzeige; Plus mit Mikrofon ohne erkanntes Ergebnis.

## Dem Umsetzer überlassen

Namen der neuen Funktionen, Aussehen des Umschalters im Stil der vorhandenen
Menüknöpfe, genaue Formulierung der englischen Texte.
