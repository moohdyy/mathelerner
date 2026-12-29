# Einmaleins-Trainer

Ein ablenkungsfreier Einmaleins-Trainer, der vollständig im Browser läuft.
Kein Backend, kein Framework, keine Abhängigkeiten, kein Build-Schritt.

## Idee

Zufällige Aufgaben aus dem kleinen Einmaleins (1×1 bis 10×10, 100 Karten,
`7×8` und `8×7` getrennt). Wer eine Aufgabe dreimal **schnell und richtig**
löst, bekommt sie nicht mehr gestellt — übrig bleiben die Problemaufgaben.
Gemeisterte Aufgaben kommen nach 2, dann 7, dann 30 Tagen einmal zur Kontrolle
wieder.

Dazu gibt es die Umkehraufgaben: `42 : 7` zu `6 × 7`, ebenfalls 100 Karten mit
eigenem Fortschritt und denselben Regeln. Und es gibt Plus und Minus bis 1000, als reine
Übung ohne Karten. Alle vier Übungsarten lassen sich einzeln oder gemischt üben.

## Nutzung

Für den reinen Tastaturbetrieb genügt ein Doppelklick auf `index.html`.
Dabei funktionieren auch die Aufgaben vorlesen (🔊). Das Mikrofon (🎤) ist
über `file://` absichtlich deaktiviert: Chrome zählt `file://` als sicheren
Kontext, aber die Spracheingabe wird dort aus Sicherheitsgründen blockiert.
Ein Lernender, der Antworten sprechen möchte, nutzt den lokalen Server oder
GitHub Pages.

Bei eingeschaltetem Mikrofon steht unter der Aufgabe eine Statuszeile: ein
Pegel aus fünf Balken zeigt, ob man noch warten muss, sprechen darf, gehört
wird oder ob gerade erkannt wird. Nach jedem Versuch steht darunter der
Wortlaut, den der Erkenner verstanden hat — auch wenn er danebenlag.

Für die **Spracheingabe** ist HTTPS oder `localhost` Pflicht:

```
python3 -m http.server 8000
# dann http://localhost:8000/ öffnen
```

Oder über GitHub Pages veröffentlichen: Repository-Einstellungen → Pages →
Branch auswählen, Ordner `/ (root)`.

## Bedienung

| Element | Bedeutung |
|---|---|
| 🔊 | Aufgabe vorlesen, dazu ein Ton nach jeder Antwort: Ping bei richtig, Buzzer bei falsch oder abgelaufener Zeit |
| 🎤 | Antwort sprechen statt tippen |
| ☰ | Profile, Übungsarten, Sprache, Zeitschwelle, Zahlenreihen, Fortschritt |
| Enter oder der Knopf | Antwort abschicken, nach einem Fehler weiter |
| Nummernblock | nur auf Handy und Tablet, siehe unten |

Auf Handy und Tablet erscheint statt der Bildschirmtastatur ein Nummernblock.
Die richtige Antwort geht sofort weiter, ohne „OK“: bei `7 × 8` genügen 5 und 6.
Eine falsche Zahl zählt erst mit „OK“ oder wenn die Zeit um ist; bis dahin löscht
⌫ die letzte Ziffer. Eine angeschlossene Tastatur funktioniert genauso.

Unter der Aufgabe läuft ein Balken ab. Solange er grau ist, zählt eine
richtige Antwort als Treffer und die Aufgabe wandert eine Box weiter. Ab der
Marke wird er bernsteinfarben und dicker: die Antwort zählt weiterhin, die
Aufgabe bleibt aber stehen — sie fällt dadurch aber auch nicht zurück. Ist der
Balken leer, ist die Zeit um und die Aufgabe gilt als falsch. Die ganze
Fläche leuchtet nach jeder Antwort kurz grün oder rot auf und trägt dabei ein
✓ oder ✗ in der Mitte. Bei Plus und Minus gibt es keinen Balken und keine Frist.

Unter „Alle Aufgaben“ steht, was die vier Boxen bedeuten — **neu**,
**geübt**, **fast sicher**, **gemeistert** — wie viele Aufgaben in jeder
stehen und wie eine Aufgabe von einer Box in die nächste wandert. Darunter
zeigt für Mal und Geteilt, soweit gewählt, ein 10×10-Raster jede einzelne Aufgabe: bei Mal ist
die Zeile der erste Faktor und die Spalte der zweite, bei Geteilt die Zeile das
Ergebnis und die Spalte der Teiler. Jede Karte ist ein Gefäß, das sich mit jedem
Treffer weiter füllt. Ein Tipp auf eine Zelle nennt Box, beste Zeit,
Trefferquote und — bei gemeisterten Aufgaben — den nächsten
Auffrischungstermin.

