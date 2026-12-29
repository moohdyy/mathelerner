# Subtraktion und Zahlenraum bis 1000 — Design

Datum: 2026-12-29 · Status: verbindlich, Umfang: kleine Änderung
Ergänzt `2026-12-28-division-addition-design.md` und
`2026-12-28-auswahl-design.md`; bei Zahlenräumen gilt dieses Dokument.

## Absicht

Der Trainer fragt auch Minus ab, und Plus wie Minus reichen bis 1000. Beides ist
reine Übung wie Plus heute: keine Karten, keine Boxen, keine Uhr.

**Misslungen wäre es**, wenn eine Minus-Aufgabe eine Karte verändert, ein Kind
Fortschritt verliert oder nach dem Update ungefragt Aufgaben bis 1000 bekommt.

## Ansätze

| Ansatz | Abwägung |
|---|---|
| **Vierte Übungsart, gemeinsamer Zahlenraum (gewählt)** | Wenig Menü, dieselben Regeln wie Plus. Plus bis 1000 und Minus bis 20 zugleich geht nicht. |
| Eigener Zahlenraum je Übungsart | Flexibler, aber doppelt so viele Knöpfe. |
| Karten für Minus | Verworfen: bei Tausenden Aufgaben würde man nie fertig. |

## Verhalten

- **Minus** ist mit Mal, Geteilt und Plus frei kombinierbar. Das Ergebnis ist
  mindestens 1, die abgezogene Zahl ebenfalls. Alles Übrige gilt wie bei Plus.
- **Zahlenraum** gemeinsam für Plus und Minus: bis 10 (2–10), 10 bis 20 (11–20),
  20 bis 100 (21–100), neu 100 bis 1000 (101–1000). Es zählt die größte Zahl der
  Aufgabe: bei Plus die Summe, bei Minus die erste Zahl.
- Bis 1000 kommen beliebige Zahlen dran, nicht nur glatte Hunderter.
- **Vorgabe ist „bis 100“**: Neue Profile, bestehende Profile und kaputte Werte
  stehen auf `10, 20, 100`. Im Menü sind dann diese drei Knöpfe an, nicht „Alle“.
  „Alle“ schließt 1000 ein, auch wenn es durch Abwählen des letzten Knopfs
  entsteht.
- **Tageszähler** getrennt, je gewählter Übungsart eine Zeile: „Plus heute: 24,
  davon 21 richtig“, „Minus heute: 10, davon 9 richtig“. In der Zeile unten im
  Trainer stehen sie mit „ · “ hintereinander.
- **Sprache:** sichtbar `52 − 17` (echtes Minuszeichen), gesprochen
  „52 minus 17“, in beiden Sprachen.
- **Eingabe:** vier Ziffern. Die Spracheingabe versteht „tausend“,
  „eintausend“, „one thousand“ und die Schreibweise des Erkenners mit
  Tausendertrennung („1.000“ deutsch, „1,000“ englisch), außerdem „a hundred and
  five“ als 105.
- Auch `1000 − 246` passt bei 320 px Breite in eine Zeile.

## Daten

`STATE_VERSION` bleibt 1. `settings.modes` darf `'sub'` enthalten,
`settings.addSections` darf `1000` enthalten, `practice.sub` hat die Form von
`practice.add` und heilt für sich allein auf leer.

## Pakete

1. **Minus** — Version 1.5.0
2. **Zahlenraum bis 1000** — Version 1.6.0

## Nicht-Ziele

Negative Ergebnisse, Aufgaben mit 0, Kettenaufgaben, eigene Zahlenräume je
Übungsart, eine Auswertung schwieriger Aufgaben.

## Dem Umsetzer überlassen

Schriftgröße langer Aufgaben, genaue englische Texte.
