# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Ein Einmaleins-Trainer, der vollständig im Browser läuft. Was das Tool fachlich
tut und wie man es benutzt, steht im `README.md` — hier steht nur, was beim
Arbeiten am Code wichtig ist und sich nicht aus einer einzelnen Datei ergibt.

## Kommandos

```
node --test test/*.test.js           # gesamte Suite (aktuell 280 Tests)
node --test test/parser.test.js      # eine einzelne Datei
node test/browser/run.js             # die Browser-Prüfungen für index.html
python3 -m http.server 8000          # zum Ausprobieren, dann http://localhost:8000/
```

**Der nackte Aufruf `node --test` funktioniert nicht mehr.** Sein Suchmuster
enthält `**/test/**/*.js`, und seit der Browser-Harness unter `test/browser/`
liegt, führt er `run.js`, `mocks.js` und `scenario.js` als Testdateien aus —
drei Fehlschläge, die nichts mit dem Code zu tun haben. Deshalb das ausdrück-
liche Muster `test/*.test.js`; die Shell löst es auf, Node bekommt eine
Dateiliste. `node --test test/` funktioniert ebenfalls nicht: Node 22 deutet
das Verzeichnis als Modulpfad und bricht mit `MODULE_NOT_FOUND` ab. Einzelne
Dateien nur mit vollem Pfad.

Es gibt keine `package.json`, keinen Build-Schritt, keinen Linter und keine
Abhängigkeit — auch keine Entwicklungsabhängigkeit. Der Testrunner ist der in
Node eingebaute. Das ist eine Vorgabe, kein Zufall: wer hier ein Paket
hinzufügt, bricht den Entwurf.

## Aufbau

Genau **zwei ausgelieferte Dateien** im Wurzelverzeichnis:

- **`logic.js`** — reine Logik in nummerierten Abschnitten mit
  Banner-Kommentaren: Sprachpakete, Zahlenparser, Karten und Scheduler,
  Zeitanzeige, Mikrofonzustand, Speicherschicht, Fortschrittsanzeige. Wird per
  UMD-Hülle sowohl von `<script src>` im Browser als auch von `require()` in
  den Tests geladen.
- **`index.html`** — Markup, Styles und die gesamte DOM-, Sprach- und
  Ereignisanbindung in einem inline `<script>`.

### Die tragende Regel

**`logic.js` fasst niemals `window`, `document`, `localStorage`, `Date.now()`
oder `Math.random()` an.** Zeit, Zufall und Storage werden als Parameter
hineingereicht — `opts.now`, `opts.rng`, das Storage-Objekt mit
`getItem`/`setItem`. Die Sprache gehört in dieselbe Reihe: sie wird als
Parameter hineingereicht, `logic.js` liest sie nie selbst aus einem Profil.
Genau das macht Scheduler, Speicherschicht und Textbildung ohne Browser
testbar, und genau daran hängen die 280 Tests.

Die einzige erlaubte Ausnahme ist `typeof self !== 'undefined' ? self : this`
in der UMD-Hülle. `logic.js` muss außerdem CommonJS-kompatibel bleiben — kein
`import`/`export`, sonst brechen die Tests.

Wer eine neue Entscheidungslogik in `index.html` schreibt, sollte prüfen, ob
sie nicht als reine Funktion nach `logic.js` gehört. Von den beiden Stellen,
an denen eine Fehlbewertung dauerhaften Schaden anrichtet, liegt nur noch eine
in `index.html`: ob eine Antwort zählt. Welcher Wert aus einem
Erkennungsergebnis gewertet wird, rechnet `ML.chooseSpokenAnswer` — sie hat
genau deshalb den Weg nach `logic.js` genommen, weil sie in `index.html`
unsichtbar und ungetestet falsch lag.

## Version

`ML.VERSION` ganz oben in `logic.js` ist die **einzige** Stelle, an der die
Version des ausgelieferten Codes steht. Sie folgt `MAJOR.MINOR.PATCH`, und das
Menü zeigt sie unten rechts an — eine zweite Stelle mit derselben Zahl liefe
irgendwann auseinander und die Anzeige würde lügen.

**Jeder Commit, der `index.html` oder `logic.js` ändert, erhöht sie genau
einmal**: Patch für Korrekturen und Kleinkram, Minor für neue Funktionen,
Major nur auf ausdrückliche Ansage. Commits, die allein Tests oder Dokumente
berühren, lassen sie stehen. Eine vergessene Erhöhung ist derselbe Fehler wie
eine doppelte — die angezeigte Zahl soll beantworten, welcher Stand gerade im
Browser läuft.

Das Element `#version` trägt **kein** `data-i18n`. Der Text hat einen
Platzhalter, und `data-i18n` kann keine Parameter; `applyLanguage()` setzt die
Zeile deshalb selbst und nimmt damit auch jeden Sprachwechsel mit.

## Fachlogik, die man leicht falsch macht

Die verbindliche Quelle ist
`docs/superpowers/specs/2026-09-07-einmaleins-trainer-design.md`. Diese Punkte
sind mehrfach falsch umgesetzt worden:

- Eine Karte steigt **nur bei richtig UND schnell** eine Box. Richtig aber zu
  langsam lässt sie stehen — kein Fortschritt, aber ausdrücklich auch **kein**
  Rückschritt. Nur eine falsche Antwort setzt auf Box 0 zurück.
