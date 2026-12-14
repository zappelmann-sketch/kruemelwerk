// Angaben zur App an einer Stelle, damit Fußzeile, Einstellungen, Impressum, Datenschutz und Sicherungsdatei dasselbe sagen.

export const APP = {
  name: 'Krümelwerk',
  unterzeile: 'Die Plätzchen-Werkstatt',
  version: '1.0.0',
  stand: '2026-12-14',            // Datum der letzten inhaltlichen Änderung (JJJJ-MM-TT)
  standText: '14. Dezember 2026',
  anlass: 'Beitrag zum Wettbewerb „Ship It Adventure“ 2026, Woche 3: Web-App zum Thema Kochen und Backen an Weihnachten',
};

// Wer hinter der App steht: ein privates, nicht kommerzielles Projekt. Kontakt läuft über die Projektseite auf GitHub.
export const BETREIBER = {
  name: 'zappelmann-sketch',
  art: 'eine Privatperson',            // steht vor dem Namen: „… ist eine Privatperson, auf GitHub unter dem Namen …“
  profil: 'https://github.com/zappelmann-sketch',
  repo: 'https://github.com/zappelmann-sketch/kruemelwerk',
  kontakt: 'https://github.com/zappelmann-sketch/kruemelwerk/issues',
  seite: 'https://zappelmann-sketch.github.io/kruemelwerk/',
};

// Wo die App liegt: Die Dateien werden von GitHub Pages ausgeliefert. Dabei fallen beim Anbieter Zugriffsdaten an.
export const ANBIETER = {
  name: 'GitHub Pages',
  firma: 'GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA',
  datenschutz: 'https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement',
};

// Womit die Barrierefreiheit geprüft wurde – die Erklärung in der App liest diese Angaben.
export const PRUEFUNG = {
  datum: '2026-12-14',
  datumText: '14. Dezember 2026',
  ziel: 'WCAG 2.2, Stufe AA',
  art: 'Selbstbewertung der Entwicklung, keine Prüfung durch eine unabhängige Stelle',
  werkzeuge: ['Microsoft Edge (Bedienung nur mit der Tastatur)', 'axe-core (automatische Prüfung jeder Ansicht)', 'eigene Messung der Trefferflächen (mindestens 44 Pixel)'],
  umfang: ['jede Ansicht als Direktaufruf', 'helles, dunkles und kontrastreiches Thema', 'Schriftgröße bis 160 % mit großen Knöpfen und gut lesbarer Schrift', 'Bildschirmbreiten von 320 bis 1280 Pixel'],
  nichtGeprueft: ['Screenreader auf echten Geräten', 'Sprachausgabe, Sprachbefehle und Kamera auf echten Geräten'],
};
