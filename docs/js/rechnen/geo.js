// Rechnen rund um „Märkte in der Nähe“ – ohne DOM, läuft auch in Node (Tests).
// Entfernung und Richtung zwischen zwei Punkten, Projektion auf die selbst gezeichnete Umgebungskarte,
// Auswertung einfacher Öffnungszeiten aus OpenStreetMap (opening_hours), Zuordnung Markt → Kette
// sowie das Auslesen der Antworten von Overpass (Märkte) und Photon (Ortssuche).
import { KETTEN } from '../daten/preise.js';

export const ERDRADIUS = 6371008.8;   // mittlerer Erdradius in Metern
const RAD = Math.PI / 180;

/** Luftlinie zwischen zwei Punkten { lat, lon } in Metern (Haversine-Formel). */
export function entfernung(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * ERDRADIUS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Anfangs-Peilung von a nach b in Grad (0 = Norden, 90 = Osten), Bereich 0 bis unter 360. */
export function peilung(a, b) {
  const p1 = a.lat * RAD, p2 = b.lat * RAD, dl = (b.lon - a.lon) * RAD;
  const y = Math.sin(dl) * Math.cos(p2);
  const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
  const g = Math.atan2(y, x) / RAD;
  return (g + 360) % 360;
}

export const RICHTUNGEN = [
  { kurz: 'N', name: 'Norden', lage: 'nördlich' },
  { kurz: 'NO', name: 'Nordosten', lage: 'nordöstlich' },
  { kurz: 'O', name: 'Osten', lage: 'östlich' },
  { kurz: 'SO', name: 'Südosten', lage: 'südöstlich' },
  { kurz: 'S', name: 'Süden', lage: 'südlich' },
  { kurz: 'SW', name: 'Südwesten', lage: 'südwestlich' },
  { kurz: 'W', name: 'Westen', lage: 'westlich' },
  { kurz: 'NW', name: 'Nordwesten', lage: 'nordwestlich' },
];
/** Himmelsrichtung (acht Sektoren) zu einer Peilung in Grad. */
export const richtung = (grad) => RICHTUNGEN[Math.round((((grad % 360) + 360) % 360) / 45) % 8];

const komma = (n, stellen) => n.toFixed(stellen).replace('.', ',');
/** „80 m“, „650 m“, „1,2 km“, „12 km“ – Entfernungen unter 1 km auf 10 m gerundet. */
export function entfernungText(m) {
  if (m < 995) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return m < 9950 ? `${komma(m / 1000, 1)} km` : `${Math.round(m / 1000)} km`;
}
/** Grobe Gehzeit in Minuten: Luftlinie mal 1,3 (Umwege), 80 m je Minute. */
export const fussweg = (m) => Math.max(1, Math.round((m * 1.3) / 80));

/** Rundet eine Koordinate; 3 Nachkommastellen sind rund 100 m – genug für die Marktsuche. */
export const runden = (wert, stellen = 3) => Math.round(wert * 10 ** stellen) / 10 ** stellen;

/**
 * Projiziert einen Punkt auf die Kartenfläche: Mitte = Standort (0, 0), Norden oben,
 * `radius` Meter entsprechen `groesse` Zeichen-Einheiten. Punkte außerhalb landen am Rand (aussen: true).
 */
export function projizieren(mitte, punkt, radius, groesse = 100) {
  const dLon = ((((punkt.lon - mitte.lon) % 360) + 540) % 360) - 180;   // kürzester Weg, auch über die Datumsgrenze (179° → −179° sind 2°, nicht 358°)
  const ost = dLon * RAD * ERDRADIUS * Math.cos(mitte.lat * RAD);
  const nord = (punkt.lat - mitte.lat) * RAD * ERDRADIUS;
  let x = (ost / radius) * groesse, y = (-nord / radius) * groesse;
  const r = Math.hypot(x, y);
  const aussen = r > groesse;
  if (aussen) { x *= groesse / r; y *= groesse / r; }
  return { x, y, aussen };
}

/**
 * Schiebt Kartenpunkte auseinander, die sich überdecken würden (Mindestabstand `abstand`),
 * und hält sie innerhalb des Kreises `grenze`. Gibt neue Punkte zurück, die Eingabe bleibt unverändert.
 */
export function entzerren(punkte, abstand, { grenze = Infinity, runden: durchlaeufe = 40 } = {}) {
  const p = punkte.map((q) => ({ ...q }));
  for (let lauf = 0; lauf < durchlaeufe; lauf++) {
    let bewegt = false;
    for (let i = 0; i < p.length; i++) {
      for (let j = i + 1; j < p.length; j++) {
        let dx = p[j].x - p[i].x, dy = p[j].y - p[i].y;
        let d = Math.hypot(dx, dy);
        if (d >= abstand - 1e-9) continue;
        if (d < 1e-6) { const w = (i * 2.399963 + j) % (2 * Math.PI); dx = Math.cos(w); dy = Math.sin(w); d = 1; }   // genau übereinander: in eine feste Richtung lösen
        const schub = (abstand - Math.hypot(p[j].x - p[i].x, p[j].y - p[i].y)) / 2;
        const ux = dx / d, uy = dy / d;
        p[i].x -= ux * schub; p[i].y -= uy * schub;
        p[j].x += ux * schub; p[j].y += uy * schub;
        bewegt = true;
      }
    }
    for (const q of p) { const r = Math.hypot(q.x, q.y); if (r > grenze) { q.x *= grenze / r; q.y *= grenze / r; } }
    if (!bewegt) break;
  }
  return p;
}

/** Entfernungsringe für die Karte: drei bis fünf runde Werte bis zum Radius. */
export function ringe(radius) {
  const schritte = [100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000]
    .filter((s) => Number.isInteger(radius / s) && radius / s >= 3 && radius / s <= 5)
    .sort((a, b) => Math.abs(radius / a - 4) - Math.abs(radius / b - 4));
  const schritt = schritte[0] || radius / 4;
  const aus = [];
  for (let m = schritt; m < radius - 1e-6; m += schritt) aus.push(m);
  aus.push(radius);
  return aus;
}

// ───────── Öffnungszeiten (opening_hours) ─────────
// Verstanden werden die häufigen Muster: Wochentage und -bereiche, mehrere Zeitspannen, „off“/„closed“, „24/7“,
// Feiertage („PH“) und einzelne Daten („Dec 24 07:00-14:00“). Alles andere gilt als unsicher – dann zeigt die
// App die Angabe im Original.

const TAGE = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const TAGE_DE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const TAGE_KURZ_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONATE_DE = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
const TAG_RE = '(?:Mo|Tu|We|Th|Fr|Sa|Su)';
const ZEIT_RE = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/;

/** Ostersonntag (gregorianisch, Gaußsche Osterformel in der Fassung von Meeus). */
export function ostersonntag(jahr) {
  const a = jahr % 19, b = Math.floor(jahr / 100), c = jahr % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(jahr, monat - 1, tag);
}
const schluessel = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Bundesweite gesetzliche Feiertage eines Jahres als Menge von „MM-TT“ (regionale fehlen bewusst). */
export function feiertage(jahr) {
  const o = ostersonntag(jahr);
  const plus = (n) => new Date(jahr, o.getMonth(), o.getDate() + n);
  return new Set(['01-01', '05-01', '10-03', '12-25', '12-26', ...[-2, 1, 39, 50].map((n) => schluessel(plus(n)))]);
}
export const istFeiertag = (datum) => feiertage(datum.getFullYear()).has(schluessel(datum));

function spannen(text) {
  const aus = [];
  for (const teil of text.split(',')) {
    const m = ZEIT_RE.exec(teil.trim());
    if (!m) return null;
    const von = Number(m[1]) * 60 + Number(m[2]);
    let bis = Number(m[3]) * 60 + Number(m[4]);
    if (Number(m[2]) > 59 || Number(m[4]) > 59 || von > 24 * 60 || bis > 48 * 60) return null;
    if (bis <= von) bis += 24 * 60;          // über Mitternacht
    aus.push([von, bis]);
  }
  return aus;
}

function tageLesen(text) {
  const tage = new Set();
  let feiertag = false;
  for (const teil of text.split(',')) {
    const t = teil.trim();
    if (t === 'PH') { feiertag = true; continue; }
    const m = new RegExp(`^(${TAG_RE})(?:\\s*-\\s*(${TAG_RE}))?$`).exec(t);
    if (!m) return null;
    const a = TAGE.indexOf(m[1]), b = m[2] ? TAGE.indexOf(m[2]) : a;
    for (let i = a; ; i = (i + 1) % 7) { tage.add(i); if (i === b) break; }
  }
  return { tage, feiertag };
}

function datenLesen(text) {
  // „Dec 24“, „Dec 24,31“, „Dec 24-26“
  const m = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+([\d,\s-]+)$/.exec(text.trim());
  if (!m) return null;
  const monat = MONATE.indexOf(m[1]) + 1;
  const aus = [];
  for (const teil of m[2].split(',')) {
    const t = /^\s*(\d{1,2})(?:\s*-\s*(\d{1,2}))?\s*$/.exec(teil);
    if (!t) return null;
    const a = Number(t[1]), b = t[2] ? Number(t[2]) : a;
    if (a < 1 || b > 31 || b < a) return null;
    for (let d = a; d <= b; d++) aus.push(`${String(monat).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }
  return aus;
}

/**
 * Zerlegt eine opening_hours-Angabe. Rückgabe: { woche: [7 × Spannen | null], feiertag: Spannen | null, daten: { 'MM-TT': Spannen }, rund: bool }
 * Spannen = [[vonMinute, bisMinute], …] ab Mitternacht des Tages (bis > 1440 = über Mitternacht).
 * null, wenn die Angabe Teile enthält, die hier nicht sicher verstanden werden.
 */
export function oeffnungLesen(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  const t = text.trim().replace(/\s+/g, ' ');
  if (/^24\/7$/.test(t)) return { woche: Array.from({ length: 7 }, () => [[0, 1440]]), feiertag: [[0, 1440]], daten: {}, rund: true };
  if (/["|+]|\|\||\bweek\b|\bsunrise\b|\bsunset\b|\bSH\b|\bopen\b|\bunknown\b|\[/i.test(t)) return null;
  const plan = { woche: Array(7).fill(null), feiertag: null, daten: {}, rund: false };
  // Regeln mit „;“ überschreiben frühere für dieselben Tage; „,“ nach einer Zeitangabe hängt eine Zusatzregel an.
  for (const regelText of t.split(';')) {
    // Ohne Rückwärtsblick im Ausdruck (den kennen ältere iPhones nicht): erst die Trennstellen markieren, dann teilen.
    const teile = regelText.trim().replace(/(\d|off|closed)\s*,\s*(?=(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b)/g, '$1\u0000').split('\u0000');
    if (!regelText.trim()) continue;
    teile.forEach((regel, nr) => {
      if (plan === null) return;
      const m = new RegExp(`^((?:(?:${TAG_RE}(?:\\s*-\\s*${TAG_RE})?|PH)\\s*,?\\s*)+)?\\s*(.*)$`).exec(regel.trim());
      let wahl = null, daten = null, rest = m[2].trim();
      if (m[1]) wahl = tageLesen(m[1].trim().replace(/,$/, ''));
      else {
        const d = /^((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+[\d,\s-]+?)\s+(\d{1,2}:\d{2}.*|off|closed)$/.exec(rest);
        if (d) { daten = datenLesen(d[1]); rest = d[2].trim(); if (!daten) { plan.ungueltig = true; return; } }
      }
      if (m[1] && !wahl) { plan.ungueltig = true; return; }
      let zeiten;
      if (/^(off|closed)$/.test(rest)) zeiten = [];
      else { zeiten = spannen(rest); if (!zeiten || !zeiten.length) { plan.ungueltig = true; return; } }
      const zusatz = nr > 0;
      const setzen = (alt) => (zusatz && alt ? [...alt, ...zeiten] : [...zeiten]);
      if (daten) { for (const k of daten) plan.daten[k] = setzen(plan.daten[k]); return; }
      if (!wahl) { for (let i = 0; i < 7; i++) plan.woche[i] = setzen(plan.woche[i]); return; }
      for (const i of wahl.tage) plan.woche[i] = setzen(plan.woche[i]);
      if (wahl.feiertag) plan.feiertag = setzen(plan.feiertag);
    });
  }
  if (plan.ungueltig) return null;
  if (plan.woche.every((w) => w === null)) {
    if (plan.feiertag === null && !Object.keys(plan.daten).length) return null;
  }
  plan.woche = plan.woche.map((w) => w || []);
  return plan;
}

/** „7 Uhr“, „21:30 Uhr“ */
export function uhrText(datum) {
  const h = datum.getHours(), m = datum.getMinutes();
  return m ? `${h}:${String(m).padStart(2, '0')} Uhr` : `${h} Uhr`;
}
function tagText(ziel, jetzt) {
  const a = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
  const b = new Date(ziel.getFullYear(), ziel.getMonth(), ziel.getDate());
  const tage = Math.round((b - a) / 86400000);
  if (tage === 0) return 'heute';
  if (tage === 1) return 'morgen';
  return `am ${TAGE_DE[(ziel.getDay() + 6) % 7]}`;
}

/** Spannen eines Kalendertags (Datum um Mitternacht) nach dem Plan. */
function spannenAm(plan, tag) {
  const k = schluessel(tag);
  if (plan.daten[k]) return { zeiten: plan.daten[k], feiertag: false };
  if (istFeiertag(tag)) return { zeiten: plan.feiertag || [], feiertag: true, geschaetzt: plan.feiertag === null };
  return { zeiten: plan.woche[(tag.getDay() + 6) % 7], feiertag: false };
}

/**
 * Ist der Markt jetzt geöffnet? Rückgabe:
 *   { sicher: true, offen, rund?, bis?: Date, ab?: Date, bald?: bool, text, feiertag?: bool }   oder   { sicher: false, original }
 * text z. B. „geöffnet bis 21 Uhr“, „geschlossen · öffnet morgen um 7 Uhr“.
 */
export function oeffnungStatus(text, jetzt = new Date()) {
  const plan = oeffnungLesen(text);
  if (!plan) return { sicher: false, original: text || '' };
  if (plan.rund) return { sicher: true, offen: true, rund: true, text: 'rund um die Uhr geöffnet' };
  // Zeitspannen von gestern bis in acht Tagen als absolute Zeitpunkte, zusammengefasst
  const liste = [];
  let feiertagGeschaetzt = false;
  for (let d = -1; d <= 8; d++) {
    const tag = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate() + d);
    const s = spannenAm(plan, tag);
    if (d === 0 && s.geschaetzt) feiertagGeschaetzt = true;
    for (const [von, bis] of s.zeiten) {
      liste.push([new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 0, von), new Date(tag.getFullYear(), tag.getMonth(), tag.getDate(), 0, bis)]);
    }
  }
  liste.sort((a, b) => a[0] - b[0]);
  const zus = [];
  for (const s of liste) {
    const letzte = zus[zus.length - 1];
    if (letzte && s[0] <= letzte[1]) { if (s[1] > letzte[1]) letzte[1] = s[1]; } else zus.push([...s]);
  }
  const jetztS = zus.find(([a, b]) => a <= jetzt && jetzt < b);
  const extra = feiertagGeschaetzt ? { feiertag: true } : {};
  if (jetztS) {
    const bis = jetztS[1];
    if (bis - jetzt > 6 * 86400000) return { sicher: true, offen: true, rund: true, text: 'rund um die Uhr geöffnet', ...extra };
    const tag = tagText(bis, jetzt);
    const bald = bis - jetzt <= 60 * 60000;
    return { sicher: true, offen: true, bis, bald, text: `geöffnet bis ${tag === 'heute' ? '' : tag + ' '}${uhrText(bis)}`, ...extra };
  }
  const naechste = zus.find(([a]) => a > jetzt);
  if (!naechste) return { sicher: false, original: text };
  const ab = naechste[0];
  return { sicher: true, offen: false, ab, text: `geschlossen · öffnet ${tagText(ab, jetzt)} um ${uhrText(ab)}`, ...extra };
}

/** Öffnungszeiten lesbar auf Deutsch, eine Regel je Zeile: „Mo–Sa 07:00–21:00“. */
export function oeffnungDeutsch(text) {
  if (!text) return [];
  return String(text).split(';').map((r) => r.trim()).filter(Boolean).map((r) => r
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, (x) => TAGE_KURZ_DE[TAGE.indexOf(x)])
    .replace(/\bPH\b/g, 'Feiertag')
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g, (x, mo, d) => `${d}. ${MONATE_DE[MONATE.indexOf(mo)]}`)
    .replace(/\b(off|closed)\b/g, 'geschlossen')
    .replace(/(\d)\s*-\s*(\d)/g, '$1–$2')
    .replace(/([A-Za-zäöü.])-([A-Za-zäöü])/g, '$1–$2'));
}

// ───────── Märkte ─────────

const glatt = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const KETTEN_MUSTER = [
  ['netto', /\bnetto\b/], ['penny', /\bpenny\b/], ['aldi', /\baldi\b/], ['lidl', /\blidl\b/], ['norma', /\bnorma\b/],
  ['kaufland', /\bkaufland\b/], ['rewe', /\brewe\b/],
  ['edeka', /\bedeka\b|\be center\b|\be aktiv\b|\bmarktkauf\b/],   // E-Center, E aktiv markt und Marktkauf gehören zu Edeka
];
/** Ordnet einen Markt (OSM-Tags) einer Kette aus KETTEN zu – über brand, dann name, dann operator. Unbekannt: null. */
export function ketteZuordnen(tags = {}, ketten = KETTEN) {
  for (const feld of ['brand', 'name', 'operator']) {
    const t = glatt(tags[feld]);
    if (!t) continue;
    for (const [id, muster] of KETTEN_MUSTER) if (ketten[id] && muster.test(t)) return id;
  }
  return null;
}

/** Anschrift aus den addr:*-Tags, sonst null. */
export function anschrift(tags = {}) {
  const strasse = [tags['addr:street'] || tags['addr:place'], tags['addr:housenumber']].filter(Boolean).join(' ');
  const ort = [tags['addr:postcode'], tags['addr:city'] || tags['addr:suburb']].filter(Boolean).join(' ');
  const s = [strasse, ort].filter(Boolean).join(', ');
  return s || null;
}

const ROLLSTUHL = { yes: 'ja', designated: 'ja', limited: 'teilweise', no: 'nein' };

/**
 * Overpass-Abfrage: Supermärkte im Umkreis (Meter) um einen Punkt; Koordinaten auf etwa 100 m gerundet.
 * Die Grenze ist bewusst hoch: Overpass liefert nach Kennung sortiert, nicht nach Entfernung – wäre sie knapp, fehlten
 * in dichten Städten gerade die nächsten Märkte.
 */
export function overpassAbfrage(ort, radius, grenze = 600) {
  return `[out:json][timeout:10];nwr["shop"="supermarket"](around:${Math.round(radius)},${runden(ort.lat)},${runden(ort.lon)});out tags center ${grenze};`;
}

// Fremde Antworten sind nicht vertrauenswürdig: nur Text annehmen, Länge begrenzen, Koordinaten prüfen.
const kurz = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');
const istBreite = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 90;
const istLaenge = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 180;
const OSM_TYPEN = ['node', 'way', 'relation'];

/**
 * Hat Overpass die Abfrage abgebrochen? Bei Zeitüberschreitung oder Speichermangel antwortet der Dienst trotzdem mit
 * HTTP 200 – mit leerer oder unvollständiger Liste und einem Vermerk („remark: runtime error …“). Ohne diese Prüfung
 * stünde da „Kein Supermarkt im Umkreis“. Auch eine Antwort ohne Liste gilt als Fehler.
 */
export function overpassFehler(antwort) {
  if (!antwort || typeof antwort !== 'object' || !Array.isArray(antwort.elements)) return true;
  return typeof antwort.remark === 'string' && /runtime error|timed out|out of memory|rate_limited/i.test(antwort.remark);
}

/**
 * Macht aus einer Overpass-Antwort eine Marktliste, nach Entfernung sortiert:
 * [{ id, osm: { typ, id }, name, kette, art, lat, lon, adresse, entfernung, peilung, richtung, oeffnung, rollstuhl, bio }]
 * Doppelt erfasste Märkte (Punkt und Gebäude) werden zusammengefasst. Kaputte Einträge fallen weg.
 */
export function maerkteAusOverpass(antwort, ort, { ketten = KETTEN, hoechstens = 40 } = {}) {
  const roh = (antwort && Array.isArray(antwort.elements) ? antwort.elements : []).map((e) => {
    if (!e || typeof e !== 'object') return null;
    const lat = e.lat ?? (e.center && e.center.lat), lon = e.lon ?? (e.center && e.center.lon);
    if (!istBreite(lat) || !istLaenge(lon)) return null;
    const osmId = typeof e.id === 'number' || typeof e.id === 'string' ? String(e.id) : '';
    if (!/^\d{1,20}$/.test(osmId)) return null;
    const typ = OSM_TYPEN.includes(e.type) ? e.type : 'node';
    const quelle = e.tags && typeof e.tags === 'object' ? e.tags : {};
    const tags = {};
    for (const k of ['name', 'brand', 'operator', 'addr:street', 'addr:place', 'addr:housenumber', 'addr:postcode', 'addr:city', 'addr:suburb', 'opening_hours', 'wheelchair', 'organic']) {
      const t = kurz(quelle[k], k === 'opening_hours' ? 255 : 80);
      if (t) tags[k] = t;
    }
    const kette = ketteZuordnen(tags, ketten);
    const name = tags.name || tags.brand || (kette ? ketten[kette].name : 'Supermarkt');
    const p = { lat, lon };
    const grad = peilung(ort, p);
    return {
      id: `${typ}-${osmId}`,
      osm: { typ, id: osmId },
      name, kette, art: kette ? ketten[kette].art : 'anderer Markt',
      lat, lon,
      adresse: anschrift(tags),
      entfernung: entfernung(ort, p),
      peilung: grad,
      richtung: richtung(grad),
      oeffnung: tags.opening_hours || null,
      rollstuhl: ROLLSTUHL[tags.wheelchair] || null,
      bio: tags.organic === 'only',
      ohneZeiten: e.ohneZeiten === true,       // Ersatzweg: Öffnungszeiten ließen sich nicht abfragen (nicht: „nicht eingetragen“)
      gewicht: Object.keys(quelle).length,
    };
  }).filter(Boolean);
  roh.sort((a, b) => a.entfernung - b.entfernung);
  const aus = [];
  for (const m of roh) {
    const doppelt = aus.find((x) => glatt(x.name) === glatt(m.name) && entfernung(x, m) < 80);
    if (doppelt) {
      if (m.gewicht > doppelt.gewicht) Object.assign(doppelt, { ...m, entfernung: doppelt.entfernung, lat: doppelt.lat, lon: doppelt.lon, peilung: doppelt.peilung, richtung: doppelt.richtung });
      continue;
    }
    aus.push(m);
    if (aus.length >= hoechstens) break;
  }
  return aus.map(({ gewicht, ...m }) => m);
}

// ───────── Ersatzweg, wenn Overpass ausfällt: Photon liefert die Märkte, Nominatim die Öffnungszeiten ─────────

/** Höchstzahl, die Photon je Anfrage hergibt – und zugleich, was Nominatim in einer Anfrage nachschlägt. */
export const ERSATZ_GRENZE = 50;

/** Adresse der Ersatzsuche: die nächsten Supermärkte um einen Punkt (Photon, nach Entfernung sortiert, höchstens 50). */
export function photonMaerkteUrl(ort, radius) {
  const km = Math.max(0.1, Math.round(radius / 100) / 10);
  return `https://photon.komoot.io/reverse?lat=${runden(ort.lat)}&lon=${runden(ort.lon)}&radius=${km}&limit=${ERSATZ_GRENZE}&osm_tag=shop:supermarket&lang=de`;
}

const PHOTON_TYP = { N: 'node', W: 'way', R: 'relation' };
const PHOTON_FELD = { name: 'name', street: 'addr:street', housenumber: 'addr:housenumber', postcode: 'addr:postcode', city: 'addr:city' };

/**
 * Macht aus einer Photon-Antwort Elemente in der Form von Overpass ({ type, id, lat, lon, tags }), damit
 * maerkteAusOverpass() beide Quellen gleich behandelt. Photon kennt keine Öffnungszeiten: Jedes Element trägt deshalb
 * ohneZeiten, bis mitNominatim() sie nachträgt. Fremde Einträge (anderer Schlüssel, kaputte Lage) fallen weg.
 */
export function elementeAusPhoton(antwort) {
  const aus = [];
  for (const f of antwort && Array.isArray(antwort.features) ? antwort.features : []) {
    if (!f || typeof f !== 'object') continue;
    const c = f.geometry && f.geometry.coordinates;
    const p = f.properties && typeof f.properties === 'object' ? f.properties : {};
    const type = PHOTON_TYP[p.osm_type];
    const id = typeof p.osm_id === 'number' || typeof p.osm_id === 'string' ? String(p.osm_id) : '';
    if (!type || !/^\d{1,20}$/.test(id) || !Array.isArray(c) || !istLaenge(c[0]) || !istBreite(c[1])) continue;   // GeoJSON: [Länge, Breite]
    if (p.osm_key !== 'shop' || p.osm_value !== 'supermarket') continue;
    const tags = { shop: 'supermarket' };
    for (const [von, nach] of Object.entries(PHOTON_FELD)) { const t = kurz(p[von], 80); if (t) tags[nach] = t; }
    aus.push({ type, id, lat: c[1], lon: c[0], tags, ohneZeiten: true });
  }
  return aus;
}

/** Adresse zum Nachschlagen der Zusatzangaben (Öffnungszeiten, Rollstuhl, Bio) bei Nominatim – oder null ohne Elemente. */
export function nominatimUrl(elemente) {
  const ids = (Array.isArray(elemente) ? elemente : []).slice(0, ERSATZ_GRENZE)
    .map((e) => (e && OSM_TYPEN.includes(e.type) && /^\d{1,20}$/.test(String(e.id)) ? `${e.type[0].toUpperCase()}${e.id}` : ''))
    .filter(Boolean);
  return ids.length ? `https://nominatim.openstreetmap.org/lookup?format=json&extratags=1&addressdetails=0&osm_ids=${ids.join(',')}` : null;
}

/**
 * Trägt die Zusatzangaben aus einer Nominatim-Antwort in die Elemente ein (neue Liste, die alte bleibt unverändert).
 * Wen Nominatim kennt, der verliert ohneZeiten – auch wenn dort keine Öffnungszeiten eingetragen sind: Dann fehlen sie
 * wirklich. Wen Nominatim nicht kennt, der behält den Vermerk.
 */
export function mitNominatim(elemente, antwort) {
  const nach = new Map();
  for (const x of Array.isArray(antwort) ? antwort : []) {
    if (!x || typeof x !== 'object' || !OSM_TYPEN.includes(x.osm_type)) continue;
    const id = typeof x.osm_id === 'number' || typeof x.osm_id === 'string' ? String(x.osm_id) : '';
    if (!/^\d{1,20}$/.test(id)) continue;
    nach.set(`${x.osm_type}-${id}`, x.extratags && typeof x.extratags === 'object' ? x.extratags : {});
  }
  return elemente.map((e) => {
    const extra = nach.get(`${e.type}-${e.id}`);
    if (!extra) return e;
    const tags = { ...e.tags };
    for (const k of ['opening_hours', 'wheelchair', 'organic', 'brand', 'operator']) {
      const t = kurz(extra[k], k === 'opening_hours' ? 255 : 80);
      if (t && !tags[k]) tags[k] = t;
    }
    return { ...e, tags, ohneZeiten: false };
  });
}

/** Treffer der Photon-Ortssuche: [{ lat, lon, text, zusatz }] ohne Doppelungen. */
export function photonAuswerten(antwort) {
  const aus = [];
  for (const f of antwort && Array.isArray(antwort.features) ? antwort.features : []) {
    if (!f || typeof f !== 'object') continue;
    const c = f.geometry && f.geometry.coordinates;
    if (!Array.isArray(c) || !istLaenge(c[0]) || !istBreite(c[1])) continue;   // GeoJSON: [Länge, Breite]
    const q = f.properties && typeof f.properties === 'object' ? f.properties : {};
    const p = {};
    for (const k of ['name', 'street', 'housenumber', 'postcode', 'city', 'district', 'state', 'country']) p[k] = kurz(q[k], 60);
    const strasse = [p.street, p.housenumber].filter(Boolean).join(' ');
    const ort = [p.postcode, p.city || (p.name !== p.district ? p.district : '') || ''].filter(Boolean).join(' ');
    const land = p.country && !/^(deutschland|germany)$/i.test(p.country) ? p.country : '';
    const text = p.name || strasse || ort || p.state || 'Ort';
    const zusatz = [p.name ? strasse : '', ort !== text ? ort : '', !ort && p.state !== text ? p.state : '', land].filter(Boolean).join(', ');
    const eintrag = { lat: c[1], lon: c[0], text, zusatz };
    if (!aus.some((x) => x.text === eintrag.text && x.zusatz === eintrag.zusatz)) aus.push(eintrag);
  }
  return aus;
}

/** Link auf den Markt bei OpenStreetMap. */
export const osmLink = (markt) => `https://www.openstreetmap.org/${markt.osm.typ}/${markt.osm.id}`;
/** Route zum Markt bei Google Maps (amtliche „Maps URLs“, ohne Schlüssel). Der Start fehlt absichtlich: Den kennt Google Maps selbst. */
export const googleRouteLink = (markt) => `https://www.google.com/maps/dir/?api=1&destination=${markt.lat}%2C${markt.lon}`;
/** Supermarkt-Suche rund um einen Punkt bei Google Maps bzw. OpenStreetMap – der Notausgang, wenn kein Kartendienst antwortet. */
export const googleSuchLink = (ort) => `https://www.google.com/maps/search/Supermarkt/@${runden(ort.lat)},${runden(ort.lon)},14z`;
export const osmSuchLink = (ort) => `https://www.openstreetmap.org/search?query=Supermarkt#map=15/${runden(ort.lat)}/${runden(ort.lon)}`;
/** Fußweg-Route bei OpenStreetMap; der Start wird auf etwa 100 m gerundet. */
export const routeLink = (ort, markt) => `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${runden(ort.lat)}%2C${runden(ort.lon)}%3B${markt.lat}%2C${markt.lon}`;