Der Fortschritt liegt pro Profil im `localStorage` des Browsers und wird nicht
zwischen Geräten synchronisiert.

## Übungsarten

Ganz oben unter „Einstellungen“ stehen die Schalter **Mal**, **Geteilt**, **Plus** und
**Minus**, beliebig kombinierbar. Die gewählten kommen etwa gleich oft dran;
mindestens einer bleibt immer an. Die Auswahl gehört zum Profil. Eine
abgeschaltete Übungsart behält ihren Fortschritt, und die Anzeigen („noch n von m
offen“, Boxen, langsamste Aufgaben) zählen nur die gewählten. Das Menü zeigt nur,
was zur Auswahl passt. Ein Wechsel wertet nie eine Karte.

## Plus und Minus

Plus- und Minus-Aufgaben werden ausgewürfelt. Es geht um die Übung, nicht ums
Abhaken: keine Karten, keine Boxen, keine Zeitschwelle, keine Frist. Nach einer
falschen Antwort steht die Lösung da, bis „Weiter“ gedrückt wird. Gezählt wird
nur der Tag, getrennt je Übungsart — unten (mit „ · “ getrennt) und im Menü steht
je gewählter Art eine Zeile, etwa „Plus heute: 24, davon 21 richtig“ und „Minus
heute: 10, davon 9 richtig“. Am nächsten Tag beginnt es bei 0.

Minus ist `52 − 17`, gesprochen „52 minus 17“. Das Ergebnis ist mindestens 1, die
abgezogene Zahl ebenfalls — negative Zahlen und die 0 kommen nicht vor.

Der **Zahlenraum für Plus und Minus** gilt für beide gemeinsam. Bei Plus richtet
er sich nach dem Ergebnis, bei Minus nach der ersten Zahl, also der größten:
„bis 10“ heißt 2 bis 10, „10 bis 20“ heißt 11 bis 20, „20 bis 100“ heißt 21 bis
100, „100 bis 1000“ heißt 101 bis 1000 mit beliebigen Zahlen. Ausgewählt wird wie
bei den Zahlenreihen; die gewählten kommen etwa gleich oft dran. **Vorgabe ist
bis 100**: 10, 20 und 100 sind an, „Alle“ und 1000 aus — wer bis 1000 üben will,
tippt auf „100 bis 1000“ (alle vier gewählt heißt „Alle“). Bestehende Profile
bekommen die 1000 nicht von selbst. Bei Spracheingabe versteht der Trainer auch
„tausend“ und „eintausend“ (englisch „one thousand“), die Schreibweise „1.000“
beziehungsweise „1,000“ (nur für die 1000) und „a hundred and five“ als 105; am Nummernblock und mit
der Tastatur lassen sich vier Ziffern eingeben. Die Zahlenreihen gelten für Plus und Minus nicht.

Sind in der Mischung alle Karten gemeistert, geht es mit Plus und Minus weiter;
„Alles gemeistert“ erscheint nur ohne sie.

## Zahlenreihen

Anfangs ist „Alle“ an. **Antippen wählt aus:** Der erste Tipp auf eine Zahl wählt
nur diese, weitere nehmen dazu, nochmal tippen entfernt. Ist nichts mehr oder
alles einzeln gewählt, gilt wieder „Alle“. Gewähltes ist gefüllt und trägt ein ✓.

**Eine Aufgabe kommt dran, wenn eine ihrer Zahlen ausgewählt ist.** Die 7 allein
ergibt je Übungsart 19 Aufgaben, 7 und 8 zusammen 36. Bei Mal zählen die beiden
Faktoren, bei Geteilt der Teiler und das Ergebnis: Mit der 7 kommen `42 : 7` und
`42 : 6` dran, `10 : 5` nicht. „nur schwere“ ist strenger: Dort müssen beide
Zahlen aus 3, 4, 6, 7, 8 und 9 sein (je Übungsart 36 Aufgaben).

