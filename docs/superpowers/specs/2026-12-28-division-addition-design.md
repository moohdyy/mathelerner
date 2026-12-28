# Division und Addition — Design

Datum: 2026-12-28
Status: Entwurf, wartet auf Freigabe

## Absicht

Der Trainer fragt neben dem Einmaleins auch die Umkehraufgaben (`42 : 7`) und
Additionen bis 100 ab. Die Division wird auswendig gelernt wie das Einmaleins.
Bei der Addition — und später der Subtraktion — geht es **nur um die Übung,
nicht um das Abhaken konkreter Aufgaben**.

## Ziele

- Drei Übungsarten: Mal, Geteilt, Plus. Eine zur Zeit, pro Profil gespeichert.
- Division mit eigenem Lernfortschritt, nach denselben Regeln wie das Einmaleins.
- Addition als endlose Übung, Zahlenraum bis 20 oder bis 100.
- Bestehender Fortschritt bleibt vollständig erhalten.

## Nicht-Ziele

- Subtraktion und der Zahlenraum bis 1000: später. Das Design lässt Platz dafür.
- Gemischte Übungsarten, Division mit Rest, Aufgaben mit 0.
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
| Zeile unten | noch n von m offen | noch n von m offen | heute n Aufgaben, k richtig |
| Fertig-Bildschirm | ja | ja | nie |

- **Geteilt:** `42 : 7` kommt nur dran, wenn 6 **und** 7 ausgewählt sind.
- **Plus, falsche Antwort:** Lösung zeigen, mit „Weiter“ zur nächsten Aufgabe.
- **Wechsel der Übungsart** im Menü: Die wartende Aufgabe wird ungewertet
  verworfen, beim Schließen kommt eine neue. Eine offene Fehleranzeige bleibt
  stehen, bis sie bestätigt ist. Dasselbe gilt für den Zahlenraum.

### Menü

Der Umschalter steht oben in den Einstellungen:

```
Übungsart     [ Mal ]  [ Geteilt ]  [ Plus ]

bei Mal / Geteilt:                 bei Plus:
  Zeitschwelle                       Zahlenraum  [ bis 20 ] [ bis 100 ]
  Zahlenreihen                       Heute: 24 Aufgaben, 21 richtig
  Fortschritt
  Boxen und Raster
```

Was zur Übungsart nicht passt, ist ausgeblendet. Im Raster der Division steht
die Zeile für das Ergebnis und die Spalte für den Teiler.

## Umsetzung

Weiterhin nur `logic.js` und `index.html`, keine Abhängigkeit.

### Daten

`STATE_VERSION` bleibt 1. Fehlende oder kaputte Felder heilt `loadState`:

| Feld | Inhalt | heilt auf |
|---|---|---|
| `settings.mode` | `'mul'`, `'div'`, `'add'` | `'mul'` |
| `settings.addRange` | `20`, `100` | `100` |
| `divCards` | 100 Karten, Schlüssel `Ergebnis x Teiler` | je fehlender Karte eine neue |
| `practice.add` | `{ day, answered, correct }` | leer |

`cards` bleibt allein dem Einmaleins vorbehalten: `pickNext` läuft über alle
Schlüssel der übergebenen Karten, Divisionskarten darin würden sich mischen.

### `logic.js`

- Eine reine Funktion beschreibt eine Aufgabe aus Übungsart und Schlüssel:
  Operanden, Ergebnis, sichtbarer Text, gesprochener Text. Sie ersetzt alle
  Stellen in `index.html`, die heute selbst `a × b` bilden oder ausrechnen.
- Plus-Generator mit `opts.rng`: erst die Summe gleichverteilt aus
  `[Zahlenraum / 10, Zahlenraum]`, dann den ersten Summanden aus
  `[1, Summe − 1]`. Keine der letzten drei Aufgaben wiederholt sich.
- Tageszähler: Der lokale Kalendertag kommt als Parameter herein; ein neuer Tag
  beginnt bei 0.
- `openCount`, `boxDistribution` und `cardViews` rechnen über die Karten der
  aktiven Übungsart.
- Sprachpakete: Divisionszeichen (`:` deutsch, `÷` englisch), gesprochene
  Formen („42 geteilt durch 7“, „47 plus 38“) und die neuen Menütexte.

### `index.html`

- `submitAnswer` bleibt die einzige Stelle, die wertet. Bei Plus zählt sie die
  Übung und ruft `gradeAnswer` **nicht** auf.
- `clockRunning()` liefert bei Plus `false`; damit laufen weder Balken noch
  Frist. Der Balken ist ausgeblendet.
- Die Aufgabe merkt sich ihre Übungsart selbst. Gewertet wird nach dieser, nicht
  nach der gerade eingestellten.
- Ein Wechsel setzt `recent`, `freeplay` und die Auffrischungsquote zurück und
  zieht auch vom Fertig-Bildschirm aus eine neue Aufgabe.
- `stats.totalAnswers` und `stats.sessions` zählen über alle Übungsarten.

### Spracheingabe

- Plus hat keine Frist, also ruft niemand `settleForDeadline()`. Eine
  verschluckte Antwort meldet die Nachfrist nach dem Sprechende
  („Nicht verstanden — bitte nochmal“); getippt werden kann immer.
- Bei `36 : 6` gilt die nachgesprochene Aufgabe als richtig, weil die 6 darin
  vorkommt. Das ist bei `1 × 7` heute schon so und wird hingenommen: Der Fehler
  geht zugunsten des Kindes.
- Divisionsergebnisse sind kurze Wörter, die Chrome öfter verschluckt. Die
  vorhandenen Schutzregeln gelten unverändert; mit echtem Mikrofon nachprüfen.

## Pakete

1. **Division** samt Umschalter Mal/Geteilt — Version 1.1.0
2. **Addition** — Version 1.2.0

Jedes Paket: Tests zuerst, dann beide Suiten grün, `README.md` und `CLAUDE.md`
nachgezogen. Der README-Satz „Keine Division“ entfällt mit Paket 1.

## Prüfungen, die nicht fehlen dürfen

- Ein alter Stand ohne die neuen Felder lädt mit unveränderten Karten.
- Eine Divisionsantwort lässt `cards` unberührt, eine Mal-Antwort `divCards`.
- Eine Plus-Antwort verändert keine Karte, auch nicht nach langer Wartezeit.
- Plus: Summe nie über dem Zahlenraum, kein Summand unter 1.
- Browser: Wechsel in jede Richtung, auch vom Fertig-Bildschirm und bei offener
  Fehleranzeige; Plus mit Mikrofon ohne erkanntes Ergebnis.

## Dem Umsetzer überlassen

Namen der neuen Funktionen, Aussehen des Umschalters im Stil der vorhandenen
Menüknöpfe, genaue Formulierung der englischen Texte.
