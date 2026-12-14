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
    kuerzel: true,            // Tastenkürzel aus einzelnen Buchstaben (?, /, g r …) – abschaltbar, weil sie Sprachsteuerungen stören können
    extern: { karte: false, produkte: false, sprache: false, stimme: false },   // Einwilligungen für Dienste außerhalb der App
  },
  profil: { aktiv: [], nurPassende: false, anpassen: true },
  favoriten: [],
  plan: [],                   // { id, rezept, stueck, fuer?, bis?, bestellung? } – fuer/bis/bestellung kommen aus einer Familien-Bestellung
  planung: { ziel: '', tage: [6, 0], minuten: 240, start: '09:00', termine: {} },   // „Was backe ich wann?“: Zieldatum JJJJ-MM-TT ('' = Heiligabend), Backtage (0 = So … 6 = Sa), Zeit je Backtag, Beginn; termine = von Hand festgelegte Tage je Plan-Eintrag
  lieferdemo: null,           // nur auf Wunsch gemerkte Adresse der Liefer-Demo: { adresse }
  mengen: {},                 // zuletzt gewählte Stückzahl je Rezept
  backen: {},                 // Stand im Backmodus je Rezept: { schritt, stueck, zeit }
  liste: { eigene: [], abgehakt: {}, vorrat: {}, markt: 'aldi', laden: null },   // laden: gewählter Markt { id, name, kette, adresse, lat, lon }
  preise: {},                 // eigene Preise je Zutat: { preis, menge, markt, datum, ean, name }
  ort: null,                  // { lat, lon, text }
  wecker: [],
  tagebuch: [],
  familie: { name: '', theke: null, eingang: [], ausgang: [] },
  orden: {},
  gesehen: {},
  // Eigene Rezepte dieses Geräts: rezepte in der Form der eingebauten (Kennung „mein-…“), zutaten = eigene Zutaten je Kennung,
  // entwurf = Zwischenstand der Eingabemaske. Die Fotos dazu liegen in der IndexedDB des Browsers (kern/eigene.js).
  eigene: { rezepte: [], zutaten: {}, entwurf: null },
};

const kopie = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

const VERBOTEN = new Set(['__proto__', 'constructor', 'prototype']);
const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

/**
 * Legt gespeicherte Werte über die Standardwerte, damit neue Felder nach einem Update vorhanden sind.
 * Was den falschen Typ hat (von Hand veränderte oder beschädigte Sicherung), wird durch den Standardwert ersetzt.
 */
function mischen(basis, neu) {
  if (Array.isArray(basis)) return Array.isArray(neu) ? neu : kopie(basis);
  if (basis === null) return istObjekt(neu) ? neu : null;                      // null heißt „noch nichts gewählt“ – erlaubt sind null oder ein Objekt
  if (typeof basis !== 'object') return typeof neu === typeof basis && (typeof neu !== 'number' || Number.isFinite(neu)) ? neu : basis;
  const quelle = istObjekt(neu) ? neu : {};
  const aus = {};
  for (const k of Object.keys(basis)) aus[k] = Object.hasOwn(quelle, k) ? mischen(basis[k], quelle[k]) : kopie(basis[k]);
  for (const k of Object.keys(quelle)) if (!Object.hasOwn(aus, k) && !VERBOTEN.has(k)) aus[k] = quelle[k];
  return aus;
}

// Listen, auf die sich die Ansichten verlassen: Einträge mit falscher Form fliegen heraus, bevor sie etwas zum Absturz bringen.
const OBJEKT_LISTEN = ['plan', 'wecker', 'tagebuch', 'familie.eingang', 'familie.ausgang', 'liste.eigene', 'eigene.rezepte'];
const TEXT_LISTEN = ['favoriten', 'profil.aktiv'];
function bereinigen(z) {
  const eltern = (pfad) => { const t = pfad.split('.'); const letzter = t.pop(); return [t.reduce((o, k) => o[k], z), letzter]; };
  for (const pfad of OBJEKT_LISTEN) { const [o, k] = eltern(pfad); o[k] = o[k].filter(istObjekt).slice(0, 5000); }
  for (const pfad of TEXT_LISTEN) { const [o, k] = eltern(pfad); o[k] = [...new Set(o[k].filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 80))].slice(0, 500); }
  z.plan = z.plan.filter((p) => typeof p.id === 'string' && typeof p.rezept === 'string' && Number.isFinite(p.stueck) && p.stueck > 0);
  z.tagebuch = z.tagebuch.filter((t) => typeof t.rezept === 'string');
  z.wecker = z.wecker.filter((w) => typeof w.id === 'string' && ['laeuft', 'pause', 'klingelt'].includes(w.status)
    && Number.isFinite(w.dauer) && w.dauer > 0 && Number.isFinite(w.ende) && Number.isFinite(w.rest));
  z.planung.tage = z.planung.tage.filter((t) => Number.isInteger(t) && t >= 0 && t <= 6);
  if (!istObjekt(z.planung.termine)) z.planung.termine = {};
  z.eigene.rezepte = z.eigene.rezepte.filter((r) => typeof r.id === 'string' && r.id.startsWith('mein-')).slice(0, 300);
  z.eigene.zutaten = Object.fromEntries(Object.entries(z.eigene.zutaten).filter(([id, zt]) => id.startsWith('mein-') && istObjekt(zt)).slice(0, 300));
  z.v = STANDARD.v;
  return z;
}