Was nicht ausgewählt ist, ruht nur: die Karten behalten Box, beste Zeit und
Trefferquote und stehen weiter im Raster, dort als leere gestrichelte Zellen.
Werden sie wieder ausgewählt, geht es dort weiter, wo es aufgehört hat. Auch
Auffrischungen ruhender Karten kommen nicht dran, und der Fortschritt („noch
n von m offen“) zählt nur die ausgewählten Aufgaben. Ein Wechsel der Auswahl
wertet nie eine Karte; steht gerade eine Aufgabe auf dem Bildschirm, die
danach nicht mehr dazugehört, wird sie ungewertet durch eine neue ersetzt.

## Sprache

Unter „Einstellungen“ steht neben der Zeitschwelle die **Sprache**, derzeit
Deutsch oder Englisch. Sie gehört zum Profil, nicht zum Gerät, und stellt
alles zugleich um: die Oberfläche samt Boxnamen und Rasterhinweisen, das
Vorlesen der Aufgabe und die Spracherkennung. Wer auf Englisch übt, hört
„1 times 3“ und wird mit „forty-eight“ verstanden — ohne die Sprache zu
wechseln wäre das eine Erkennung in der falschen Sprache und damit eine
falsche Antwort.

Weil die Sprache am Profil hängt, können auf demselben Gerät ein deutsches und
ein englisches Kind nebeneinander üben; der Wechsel des Profils wechselt die
Oberfläche mit. Die Sprachnamen im Menü stehen bewusst in ihrer eigenen
Sprache — „English“ findet auch, wer das deutsche Menü nicht lesen kann.

Ein Profil, das beim allerersten Start angelegt wird, übernimmt die Sprache
des Browsers und fällt auf Deutsch zurück, wenn der Browser eine unbekannte
meldet. Ein später im Menü angelegtes Profil erbt dagegen die Sprache des
gerade aktiven: wer das Menü bedient, liest es in dieser Sprache, und das ist
die bessere Vermutung als die Browsereinstellung. Der Fortschritt eines
Profils ist von der Sprache unberührt — ein Wechsel verändert keine einzige
Karte.

## Browser-Unterstützung

| | Tastatur | Vorlesen | Spracheingabe |
|---|---|---|---|
| Chrome / Edge | ✓ | ✓ | ✓ |
| Safari | ✓ | ✓ | ✓ |
| Firefox | ✓ | ✓ | — |

Firefox liefert keine `SpeechRecognition`-API; der 🎤-Knopf erscheint dort nicht.

## Tests

```
node --test test/*.test.js
node test/browser/run.js
```

Die 280 Tests der ersten Zeile decken ab: Zahlenparser in beiden Sprachen,
Sprachpakete und Übersetzer, Scheduler, die zweistufige Zeitanzeige, Speicherschicht, der
Anzeigezustand des Mikrofons, die Auswahl des gewerteten Werts aus einem
Erkennungsergebnis, die Auswahl der Zahlenreihen und Übungsarten, die
Plus- und Minus-Aufgaben samt Tageszählern und
die Fortschrittsanzeige in `logic.js`. Die zweite Zeile prüft `index.html` in
headless Chrome.
Sprachein- und -ausgabe werden manuell verifiziert — sie brauchen echte Browser
und ein echtes Mikrofon.

## Dokumente

- Design: `docs/superpowers/specs/2026-09-07-einmaleins-trainer-design.md`
- Design der Mehrsprachigkeit: `docs/superpowers/specs/2026-09-11-mehrsprachigkeit-design.md`
- Design der Übungsarten: `docs/superpowers/specs/2026-12-28-division-addition-design.md`
- Design der Auswahl: `docs/superpowers/specs/2026-12-28-auswahl-design.md`
- Design von Minus und Zahlenraum bis 1000: `docs/superpowers/specs/2026-12-29-subtraktion-tausend-design.md`
- Plan: `docs/superpowers/plans/2026-09-07-einmaleins-trainer.md`

## Was bewusst nicht gebaut wurde

Diese Grenzen sind bewusste Entwurfsentscheidungen:

- Kein Punktesystem, keine Abzeichen, keine Sounds oder Leaderboards
- Keine erweiterte Multiplikationstabelle, keine Division mit Rest
- Keine Auswertung, welche Plus- oder Minus-Aufgaben schwerfallen
- Kein Export/Import von Fortschritt
- Keine Synchronisation zwischen Geräten — der Fortschritt liegt im `localStorage` des einzelnen Browsers, pro Profil