- **Die sichtbare Uhr hat zwei Stufen, und die zweite ist der Grund, warum es
  die erste Regel noch gibt.** Der Timer läuft zuerst gegen die Zeitschwelle
  („schnell genug", Karte steigt) und danach durch eine **Kulanzphase** weiter
  bis zur **Gesamtfrist** = `ML.TIME_LIMIT_FACTOR` × Schwelle (derzeit 3×). In
  der Kulanz zählt eine richtige Antwort immer noch als „richtig, aber zu
  langsam": Karte bleibt stehen, kein Rückschritt. Erst der Ablauf der
  **Gesamtfrist** wertet die Karte als falsch.
  Wer den Timer auf die Zeitschwelle verkürzt, beseitigt damit die Regel
  darüber vollständig — es gäbe dann kein „zu langsam" mehr, weil vorher
  abgebrochen würde. Die Phasen rechnet `ML.timePhase` / `ML.timeDisplay`; die
  Wertung selbst macht weiterhin allein `gradeAnswer` aus der gemessenen Zeit.
- Bei aktivem Mikrofon gilt `thresholdMs() + STT_THRESHOLD_BONUS_MS`, weil
  Sprechen länger dauert als Tippen. Das gilt auch für den sichtbaren Timer
  und die Gesamtfrist — sonst läuft der Balken gegen eine andere Zeit, als
  gewertet wird.
- **Der Fristablauf wertet ausschließlich über `submitAnswer`.** Er ruft sie
  mit dem vierten Argument `timeUp` und fasst die Speicherschicht nicht selbst
  an. Es darf genau eine Stelle geben, die eine Karte verändert; ein zweiter
  Weg dorthin läuft irgendwann auseinander. Im freien Weiterüben wertet auch
  der Fristablauf nichts — dieselbe Weiche wie bei jeder anderen Antwort.
- **Der Timer läuft nie, wenn die Uhr steht.** `session.startedAt === 0` heißt
  „wird gerade vorgelesen"; hinter dem offenen Menü und in `awaitingAck` läuft
  ebenfalls nichts. `clockRunning()` bündelt diese Frage, `updateTimer()`
  ist der einzige Weg, den Timer zu stellen — deshalb darf sie aus jedem
  Zustandswechsel heraus gerufen werden, und deshalb können Anzeige und
  Wertung nicht auseinanderlaufen. Die Stellen, die die Uhr neu starten,
  ziehen alle mit: `nextQuestion`, das Ende des Vorlesens in `readQuestion`,
  das Abschalten des Vorlesens, `closeMenu` und `retryUnderstood`.
- **Vorgelesen wird nur über `readQuestion`, abgebrochen nur über
  `cancelReading`.** Ein abgebrochenes Vorlesen meldet sein Ende verspätet —
  dann läuft schon das nächste. Ohne die laufende Nummer `readingId` öffnete
  diese Meldung das Mikrofon mitten in die eigene Sprachausgabe, und der
  Erkenner hörte die App statt das Kind. Hinter dem offenen Menü wird nicht
  vorgelesen; `session.unread` merkt es vor, `closeMenu` holt es nach.
- **Die Töne nach einer Antwort gehören zum Vorlesen** (`playTone`, nur bei
  `settings.tts` und `tts.unlocked`). `readQuestion` wartet auf `toneEndsAt`;
  Uhr und Mikrofon starten wie immer erst nach dem Vorlesen. Ohne Ton muss
  `speak` im selben Tick laufen, iOS verlangt dafür den Klick selbst. Ein
  Erkennungsfehler bleibt stumm. Auf einem angehaltenen Audioausgang wird der
  Ton ausgelassen statt eingeplant, sonst klänge er irgendwann ins offene Mikrofon.
- **`stopListening` lässt den Erkenner los, bevor sie ihn abbricht.** Sonst
  wertet dessen `end` ein unfertiges Segment, auch hinter dem offenen Menü.
  Chrome verhindert das zufällig, weil es vorher `aborted` meldet.
- **`startListening` setzt den Pegel-Zustand zurück.** Das Ende der eigenen
  Sprachausgabe zählte sonst als Sprechende des Kindes: 0 ms, immer „schnell“.
- **Der Erkenner läuft im Dauermodus (`continuous = true`).** Im
  Einzeläußerungsmodus verliert Chrome kurze Äußerungen — „sechs“ kam in acht
  von neun Versuchen gar nicht an: kein `result`, kein `nomatch`, kein
  `error`, nur ein stilles `end`. Die Karte lief dann in den Fristablauf und
  wurde **falsch** gewertet, obwohl das Kind richtig geantwortet hatte.
  „sechsunddreißig“ kam immer durch — der Fehler trifft also ausgerechnet die
  Aufgaben der kleinen Reihen. Wer auf `continuous = false` zurückstellt, holt
  ihn zurück.
- **Die Zeit wird bis zum Sprechschluss gemessen, den der Pegel liefert** —
  `ML.voiceStep` in `logic.js`, gespeist aus einem eigenen Mikrofonstrom neben
  der Erkennung. Der Erkenner kann ihn nicht liefern: im Dauermodus feuert
  `speechend` einmal pro Durchgang statt einmal pro Äußerung, und sein Ergebnis
  kommt gemessen 1,5 bis 6,2 s später. Bei einer Schwelle von 4000 ms wäre das
  keine Unschärfe mehr, sondern die Messung selbst.
  `ML.voiceStep` meldet das Ende **zum Beginn der Stille**, nicht zu deren
  Bestätigung eine Nachlaufzeit später — sonst lägen 400 ms auf jeder Antwort.
  Fällt der Pegel-Detektor aus (keine Berechtigung), fällt die Messung auf den
  Zeitpunkt des Ergebnisses zurück; das kostet Genauigkeit und nichts weiter.
  `retryUnderstood` muss `stt.spokeEndAt` **und** `stt.voiceEndAt` zurücksetzen:
  der gemessene Sprechschluss gehört zum verworfenen Versuch und läge sonst
  *vor* dem neuen Uhrenstart — ein danach noch eintreffendes Ergebnis würde mit
  0 ms gewertet.
- **Im Dauermodus überspannt ein Erkenner mehrere Äußerungen.** Die Segmente
  einer bereits gemeldeten Äußerung bleiben vor der neuen stehen, deshalb
  bekommt `ML.chooseSpokenAnswer` mit `from`, wo die noch unbeantwortete
  beginnt. Ohne das würde die Antwort auf die *vorige* Frage gegen die
  aktuelle gewertet. Ein kaputtes `from` heilt auf den Anfang, nie auf „alles
  übersprungen“ — das verschluckte eine richtige Antwort lautlos.
  „Nichts verstanden“ beendet den Durchgang daher **nicht** mehr; es verbraucht
  nur die Segmente, und das Kind antwortet in denselben Erkenner hinein.
- **Verbraucht ist nur ein *finales* Segment.** `ML.consumedSegments` rechnet
  `pass.consumed` bis einschließlich des letzten finalen Segments — nie bis
  zum Ende der Liste. Ein nicht finales Segment ist nicht erledigt, sondern
  noch im Fluss: der Erkenner revidiert es weiter. Gemessen auf 1×1: „And“ →
  „And I“ → „I“ → „1“ → „eins“, alles Segment 0. Die Nachfrist finalisierte
  „I“ per `assumeFinal`, fand keine Zahl und meldete das — und weil das
  unfertige Segment dabei als verbraucht galt, schnitt `from` die gleich
  darauf eintreffende **richtige** Antwort weg. Das Kind bekam „Nicht
  verstanden“ für eine richtige Antwort. `previous` ist dabei die Untergrenze:
  was verbraucht war, bleibt verbraucht.
  Aus demselben Grund hängt `sawSpeech` am Ergebnis und nicht an `speechstart`:
  das feuert im Dauermodus nur einmal pro Durchgang.
- **Nach einem finalen Ergebnis folgt im Dauermodus kein `end`.** Der Watchdog
  muss dort die lange Frist stellen; mit der kurzen schösse er drei Sekunden
  nach jeder Antwort den laufenden Durchgang ab.
- **Im Dauermodus schließt `speechend` die Äußerung ab, nicht `end`.** Der
  Erkenner markiert seine Segmente dort oft nie als final — er hält den
  Durchgang für die nächste Äußerung offen. Die richtige Antwort steht dann
  als Zwischenergebnis da, während die Uhr gegen die Gesamtfrist läuft, und
  **die Frist wertet die Karte falsch**: gemessen mit „[0 interim] 12“ auf 3×4
  und „One“ auf 1×1, beide richtig, beide verloren. Deshalb bewaffnet das
  Sprechende eine Nachfrist (`STT_SETTLE_MS`), und `settleUtterance` wertet
  danach den vorliegenden Stand mit `assumeFinal` — dieselbe Rettung, die
  vorher im `end`-Handler saß und die der Dauermodus ersatzlos entfernt hätte.
  Bewaffnet wird sie von **beiden** Sprechende-Signalen, `speechend` und dem
  Pegel-Detektor: ein Durchgang, der nie ein `speechend` sieht, bliebe sonst
  ewig offen.
- **Die Nachfrist zählt ab dem letzten Ergebnis, nicht ab dem Sprechende.**
  Jedes `result` bewaffnet sie neu. Zählt sie ab dem Sprechende, schlägt sie
  mitten in den Normalfall: die Erkennungslatenz wurde im selben Lauf mit
  1454 ms und 6170 ms gemessen, eine Frist von 2,5 s liegt mittendrin. Im
  Praxislauf hieß das bei **jeder** Antwort zuerst ein falsches „Nicht
  verstanden“ mit Uhr-Neustart und Sekunden später die richtige Wertung.
  Schlimmer noch wertet sie dann den Stand, der gerade dasteht: der Erkenner
  revidiert seine Hypothese, im Log als `3 → 35 → 3` zu sehen, und „3“ gegen
  eine erwartete 35 wirft eine richtige Antwort auf Box 0. Ab dem letzten
  Ergebnis gezählt heißt der Ablauf, was er heißen soll: es kommt nichts mehr.
  Die Frist muss dabei über der gemessenen Latenz liegen — sie deckt auch den
  Durchgang ab, in dem **nie** ein Ergebnis kommt — und deutlich unter der
  Gesamtfrist bleiben.
- **Der Pegel-Detektor ist der einzige Zeuge einer verschluckten Äußerung.**
  Chrome verliert kurze Antworten vollständig: kein `result`, kein `nomatch`,
  kein `error` — „sechs“ kam in einem von neun Versuchen an. Hinge
  `pass.sawSpeech` allein am Erkenner, meldete genau dieser Durchgang nichts,
  das Kind stünde vor „Einen Moment …“ und die Gesamtfrist wertete die Karte
  **falsch**, obwohl es richtig geantwortet hat. Deshalb setzt auch
  `stt.onVoiceStart` aus dem Pegel-Detektor das Flag. Erkennen lässt sich die
  Äußerung damit nicht — aber die Karte bleibt heil und das Kind wird gefragt.
- **Auf Android läuft kein Pegel-Detektor** (`ML.exclusiveMicrophone`). Dort
  bekommt nur einer das Mikrofon. Gemessen am Handy: mit zweitem Strom meldete
  der Erkenner `audiostart` und danach nichts, kein `soundstart`, kein `result`,
  kein `error`; ohne ihn kam jedes Wort an. Der Preis: die Zeit läuft bis zum
  ersten Ergebnis statt bis zum Sprechschluss. Und weil dort niemand das
  Sprechende meldet, bewaffnet schon `speechstart` die Nachfrist; ohne das bliebe
  eine verschluckte Antwort bei Plus und Minus unbemerkt.
- **Die Sprache des Erkenners gehört ins Log.** `start requested (de-DE)`.
  Ohne sie ist ein Erkenner, der in der falschen Sprache zuhört, unsichtbar:
  im Log steht dann „Familiarizes“ für „fünfunddreißig“ und nichts sagt,
  warum. `processLocally` steht daneben, weil die On-Device-Erkennung sich
  anders verhält — andere Latenz, anderes `isFinal`. Seit 1.0.4 steht auch der
  Modellstatus dort (`on-device model for de-DE: downloadable`); ohne ihn war
  nicht zu unterscheiden, ob on-device überhaupt griff.
- **Die On-Device-Route ist aus (`STT_PREFER_LOCAL = false`), und das war eine
  Messung, keine Meinung.** Mit ihr an lieferte der Erkenner bei deutschem
  Profil englische Hypothesen — „Try“, „Try to“, „It's“, „Spy“ für „zwei“,
  während `rec.lang` nachweislich `de-DE` war. Dazu 9348 ms für eine Antwort,
  ein Durchgang ganz ohne Ergebnis binnen sieben Sekunden und verschluckte
  kurze Äußerungen. Ein Erkenner, der in einer anderen Sprache zuhört, als das
  Kind spricht, ist der schwerste Fehlerfall dieser App: die richtige Antwort
  kann gar nicht ankommen. Die Serverroute meldet `available` für jeden Tag.
  Wer die Route wieder anschaltet, misst vorher mit `test/stt-diag/` und einem
  echten Mikrofon — nicht durch Lesen des Codes.
- **`SR.install()` verlangt eine Nutzergeste, solange der Status
  `downloadable` ist.** Gemessen in Chrome 152: aus einem Promise-Callback
  gerufen wirft es `NotAllowedError` und der Status bleibt `downloadable`; aus
  einem echten Klick heraus liefert es `true` und der Status wird `available`.
  Der alte Code rief es genau dort, wo es scheitern musste, und sein `catch`
  verschluckte den Fehler — das deutsche Modell wurde nie geladen und nichts
  im Log sagte das. Deshalb installiert `requestLocalProcessing` nichts mehr;
  sie fragt nur noch ab und berichtet.
- **`SR.available()` antwortet exakt pro Sprachtag.** Gemessen nach dem
  Installieren von allein de-DE: `de-DE` → `available`, `en-US`/`fr-FR`/
  `ja-JP`/`pt-BR` → `downloadable`, ein erfundenes `xx-XX` → `unavailable`.
  Ein falsch-positives `available` gibt es also nicht — wer die falsche
  Erkennungssprache erklären will, muss sie woanders suchen.
- **Der Fristablauf fragt erst das Mikrofon, bevor er eine Karte abwertet.**
  `onDeadlineExpired` ruft `stt.settleForDeadline()`. Der Grund ist gemessen:
  die richtige Antwort steht oft als *nicht finales* Segment da, während die
  Frist abläuft — „20“ auf 10×2, „Two“ auf 2×2, beide richtig, beide verloren.
  Die Nachfrist rettet das nicht, denn sie wird erst vom Sprechende bewaffnet
  und die Gesamtfrist ist vorher dran. Wer den Aufruf entfernt, holt den
  Fehler zurück, bei dem eine laut gesagte richtige Antwort die Karte auf Box
  0 wirft.
- **Nach einem Erkennungsfehler wertet die Frist die Karte gar nicht mehr.**
  `session.recognitionLost` wird von `retryUnderstood` gesetzt und von
  `nextQuestion` zurückgenommen. Läuft die Frist danach ab, wird die Aufgabe
  **ungewertet verworfen** und eine neue gezogen. Beides ist nötig: ohne das
  Verwerfen hinge ein Kind mit totem Mikrofon ewig vor derselben Aufgabe, ohne
  die Regel zerstörte dasselbe Mikrofon in Minuten wochenlangen Fortschritt.
  Die Regel „ein Erkennungsfehler darf niemals eine Karte werten“ galt vorher
  nur für den Moment des Fehlers; die Frist danach hat sie ausgehebelt.
- **Der Fristablauf gehört ins Log.** Er ist der einzige Moment, in dem eine
  Karte eine Box verliert, ohne dass jemand etwas Falsches gesagt hat. Ohne
  die Zeile stehen dort nur ein `aborted` und ein `end`, und der Verlust ist
  unsichtbar — genau daran ist die Ursachensuche zweimal vorbeigelaufen.
- **Eine gemeldete Äußerung ist verbraucht** (`pass.sawSpeech = false` nach
  dem „asking again“). Sonst entschuldigte dasselbe einmalige Sprechen die
  Karte bei jeder weiteren Frist, und eine Aufgabe, die niemand mehr
  beantwortet, bliebe für immer offen.
- **Freies Weiterüben läuft ohne Boxwirkung.** `session.fromFreePlay`
  entscheidet darüber; wer `gradeAnswer` dort erreichbar macht, zerstört den
  Auffrischungsplan durchs bloße Benutzen.
- **Ein Erkennungsfehler darf niemals eine Karte werten.** Nichts verstanden,
  keine Zahl erkannt, Mikrofon streikt, Netzwerk weg → Karte unverändert,
  Aufgabe erneut stellen. Ein Kind mit schlechtem Mikrofon würde sonst in
  Minuten wochenlangen Lernfortschritt zerstören.
- **Ein finales Segment ohne Zahl beendet die Äußerung nicht.** Im
  Dauermodus finalisiert der Erkenner ein Zögern gern als eigenes Segment —
  „Äh“ final, „sechs“ im nächsten. Wurde das erste sofort gemeldet, sah das
  Kind „Nicht verstanden“ und Sekunden später die richtige Wertung.
  `ML.chooseSpokenAnswer` liefert `'none'` deshalb nur mit `assumeFinal`, also
  von Nachfrist, Durchgangsende oder Gesamtfrist; aus dem `result`-Handler
  bleibt es `'pending'`. Der dabei gesetzte Sprechschluss wird freigegeben,
  sonst würde die folgende Antwort ab dem Ende des Zögerns gemessen.
- **Die nachgesprochene Aufgabe ist keine Antwort.** Kinder sagen „70 geteilt
  durch 7“ und überlegen dann; gewertet wurde die letzte Zahl, und die Karte
  fiel auf Box 0. `ML.chooseSpokenAnswer` bekommt deshalb `operands`: besteht die
  erste brauchbare Alternative genau aus diesen beiden Zahlen, gilt dasselbe wie
  ohne Zahl (siehe oben), samt Freigabe des Sprechschlusses über `gradable`. Auf
  die nächste Alternative auszuweichen wäre falsch: das ist meist dieselbe
  Aufgabe, nur verhört („70 geteilt durch 8“). Steht das richtige Ergebnis in
  irgendeiner Alternative, zählt es wie immer.
  Enthält die Aufgabe ihr Ergebnis (`36 : 6`, `1 × 7`), zählt sie weiter als
  richtig. Eine einzelne Zahl ist immer eine Antwort, auch ein Operand.
- **Ein unfertiges Erkennungsergebnis wertet nichts.** Der Erkenner liefert
  wachsende Präfixe — „4“ steht sekundenlang da, bevor „45“ daraus wird. Wer
  das erste Ergebnis mit einer Zahl wertet, wertet das Präfix und wirft die
  Karte auf Box 0, während die richtige Antwort vier Millisekunden später
  eintrifft. `ML.chooseSpokenAnswer` entscheidet das: gewertet wird erst, wenn
  das **letzte** Segment `isFinal` trägt. `rec.interimResults = false`
  schützt nicht davor — die On-Device-Erkennung ignoriert das Flag, deshalb
  steht es jetzt bewusst auf `true` und die Zwischenstände speisen nur die
  Anzeige.
- **Gewertet wird über alle finalen Segmente, nicht über `results[0]`.**
  Zerfällt die Äußerung, steht die Antwort im zweiten Segment („das
  frustrierend“ | „18“) und `results[0]` enthält nur Füllwörter. Die Karte
  bliebe ungewertet, obwohl die Zahl genannt wurde.
- **Ein Durchgang, der nach Sprache ohne Ergebnis endet, ist ein
  Erkennungsfehler.** Er kommt ohne `error` und ohne `result` — nur `end`.
  Wer ihn als Nicht-Ereignis behandelt, lässt das Kind vor „Einen Moment …“
  stehen, während die Uhr weiter gegen die Gesamtfrist läuft; der Fristablauf
  wertet die Karte dann **falsch**, obwohl das Kind gesprochen hat. Der
  `end`-Handler muss deshalb dasselbe tun wie `no-speech`: melden und
  `retryUnderstood` — also die Uhr zurückstellen. Sind Segmente da, die nie
  final wurden, finalisiert er sie (`assumeFinal`), sonst wäre bei einem
  Erkenner ohne `isFinal` das Mikrofon dauerhaft taub.
- **Nach jedem Ergebnis gilt die lange Watchdog-Frist.** Früher galt das nur
  für Zwischenergebnisse, weil nach einem finalen sofort `end` folgte; im
  Dauermodus folgt es überhaupt nicht mehr. Mit der kurzen Frist schießt der
  Watchdog die laufende Äußerung ab, sobald jemand drei Sekunden überlegt —
  im Log als „watchdog: no end after result“ mitten in einer Antwort zu sehen.
- **Eine Aufgabe kommt dran, wenn *eine* ihrer beiden Zahlen gewählt ist —
  außer bei „nur schwere“, dort müssen es beide sein.** Antippen heißt
  auswählen: ein Tipp auf die 7 bringt die ganze 7er-Reihe, 19 Aufgaben. Bis
  1.2.3 galt UND; damit ergab die 7 allein nur 7×7. Für „nur schwere“ bliebe
  mit ODER aber 7×10 drin, deshalb ist es ein eigener Zustand
  (`settings.rowsHard`) und nicht bloß die Auswahl 3, 4, 6, 7, 8, 9 — die gibt
  es einzeln angetippt auch, dann gilt ODER.
  Die Regel steht nur in `ML.cardSelected`. Sie und alles darüber
  (`selectedCardKeys`, `pickNext`, `questionSelected`, die Zähler) bekommen die
  **ganzen Einstellungen**, nie nur `rows`: sonst ginge „nur schwere“ unterwegs
  verloren. Der Filter sitzt in `pickNext`
  selbst, damit ihn kein Aufrufer vergessen kann, und er gilt für Lernkarten
  und Auffrischungen gleichermaßen: eine geparkte Aufgabe darf nicht durch den
  Auffrischungsplan zurückkommen. Das freie Weiterüben zieht aus derselben
  Auswahl.
- **„Alle“ ist die volle Liste, kein eigener Wert.** `rows` mit allen zehn und
  `addSections` mit allen vieren (`ML.ADD_SECTIONS` = 10, 20, 100, 1000)
  heißen „Alle“; die einzelnen Knöpfe sind dann aus. **Die Vorgabe ist nicht
  „Alle“:** `ML.DEFAULT_ADD_SECTIONS` = 10, 20, 100, und dahin heilen
  `normalizeAddSections`, `sectionsFromRanges` und ein neues Profil. Wer die
  Heilung auf `ADD_SECTIONS` stellt, gibt bestehenden Profilen die 1000
  ungefragt. Die Auswahl 10, 20, 100 ist deshalb drei einzelne Knöpfe, nicht
  „Alle“. Welche an sind, sagen `ML.singleRows` und `ML.singleAddSections`, den
  Tipp rechnet `ML.tapSelection` für beide. Die Übungsarten haben kein „Alle“
  und behalten ihren Schalter `ML.toggleMode`.
- **`task.id` ist eindeutig, `task.key` nicht.** Mal und Geteilt teilen sich die
  Kartenschlüssel: `7x7` ist zugleich 7 × 7 und 49 : 7. Was Aufgaben
  *vergleicht* — die Abschlüsse der Erkenner, das Log —, nimmt
  `session.currentKey`, und das ist `session.task.id`. Was eine *Karte* anfasst,
  nimmt `session.task.key` **zusammen mit** `session.task.mode`. Mit `key` als
  Kennung wertete ein verspätetes „49“ aus der Mal-Aufgabe die Geteilt-Karte
  falsch; `modes.js` prüft genau das. Auch `session.recent` ist deshalb je
  Übungsart getrennt.
- **Divisionskarten liegen in `divCards`, nie in `cards`.** `pickNext` läuft
  über alle Schlüssel der übergebenen Karten, in `cards` würden sie sich unter
  das Einmaleins mischen. Der Weg zu den Karten ist `ML.cardsFor(profile,
  mode)`. Gewertet wird nach der Übungsart der Aufgabe, nicht nach der gerade
  im Menü eingestellten.
- **Plus und Minus werten nie eine Karte.** Sie haben keine
  (`ML.PRACTICE_MODES`, `ML.isPractice`): `submitAnswer` zählt dort nur die
  Tagesübung je Übungsart (`profile.practice[mode]`, `ML.countPractice`) und ruft
  `gradeAnswer` nicht auf. `ML.cardsFor(profile, mode)` liefert für beide ein
  leeres Objekt statt `cards`, damit auch ein Versehen keine Mal-Karte trifft.
  Wer über Karten läuft, nimmt `CARD_MODES`, nie `MODES`. Ein Vergleich
  `=== 'add'` ist in `index.html` ein Fehler: er lässt Minus durch die
  Kartenschiene laufen und wirft dort auf eine Karte, die es nicht gibt.
  Plus und Minus teilen sich Ziehung (`pickPractice`) und Zahlenraum
  (`addSections`); bei Minus wählt die **erste** Zahl den Abschnitt, nicht das
  Ergebnis. Der Tag kommt aus `localDay()` in `index.html` und
  wird bei jeder Antwort und jedem Zeichnen neu gefragt — die Seite kann über
  Mitternacht offen bleiben; `toISOString()` wäre UTC.
- **Plus und Minus haben keine Uhr.** `clockRunning()` ist dort `false`, auch mit Mikrofon;
  damit laufen weder Balken noch Gesamtfrist. `#timerbar` ist dort nur unsichtbar
  (`#trainer.no-clock`, `visibility`), nicht `hidden` — sonst springt in der
  Mischung die Aufgabe. Eine verschluckte Antwort meldet allein die Nachfrist
  nach dem Sprechende.
- **Stille bei Plus und Minus ist kein Mikrofonfehler.** Ohne Uhr darf ein Kind beliebig
  lange überlegen. `no-speech` und ein Watchdog-Schlag auf einen begonnenen
  Durchgang zählen dort nicht in `stt.consecutiveErrors`; gezählt schalteten
  fünf davon ein gesundes Mikrofon ab. Ein ausbleibender Start, `network` und
  `audio-capture` zählen überall. Einschalten setzt den Zähler zurück.
- **Auf Touch-Geräten wertet die richtige Eingabe sofort, sonst nie.**
  `(hover: none) and (pointer: coarse)` entscheidet, nicht die Bildschirmgröße.
  `padKey` geht über `confirmAnswer` und damit über `submitAnswer`; eine falsche
  Zahl wartet auf OK oder die Gesamtfrist. Mit Maus und Tastatur wertet weiter
  erst Enter.
- **`#answer` wird nur über `focusAnswer()` fokussiert.** Ein direktes `focus()`
  holte auf dem Handy die Bildschirmtastatur zurück. Ohne Fokus kommen die Tasten
  einer angeschlossenen Tastatur am Dokument an; Enter auf einem fokussierten
  Knopf bleibt dort diesem Knopf überlassen, sonst löste es doppelt aus.
- **Eine Auswahländerung wertet keine Karte und stellt die Uhr nicht.** Das gilt
  für Zahlenreihen (`setRows`), Übungsarten (`setModes`) und die Zahlenräume von
  Plus und Minus (`setAddSections`).
  Dieselbe Regel wie beim Sprachwechsel: sie passiert im offenen Menü, wo die
  Uhr steht, und `closeMenu` startet sie. Die einzige Sonderbewegung liegt in
  `closeMenu`: gehört die wartende Aufgabe nicht mehr zur Auswahl, wird sie
  **ungewertet** verworfen und `nextQuestion` zieht eine neue — die stellt die
  Uhr ohnehin. Eine wartende Bestätigung (`awaitingAck`) behält ihre Aufgabe;
  dort schaut das Kind auf die Lösung einer bereits gegebenen Antwort.
  Ruhende Karten behalten Box, Zeiten und Trefferquote.
- **`openCount`, `boxDistribution` und das freie Weiterüben rechnen über die
  Auswahl — Reihen und Übungsarten —, `cardViews` über alle 100 einer Übungsart.** Die Anzeige „noch n von m offen"
  erreichte sonst nie die Null, und im Raster verschwände der geparkte
  Fortschritt, den man gerade sehen will. `trainer.progress` und `stats.open`
  tragen deshalb `{total}` (aus `ML.openTotal`) statt einer festen 100.
- **Ein kaputtes `settings.rows` heilt auf „alle Reihen", nicht auf „keine".**
  `ML.normalizeRows` erzwingt das an jeder Eingangsstelle, und `ML.tapSelection`
  macht aus der letzten abgewählten Zahl wieder „Alle“. Eine leere Auswahl
  hieße: kein Kartenpool, „alles geschafft" für ein Kind, das nichts gelernt
  hat.
- **`STATE_VERSION` bleibt 1.** Ein Versionssprung lässt `loadState` alle
  Profile verwerfen — wochenlanger Fortschritt für ein neues Feld. Ein
  fehlendes `settings.lang` wird beim Lesen geheilt, nicht durch einen
  Versionssprung erzwungen, und es wird auf `de` geheilt: bestehende Stände
  stammen aus der einsprachigen Fassung, unabhängig davon, was der Browser
  meldet. Für `settings.rows`, `settings.rowsHard`, `settings.modes`,
  `settings.addSections`, `divCards` und `practice` gilt dasselbe.
- **Im Parser trägt nur die 1000 ein Gruppenzeichen.** Es folgt dem
  Sprachpaket: ist `decimal` `,`, ist es `.` („1.000“), sonst `,` („1,000“).
  Erkannt wird allein die Folge `1` + Zeichen + `000` ohne weitere Ziffer
  danach; „11.000“ und „21.000“ sind 11 beziehungsweise 21 und eine 0, denn das
  gierige `\d+` nimmt die Ziffern davor. Jede weitere Gruppierung wäre ein
  Fehler: „10 mal 10.100“ würde 10100 und eine richtige Antwort 100 würde die
  Karte auf Box 0 werfen. „1.0000“, „12, 345“ und das Zeichen der anderen
  Sprache bleiben getrennte Zahlen. Die Wörter „tausend“/„eintausend“ und
  „one thousand“ kommen aus `spell(1000)` und `extraWords`/`extraForms`; das
  englische „a“ steht dabei nur in diesen Formen („a hundred and five“), nie
  allein in den Zahlwörtern.
- **`SPEECH_TIMEOUT_MS` (10 s) muss länger sein als die längste vorgelesene
  Aufgabe.** „977 minus 777“ dauert um die 5 s; bei 5 s öffnete das Mikrofon
  mitten in der eigenen Sprachausgabe und wertete die App statt des Kindes.
- **Lange Aufgaben haben eine eigene Schriftgröße.** `showQuestion()` setzt
  `#question.long` ab neun Zeichen („467 + 385“, „1000 − 246“); kurze behalten
  ihre Größe. Das Maß ist gemessen (`pad.js`: 320 px, Touch hoch und quer,
  ohne Touch) und verlangt Luft, nicht nur „passt gerade so“. Wer
  `#question.textContent` direkt setzt, umgeht die Klasse.
- **`addSections` ist nicht `addRanges` unter neuem Namen.** Die 20 hieß dort
  „2 bis 20“ und heißt jetzt „11 bis 20“. `loadState` übersetzt den alten Wert
  einmal (20 wird 10 und 20) und entfernt das alte Feld. Unter dem alten Namen
  wäre nicht zu erkennen, welche 20 gemeint ist.
- **`refreshDue` wird gerechnet, nicht am Text erkannt.** Das Flag kommt aus
  `card.due` und `now`, der Text daraus — nicht umgekehrt. Ein Vergleich gegen
  „Auffrischung fällig" liefert in jeder anderen Sprache `false` und der
  Auffrischungsplan verschwindet lautlos.
- **Ein Sprachwechsel verändert keine Karte und stellt die Uhr nicht.** Er
  findet im offenen Menü statt, wo die Uhr ohnehin steht; `closeMenu` startet
  sie wie nach jedem anderen Menübesuch. Wer im Wechsel-Handler selbst an der
  Uhr dreht, schafft eine fünfte Stelle, die sie stellt.
- **`rec.lang` wird beim Bau des Erkenners gesetzt** und ändert sich an einem
  laufenden nicht mehr. Ein Sprachwechsel muss den laufenden Erkenner also
  verwerfen; `closeMenu` baut den nächsten mit dem neuen `speechLang`. Ohne
  das spricht das Kind englisch und wird deutsch erkannt — und das wertet eine
  Karte falsch.

## Fallen, die schon einmal Zeit gekostet haben

- **Eine Attrappe für eine schreibgeschützte Browser-Eigenschaft braucht
  `Object.defineProperty`.** `window.speechSynthesis = …` verpufft lautlos; der
  Harness lief deshalb lange gegen die echte Sprachausgabe.
- **Schon der Zugriff auf `window.localStorage` kann werfen**, wenn der Browser
  Websitedaten sperrt. Deshalb die Variable `storage` am Anfang des Scripts.

- **`#menu` deckt nur zu, solange nichts anderes positioniert ist.** Das Menü
  ist ein Vollbild-Overlay und hatte lange kein `z-index` — es lag über dem
  Trainer allein deshalb, weil `position: fixed` gegen lauter statische
  Elemente gewinnt. Sobald im Trainer ein Element `position: relative` oder
  einen `z-index` bekommt, gewinnt *es*, und der Inhalt steht mitten in den
  Einstellungen. Genau so sind der Timerbalken und der Blitz durchs Menü
  geschlagen. Das Menü hat jetzt `z-index: 10`; wer im Trainer etwas höher
  legt, bricht es wieder.
- **Pakete einzeln geprüft heißt nicht zusammen geprüft.** Der obige Fehler
  war in keinem der vier Änderungszweige sichtbar, weil jeder für sich
  stimmte. Erst ein Durchlauf gegen den zusammengeführten Stand hat ihn
  gezeigt. Nach dem Zusammenführen mehrerer UI-Änderungen also noch einmal
  im Browser nachsehen — besonders auf Elemente, die sich überlagern können.
- **`file://` ist in Chrome ein „sicherer Kontext".** `window.isSecureContext`
  allein reicht nicht, um die Spracheingabe dort abzuschalten; die Prüfung
  braucht zusätzlich `location.protocol !== 'file:'`.
- **`font: … inherit` ist ungültig.** `inherit` als Familie in der
  `font`-Kurzform lässt den Browser die *gesamte* Deklaration verwerfen.
  Longhands verwenden.
- **Ein einzelner, wiederverwendeter `SpeechRecognition` kann Durchgänge nicht
  unterscheiden.** Deshalb wird pro Zuhör-Durchgang ein eigener Erkenner
  gebaut, der die Karte in seinem Abschluss festhält. Eine gemeinsame Variable
  reicht nicht — sie wird für die nächste Aufgabe überschrieben, bevor ein
  verspätetes Ergebnis eintrifft. Der `end`-Handler braucht dazu den
  Identitäts-Wächter, sonst entsteht eine Abbruch-Neustart-Schleife.
- **`#feedback` wird bei jeder Antwort neu geschrieben.** Wer dort eine
  dauerhafte Meldung ablegt, sieht sie nie — sie wird im selben Tick
  überschrieben, bevor der Browser zeichnet. Für Bleibendes gibt es
  `#storage-warning`.
- **Die Mikrofon-Statuszeile hat dasselbe Problem und löst es mit einer
  Sperre.** Der laufende Zustand wird bei jedem Ereignis aus der Lage neu
  gerechnet (`ML.micState`); die kurzlebigen Meldungen — verstanden,
  nicht verstanden, nichts gehört — setzt `micReport()` und hält damit die
  Neuberechnung eine Weile fest. Ohne diese Sperre wäre „Verstanden: 40“
  unsichtbar: die nächste Aufgabe folgt im selben Tick. Nur
  `micUpdate(true)` räumt die Sperre ab; das tun ausschließlich
  bewusste Handlungen (Mikrofon aus, Menü auf) und die Ereignisse des
  **aktuellen** Durchgangs.
- **Das Menü ist ein Flex-Container und staucht hohe Kinder.** `#menu` ist
  `display: flex; flex-direction: column`. Sobald der Inhalt länger wird als
  der Bildschirm, schrumpft Flexbox die Kinder — das Aufgabenraster stand mit
  120 px statt 345 px da und war abgeschnitten. Deshalb `#menu > * { flex:
  none; }`. Wer dort etwas Hohes einbaut, prüft `scrollHeight` gegen
  `clientHeight`; im Bildschirmfoto sieht der Fehler wie eine harmlose Lücke aus.
- **`aspect-ratio` greift in einer Tabellenzelle mit `table-layout: fixed`
  nicht.** Die Breite ist beim Berechnen der Höhe noch unbestimmt, und Chrome
  fällt auf die Inhaltshöhe zurück (gemessen: 27,8 × 24 px). Quadratische
  Zellen entstehen dort über `height: 0; padding-bottom: calc(100% - 2px)` —
  die 2 px sind der Rahmen, den `box-sizing: border-box` zur Höhe zählt.
- **Ein gestrichelter 1-px-Rahmen auf einer gefüllten Zelle ist unsichtbar.**
  Die ruhenden Rasterzellen trugen zuerst nur `border-style: dashed` und
  `opacity: .5` — im Bildschirmfoto war der Unterschied zu den aktiven Zellen
  nicht zu erkennen. Sichtbar wurde es erst, als der graue Körper wegfiel
  (`background: transparent`): ein leerer Umriss neben einem gefüllten Gefäß.
  Die Kopfzahlen der gewählten Zahlen tragen zusätzlich `.on`.
- **Wer die Menüknöpfe mit `innerHTML` neu baut, verliert den Tastaturfokus.**
  `renderPicker` baut sie einmal und ändert danach nur Text und
  `aria-pressed`. Das ✓ kommt per CSS aus `aria-pressed` und liegt in immer
  vorhandenem Platz, sonst rückten beim Antippen die Nachbarn.
- **`#pad` ist ohne Touch `display: contents`.** Dann nimmt nur `#confirm` am
  Layout teil und sieht aus wie ein einzelner Knopf. Ein `:not(#confirm)` zählt in
  der Spezifität als ID und schlägt jede `.touch`-Regel — deshalb steht
  `body:not(.touch)` davor.
- **Regeln für Elemente im Menü brauchen `#menu` im Selektor.** `#menu button`
  hat die Spezifität (1,0,1) und schlägt jede reine Klasse — eine
  `.card { border-style: dashed }` wäre wirkungslos verpufft.
- **Eine CSS-Animation startet nicht neu, wenn die Klasse im selben Tick
  gesetzt bleibt.** Zwei schnell aufeinanderfolgende richtige Antworten setzen
  beide `#flash` auf `ok`; ohne den erzwungenen Umbruch (`void
  el.flash.offsetWidth`) zwischen Entfernen und Setzen sieht der Browser
  keinen Wechsel und das zweite Aufleuchten bleibt aus.
- **`requestAnimationFrame` läuft im Hintergrundtab gar nicht und
  `setTimeout` wird dort gedrosselt.** Der Timer zeichnet per rAF, die Frist
  hängt aber an einem eigenen `setTimeout`, und beide rechnen aus
  `Date.now() - session.startedAt`. Der Fristablauf prüft die echte Zeit noch
  einmal nach und stellt sich neu, wenn er zu früh kam. Wer stattdessen Ticks
  zählt, wertet im Hintergrundtab falsch.
- **Beim Prüfen im Browser den Cache abschalten** (`Network.setCacheDisabled`).
  Ein Nachlauf mit alten Messwerten sieht exakt so aus wie ein wirkungsloser
  Fix.

## Verifikation

`logic.js` ist durch Tests abgedeckt. `index.html` ist es **nicht** — Sprach-
und DOM-Schicht brauchen einen echten Browser, und das ist eine bewusste
Entscheidung, kein Versäumnis.

Dafür liegt der Harness im Repo: **`node test/browser/run.js`**. Er startet
headless Chrome mit `--remote-debugging-port` und steuert es aus Node über den
eingebauten `WebSocket` (ab Node 21 global, also ohne Abhängigkeit) — die
Vorgabe „keine Abhängigkeiten“ gilt auch für ihn. `mocks.js` stellt Erkenner,
Pegel-Detektor und Vorlesen nach. Die Prüfungen gegen `window.__app` liegen in
`scenario.js` (Spracheingabe), `flow.js` (Ablauf, Menü, Vorlesen), `sound.js`
(Töne nach der Antwort), `selection.js`
(Antippen der Auswahl), `modes.js` (Übungsarten wählen und mischen), `addition.js`
(Plus), `subtraction.js` (Minus), `pad.js` (Nummernblock, mit emuliertem
Touch-Gerät), `android.js` (ohne Pegel-Detektor), `damaged.js` und `blocked.js`
(kaputter und gesperrter Speicher); jede Datei bekommt eine frische Seite. Berichte über UI-Verhalten sind ohne solche Messung nicht
belastbar — mehrfach sahen Fixes im Code korrekt aus und wirkten trotzdem
nicht.

`test/stt-diag/` ist das Gegenstück für den **echten** Erkenner mit echtem
Mikrofon (`python3 -m http.server` aus dem Ordner heraus). Es schaltet
`continuous`, `interimResults`, `processLocally` und die Sprache einzeln um
und misst die Erkennungslatenz als Abstand zwischen eigenem Sprechende-Signal
und dem nächsten Ergebnis. Fragen wie „warum kommt kein Ergebnis“ beantwortet
nur diese Seite — der Harness prüft die eigene Logik, nicht den Erkenner.

Eine brauchbare Attrappe für `SpeechRecognition` muss mehr können als ein
fertiges Ergebnis liefern. Die Fälle, in denen die Wertung tatsächlich
schiefging, sind genau die unbequemen: wachsende Zwischenergebnisse, ein
Ergebnis in einem zweiten Segment, ein Durchgang der nie `isFinal` setzt, und
einer der nach `speechend` nur noch `end` meldet. Eine Attrappe ohne diese
vier prüft den Normalfall, der ohnehin nie kaputt war. Die Sprache der
Prüfung ist dabei nicht deutsch: headless Chrome meldet `en`, also gegen
`ML.t` vergleichen statt gegen feste Texte.

Für die Sprachschicht haben sich zwei Prüfungen als die aussagekräftigen
erwiesen, und beide laufen über das DOM, nicht über Augenmaß: erstens, dass
jedes markierte Element genau das trägt, was `ML.t` für die aktive Sprache
liefert; zweitens, dass kein Blattelement einen Text hat, der wie ein
Schlüsselname aussieht (`/^[a-z]+(\.[a-z0-9]+)+$/`) — ein Schlüssel als
sichtbarer Text heißt, dass ein Paket ihn nicht kennt. Eine Suche nach
„Resten der anderen Sprache" braucht dagegen Wortgrenzen und muss den inline
`<script>` auslassen: dessen Kommentare sind deutsch und sein Code englisch,
und der deutsche Plural „Profile" enthält das englische Wort „Profile". Ohne
diese beiden Einschränkungen meldet die Suche lauter Treffer, die keine sind.

## Sprache

**Der Code ist Englisch, die sichtbaren Texte liegen in den Sprachpaketen.**
Bezeichner, Kommentare, Testnamen, CSS-Klassen, DOM-IDs und Konsolenausgaben:
Englisch, und auch übersetzt wird dort nichts — eine deutsche Konsolenzeile
hilft niemandem.

**Alles Sprachliche liegt in `LOCALES` in `logic.js`.** `index.html` trägt nur
noch Schlüssel: `data-i18n` und seine drei Attributgeschwister im Markup,
`t(key, params)` im Script. Wer für eine neue Sprache `index.html` anfassen
muss, hat damit keine Aufgabe gefunden, sondern eine unvollständige Trennung —
die gehört korrigiert, nicht umgangen. Eine dritte Sprache besteht aus
`spellXx(n)`, einem Paket in `LOCALES` und der Kennung in der Reihenfolge von
`ML.LANGUAGES`. Mehr nicht.

Die deutschen Texte tragen echte Umlaute und ß. ASCII-Ersatzschreibungen wie
`ae`, `oe`, `ue` oder `ss` statt ß sind dort ein Verstoß — das hat schon eine
eigene Korrekturrunde gekostet.

Die Zahlwörter im Parser (`ONES`, `TEENS`, `TENS`, `spellGerman`,
`spellEnglish`) sind Fachdaten, keine Oberfläche: die Wörter stehen natürlich
in ihrer Sprache, die Bezeichner drumherum sind Englisch.

**`fillerWords` ist eine Eigenschaft des Pakets, keine globale Regel.**
Englisch muss `and` verwerfen, damit „one hundred and five" zusammenwächst.
Deutsch darf `und` auf keinen Fall verwerfen: „acht und vierzig" würde zu
`achtvierzig`, stünde in keiner Tabelle und zerfiele in 8 und 40.

**Weder `a` noch `oh` gehören in die englischen Zahlwörter.** Beide stecken in
Zögerfloskeln, und `parseNumber` nimmt die *erste* gefundene Zahl — „oh,
twenty-four" würde als 0 gewertet und die Karte fiele auf Box 0 zurück. Ein
Zögern darf keine Karte kosten; aus demselben Grund bleibt im Deutschen
„eine" draußen.

**`ML.t` darf bei einem unbekannten Schlüssel schweigen** und den
Schlüsselnamen selbst zurückgeben, weil ein beschädigter gespeicherter Wert
die Seite nicht töten soll. Dass das nie im Betrieb passiert, sichert allein
der Vollständigkeitstest in `test/i18n.test.js` — jedes Paket hat denselben
Schlüsselsatz, dieselben Pluralformen, dieselben Platzhalter. Wer den Test
aufweicht, macht aus dem Schweigen einen sichtbaren Schlüsselnamen im Menü.

## Dokumente

- `docs/superpowers/specs/…-einmaleins-trainer-design.md` — die verbindliche Spec
- `docs/superpowers/specs/…-mehrsprachigkeit-design.md` — die verbindliche Spec
  der Sprachschicht: Paketaufbau, Übersetzer, Parser, Umschaltreihenfolge
- `docs/superpowers/specs/…-division-addition-design.md` — die verbindliche Spec
  der Übungsarten
- `docs/superpowers/specs/…-nummernblock-design.md` — die verbindliche Spec des
  Nummernblocks
- `docs/superpowers/specs/…-subtraktion-tausend-design.md` — die verbindliche
  Spec von Minus und des Zahlenraums bis 1000
- `docs/superpowers/plans/…-einmaleins-trainer.md` — der Umsetzungsplan.
  **Achtung:** Er enthält an mehreren Stellen Code, der sich als fehlerhaft
  erwiesen hat und im Repo korrigiert wurde. Bei Abweichung gilt der Code.
- `docs/superpowers/entscheidungen.md` — warum bestimmte Dinge so sind, samt
  der Fälle, in denen gegen den Plan entschieden wurde
