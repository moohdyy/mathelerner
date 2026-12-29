/* Times-tables trainer — pure logic.
   Never touches window, document, localStorage, Date.now or Math.random.
   Time, randomness and storage are passed in.
   All user-visible strings live in the language packs; the code is English. */
(function (root, factory) {
  var ML = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = ML;
  else root.ML = ML;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* The version of the shipped code, MAJOR.MINOR.PATCH. This is the only
     place it is written down; the menu reads it from here. Every commit that
     touches index.html or logic.js raises it exactly once — patch for fixes,
     minor for new behaviour. See CLAUDE.md. */
  var VERSION = '1.7.0';

  /* ===================================================================
     Section 0 — languages
     ===================================================================

     Everything language-specific lives in a pack here, and nothing
     language-specific lives outside one. A pack holds the visible texts, the
     number words the parser needs, the speech tag for synthesis and
     recognition, the plural rule and the decimal separator.

     `spell` and `spokenQuestion` are functions rather than data on purpose:
     German composition ("achtundvierzig") and the German special case
     "ein mal drei" cannot be expressed as a table.

     Adding a language means adding one object here plus its id in
     LANGUAGE_ORDER. index.html is not touched for that — if it has to be,
     the separation is incomplete at that spot and belongs fixed. */

  var DEFAULT_LANGUAGE = 'de';

  var REQUIRED_LOCALE_FIELDS = ['id', 'label', 'htmlLang', 'speechLang', 'decimal',
                                'spell', 'extraWords', 'fillerWords', 'plural',
                                'spokenQuestion', 'spokenDivision', 'spokenAddition',
                                'spokenSubtraction', 'divideSign', 'texts'];

  // Two forms are enough for German and English. A language that needs more
  // brings its own selector in its pack.
  function pluralOneOther(n) { return n === 1 ? 'one' : 'other'; }

  var EN_ONES = ['zero', 'one', 'two', 'three', 'four',
                 'five', 'six', 'seven', 'eight', 'nine'];
  var EN_TEENS = ['ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
                  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var EN_TENS = ['', '', 'twenty', 'thirty', 'forty',
                 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  function spellEnglishBelow100(n) {
    if (n < 10) return EN_ONES[n];
    if (n < 20) return EN_TEENS[n - 10];
    var t = Math.floor(n / 10), o = n % 10;
    return o === 0 ? EN_TENS[t] : EN_TENS[t] + '-' + EN_ONES[o];
  }

  // The hyphen and the space survive only until normalizeWord runs over it;
  // both spellings therefore end up as the same table key.
  function spellEnglish(n) {
    if (n === 1000) return 'one thousand';
    if (n < 100) return spellEnglishBelow100(n);
    var h = Math.floor(n / 100), r = n % 100;
    return EN_ONES[h] + ' hundred' + (r === 0 ? '' : ' ' + spellEnglishBelow100(r));
  }

  var LOCALES = {

    de: {
      id: 'de',
      label: 'Deutsch',
      htmlLang: 'de',
      speechLang: 'de-DE',
      decimal: ',',
      spell: function (n) { return spellGerman(n); },
      // Forms the generated table does not produce.
      // "eine" is deliberately absent: the article hides inside hesitation
      // phrases like "vielleicht eine" and would turn those into a wrong
      // answer. Recognisers return "eins" or "1" for the number itself.
      extraWords: { eins: 1, zwo: 2, tausend: 1000 },
      // "hundertfünf" is more common than "einhundertfünf"; the generated
      // table only produces the long form.
      extraForms: function (map, norm) {
        for (var h = 100; h <= 199; h++) map[norm(spellGerman(h)).slice(3)] = h;
      },
      // "und" must NOT be dropped: "acht und vierzig" joins to
      // "achtundvierzig". Dropping it would give "achtvierzig", which is in no
      // table, and the utterance would fall apart into 8 and 40.
      fillerWords: [],
      plural: pluralOneOther,
      // The factors deliberately stay digits — that leaves the stress to the
      // engine. The only exception is a leading 1: the engine reads the digit
      // as „eins", but in German it is „ein mal drei" before the „mal". The
      // second factor is left alone, where „drei mal eins" is correct.
      spokenQuestion: function (a, b) {
        return (a === 1 ? 'ein' : String(a)) + ' mal ' + b;
      },
      // Digits again, so the engine keeps the stress; only the operator is a word.
      spokenDivision: function (a, b) { return a + ' geteilt durch ' + b; },
      spokenAddition: function (a, b) { return a + ' plus ' + b; },
      spokenSubtraction: function (a, b) { return a + ' minus ' + b; },
      divideSign: ':',
      texts: {
        'box.name.0': 'neu',
        'box.name.1': 'geübt',
        'box.name.2': 'fast sicher',
        'box.name.3': 'gemeistert',
        'card.box': '{name} (Box {box})',
        'card.bestTime': 'beste Zeit {time}',
        'card.notSeen': 'noch nicht drangekommen',
        'card.score': '{correct} von {seen} richtig',
        'card.refreshDue': 'Auffrischung fällig',
        'card.resting': 'ruht — nicht ausgewählt',
        'card.refreshIn': { one: 'Auffrischung in {n} Tag',
                            other: 'Auffrischung in {n} Tagen' },
        'time.seconds': '{value} s',

        'app.title': 'Einmaleins',

        'menu.profile': 'Profil',
        'menu.activeProfile': 'Aktives Profil',
        'menu.delete': 'Löschen',
        'menu.deleteConfirm': 'Wirklich löschen?',
        'menu.newProfile': 'Neues Profil',
        'menu.namePlaceholder': 'Name',
        'menu.add': 'Anlegen',
        'menu.settings': 'Einstellungen',
        'menu.modes': 'Übungsarten',
        'menu.rows': 'Zahlenreihen',
        'menu.ranges': 'Zahlenraum für Plus und Minus',
        'menu.threshold': 'Zeitschwelle in Sekunden',
        'menu.language': 'Sprache',
        'menu.progress': 'Fortschritt',
        'menu.allCards': 'Alle Aufgaben',
        'menu.close': 'Zurück zum Üben',
        'menu.version': 'Version {version}',

        // These stats.* keys are the only texts that reach
        // el.stats.innerHTML (see renderStats in index.html) instead of
        // textContent — they must never contain markup characters (<, >, &).
        'stats.open': 'offen: {n} von {total}',
        'stats.mastered': 'gemeistert: {n}',
        'stats.totalAnswers': 'Antworten insgesamt: {n}',
        'stats.sessions': 'Sitzungen: {n}',
        'stats.slowest': 'Langsamste offene Aufgaben',

        'box.legendName': '{name} · Box {box}',
        'box.count': { one: '1 Aufgabe', other: '{n} Aufgaben' },
        'box.refreshDaysJoin': ', dann ',
        'box.explain.0': 'Noch nie richtig und schnell genug beantwortet — oder zuletzt danebengegangen.',
        'box.explain.1': 'Einmal richtig und schnell genug geschafft.',
        'box.explain.2': 'Zweimal hintereinander richtig und schnell genug — fehlt noch einmal.',
        'box.explain.3': 'Dreimal geschafft. Kommt nur noch zur Auffrischung dran: nach {days} Tagen.',
        'box.rules': 'So wandern die Aufgaben: richtig und schnell genug — eine Box weiter. ' +
          'Richtig, aber zu langsam — die Aufgabe bleibt stehen, geht aber auch nicht ' +
          'zurück. Falsch — zurück in Box 0. Ein ↻ statt des Hakens heißt: Diese ' +
          'gemeisterte Aufgabe ist zur Auffrischung fällig.',
        'grid.hint': 'Tippe eine Aufgabe an, um zu sehen, wie sie steht.',
        'grid.divHint': 'Zeile: Ergebnis, Spalte: Teiler.',

        'mode.mul': 'Mal',
        'mode.div': 'Geteilt',
        'mode.add': 'Plus',
        'mode.sub': 'Minus',
        'modes.lastOne': 'Mindestens eine Übungsart muss ausgewählt bleiben.',

        'rows.hint': 'Tippe an, was du üben willst. Eine Aufgabe kommt dran, wenn eine ' +
          'ihrer Zahlen ausgewählt ist. Beim Teilen zählen der Teiler und das Ergebnis.',
        'rows.hintHard': 'Es kommen nur Aufgaben dran, in denen beide Zahlen schwer ' +
          'sind: 3, 4, 6, 7, 8 oder 9.',
        'rows.all': 'Alle',
        'rows.hard': 'nur schwere',
        'rows.rowLabel': 'Reihe {n}',
        'rows.count': { one: '1 von {total} Aufgaben ausgewählt',
                        other: '{n} von {total} Aufgaben ausgewählt' },

        'range.10': 'bis 10',
        'range.20': '10 bis 20',
        'range.100': '20 bis 100',
        'range.1000': '100 bis 1000',
        'practice.add': 'Plus heute: {n}, davon {correct} richtig',
        'practice.sub': 'Minus heute: {n}, davon {correct} richtig',

        'trainer.answerLabel': 'Antwort',
        'trainer.backspace': 'Letzte Ziffer löschen',
        'trainer.ok': 'OK',
        'trainer.next': 'Weiter',
        'trainer.progress': 'noch {n} von {total} offen',
        'trainer.wrong': 'Richtig wäre {expected} — mit Enter oder dem Knopf weiter',
        'trainer.wrongTimeUp': 'Zeit ist um. Richtig wäre {expected} — mit Enter oder dem Knopf weiter',
        'trainer.wrongTouch': 'Richtig wäre {expected}',
        'trainer.wrongTimeUpTouch': 'Zeit ist um. Richtig wäre {expected}',

        'done.all': 'Alles gemeistert. Nichts steht zur Auffrischung an.',
        'done.freeplay': 'Trotzdem weiterüben',

        'storage.warning': 'Achtung: Der Fortschritt kann in diesem Browser nicht gespeichert werden.',

        'mic.paused': 'Mikrofon pausiert',
        'mic.reading': 'Noch nicht sprechen',
        'mic.starting': 'Mikrofon startet …',
        'mic.ready': 'Jetzt sprechen',
        'mic.hearing': 'Ich höre dich',
        'mic.processing': 'Einen Moment …',
        'mic.heard': 'gehört: „{text}“',
        'mic.understood': 'Verstanden: {value}',
        'mic.noNumber': 'Keine Zahl verstanden',
        'mic.notUnderstood': 'Nicht verstanden — bitte nochmal',
        'mic.nothingHeard': 'Nichts gehört',
        'mic.nothingHeardRetry': 'Nichts gehört — bitte nochmal',
        'mic.lost': 'Nicht verstanden',
        'mic.problem': 'Mikrofon-Problem',
        'mic.problemRetry': 'Mikrofon-Problem — bitte nochmal',
        'mic.broken': 'Mikrofon funktioniert gerade nicht — bitte tippen',
        'mic.denied': 'Kein Zugriff auf das Mikrofon — Tastatur geht weiter',

        'toolbar.tts': 'Aufgabe vorlesen',
        'toolbar.ttsUnsupported': 'Dieser Browser kann nicht vorlesen',
        'toolbar.stt': 'Antwort sprechen',
        'toolbar.sttInsecure': 'Das Mikrofon braucht HTTPS — über GitHub Pages oder localhost öffnen',
        'toolbar.menu': 'Profile und Einstellungen',

        'profile.defaultName': 'Ich'
      }
    },

    en: {
      id: 'en',
      label: 'English',
      htmlLang: 'en',
      speechLang: 'en-US',
      decimal: '.',
      spell: spellEnglish,
      // Deliberately empty. Neither the article "a" nor the spoken "oh" for
      // zero belongs in here: both hide inside hesitation phrases ("maybe
      // a…", "oh, twenty-four"), and because parseNumber takes the FIRST
      // number found, "oh, twenty-four" would be graded as 0 and the card
      // would fall back. Hesitating must not cost a card.
      extraWords: {},
      // "hundred and five" and "a hundred and five" are 105 as well; the
      // article only ever appears here as part of such a form, never alone.
      extraForms: function (map, norm) {
        var h;
        map.hundred = 100; map.ahundred = 100;
        map.thousand = 1000; map.athousand = 1000;
        for (h = 101; h <= 199; h++) {
          var tail = norm(spellEnglish(h)).slice(3);
          map[tail] = h; map['a' + tail] = h;
        }
      },
      // "one hundred and five" has to join to "onehundredfive".
      fillerWords: ['and'],
      plural: pluralOneOther,
      spokenQuestion: function (a, b) { return a + ' times ' + b; },
      spokenDivision: function (a, b) { return a + ' divided by ' + b; },
      spokenAddition: function (a, b) { return a + ' plus ' + b; },
      spokenSubtraction: function (a, b) { return a + ' minus ' + b; },
      divideSign: '÷',
      texts: {
        'box.name.0': 'new',
        'box.name.1': 'practised',
        'box.name.2': 'almost solid',
        'box.name.3': 'mastered',
        'card.box': '{name} (box {box})',
        'card.bestTime': 'best time {time}',
        'card.notSeen': 'not come up yet',
        'card.score': '{correct} of {seen} correct',
        'card.refreshDue': 'refresher due',
        'card.resting': 'resting — not selected',
        'card.refreshIn': { one: 'refresher in {n} day',
                            other: 'refresher in {n} days' },
        'time.seconds': '{value} s',

        'app.title': 'Times Tables',

        'menu.profile': 'Profile',
        'menu.activeProfile': 'Active profile',
        'menu.delete': 'Delete',
        'menu.deleteConfirm': 'Really delete?',
        'menu.newProfile': 'New profile',
        'menu.namePlaceholder': 'Name',
        'menu.add': 'Create',
        'menu.settings': 'Settings',
        'menu.modes': 'Practice',
        'menu.rows': 'Number rows',
        'menu.ranges': 'Number range for plus and minus',
        'menu.threshold': 'Time threshold in seconds',
        'menu.language': 'Language',
        'menu.progress': 'Progress',
        'menu.allCards': 'All questions',
        'menu.close': 'Back to practice',
        'menu.version': 'Version {version}',

        // These stats.* keys are the only texts that reach
        // el.stats.innerHTML (see renderStats in index.html) instead of
        // textContent — they must never contain markup characters (<, >, &).
        'stats.open': 'open: {n} of {total}',
        'stats.mastered': 'mastered: {n}',
        'stats.totalAnswers': 'answers in total: {n}',
        'stats.sessions': 'sessions: {n}',
        'stats.slowest': 'Slowest open questions',

        'box.legendName': '{name} · box {box}',
        'box.count': { one: '1 question', other: '{n} questions' },
        'box.refreshDaysJoin': ', then ',
        'box.explain.0': 'Never yet answered correctly and fast enough — or missed last time.',
        'box.explain.1': 'Managed once, correctly and fast enough.',
        'box.explain.2': 'Twice in a row, correctly and fast enough — one more to go.',
        'box.explain.3': 'Managed three times. Only comes up for a refresher now: after {days} days.',
        'box.rules': 'This is how the questions move: correct and fast enough — one box up. ' +
          'Correct but too slow — the question stays where it is, but it does not fall ' +
          'back either. Wrong — back to box 0. A ↻ instead of the tick means: this ' +
          'mastered question is due for a refresher.',
        'grid.hint': 'Tap a question to see how it is doing.',
        'grid.divHint': 'Row: result, column: divisor.',

        'mode.mul': 'Times',
        'mode.div': 'Divide',
        'mode.add': 'Plus',
        'mode.sub': 'Minus',
        'modes.lastOne': 'At least one kind of practice has to stay selected.',

        'rows.hint': 'Tap what you want to practise. A question comes up when one of its ' +
          'numbers is selected. For division the divisor and the result count.',
        'rows.hintHard': 'Only questions in which both numbers are hard ones come up: ' +
          '3, 4, 6, 7, 8 or 9.',
        'rows.all': 'All',
        'rows.hard': 'hard ones only',
        'rows.rowLabel': 'row {n}',
        'rows.count': { one: '1 of {total} questions selected',
                        other: '{n} of {total} questions selected' },

        'range.10': 'up to 10',
        'range.20': '10 to 20',
        'range.100': '20 to 100',
        'range.1000': '100 to 1000',
        'practice.add': 'Plus today: {n}, {correct} correct',
        'practice.sub': 'Minus today: {n}, {correct} correct',

        'trainer.answerLabel': 'Answer',
        'trainer.backspace': 'Delete last digit',
        'trainer.ok': 'OK',
        'trainer.next': 'Continue',
        'trainer.progress': '{n} of {total} still open',
        'trainer.wrong': 'The answer is {expected} — press Enter or the button to continue',
        'trainer.wrongTimeUp': 'Time is up. The answer is {expected} — press Enter or the button to continue',
        'trainer.wrongTouch': 'The answer is {expected}',
        'trainer.wrongTimeUpTouch': 'Time is up. The answer is {expected}',

        'done.all': 'All mastered. Nothing is due for a refresher.',
        'done.freeplay': 'Keep practising anyway',

        'storage.warning': 'Careful: progress cannot be saved in this browser.',

        'mic.paused': 'Microphone paused',
        'mic.reading': 'Do not speak yet',
        'mic.starting': 'Microphone starting …',
        'mic.ready': 'Speak now',
        'mic.hearing': 'I can hear you',
        'mic.processing': 'One moment …',
        'mic.heard': 'heard: “{text}”',
        'mic.understood': 'Understood: {value}',
        'mic.noNumber': 'No number understood',
        'mic.notUnderstood': 'Not understood — please try again',
        'mic.nothingHeard': 'Nothing heard',
        'mic.nothingHeardRetry': 'Nothing heard — please try again',
        'mic.lost': 'Not understood',
        'mic.problem': 'Microphone problem',
        'mic.problemRetry': 'Microphone problem — please try again',
        'mic.broken': 'The microphone is not working right now — please type',
        'mic.denied': 'No access to the microphone — the keyboard still works',

        'toolbar.tts': 'Read the question aloud',
        'toolbar.ttsUnsupported': 'This browser cannot read aloud',
        'toolbar.stt': 'Speak the answer',
        'toolbar.sttInsecure': 'The microphone needs HTTPS — open via GitHub Pages or localhost',
        'toolbar.menu': 'Profiles and settings',

        'profile.defaultName': 'Me'
      }
    }
  };

  // Fixed order for the menu. Exported together with the raw key set of
  // LOCALES below so a test can catch the two drifting apart — a pack added
  // here but forgotten in LOCALES (or the reverse) would otherwise only show
  // up as a silently unselectable menu entry or an unreachable pack.
  var LANGUAGE_ORDER = ['de', 'en'];

  var LANGUAGES = LANGUAGE_ORDER.map(function (id) {
    return { id: id, label: LOCALES[id].label };
  });

  // A broken stored value must never kill the page: anything unknown gets the
  // default pack. That a translation is missing is reported by the
  // completeness test, not by an exception at runtime.
  function locale(lang) {
    return LOCALES[lang] || LOCALES[DEFAULT_LANGUAGE];
  }

  // Compares only the part before the hyphen and is therefore independent of
  // which regional variants a browser reports.
  function resolveLanguage(tag) {
    if (tag === null || tag === undefined) return DEFAULT_LANGUAGE;
    var base = String(tag).toLowerCase().split('-')[0];
    return LOCALES[base] ? base : DEFAULT_LANGUAGE;
  }

  // An unfilled placeholder stays visible. "undefined" in the middle of a
  // sentence looks like a working text and hides the mistake.
  function fillPlaceholders(template, params) {
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, function (whole, name) {
      return Object.prototype.hasOwnProperty.call(params, name)
        ? String(params[name]) : whole;
    });
  }

  function t(lang, key, params) {
    var loc = locale(lang);
    var value = loc.texts[key];
    if (value === undefined) return key;
    if (typeof value === 'object') {
      var n = params && params.n !== undefined ? Number(params.n) : 0;
      var form = loc.plural(n);
      value = value[form] !== undefined ? value[form] : value.other;
    }
    return fillPlaceholders(String(value), params);
  }

  /* ===================================================================
     Section 1 — number parser
     =================================================================== */

  var ONES = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun'];
  var TEENS = ['zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn',
               'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  var TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig',
              'sechzig', 'siebzig', 'achtzig', 'neunzig'];

  function spellBelow100(n) {
    if (n < 10) return ONES[n];
    if (n < 20) return TEENS[n - 10];
    var t = Math.floor(n / 10), o = n % 10;
    return o === 0 ? TENS[t] : ONES[o] + 'und' + TENS[t];
  }

  function spellGerman(n) {
    if (n === 1000) return 'eintausend';
    if (n < 100) return spellBelow100(n);
    var h = Math.floor(n / 100), r = n % 100;
    return ONES[h] + 'hundert' + (r === 0 ? '' : spellBelow100(r));
  }

  // Normalisation: lowercase, ß -> ss, everything but letters and digits
  // removed. Applied identically to the input AND to the lookup table, so
  // "forty-eight", "forty eight" and "fortyeight" all end up the same. The
  // unicode classes keep the letters of every language instead of only
  // a-z plus äöü.
  function normalizeWord(s) {
    return String(s).toLowerCase().replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]/gu, '');
  }

  // The word table is built from the pack's spell() for 0-1000 and cached on
  // the pack — building it costs a thousand calls and must not happen per
  // utterance.
  function numberWords(loc) {
    if (loc._words) return loc._words;
    var map = Object.create(null);
    for (var n = 0; n <= 1000; n++) map[normalizeWord(loc.spell(n))] = n;
    if (typeof loc.extraForms === 'function') loc.extraForms(map, normalizeWord);
    var extra = loc.extraWords || {};
    var words = Object.keys(extra);
    for (var i = 0; i < words.length; i++) map[normalizeWord(words[i])] = extra[words[i]];
    loc._words = map;
    return map;
  }

  // Maximum number of words a single number can consist of
  // ("zwei hundert drei und vierzig" = 6).
  var MAX_NUMBER_WORDS = 6;

  // Walks the text left to right and returns EVERY number found — digits and
  // number words alike, in the order they were spoken. The recogniser mixes
  // both formats within one transcript ("2 mal 2 ist vier"); digits used to
  // end the search early, which hid the spoken result behind the factors and
  // graded a correct answer wrong. At each word position the longest match
  // wins, so "acht und vierzig" reads as 48 and not as 8; a digit run stands
  // for itself and never joins into a word number.
  function parseNumbers(text, lang) {
    if (text == null) return [];
    var loc = locale(lang);
    var matches = [];

    // Digit runs and letter runs in text order; everything else separates.
    // Only 1000 carries the pack's group separator ("1.000" in German, "1,000"
    // in English), and only as exactly that. Any wider grouping would swallow a
    // factor or a summand into the next number: "10 mal 10.100" is 10, 10 and
    // 100, not 10100. The greedy \d+ takes the digits before a separator, so
    // "11.000" never matches as 1000.
    var sep = loc.decimal === ',' ? '\\.' : ',';
    var raw = String(text).match(new RegExp(
      '1' + sep + '000(?!\\d)|\\d+|\\p{L}+', 'gu')) || [];
    var table = numberWords(loc);
    var fillers = loc.fillerWords || [];
    // null marks a digit token's slot so joining cannot span it.
    var values = [];   // parallel to words: the digit token's value, or null
    var words = [];
    for (var k = 0; k < raw.length; k++) {
      if (/^\d/.test(raw[k])) { values.push(parseInt(raw[k].replace(/\D/g, ''), 10)); words.push(''); continue; }
      var w = normalizeWord(raw[k]);
      if (w.length === 0 || fillers.indexOf(w) !== -1) continue;
      values.push(null);
      words.push(w);
    }
    var i = 0;
    while (i < words.length) {
      if (values[i] !== null) { matches.push(values[i]); i += 1; continue; }
      var best = null, bestLen = 0, joined = '';
      for (var len = 1; len <= MAX_NUMBER_WORDS && i + len <= words.length; len++) {
        if (values[i + len - 1] !== null) break;   // digits do not join
        joined += words[i + len - 1];
        var hit = table[joined];
        if (hit !== undefined) { best = hit; bestLen = len; }
      }
      if (best !== null) { matches.push(best); i += bestLen; }
      else i += 1;
    }
    return matches;
  }

  // The first number of the utterance — a view on parseNumbers so that there
  // is only one implementation.
  function parseNumber(text, lang) {
    var all = parseNumbers(text, lang);
    return all.length > 0 ? all[0] : null;
  }

  // The alternatives of one segment as trimmed strings, empty ones removed.
  function segmentTexts(segment) {
    var raw = (segment && segment.alternatives) || [];
    var texts = [];
    for (var i = 0; i < raw.length; i++) {
      var text = String(raw[i] === null || raw[i] === undefined ? '' : raw[i]).trim();
      if (text !== '') texts.push(text);
    }
    return texts;
  }

  // Is this only the question said again? Exactly its two operands, in order.
  // When one of them is the expected value (36 : 6) it still counts as the
  // answer: that error favours the child.
  function isQuestionOnly(numbers, operands, expected) {
    return !!operands && operands.length === 2 && numbers.length === 2 &&
           numbers[0] === operands[0] && numbers[1] === operands[1] &&
           numbers.indexOf(expected) === -1;
  }

  // Which value out of a recognition result is graded — and whether anything
  // may be graded at all yet. This decision used to sit in the event handler,
  // where it was neither testable nor visible. It is one of the two places
  // where a misjudgement permanently damages a card, so it belongs here.
  //
  // `segments` is the recognition result reduced to plain data: per segment
  // whether it is final and its alternatives in order. No DOM type reaches
  // this function.
  //
  // Three outcomes:
  //   'pending' — the utterance is not finished; grade nothing, show `heard`.
  //   'none'    — it is concluded (assumeFinal) and holds no answer; ask
  //               again, grade nothing.
  //   'value'   — `value` is the answer, `text` the wording it came from.
  // `gradable` says whether `heard` holds an answer so far — false for a
  // hesitation and for the question said again.
  //
  // `operands` are the two numbers of the question, optional. An utterance that
  // holds just them is the child repeating the question before it answers:
  // graded, "70 geteilt durch 7" would throw the card onto box 0.
  //
  // `assumeFinal` treats every segment as finished. The end of a listening
  // pass uses it: some engines end without ever setting isFinal, and then this
  // is the last moment at which the utterance is still worth anything.
  function chooseSpokenAnswer(segments, opts) {
    var o = opts || {};
    // In continuous mode one recogniser spans several utterances, and the
    // segments of an utterance already dealt with stay in front of the new
    // one. 'from' is where the still unanswered utterance begins; everything
    // before it belongs to a question that is settled. A broken value heals to
    // the beginning, never to "everything skipped" — that would swallow a
    // correct answer in silence and let the deadline grade the card wrong.
    var from = typeof o.from === 'number' && isFinite(o.from) && o.from > 0
      ? Math.floor(o.from)
      : 0;
    var list = (segments || []).slice(from);
    var out = { status: 'pending', value: null, alternative: 0, text: '', heard: '',
                gradable: false };
    if (list.length === 0) return out;

    // Rank 0 of every segment, joined: what the recogniser currently holds.
    // It is shown to the child even while nothing is graded.
    var heard = [];
    for (var i = 0; i < list.length; i++) {
      var texts = segmentTexts(list[i]);
      if (texts.length > 0) heard.push(texts[0]);
    }
    out.heard = heard.join(' ');
    var soFar = parseNumbers(out.heard, o.lang);
    out.gradable = soFar.length > 0 && !isQuestionOnly(soFar, o.operands, o.expected);

    // As long as the last segment is still running, the child is still
    // speaking — and a prefix of the answer must never be graded. "4" stands
    // there long before "45" does.
    var last = list[list.length - 1];
    if (!o.assumeFinal && !(last && last.final)) return out;

    var graded = [];
    for (i = 0; i < list.length; i++) {
      if (o.assumeFinal || (list[i] && list[i].final)) graded.push(segmentTexts(list[i]));
    }
    if (graded.length === 0) return out;

    // One candidate per alternative rank, built across ALL graded segments —
    // the answer may well sit in a later one. A segment with fewer
    // alternatives contributes its last.
    var ranks = 0;
    for (i = 0; i < graded.length; i++) if (graded[i].length > ranks) ranks = graded[i].length;
    // Without a number, only a concluded utterance is a failure. A FINAL
    // segment does not conclude it: continuously the recogniser finalises a
    // hesitation on its own — „Äh“ final, then „sechs“ in the next segment —
    // and reporting the first at once told the child "not understood" for an
    // answer that was just arriving. The settle deadline, the end of the pass
    // and the overall deadline conclude it (assumeFinal) once nothing follows.
    var noNumber = o.assumeFinal ? 'none' : 'pending';
    if (ranks === 0) { out.status = noNumber; return out; }

    var candidates = [];
    for (var r = 0; r < ranks; r++) {
      var parts = [];
      for (i = 0; i < graded.length; i++) {
        if (graded[i].length === 0) continue;
        parts.push(graded[i][Math.min(r, graded[i].length - 1)]);
      }
      var text = parts.join(' ');
      var numbers = parseNumbers(text, o.lang);
      if (numbers.length > 0) candidates.push({ rank: r, text: text, numbers: numbers });
    }
    if (candidates.length === 0) { out.status = noNumber; return out; }

    // If the expected number appears anywhere in any alternative, it counts.
    var pick = null;
    for (i = 0; i < candidates.length && pick === null; i++) {
      if (candidates[i].numbers.indexOf(o.expected) !== -1) pick = candidates[i];
    }
    // Otherwise the LAST number of the first usable alternative counts:
    // whoever says the whole sum out loud means their result with the last
    // number.
    if (pick === null) {
      pick = candidates[0];
      // Unless that one is only the question said again. The other alternatives
      // are then mostly the same question misheard — „70 geteilt durch 8“ — so
      // none of them may cost the card either.
      if (isQuestionOnly(pick.numbers, o.operands, o.expected)) {
        out.status = noNumber;
        return out;
      }
    }

    out.status = 'value';
    out.value = pick.numbers.indexOf(o.expected) !== -1
      ? o.expected
      : pick.numbers[pick.numbers.length - 1];
    out.alternative = pick.rank;
    out.text = pick.text;
    return out;
  }

  // How many segments an utterance already reported on has used up — the value
  // that goes back into chooseSpokenAnswer as 'from'. Used up is only what the
  // recogniser can no longer change: everything up to and including the LAST
  // FINAL segment. It finalises in order, so an interim segment in front of a
  // final one is settled too.
  //
  // The counting used to stop at the number of segments, final or not, and
  // that swallowed correct answers: the settle deadline finalises an unfinished
  // segment by force (assumeFinal), finds no number in it and reports it —
  // but the recogniser keeps revising that very segment. Measured on 1x1:
  // „And“ → „And I“ → „I“ → „1“ → „eins“, all of it segment 0. Counted as used
  // up after „I“, the „eins“ was cut away and the child was told "not
  // understood" for a correct answer.
  //
  // What was used up stays used up: 'previous' is the floor, so a recogniser
  // taking a segment back cannot hand a previous utterance to the current
  // question a second time. A broken 'previous' heals to what is final —
  // never to "everything", which is the very loss described above.
  function consumedSegments(segments, previous) {
    var list = segments || [];
    var done = typeof previous === 'number' && isFinite(previous) && previous > 0
      ? Math.floor(previous)
      : 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].final && i + 1 > done) done = i + 1;
    }
    return done;
  }

  function spokenQuestion(a, b, lang) {
    return locale(lang).spokenQuestion(a, b);
  }

  /* ===================================================================
     Section 2 — cards and scheduler
     =================================================================== */

  var BOX_MASTERED = 3;

  function cardKey(a, b) { return a + 'x' + b; }

  function parseCardKey(key) {
    var parts = String(key).split('x');
    return { a: parseInt(parts[0], 10), b: parseInt(parts[1], 10) };
  }

  var ALL_CARD_KEYS = (function () {
    var keys = [];
    for (var a = 1; a <= 10; a++) {
      for (var b = 1; b <= 10; b++) keys.push(cardKey(a, b));
    }
    return keys;
  })();

  function newCard() {
    return { box: 0, due: 0, refreshLevel: 0, seen: 0, correct: 0, bestMs: null, lastMs: null };
  }

  // The rows to choose from. A row is a factor; `settings.rows` holds the
  // chosen ones, all ten of them meaning "all".
  var ALL_ROWS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  // The quick choice "hard ones only". The rows left out are the ones a child
  // can usually say without thinking.
  var HARD_ROWS = [3, 4, 6, 7, 8, 9];

  // A stored selection must never be able to empty the pool: anything broken,
  // unknown or empty heals to all rows. The same reasoning as for a missing
  // settings.lang — a damaged value costs no progress, it just asks
  // everything. Always a fresh array, so nobody writes into the constant.
  function normalizeRows(value) {
    var rows = [], i, n;
    if (Object.prototype.toString.call(value) === '[object Array]') {
      for (i = 0; i < value.length; i++) {
        n = Number(value[i]);
        if (isFinite(n) && n === Math.round(n) && n >= 1 && n <= 10 &&
            rows.indexOf(n) === -1) rows.push(n);
      }
    }
    if (rows.length === 0) return ALL_ROWS.slice();
    return rows.sort(function (x, y) { return x - y; });
  }

  // "Hard ones only" is a state of its own beside the rows: the same six
  // numbers tapped one by one are an ordinary selection. It is valid only
  // together with exactly those rows. A missing field comes from a version
  // before it existed, where these six rows could only mean the quick choice.
  function hardOnly(settings) {
    var hard = settings ? settings.rowsHard : false;
    if (hard !== true && hard !== undefined) return false;
    return normalizeRows(settings && settings.rows).join() === HARD_ROWS.join();
  }

  // THE rule for rows, the only place that knows it: a card is asked when ONE
  // of its factors is selected, so that a single tap on the seven brings the
  // whole row of seven. With the hard ones only, both have to be hard —
  // otherwise 7 x 10 would count as a hard one. It takes the settings as a
  // whole: whoever passes the rows along cannot leave the hard ones behind.
  function cardSelected(a, b, settings) {
    var list = normalizeRows(settings && settings.rows);
    var hasA = list.indexOf(a) !== -1, hasB = list.indexOf(b) !== -1;
    return hardOnly(settings) ? hasA && hasB : hasA || hasB;
  }

  // The selected cards in the order of the full pool, so grid and counter
  // never disagree about what "36 of 100" means.
  function selectedCardKeys(settings) {
    return ALL_CARD_KEYS.filter(function (key) {
      var ab = parseCardKey(key);
      return cardSelected(ab.a, ab.b, settings);
    });
  }

  // A full selection is "all", and under "all" no single button is on.
  function singles(selection, all) {
    return selection.length === all.length ? [] : selection.slice();
  }

  // The rows chosen one by one — the number buttons that are on.
  function singleRows(settings) {
    return hardOnly(settings) ? [] : singles(normalizeRows(settings && settings.rows), ALL_ROWS);
  }

  function singleAddSections(settings) {
    return singles(normalizeAddSections(settings && settings.addSections), ADD_SECTIONS);
  }

  // A tap on one value of a selection, for rows and addition sections alike.
  // From "all" the first tap leaves only this one, further taps add, a tap on
  // a chosen one removes it. With nothing left it is "all" again — an empty
  // selection would leave no question to ask.
  function tapSelection(selection, all, value) {
    var n = Number(value), chosen, next;
    if (all.indexOf(n) === -1) return selection.slice();
    chosen = singles(selection, all);
    next = all.filter(function (v) {
      return v === n ? chosen.indexOf(v) === -1 : chosen.indexOf(v) !== -1;
    });
    return next.length === 0 ? all.slice() : next;
  }

  // The kinds of exercise. A card mode owns a card set in the profile; MODES
  // also holds addition and subtraction, which have none (PRACTICE_MODES), so
  // everything that walks over cards iterates CARD_MODES (intersected with the
  // chosen modes), never MODES.
  var MODES = ['mul', 'div', 'add', 'sub'];
  var CARD_MODES = ['mul', 'div'];
  var PRACTICE_MODES = ['add', 'sub'];

  function isPractice(mode) { return PRACTICE_MODES.indexOf(mode) !== -1; }

  // A broken selection heals to multiplication, the original behaviour — never
  // to "nothing", which would leave no question to ask. Always a fresh array,
  // in the order of MODES.
  function normalizeModes(value) {
    var modes = [], i;
    if (Object.prototype.toString.call(value) === '[object Array]') {
      for (i = 0; i < MODES.length; i++) {
        if (value.indexOf(MODES[i]) !== -1) modes.push(MODES[i]);
      }
    }
    if (modes.length === 0) return ['mul'];
    return modes;
  }

  // The last remaining mode stays on: there is no "all" to fall back to.
  function toggleMode(modes, mode) {
    var list = normalizeModes(modes), at = list.indexOf(mode), i, out = [];
    if (MODES.indexOf(mode) === -1) return list;
    if (at !== -1 && list.length === 1) return list;
    for (i = 0; i < MODES.length; i++) {
      if (MODES[i] === mode ? at === -1 : list.indexOf(MODES[i]) !== -1) out.push(MODES[i]);
    }
    return out;
  }

  // The sections of addition and subtraction, named by their highest number:
  // 2 to 10, 11 to 20, 21 to 100, 101 to 1000. A number belongs to exactly
  // one, so they can be combined freely. "All" is the full list, 1000
  // included; the default stops at 100, so that nobody gets 1000 unasked.
  var ADD_SECTIONS = [10, 20, 100, 1000];
  var DEFAULT_ADD_SECTIONS = [10, 20, 100];

  function addSectionOf(sum) {
    return sum <= 10 ? 10 : sum <= 20 ? 20 : sum <= 100 ? 100 : 1000;
  }

  // A broken selection heals to the default, never to "nothing". Always a
  // fresh array, in ascending order.
  function normalizeAddSections(value) {
    var out = Array.isArray(value)
      ? ADD_SECTIONS.filter(function (n) { return value.indexOf(n) !== -1; }) : [];
    return out.length === 0 ? DEFAULT_ADD_SECTIONS.slice() : out;
  }

  // `addRanges` is what versions before 1.3.0 stored. Its 20 meant "2 to 20",
  // which is two sections now — hence the new name.
  function sectionsFromRanges(ranges) {
    var out = [];
    if (Array.isArray(ranges)) {
      if (ranges.indexOf(20) !== -1) out.push(10, 20);
      if (ranges.indexOf(100) !== -1) out.push(100);
    }
    return normalizeAddSections(out);
  }

  // The shared draw of addition and subtraction. Three rng calls per attempt:
  // the section, the number within it (the sum, or the first number of a
  // subtraction), the first part from [1, that number - 1] — so neither part
  // is ever 0. The section is drawn first so that all come up equally often
  // although the small ones hold far fewer numbers. Recent questions are
  // avoided for a limited number of attempts; a stuck rng still yields one.
  // `format(big, part)` builds the key from the number and the first part.
  function pickPractice(opts, format) {
    var sections = normalizeAddSections(opts.sections), recent = opts.recent || [];
    var key = null, tries, lo, hi, big, part;
    function draw(n) { return Math.min(Math.floor(opts.rng() * n), n - 1); }
    for (tries = 0; tries < 20; tries++) {
      hi = sections[draw(sections.length)];
      lo = hi === 10 ? 2 : hi === 20 ? 11 : hi === 100 ? 21 : 101;
      big = lo + draw(hi - lo + 1);
      part = 1 + draw(big - 1);
      key = format(big, part);
      if (recent.indexOf(key) === -1) return key;
    }
    return key;
  }

  // An addition such as '47+38'.
  function pickAddition(opts) {
    return pickPractice(opts, function (sum, a) { return a + '+' + (sum - a); });
  }

  // A subtraction such as '52-17': the first number is drawn inside the
  // section, the subtrahend from [1, first - 1], so the result is at least 1.
  function pickSubtraction(opts) {
    return pickPractice(opts, function (first, b) { return first + '-' + b; });
  }

  // The chosen modes that own cards.
  function chosenCardModes(settings) {
    var chosen = normalizeModes(settings && settings.modes), out = [], i;
    for (i = 0; i < CARD_MODES.length; i++) {
      if (chosen.indexOf(CARD_MODES[i]) !== -1) out.push(CARD_MODES[i]);
    }
    return out;
  }

  // Addition and subtraction own no cards. They get an empty set of their own
  // rather than the multiplication cards, so that no slip can ever grade one of
  // those.
  function cardsFor(profile, mode) {
    if (isPractice(mode)) return {};
    return (mode === 'div' ? profile.divCards : profile.cards) || {};
  }

  // One question as the trainer shows it. The division card '6x7' is the
  // inverse of the multiplication 6 x 7: it asks 42 : 7 and expects 6. `id` is
  // unique across modes (both modes share the card keys); index.html sorts out
  // late recognition results by it. `key` stays the card key.
  function task(mode, key, lang) {
    var ab, a, b, expected, text, spoken, parts;
    if (mode === 'add') {
      parts = key.split('+');
      a = Number(parts[0]); b = Number(parts[1]);
      return { id: key, mode: 'add', key: key, a: a, b: b, expected: a + b,
               text: a + ' + ' + b, spoken: locale(lang).spokenAddition(a, b) };
    }
    if (mode === 'sub') {
      parts = key.split('-');
      a = Number(parts[0]); b = Number(parts[1]);
      return { id: key, mode: 'sub', key: key, a: a, b: b, expected: a - b,
               text: a + ' \u2212 ' + b, spoken: locale(lang).spokenSubtraction(a, b) };
    }
    ab = parseCardKey(key);
    if (mode === 'div') {
      a = ab.a * ab.b; b = ab.b; expected = ab.a;
      text = a + ' ' + locale(lang).divideSign + ' ' + b;
      spoken = locale(lang).spokenDivision(a, b);
      return { id: a + ':' + b, mode: 'div', key: key, a: a, b: b,
               expected: expected, text: text, spoken: spoken };
    }
    return { id: key, mode: 'mul', key: key, a: ab.a, b: ab.b, expected: ab.a * ab.b,
             text: ab.a + ' × ' + ab.b, spoken: spokenQuestion(ab.a, ab.b, lang) };
  }

  // Whether a task belongs to the current selection: its mode is chosen and
  // its card or the section of its sum is selected. For division the factors
  // are the result and the divisor, not the dividend.
  function questionSelected(t, settings) {
    if (!t || normalizeModes(settings && settings.modes).indexOf(t.mode) === -1) return false;
    if (t.mode === 'add') {
      return normalizeAddSections(settings && settings.addSections)
        .indexOf(addSectionOf(t.expected)) !== -1;
    }
    // The first number is the largest one, so it names the section.
    if (t.mode === 'sub') {
      return normalizeAddSections(settings && settings.addSections)
        .indexOf(addSectionOf(t.a)) !== -1;
    }
    var ab = parseCardKey(t.key);
    return cardSelected(ab.a, ab.b, settings);
  }

  var DAY_MS = 86400000;
  var REFRESH_INTERVALS_MS = [2 * DAY_MS, 7 * DAY_MS, 30 * DAY_MS];
  var DEFAULT_THRESHOLD_MS = 3000;
  var STT_THRESHOLD_BONUS_MS = 1000;

  function refreshIntervalFor(level) {
    var i = Math.min(level, REFRESH_INTERVALS_MS.length - 1);
    return REFRESH_INTERVALS_MS[i];
  }

  function gradeAnswer(card, opts) {
    var next = {
      box: card.box, due: card.due, refreshLevel: card.refreshLevel,
      seen: card.seen + 1,
      correct: card.correct + (opts.correct ? 1 : 0),
      bestMs: card.bestMs,
      lastMs: opts.elapsedMs
    };
    if (opts.correct && (card.bestMs === null || opts.elapsedMs < card.bestMs)) {
      next.bestMs = opts.elapsedMs;
    }

    var hit = opts.correct && opts.elapsedMs <= opts.thresholdMs;

    if (!opts.correct) {
      next.box = 0;
      next.refreshLevel = 0;
      next.due = 0;
      return next;
    }

    if (card.box === BOX_MASTERED) {
      // Refresh: a hit moves up one level, slow repeats the level.
      if (hit) next.refreshLevel = card.refreshLevel + 1;
      next.due = opts.now + refreshIntervalFor(next.refreshLevel);
      return next;
    }

    if (hit) {
      next.box = Math.min(card.box + 1, BOX_MASTERED);
      if (next.box === BOX_MASTERED) {
        next.due = opts.now + refreshIntervalFor(next.refreshLevel);
      }
    }
    // correct but too slow: the box stays unchanged
    return next;
  }

  var BOX_WEIGHTS = [3, 2, 1];
  var RECENT_MEMORY = 3;

  function weightedPick(keys, cards, rng) {
    var total = 0, i;
    for (i = 0; i < keys.length; i++) total += BOX_WEIGHTS[cards[keys[i]].box];
    var roll = rng() * total;
    for (i = 0; i < keys.length; i++) {
      roll -= BOX_WEIGHTS[cards[keys[i]].box];
      if (roll < 0) return keys[i];
    }
    return keys[keys.length - 1]; // safeguard against rounding errors
  }

  var REFRESH_EVERY = 5;

  // `opts.settings` carries the selection as a whole, see cardSelected.
  function pickNext(cards, opts) {
    var recent = opts.recent.slice(-RECENT_MEMORY);
    var keys = Object.keys(cards);
    var i, key, card, ab;

    var learning = [];
    var due = [];
    for (i = 0; i < keys.length; i++) {
      key = keys[i];
      card = cards[key];
      // The selection filters here, once, for the learning pool and the
      // refreshes alike — what is not selected must not come back through the
      // refresh plan either.
      ab = parseCardKey(key);
      if (!cardSelected(ab.a, ab.b, opts.settings)) continue;
      if (card.box < BOX_MASTERED) learning.push(key);
      else if (card.due > 0 && card.due <= opts.now) due.push(key);
    }

    // Most overdue first — deterministic.
    due.sort(function (x, y) { return cards[x].due - cards[y].due; });

    var quotaAllows = opts.refreshesShown * REFRESH_EVERY <= opts.answered;
    if (due.length > 0 && (quotaAllows || learning.length === 0)) {
      var freshDue = due.filter(function (k) { return recent.indexOf(k) === -1; });
      if (freshDue.length > 0) return freshDue[0];
      if (learning.length === 0) return due[0];
    }

    if (learning.length === 0) return null;

    var filtered = learning.filter(function (k) { return recent.indexOf(k) === -1; });
    var pool = filtered.length > 0 ? filtered : learning;

    return weightedPick(pool, cards, opts.rng);
  }

  // The next question across the chosen modes. One mode is drawn with equal
  // chance; when it has nothing left to ask, the others are tried. Only when
  // all are finished is there null — or, in free practice, an equal draw over
  // the selected cards. `recent` is kept apart per mode, because the same card
  // key means a different question in each mode.
  function pickQuestion(profile, opts) {
    var settings = profile.settings || {};
    var chosen = normalizeModes(settings.modes), left = [], mode, key, at, i;
    var recent = opts.recent || {};
    // Addition and subtraction own no cards and always have something to ask,
    // so they are drawn like a card mode but can never run dry.
    for (i = 0; i < MODES.length; i++) {
      if (chosen.indexOf(MODES[i]) !== -1) left.push(MODES[i]);
    }
    while (left.length > 0) {
      at = Math.floor(opts.rng() * left.length);
      if (at >= left.length) at = left.length - 1;
      mode = left.splice(at, 1)[0];
      if (isPractice(mode)) {
        return { mode: mode, key: (mode === 'add' ? pickAddition : pickSubtraction)({
          sections: settings.addSections, recent: recent[mode] || [], rng: opts.rng }),
          fromFreePlay: false };
      }
      key = pickNext(cardsFor(profile, mode), {
        now: opts.now, recent: recent[mode] || [], answered: opts.answered,
        refreshesShown: opts.refreshesShown, settings: settings, rng: opts.rng
      });
      if (key !== null) return { mode: mode, key: key, fromFreePlay: false };
    }
    if (!opts.freeplay) return null;
    var modes = chosenCardModes(settings), keys = selectedCardKeys(settings);
    mode = modes[Math.min(Math.floor(opts.rng() * modes.length), modes.length - 1)];
    key = keys[Math.min(Math.floor(opts.rng() * keys.length), keys.length - 1)];
    return { mode: mode, key: key, fromFreePlay: true };
  }

  /* ===================================================================
     Section 3 — timer display and overall deadline
     =================================================================== */

  // Why the clock has two stages.
  //
  // The visible timer is supposed to be able to run out and mark the question
  // wrong. If it ran exactly up to the time threshold, the spec rule "correct
  // but too slow leaves the card where it is" would be gone — there simply
  // would be no "too slow" any more, because the question would be cut off
  // first. Hence two stages:
  //
  //   0 ─────── threshold ───────────── deadline
  //   [ fast enough: card moves up ]
  //             [ grace: the answer still counts, the card stays put ]
  //                                      → time up: card back to box 0
  //
  // The deadline is three times the applicable threshold (in voice mode that
  // includes STT_THRESHOLD_BONUS_MS). Three is chosen so that the grace period
  // is twice as long as the fast time — enough to think and type or speak
  // calmly, and short enough that a question does not sit around forever.
  //
  // These functions decide about display and deadline only. Whether a card
  // moves up, stays or falls back is still decided solely by gradeAnswer from
  // the actually measured time.
  var TIME_LIMIT_FACTOR = 3;

  var TIME_FAST = 'fast';
  var TIME_GRACE = 'grace';
  var TIME_EXPIRED = 'expired';

  // An unusable threshold must never cost a card: there is then no deadline
  // (0) and the phase stays "fast" forever.
  function validThresholdMs(thresholdMs) {
    var t = Number(thresholdMs);
    return isFinite(t) && t > 0 ? t : 0;
  }

  function deadlineMs(thresholdMs) {
    return validThresholdMs(thresholdMs) * TIME_LIMIT_FACTOR;
  }

  function timePhase(elapsedMs, thresholdMs) {
    var t = validThresholdMs(thresholdMs);
    if (t === 0) return TIME_FAST;
    var e = Number(elapsedMs);
    if (!isFinite(e) || e < 0) e = 0;
    // The boundary sits at `<=`, exactly as in gradeAnswer: right on the
    // threshold still counts as fast.
    if (e <= t) return TIME_FAST;
    if (e < t * TIME_LIMIT_FACTOR) return TIME_GRACE;
    return TIME_EXPIRED;
  }

  // Everything the bar needs in order to be drawn — without a single DOM
  // access. `fraction` is the remaining part of the deadline (1 → 0),
  // `thresholdFraction` is where the grace period starts; the mark sits there.
  function timeDisplay(elapsedMs, thresholdMs) {
    var t = validThresholdMs(thresholdMs);
    var total = t * TIME_LIMIT_FACTOR;
    var e = Number(elapsedMs);
    if (!isFinite(e) || e < 0) e = 0;
    var remaining = total > 0 ? Math.max(0, total - e) : 0;
    return {
      phase: timePhase(e, t),
      fraction: total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 1,
      remainingMs: remaining,
      totalMs: total,
      thresholdFraction: total > 0 ? (total - t) / total : 1
    };
  }

  /* ===================================================================
     Section 4 — display state of the speech input
     =================================================================== */

  // The microphone status display has exactly one tricky part: the precedence
  // of the states. It therefore lives here as a pure function and is testable
  // without a browser.
  //
  // It decides only what is shown — never whether a card is graded, and never
  // about time measurement.
  var MIC_OFF = 'off';                // microphone off or unavailable
  var MIC_PAUSED = 'paused';          // menu open, error shown, nothing to answer
  var MIC_READING = 'reading';        // question is being read out — do not speak now
  var MIC_STARTING = 'starting';      // listening requested, start not yet confirmed
  var MIC_READY = 'ready';            // microphone is open — speak now
  var MIC_HEARING = 'hearing';        // someone is speaking right now
  var MIC_PROCESSING = 'processing';  // after speechend, before the result

  // The order is deliberate: whatever keeps the child from speaking wins over
  // whatever the microphone is currently doing. Otherwise "Jetzt sprechen"
  // would show while the question is still being read out.
  function micState(situation) {
    var s = situation || {};
    if (!s.active) return MIC_OFF;
    if (s.paused) return MIC_PAUSED;
    if (s.reading) return MIC_READING;
    if (s.processing) return MIC_PROCESSING;
    if (s.speaking) return MIC_HEARING;
    if (s.started) return MIC_READY;
    return MIC_STARTING;
  }

  /* ===================================================================
     Section 4b — end of speaking from the level
     =================================================================== */

  // Why this exists at all: the answer time is measured up to the end of
  // speaking, and the recogniser cannot supply it. Continuously it fires
  // 'speechend' once for the whole pass, and its result arrives measurably
  // late — 1454 ms after the end of speaking in one measurement, 6170 ms in
  // the next. Hanging the time on the result would put that latency into the
  // learning time, against a threshold of 4000 ms.
  //
  // So the level of the microphone is watched separately and the end of
  // speaking read off it. Pure function: level in, event out — no
  // AudioContext, no time of its own, testable without a browser. It decides
  // only WHEN speaking stopped, never whether anything is graded.

  var VOICE_ON = 0.020;      // RMS from here on it counts as speech
  var VOICE_OFF = 0.010;     // hysteresis: below this the silence begins
  var VOICE_HANG_MS = 400;   // this much silence, then the utterance is over

  // Android gives the microphone to one listener only. Measured on a phone:
  // with the level detector running the recogniser started and then heard
  // nothing at all, without any error; without it every word arrived. In the
  // desktop view Chrome on Android poses as Linux — only `touch` tells.
  function exclusiveMicrophone(userAgent, touch) {
    var ua = String(userAgent || '');
    return /Android/i.test(ua) || (touch === true && /Linux/i.test(ua));
  }

  function newVoiceState() {
    return { speaking: false, startedAt: 0, quietSince: 0 };
  }

  // One measuring step. Returns the follow-up state plus the event, if the
  // step produced one — 'start', 'end' or null. 'at' is the moment the event
  // BELONGS to: for the end that is the beginning of the silence, not its
  // confirmation a hang time later. Anything else would add that hang time to
  // every single answer.
  function voiceStep(state, rms, now, opts) {
    var o = opts || {};
    var on = typeof o.on === 'number' ? o.on : VOICE_ON;
    var off = typeof o.off === 'number' ? o.off : VOICE_OFF;
    var hang = typeof o.hangMs === 'number' ? o.hangMs : VOICE_HANG_MS;
    var s = state || newVoiceState();
    var next = { speaking: s.speaking, startedAt: s.startedAt, quietSince: s.quietSince };
    var out = { state: next, event: null, at: now };

    // The analyser delivers NaN while the audio graph is being torn down. Read
    // as silence that would end a running utterance and time-stamp an answer
    // that is still being spoken.
    if (typeof rms !== 'number' || !isFinite(rms)) return out;

    if (!next.speaking) {
      if (rms >= on) {
        next.speaking = true;
        next.startedAt = now;
        next.quietSince = 0;
        out.event = 'start';
      }
      return out;
    }
    if (rms >= off) {          // still speaking — the silence starts over
      next.quietSince = 0;
      return out;
    }
    if (next.quietSince === 0) {   // silence begins; remember WHEN
      next.quietSince = now;
      return out;
    }
    if (now - next.quietSince >= hang) {
      out.event = 'end';
      out.at = next.quietSince;
      next.speaking = false;
      next.quietSince = 0;
    }
    return out;
  }

  /* ===================================================================
     Section 5 — storage layer
     =================================================================== */

  var STORAGE_KEY = 'mathelerner.v1';
  var STATE_VERSION = 1;
  var DEFAULT_SETTINGS = { tts: false, stt: false, thresholdMs: DEFAULT_THRESHOLD_MS,
                           lang: DEFAULT_LANGUAGE, rows: ALL_ROWS.slice(), rowsHard: false,
                           modes: ['mul'], addSections: DEFAULT_ADD_SECTIONS.slice() };

  function defaultState() {
    return { version: STATE_VERSION, activeProfile: null, profiles: {} };
  }

  // The daily counters of addition and subtraction, which have no cards: each
  // only the day and two tallies. `day` arrives as a string parameter —
  // logic.js never reads a clock.
  function newPractice() {
    return { add: { day: '', answered: 0, correct: 0 }, sub: { day: '', answered: 0, correct: 0 } };
  }

  function validCount(n) { return typeof n === 'number' && isFinite(n) && n >= 0 && n % 1 === 0; }

  function usablePracticeEntry(e) {
    return !!e && typeof e === 'object' && typeof e.day === 'string' &&
           validCount(e.answered) && validCount(e.correct);
  }

  // Returns a new entry; an entry from another day starts over at zero.
  function countPractice(entry, opts) {
    var same = usablePracticeEntry(entry) && entry.day === opts.day;
    return { day: opts.day,
             answered: (same ? entry.answered : 0) + 1,
             correct: (same ? entry.correct : 0) + (opts.correct ? 1 : 0) };
  }

  function practiceToday(entry, day) {
    if (usablePracticeEntry(entry) && entry.day === day) {
      return { answered: entry.answered, correct: entry.correct };
    }
    return { answered: 0, correct: 0 };
  }

  function newProfile(name, now, lang) {
    var cards = {}, divCards = {};
    for (var i = 0; i < ALL_CARD_KEYS.length; i++) {
      cards[ALL_CARD_KEYS[i]] = newCard();
      divCards[ALL_CARD_KEYS[i]] = newCard();
    }
    return {
      name: name,
      created: now,
      settings: { tts: DEFAULT_SETTINGS.tts, stt: DEFAULT_SETTINGS.stt,
                  thresholdMs: DEFAULT_SETTINGS.thresholdMs,
                  lang: LOCALES[lang] ? lang : DEFAULT_LANGUAGE,
                  rows: normalizeRows(DEFAULT_SETTINGS.rows),
                  rowsHard: DEFAULT_SETTINGS.rowsHard,
                  modes: normalizeModes(DEFAULT_SETTINGS.modes),
                  addSections: normalizeAddSections(DEFAULT_SETTINGS.addSections) },
      cards: cards,
      divCards: divCards,
      practice: newPractice(),
      stats: { sessions: 0, totalAnswers: 0 }
    };
  }

  // A usable card holds a box the scheduler can work with. Anything else would
  // stop pickNext in its tracks or turn its weights into NaN.
  function usableCard(card) {
    return !!card && typeof card === 'object' && [0, 1, 2, 3].indexOf(card.box) !== -1;
  }

  // Fills gaps card by card, so that one broken entry costs that entry and
  // nothing else.
  function healCards(cards) {
    for (var i = 0; i < ALL_CARD_KEYS.length; i++) {
      if (!usableCard(cards[ALL_CARD_KEYS[i]])) cards[ALL_CARD_KEYS[i]] = newCard();
    }
    return cards;
  }

  // An array passes for an object, but whatever is set on it by name vanishes in
  // JSON.stringify — the progress would be gone with the next save.
  function isCardSet(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function loadState(storage) {
    var raw;
    try { raw = storage.getItem(STORAGE_KEY); } catch (e) { return defaultState(); }
    if (!raw) return defaultState();
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return defaultState(); }
    if (!parsed || typeof parsed !== 'object') return defaultState();
    if (parsed.version !== STATE_VERSION) return defaultState();
    if (!parsed.profiles || typeof parsed.profiles !== 'object') return defaultState();

    // Discard structurally broken profiles instead of letting the page die on
    // them: a profile without cards is useless.
    var healthy = {};
    var ids = Object.keys(parsed.profiles);
    for (var i = 0; i < ids.length; i++) {
      var pr = parsed.profiles[ids[i]];
      if (pr && typeof pr === 'object' && isCardSet(pr.cards) &&
          pr.settings && typeof pr.settings === 'object' &&
          pr.stats && typeof pr.stats === 'object') {
        // STATE_VERSION stays 1 on purpose: a bump would discard every
        // existing profile here — weeks of progress for the sake of one new
        // setting. The missing field is healed instead. Existing profiles come
        // from the single-language app, so German is the right assumption, and
        // it stays right no matter what the browser reports.
        if (typeof pr.settings.lang !== 'string' || !LOCALES[pr.settings.lang]) {
          pr.settings.lang = DEFAULT_LANGUAGE;
        }
        // Same reasoning for the row selection: a missing or damaged value
        // heals to "ask everything" instead of costing a version bump.
        pr.settings.rows = normalizeRows(pr.settings.rows);
        pr.settings.rowsHard = hardOnly(pr.settings);
        // Without a usable threshold no answer would ever count as fast.
        if (validThresholdMs(pr.settings.thresholdMs) === 0) {
          pr.settings.thresholdMs = DEFAULT_THRESHOLD_MS;
        }
        // Same for the mode selection and the division cards, which older
        // states do not have: they heal to "multiplication only" and fresh
        // cards, the existing multiplication cards stay untouched.
        pr.settings.modes = normalizeModes(pr.settings.modes);
        if (!isCardSet(pr.divCards)) pr.divCards = {};
        pr.settings.addSections = pr.settings.addSections === undefined
          ? sectionsFromRanges(pr.settings.addRanges)
          : normalizeAddSections(pr.settings.addSections);
        delete pr.settings.addRanges;
        if (!pr.practice || typeof pr.practice !== 'object' || Array.isArray(pr.practice)) {
          pr.practice = newPractice();
        }
        // Each counter heals for itself: a broken one must not cost the other.
        if (!usablePracticeEntry(pr.practice.add)) pr.practice.add = newPractice().add;
        if (!usablePracticeEntry(pr.practice.sub)) pr.practice.sub = newPractice().sub;
        healCards(pr.divCards);
        healCards(pr.cards);
        healthy[ids[i]] = pr;
      }
    }
    var remaining = Object.keys(healthy);
    var active = parsed.activeProfile;
    if (remaining.indexOf(active) === -1) active = remaining.length > 0 ? remaining[0] : null;
    return { version: STATE_VERSION, activeProfile: active, profiles: healthy };
  }

  // Returns true when the write went through. A failed write (private mode,
  // storage full) has to be allowed to become visible.
  function saveState(storage, state) {
    var raw = JSON.stringify(state);
    try {
      storage.setItem(STORAGE_KEY, raw);
      return true;
    } catch (e) {
      return false;   // storage full or blocked
    }
  }

  function nextProfileId(profiles) {
    var n = 1;
    while (profiles['p' + n]) n++;
    return 'p' + n;
  }

  function createProfile(state, name, now, lang) {
    var profiles = {}, keys = Object.keys(state.profiles), i;
    for (i = 0; i < keys.length; i++) profiles[keys[i]] = state.profiles[keys[i]];
    var id = nextProfileId(profiles);
    profiles[id] = newProfile(name, now, lang);
    return {
      state: { version: STATE_VERSION, activeProfile: id, profiles: profiles },
      id: id
    };
  }

  function deleteProfile(state, id) {
    var profiles = {}, keys = Object.keys(state.profiles), i;
    for (i = 0; i < keys.length; i++) {
      if (keys[i] !== id) profiles[keys[i]] = state.profiles[keys[i]];
    }
    var remaining = Object.keys(profiles);
    var active = state.activeProfile === id
      ? (remaining.length > 0 ? remaining[0] : null)
      : state.activeProfile;
    return { version: STATE_VERSION, activeProfile: active, profiles: profiles };
  }

  // Only the selected cards count: a card that is not being asked can neither
  // be open nor be finished, and a progress display counting cards nobody sees
  // would never reach zero.
  function openCount(profile) {
    var keys = selectedCardKeys(profile.settings), n = 0;
    var modes = chosenCardModes(profile.settings);
    for (var m = 0; m < modes.length; m++) {
      var cards = cardsFor(profile, modes[m]);
      for (var i = 0; i < keys.length; i++) {
        var card = cards[keys[i]];
        if (card && card.box < BOX_MASTERED) n++;
      }
    }
    return n;
  }

  // The denominator of "n of m open": selected cards times chosen card modes.
  function openTotal(profile) {
    return selectedCardKeys(profile.settings).length *
           chosenCardModes(profile.settings).length;
  }

  /* ===================================================================
     Section 6 — progress display
     =================================================================== */

  // The box number alone tells nobody anything. For the display every box gets
  // a name; the index is the box number.
  function boxNames(lang) {
    return [t(lang, 'box.name.0'), t(lang, 'box.name.1'),
            t(lang, 'box.name.2'), t(lang, 'box.name.3')];
  }

  // How many cards sit in which box — the index is the box number. Counts the
  // selected cards only, for the same reason as openCount.
  function boxDistribution(profile) {
    var counts = [0, 0, 0, 0];
    var keys = selectedCardKeys(profile.settings);
    var modes = chosenCardModes(profile.settings);
    for (var m = 0; m < modes.length; m++) {
      var cards = cardsFor(profile, modes[m]);
      for (var i = 0; i < keys.length; i++) {
        var card = cards[keys[i]];
        if (card) counts[clampBox(card.box)]++;
      }
    }
    return counts;
  }

  // Broken or future box values must not blow up the display.
  function clampBox(box) {
    var b = Math.round(Number(box));
    if (!isFinite(b) || b < 0) return 0;
    return Math.min(b, BOX_MASTERED);
  }

  // Never a negative time; the decimal separator comes from the pack.
  function timeText(ms, lang) {
    if (ms === null || ms === undefined || isNaN(ms)) return null;
    var value = (Math.max(0, ms) / 1000).toFixed(1).replace('.', locale(lang).decimal);
    return t(lang, 'time.seconds', { value: value });
  }

  // Whether a mastered card is due again. Computed from due and now — never by
  // comparing the text, which would report false in every other language.
  function refreshDue(card, now) {
    if (clampBox(card.box) !== BOX_MASTERED) return false;
    if (!card.due || card.due <= 0) return false;
    return card.due <= now;
  }

  // When a mastered card comes up again. For every other box there is no
  // refresh date — the result is null there.
  function refreshText(card, now, lang) {
    if (clampBox(card.box) !== BOX_MASTERED) return null;
    if (!card.due || card.due <= 0) return null;
    if (card.due <= now) return t(lang, 'card.refreshDue');
    var days = Math.ceil((card.due - now) / DAY_MS);
    return t(lang, 'card.refreshIn', { n: days });
  }

  function scoreText(card, lang) {
    if (!card.seen) return t(lang, 'card.notSeen');
    return t(lang, 'card.score', { correct: card.correct, seen: card.seen });
  }

  // One card, ready for display: box number, name, whether a refresh is due,
  // and a sentence that states everything worth knowing.
  function cardView(card, key, now, lang, selected, mode) {
    var ab = parseCardKey(key);
    var cardMode = mode === 'div' ? 'div' : 'mul';
    var box = clampBox(card.box);
    var names = boxNames(lang);
    var parts = [task(cardMode, key, lang).text, t(lang, 'card.box', { name: names[box], box: box })];
    var time = timeText(card.bestMs, lang);
    if (time !== null) parts.push(t(lang, 'card.bestTime', { time: time }));
    parts.push(scoreText(card, lang));
    var refresh = refreshText(card, now, lang);
    if (refresh !== null) parts.push(refresh);
    if (selected === false) parts.push(t(lang, 'card.resting'));
    return {
      key: key, mode: cardMode, a: ab.a, b: ab.b,
      box: box, name: names[box],
      refreshDue: refreshDue(card, now),
      selected: selected !== false,
      description: parts.join(' · ')
    };
  }

  // Always all 100 cards in a fixed order — a profile missing a card would
  // otherwise tear a hole into the grid. The resting cards stay in the grid as
  // well, marked as unselected: their progress is parked, not lost, and that
  // is worth seeing.
  function cardViews(profile, now, lang, mode) {
    var list = [];
    for (var i = 0; i < ALL_CARD_KEYS.length; i++) {
      var key = ALL_CARD_KEYS[i];
      var ab = parseCardKey(key);
      list.push(cardView(cardsFor(profile, mode)[key] || newCard(), key, now, lang,
                         cardSelected(ab.a, ab.b, profile.settings), mode));
    }
    return list;
  }

  /* ===================================================================
     Section 7 — the number pad
     =================================================================== */

  // The largest number is 1000.
  var MAX_TYPED_DIGITS = 4;

  // The text after a key of the pad: '0' to '9' or 'back'. Anything else leaves
  // it as it is.
  function padPress(text, key) {
    var current = String(text == null ? '' : text);
    if (key === 'back') return current.slice(0, -1);
    if (typeof key !== 'string' || !/^[0-9]$/.test(key)) return current;
    if (current === '0') return key;
    return current.length < MAX_TYPED_DIGITS ? current + key : current;
  }

  // Is this the complete right answer? Only then may the pad move on without OK.
  function typedMatches(text, expected) {
    return typeof text === 'string' && /^[0-9]+$/.test(text)
      && parseInt(text, 10) === expected;
  }

  return {
    VERSION: VERSION,
    DEFAULT_LANGUAGE: DEFAULT_LANGUAGE,
    REQUIRED_LOCALE_FIELDS: REQUIRED_LOCALE_FIELDS,
    LANGUAGES: LANGUAGES,
    LANGUAGE_ORDER: LANGUAGE_ORDER,
    LOCALE_IDS: Object.keys(LOCALES),
    locale: locale,
    resolveLanguage: resolveLanguage,
    t: t,
    _spellEnglish: spellEnglish,
    parseNumber: parseNumber,
    parseNumbers: parseNumbers,
    chooseSpokenAnswer: chooseSpokenAnswer,
    consumedSegments: consumedSegments,
    _spellGerman: spellGerman,
    spokenQuestion: spokenQuestion,
    BOX_MASTERED: BOX_MASTERED,
    cardKey: cardKey,
    parseCardKey: parseCardKey,
    ALL_CARD_KEYS: ALL_CARD_KEYS,
    ALL_ROWS: ALL_ROWS,
    HARD_ROWS: HARD_ROWS,
    normalizeRows: normalizeRows,
    cardSelected: cardSelected,
    selectedCardKeys: selectedCardKeys,
    hardOnly: hardOnly,
    singleRows: singleRows,
    singleAddSections: singleAddSections,
    tapSelection: tapSelection,
    MODES: MODES,
    PRACTICE_MODES: PRACTICE_MODES,
    isPractice: isPractice,
    CARD_MODES: CARD_MODES,
    normalizeModes: normalizeModes,
    toggleMode: toggleMode,
    ADD_SECTIONS: ADD_SECTIONS,
    DEFAULT_ADD_SECTIONS: DEFAULT_ADD_SECTIONS,
    addSectionOf: addSectionOf,
    normalizeAddSections: normalizeAddSections,
    pickAddition: pickAddition,
    pickSubtraction: pickSubtraction,
    countPractice: countPractice,
    practiceToday: practiceToday,
    chosenCardModes: chosenCardModes,
    cardsFor: cardsFor,
    task: task,
    questionSelected: questionSelected,
    pickQuestion: pickQuestion,
    openTotal: openTotal,
    newCard: newCard,
    DAY_MS: DAY_MS,
    REFRESH_INTERVALS_MS: REFRESH_INTERVALS_MS,
    DEFAULT_THRESHOLD_MS: DEFAULT_THRESHOLD_MS,
    STT_THRESHOLD_BONUS_MS: STT_THRESHOLD_BONUS_MS,
    gradeAnswer: gradeAnswer,
    TIME_LIMIT_FACTOR: TIME_LIMIT_FACTOR,
    TIME_FAST: TIME_FAST,
    TIME_GRACE: TIME_GRACE,
    TIME_EXPIRED: TIME_EXPIRED,
    deadlineMs: deadlineMs,
    timePhase: timePhase,
    timeDisplay: timeDisplay,
    padPress: padPress,
    typedMatches: typedMatches,
    BOX_WEIGHTS: BOX_WEIGHTS,
    RECENT_MEMORY: RECENT_MEMORY,
    REFRESH_EVERY: REFRESH_EVERY,
    pickNext: pickNext,
    MIC_OFF: MIC_OFF,
    MIC_PAUSED: MIC_PAUSED,
    MIC_READING: MIC_READING,
    MIC_STARTING: MIC_STARTING,
    MIC_READY: MIC_READY,
    MIC_HEARING: MIC_HEARING,
    MIC_PROCESSING: MIC_PROCESSING,
    micState: micState,
    VOICE_ON: VOICE_ON,
    VOICE_OFF: VOICE_OFF,
    VOICE_HANG_MS: VOICE_HANG_MS,
    newVoiceState: newVoiceState,
    exclusiveMicrophone: exclusiveMicrophone,
    voiceStep: voiceStep,
    STORAGE_KEY: STORAGE_KEY,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    defaultState: defaultState,
    newProfile: newProfile,
    loadState: loadState,
    saveState: saveState,
    createProfile: createProfile,
    deleteProfile: deleteProfile,
    openCount: openCount,
    boxNames: boxNames,
    boxDistribution: boxDistribution,
    timeText: timeText,
    refreshDue: refreshDue,
    refreshText: refreshText,
    scoreText: scoreText,
    cardView: cardView,
    cardViews: cardViews
  };
});