let speicherGeht = true, speicherVoll = false;
// Kontingent erschöpft (Chromium, Safari: QuotaExceededError; Firefox: NS_ERROR_DOM_QUOTA_REACHED) – im Unterschied zu einem
// Browser, der gar nichts speichern lässt (gesperrte Website-Daten).
const istVoll = (e) => !!e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);
function laden() {
  try {
    const roh = localStorage.getItem(SCHLUESSEL);
    return bereinigen(mischen(STANDARD, roh ? JSON.parse(roh) : {}));
  } catch { speicherGeht = false; return kopie(STANDARD); }
}

let zustand = laden();
const hoerer = new Set();     // { pfad, fn }
let warten = null;

function schreiben() {
  warten = null;
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(zustand)); speicherGeht = true; speicherVoll = false; } catch (e) { speicherGeht = false; speicherVoll = istVoll(e); }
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
/**
 * Schreibt den Zustand sofort statt gleich. → false, wenn das Schreiben scheitert – dann steht die letzte Änderung nur im
 * Arbeitsspeicher und fehlt nach dem Neuladen. Wer etwas als „gespeichert“ melden will, fragt vorher hier.
 */
export function sofortSchreiben() { clearTimeout(warten); schreiben(); return speicherGeht; }
/** Satzteil, warum zuletzt nichts gespeichert wurde: „der Speicher dieses Browsers ist voll“ oder „dieser Browser lässt gerade nichts speichern“. */
export const speicherGrund = () => (speicherVoll ? 'der Speicher dieses Browsers ist voll' : 'dieser Browser lässt gerade nichts speichern');

/** Alles als Datei-Inhalt (Sicherung) bzw. aus einer Sicherung zurückholen. */
// Obergrenze einer Sicherung in Zeichen: Ohne Fotos bleibt sie weit unter 1 MB; jedes Foto eines eigenen Rezepts bringt rund 0,3 MB mit.
export const SICHERUNG_GRENZE = 48000000;
/** Sicherung als Text. Laufende Wecker gehören nicht hinein: Sie wären beim Einspielen längst abgelaufen. */
/** zusatz: weitere Angaben neben den Daten, etwa { fotos } – die Fotos eigener Rezepte liegen nicht im Zustand (siehe kern/eigene.js). */
export function exportieren(zusatz = {}) { return JSON.stringify({ app: 'kruemelwerk', exportiert: new Date().toISOString(), daten: { ...zustand, wecker: [] }, ...zusatz }, null, 1); }

/**
 * Spielt eine Sicherung ein. Wirft einen Fehler mit verständlichem Text (fehler.message), wenn die Datei nicht passt
 * oder nicht in den Speicher des Browsers passt – der bisherige Stand bleibt dann unverändert.
 */
export function importieren(text) {
  if (typeof text !== 'string' || text.length > SICHERUNG_GRENZE) throw new Error('Die Datei ist zu groß für eine Krümelwerk-Sicherung.');
  let o = null;
  try { o = JSON.parse(text); } catch { throw new Error('Die Datei lässt sich nicht lesen – sie ist beschädigt oder keine Krümelwerk-Sicherung.'); }
  if (!istObjekt(o) || o.app !== 'kruemelwerk' || !istObjekt(o.daten)) throw new Error('Das ist keine Krümelwerk-Sicherung.');
  if (['number', 'string'].includes(typeof o.daten.v) && Number(o.daten.v) > STANDARD.v) throw new Error('Diese Sicherung stammt aus einer neueren Version von Krümelwerk und lässt sich hier nicht einspielen.');
  const vorher = zustand;
  zustand = bereinigen(mischen(STANDARD, o.daten));
  // Erst wenn der neue Stand wirklich im Browser steht, gilt er – sonst käme nach dem Neuladen still der alte zurück.
  if (!sofortSchreiben()) {
    zustand = vorher;
    planen();                 // was vorher noch ausstand, wird wieder geschrieben
    throw new Error(speicherVoll ? 'Die Sicherung ist zu groß für den Speicher dieses Browsers.' : 'Dieser Browser lässt gerade nichts speichern – die Sicherung lässt sich hier nicht einspielen.');
  }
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
