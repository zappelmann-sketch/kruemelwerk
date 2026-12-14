// Zustand der App: ein einziges Objekt, das im Browser (localStorage) liegt und nirgendwohin übertragen wird.
// Gelesen und geschrieben wird über Pfade wie 'einstellungen.thema'. Wer einen Pfad abonniert, erfährt von
// jeder Änderung darunter oder darüber.

const SCHLUESSEL = 'kruemelwerk.v1';

export const STANDARD = {
  v: 1,
  einstellungen: {
    thema: 'auto',            // auto | hell | dunkel | kontrast
    schrift: 'standard',      // standard | lesbar (Atkinson Hyperlegible)
    schriftgroesse: 100,      // Prozent
    grosseKnoepfe: false,
    bewegung: 'auto',         // auto | aus | an
    ton: true, lautstaerke: 0.8, weckton: 'glocke', ticken: false, haptik: true,
    vorlesen: { auto: false, stimme: '', tempo: 1, hoehe: 1 },
    sprachbefehle: false,
    wachhalten: true,
    ofen: 'ober',             // ober (Ober-/Unterhitze) | umluft | gas
    grad: 'C',                // C | F
    blecheGleichzeitig: 2,    // nur bei Umluft
    knetMenge: 1000,          // so viel Gramm Mehl schafft die Rührschüssel/Küchenmaschine auf einmal
    strompreis: 0.36,         // Euro je kWh
    loeffel: true,            // kleine Mengen in TL/EL statt Gramm
    kruemel: true,            // Maskottchen zeigen
    tipps: true,
    vorspann: true,
    extern: { karte: false, produkte: false, sprache: false },   // Einwilligungen für Dienste außerhalb der App
  },
  profil: { aktiv: [], nurPassende: false, anpassen: true },
  favoriten: [],
  plan: [],                   // { id, rezept, stueck, fuer?, bis?, bestellung? } – fuer/bis/bestellung kommen aus einer Familien-Bestellung
  planung: { ziel: '', tage: [6, 0], minuten: 240, start: '09:00', termine: {} },   // „Was backe ich wann?“: Zieldatum JJJJ-MM-TT ('' = Heiligabend), Backtage (0 = So … 6 = Sa), Zeit je Backtag, Beginn; termine = von Hand festgelegte Tage je Plan-Eintrag
  lieferdemo: null,           // nur auf Wunsch gemerkte Adresse der Liefer-Demo: { adresse }
  mengen: {},                 // zuletzt gewählte Stückzahl je Rezept
  backen: {},                 // Stand im Backmodus je Rezept: { schritt, stueck, zeit }
  liste: { eigene: [], abgehakt: {}, vorrat: {}, markt: 'aldi', laden: null },   // laden: gewählter Markt { name, kette, adresse, lat, lon }
  preise: {},                 // eigene Preise je Zutat: { preis, menge, markt, datum, ean, name }
  ort: null,                  // { lat, lon, text }
  wecker: [],
  tagebuch: [],
  familie: { name: '', theke: null, eingang: [], ausgang: [] },
  orden: {},
  gesehen: {},
};

const kopie = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

/** Legt gespeicherte Werte über die Standardwerte, damit neue Felder nach einem Update vorhanden sind. */
function mischen(basis, neu) {
  if (Array.isArray(basis) || basis === null || typeof basis !== 'object') return neu === undefined ? kopie(basis) : neu;
  const aus = {};
  for (const k of Object.keys(basis)) aus[k] = neu && typeof neu === 'object' && k in neu ? mischen(basis[k], neu[k]) : kopie(basis[k]);
  if (neu && typeof neu === 'object') for (const k of Object.keys(neu)) if (!(k in aus)) aus[k] = neu[k];
  return aus;
}

let speicherGeht = true;
function laden() {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    return mischen(STANDARD, roh ? JSON.parse(roh) : {});
  } catch { speicherGeht = false; return kopie(STANDARD); }
}

let zustand = laden();
const hoerer = new Set();     // { pfad, fn }
let warten = null;

function schreiben() {
  warten = null;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand)); speicherGeht = true; } catch { speicherGeht = false; }
}
function planen() { if (!warten) warten = setTimeout(schreiben, 60); }
function melden(pfad) {
  for (const h of [...hoerer]) {
    if (h.pfad === '' || pfad === '' || pfad === h.pfad || pfad.startsWith(h.pfad + '.') || h.pfad.startsWith(pfad + '.')) {
      try { h.fn(lesen(h.pfad), pfad); } catch (e) { console.error('Abo-Fehler bei', h.pfad, e); }
    }
  }
}

/** Liefert den Wert an einem Pfad (nicht verändern – zum Ändern setzen() oder aendern() nehmen). */
export function lesen(pfad = '') {
  if (!pfad) return zustand;
  let o = zustand;
  for (const k of pfad.split('.')) { if (o == null) return undefined; o = o[k]; }
  return o;
}

export function setzen(pfad, wert) {
  const teile = pfad.split('.');
  let o = zustand;
  for (let i = 0; i < teile.length - 1; i++) { if (o[teile[i]] == null || typeof o[teile[i]] !== 'object') o[teile[i]] = {}; o = o[teile[i]]; }
  o[teile[teile.length - 1]] = wert;
  planen();
  melden(pfad);
}

/** Ändert einen Wert über eine Funktion: aendern('favoriten', (liste) => [...liste, id]) */
export function aendern(pfad, fn) { setzen(pfad, fn(kopie(lesen(pfad)))); }

export function abonnieren(pfad, fn) {
  const h = { pfad, fn };
  hoerer.add(h);
  return () => hoerer.delete(h);
}

export const speicherVerfuegbar = () => speicherGeht;
export const sichern = () => { if (warten) { clearTimeout(warten); schreiben(); } };

/** Alles als Datei-Inhalt (Sicherung) bzw. aus einer Sicherung zurückholen. */
export function exportieren() { return JSON.stringify({ app: 'kruemelwerk', exportiert: new Date().toISOString(), daten: zustand }, null, 1); }
export function importieren(text) {
  const o = JSON.parse(text);
  if (!o || o.app !== 'kruemelwerk' || typeof o.daten !== 'object') throw new Error('Das ist keine Krümelwerk-Sicherung.');
  zustand = mischen(STANDARD, o.daten);
  schreiben();
  melden('');
}
export function allesLoeschen() {
  zustand = kopie(STANDARD);
  try { localStorage.removeItem(SCHLUESSEL); } catch { /* nichts zu löschen */ }
  melden('');
}

// Zweites Fenster derselben App hat etwas geändert → übernehmen.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === SCHLUESSEL) { zustand = laden(); melden(''); } });
  window.addEventListener('pagehide', sichern);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sichern(); });
}

let zaehler = 0;
/** Kurze, eindeutige Kennung für Listeneinträge. */
export const neueId = (vor = 'x') => `${vor}${Date.now().toString(36)}${(zaehler++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
