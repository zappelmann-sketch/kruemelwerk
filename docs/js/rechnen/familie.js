// Familien-Bestellservice ohne Server: Theke, Bestellung und Antwort reisen vollständig im Link.
// Format: Kennbuchstabe + Version (t1. b1. a1.), dann ein kompaktes Array ohne Feldnamen als JSON → UTF-8 → base64url
// (ohne „=“), hinten eine kurze Prüfsumme, an der abgeschnittene oder vertippte Links auffallen.
// Alles, was gelesen wird, kommt von außen und wird streng geprüft. Kein DOM, läuft auch in Node; keine Funktion wirft.
import { REZEPT } from '../daten/rezepte/index.js';

export const VERSION = 1;
export const GRENZEN = { name: 40, gruss: 200, hinweis: 200, dank: 200, text: 200, adresse: 60, stueck: 2000, posten: 20, sorten: 60, code: 6000 };

/** Übergabe-Arten mit ihrem Kürzel im Link. */
export const UEBERGABE = {
  abholen: { kurz: 'a', name: 'Abholen' },
  bringen: { kurz: 'b', name: 'Vorbeibringen' },
  versand: { kurz: 'v', name: 'Versand' },
};
/** Status einer Bestellung mit Kürzel im Link. „neu“ zählt die Navigation. */
export const STATUS = {
  neu: { kurz: 'n', name: 'Neu' },
  angenommen: { kurz: 'a', name: 'Angenommen' },
  inarbeit: { kurz: 'i', name: 'In Arbeit' },
  fertig: { kurz: 'f', name: 'Fertig' },
  uebergeben: { kurz: 'u', name: 'Übergeben' },
  abgelehnt: { kurz: 'x', name: 'Abgelehnt' },
};
/** Der übliche Weg einer Bestellung; „abgelehnt“ steht außerhalb. */
export const STATUS_FOLGE = ['neu', 'angenommen', 'inarbeit', 'fertig', 'uebergeben'];
/** Wohin ein Link in der App führt (hinter dem #/). */
export const LINK_PFAD = { theke: 'familie/bestellen?t=', bestellung: 'familie/eingang?b=', antwort: 'familie/antwort?a=' };

const KENN = { theke: 't', bestellung: 'b', antwort: 'a' };
const ART = { t: 'theke', b: 'bestellung', a: 'antwort' };
const EIN = { t: 'eine Einladung zu einer Theke', b: 'eine Bestellung', a: 'eine Antwort auf eine Bestellung' };
const KEIN = { t: 'keine Einladung', b: 'keine Bestellung', a: 'keine Antwort' };
const KAPUTT = 'Der Link ist unvollständig oder verändert – vermutlich wurde er beim Kopieren abgeschnitten. Bitte lass ihn dir noch einmal schicken oder kopiere ihn vollständig.';

const hat = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const VON_KURZ = (tabelle) => Object.fromEntries(Object.entries(tabelle).map(([id, x]) => [x.kurz, id]));
const UEBERGABE_KURZ = VON_KURZ(UEBERGABE);
const STATUS_KURZ = VON_KURZ(STATUS);

// ───────── Texte säubern und messen ─────────

// Steuerzeichen, Richtungs-Overrides und unsichtbare Füllzeichen (ZWJ/ZWNJ bleiben – sie gehören zu Emojis und Schriften).
const zeichen = (liste) => liste.map(([a, b]) => (b ? String.fromCodePoint(a) + '-' + String.fromCodePoint(b) : String.fromCodePoint(a))).join('');
const STEUER = new RegExp('[' + zeichen([[0x00, 0x1f], [0x7f, 0x9f], [0xad], [0x200b], [0x200e, 0x200f], [0x2028, 0x202e], [0x2060, 0x2064], [0x2066, 0x2069], [0xfeff]]) + ']', 'g');
// Halbe Zeichenpaare (einzelne Surrogate): Ganze Paare bleiben stehen, alles Einzelne fliegt raus. Ohne Rückwärtsblick, den ältere iPhones nicht kennen.
const EINSAM = /([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g;

/** Text ohne Steuerzeichen und ohne überzählige Leerzeichen; kein Text → ''. */
export function saeubern(s) {
  if (typeof s !== 'string') return '';
  return s.replace(EINSAM, (treffer, paar) => paar || '').replace(STEUER, ' ').replace(/\s+/g, ' ').trim();
}
/** Länge in Zeichen, wie Menschen sie zählen (ein Emoji ist eins, nicht zwei). */
export const laenge = (s) => [...String(s)].length;

// ───────── Datum ─────────

const zwei = (n) => String(n).padStart(2, '0');
/** Heutiges Datum als JJJJ-MM-TT in Ortszeit. */
export const heuteText = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
/** JJJJ-MM-TT, das es im Kalender gibt, zwischen 2020 und 2100. */
export function datumGueltig(s) {
  if (typeof s !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const [j, mo, t] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (j < 2020 || j > 2100 || mo < 1 || mo > 12 || t < 1) return false;
  const d = new Date(Date.UTC(j, mo - 1, t));
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === t;
}
/** Datum plus n Tage (JJJJ-MM-TT). */
export function tagePlus(s, n) {
  if (!datumGueltig(s)) return '';
  const [j, m, t] = s.split('-').map(Number);
  const d = new Date(Date.UTC(j, m - 1, t + n));
  return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`;
}
const WOCHENTAG = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const MONAT = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** „Sa., 19. Dezember“ – mit Jahr nur, wenn es nicht das laufende ist. */
export function datumText(s, heute = heuteText()) {
  if (!datumGueltig(s)) return '';
  const [j, m, t] = s.split('-').map(Number);
  const wt = new Date(Date.UTC(j, m - 1, t)).getUTCDay();
  return `${WOCHENTAG[wt]}, ${t}. ${MONAT[m - 1]}${String(j) !== String(heute).slice(0, 4) ? ` ${j}` : ''}`;
}

// ───────── Verpacken: JSON → UTF-8 → base64url, mit Prüfsumme ─────────

const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const WERT = new Map([...ABC].map((c, i) => [c, i]));

function zuB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    const n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    s += ABC[(n >> 18) & 63] + ABC[(n >> 12) & 63];
    if (b !== undefined) s += ABC[(n >> 6) & 63];
    if (c !== undefined) s += ABC[n & 63];
  }
  return s;
}
function vonB64(s) {
  if (s.length % 4 === 1) return null;
  const aus = [];
  let puffer = 0, bits = 0;
  for (const ch of s) {
    const v = WERT.get(ch);
    if (v === undefined) return null;
    puffer = (puffer << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; aus.push((puffer >> bits) & 255); puffer &= (1 << bits) - 1; }
  }
  return Uint8Array.from(aus);
}

/** FNV-1a über den Code-Kopf, als fünf Zeichen Base36 (gut 60 Millionen Möglichkeiten). */
function pruefsumme(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 60466176).toString(36).padStart(5, '0');
}

const leer = (v) => v === undefined || v === null || v === '' || v === 0;
/** Leere Felder am Ende weglassen, leere in der Mitte als 0 schreiben – das spart Zeichen im Link. */
function stutzen(liste) {
  const x = liste.map((v) => (leer(v) ? 0 : v));
  while (x.length && x[x.length - 1] === 0) x.pop();
  return x;
}
function packen(k, daten) {
  const json = JSON.stringify(stutzen(daten));
  const kopf = `${k}${VERSION}.${zuB64(new TextEncoder().encode(json))}`;
  return `${kopf}.${pruefsumme(kopf)}`;
}

const fehler = (text) => ({ ok: false, fehler: text });
/** Nur Codes herausgeben, die sich auch wieder lesen lassen – sonst ''. */
const lesbar = (code, lesen) => (lesen(code).ok ? code : '');
const UNSICHTBAR = new RegExp('[\\s' + zeichen([[0xad], [0x200b, 0x200d], [0x2060], [0xfeff]]) + ']+', 'g');

function auspacken(code, k) {
  if (typeof code !== 'string') return fehler('Im Link steckt kein Code.');
  const c = code.replace(UNSICHTBAR, '');
  if (!c) return fehler('Im Link steckt kein Code.');
  if (c.length > GRENZEN.code) return fehler('Dieser Code ist viel zu lang für eine Krümelwerk-Nachricht.');
  const m = /^([a-z])(\d{1,2})\.([A-Za-z0-9_-]*)(?:\.([0-9a-z]*))?$/.exec(c);
  if (!m || !ART[m[1]]) return fehler('Das ist kein Krümelwerk-Code. Kopiere am besten den ganzen Link aus der Nachricht.');
  const [, kenn, version, nutz, pruef] = m;
  if (kenn !== k) return fehler(`Das ist ${EIN[kenn]} und ${KEIN[k]}. Füge den Link unter „Link oder Code einfügen“ ein – Krümelwerk bringt ihn an die richtige Stelle.`);
  if (Number(version) > VERSION) return fehler('Dieser Link stammt aus einer neueren Version von Krümelwerk. Lade die Seite neu und öffne ihn dann noch einmal.');
  if (Number(version) !== VERSION) return fehler('Dieses Link-Format kennt Krümelwerk nicht.');
  if (!pruef || pruef.length !== 5 || pruefsumme(`${kenn}${version}.${nutz}`) !== pruef) return fehler(KAPUTT);
  const bytes = vonB64(nutz);
  if (!bytes || !bytes.length) return fehler(KAPUTT);
  let daten;
  try { daten = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); } catch { return fehler(KAPUTT); }
  if (!Array.isArray(daten)) return fehler(KAPUTT);
  return { ok: true, daten };
}

// ───────── Strenge Prüfung beim Lesen ─────────

class Ungueltig extends Error {}
const nein = (text) => { throw new Ungueltig(text); };

function text(wert, max, was, pflicht = false) {
  if (leer(wert)) { if (pflicht) nein(`${was} fehlt`); return undefined; }
  if (typeof wert !== 'string') nein(`${was} hat ein falsches Format`);
  const s = saeubern(wert);
  if (!s) { if (pflicht) nein(`${was} fehlt`); return undefined; }
  if (laenge(s) > max) nein(`${was} ist zu lang`);
  return s;
}
function kennung(wert, was) {
  if (typeof wert !== 'string' || !/^[A-Za-z0-9_-]{1,32}$/.test(wert)) nein(`${was} ist ungültig`);
  return wert;
}
function ganz(wert, min, max, was) {
  if (!Number.isInteger(wert) || wert < min || wert > max) nein(`${was} muss eine ganze Zahl von ${min} bis ${max} sein`);
  return wert;
}
function datum(wert, was) {
  if (leer(wert)) return undefined;
  if (!datumGueltig(wert)) nein(`${was} ist kein gültiges Datum`);
  return wert;
}
function zeitpunkt(wert, was) {
  // Sekunden seit 1970, zwischen 2020 und 2100
  if (!Number.isInteger(wert) || wert < 1577836800 || wert > 4102444800) nein(`${was} ist ungültig`);
  return new Date(wert * 1000).toISOString();
}
const sekunden = (iso) => Math.floor((Date.parse(iso) || Date.now()) / 1000);

function lesenMit(code, k, bauen) {
  try {
    const p = auspacken(code, k);
    if (!p.ok) return p;
    return bauen(p.daten);
  } catch (e) {
    if (e instanceof Ungueltig) return fehler(`Die Angaben im Link sind ungültig: ${e.message}.`);
    return fehler(KAPUTT);
  }
}

// ───────── Theke ─────────

/** Theke → Code. Erwartet eine geprüfte Theke; liefert '' statt zu werfen. */
export function thekeKodieren(t) {
  try {
    const sorten = (t.sorten || []).map((s) => (s.max ? [s.rezept, s.max] : s.rezept));
    const ueb = Object.keys(UEBERGABE).filter((u) => (t.uebergabe || []).includes(u)).map((u) => UEBERGABE[u].kurz).join('');
    return lesbar(packen(KENN.theke, [t.id, saeubern(t.name), saeubern(t.von), sorten, ueb, t.schluss, saeubern(t.gruss)]), thekeLesen);
  } catch { return ''; }
}

/** Code → { ok: true, theke, entfallen } oder { ok: false, fehler }. entfallen = Zahl unbekannter Sorten, die weggelassen wurden. */
export function thekeLesen(code) {
  return lesenMit(code, KENN.theke, (d) => {
    const [id, name, von, sorten, ueb, schluss, gruss] = d;
    const theke = { id: kennung(id, 'Die Kennung der Theke'), name: text(name, GRENZEN.name, 'Der Name der Theke', true), von: text(von, GRENZEN.name, 'Der Name der Person, die backt', true), sorten: [], uebergabe: [] };
    if (!Array.isArray(sorten) || sorten.length > GRENZEN.sorten) nein('Die Sortenliste ist ungültig');
    let entfallen = 0;
    for (const e of sorten) {
      let rezept, max;
      if (typeof e === 'string') rezept = e;
      else if (Array.isArray(e) && e.length === 2 && typeof e[0] === 'string') { rezept = e[0]; max = ganz(e[1], 1, GRENZEN.stueck, 'Eine Höchstmenge'); }
      else nein('Die Sortenliste ist ungültig');
      if (!hat(REZEPT, rezept)) { entfallen++; continue; }
      if (theke.sorten.some((s) => s.rezept === rezept)) continue;
      theke.sorten.push(max ? { rezept, max } : { rezept });
    }
    if (!theke.sorten.length) nein(entfallen ? 'keine der Sorten ist in dieser Version von Krümelwerk bekannt' : 'die Theke bietet keine Sorte an');
    if (typeof ueb !== 'string' || !ueb || ueb.length > 3) nein('die Übergabe fehlt');
    for (const ch of ueb) {
      if (!hat(UEBERGABE_KURZ, ch)) nein('die Übergabe ist unbekannt');
      if (!theke.uebergabe.includes(UEBERGABE_KURZ[ch])) theke.uebergabe.push(UEBERGABE_KURZ[ch]);
    }
    theke.uebergabe = Object.keys(UEBERGABE).filter((u) => theke.uebergabe.includes(u));
    const s = datum(schluss, 'Der Bestellschluss');
    if (s) theke.schluss = s;
    const g = text(gruss, GRENZEN.gruss, 'Der Gruß');
    if (g) theke.gruss = g;
    return { ok: true, theke, entfallen };
  });
}

/** Prüft eine Theke vor dem Speichern → { feld: 'Fehlertext' } (leer = in Ordnung). Felder: name, von, sorten, max-<rezept>, uebergabe, schluss, gruss. */
export function thekePruefen(t, heute = heuteText()) {
  const f = {};
  try {
    if (!t || typeof t !== 'object') return { name: 'Die Theke ist leer.' };
    const name = saeubern(t.name), von = saeubern(t.von);
    if (!name) f.name = 'Gib deiner Theke einen Namen – zum Beispiel „Omas Backstube“.';
    else if (laenge(name) > GRENZEN.name) f.name = `Der Name darf höchstens ${GRENZEN.name} Zeichen lang sein.`;
    if (!von) f.von = 'Bitte gib deinen Namen an, damit die Familie weiß, wer backt.';
    else if (laenge(von) > GRENZEN.name) f.von = `Dein Name darf höchstens ${GRENZEN.name} Zeichen lang sein.`;
    const sorten = Array.isArray(t.sorten) ? t.sorten.filter((s) => s && hat(REZEPT, s.rezept)) : [];
    if (!sorten.length) f.sorten = 'Wähle mindestens eine Sorte aus.';
    for (const s of sorten) {
      if (s.max === undefined || s.max === null || s.max === '') continue;
      const n = Number(s.max);
      if (!Number.isInteger(n) || n < 1 || n > GRENZEN.stueck) f[`max-${s.rezept}`] = 'Bitte eine ganze Zahl von 1 bis 2.000 – oder das Feld leer lassen.';
    }
    const ueb = Array.isArray(t.uebergabe) ? t.uebergabe : [];
    if (!ueb.length || !ueb.every((u) => hat(UEBERGABE, u))) f.uebergabe = 'Wähle mindestens eine Art der Übergabe.';
    if (t.schluss) {
      if (!datumGueltig(t.schluss)) f.schluss = 'Bitte ein gültiges Datum wählen.';
      else if (t.schluss < heute) f.schluss = 'Der Bestellschluss liegt in der Vergangenheit.';
    }
    if (laenge(saeubern(t.gruss)) > GRENZEN.gruss) f.gruss = `Der Gruß darf höchstens ${GRENZEN.gruss} Zeichen lang sein.`;
  } catch { f.name = 'Die Theke ließ sich nicht prüfen.'; }
  return f;
}

// ───────── Bestellung ─────────

/** Bestellung → Code. Erwartet eine geprüfte Bestellung; liefert '' statt zu werfen. */
export function bestellungKodieren(b) {
  try {
    const posten = [];
    for (const p of b.posten || []) posten.push(p.rezept, p.stueck);
    const mitAdresse = (b.uebergabe === 'bringen' || b.uebergabe === 'versand') && b.adresse;
    const adresse = mitAdresse ? [saeubern(b.adresse.strasse), saeubern(b.adresse.plz), saeubern(b.adresse.ort)] : 0;
    return lesbar(packen(KENN.bestellung, [b.id, b.theke, saeubern(b.von), posten, UEBERGABE[b.uebergabe].kurz, sekunden(b.erstellt), adresse, b.termin, saeubern(b.hinweis), saeubern(b.dank)]), bestellungLesen);
  } catch { return ''; }
}

/** Code → { ok: true, bestellung, entfallen } oder { ok: false, fehler }. */
export function bestellungLesen(code) {
  return lesenMit(code, KENN.bestellung, (d) => {
    const [id, theke, von, posten, ueb, erstellt, adresse, termin, hinweis, dank] = d;
    const b = { id: kennung(id, 'Die Kennung der Bestellung'), theke: kennung(theke, 'Die Kennung der Theke'), von: text(von, GRENZEN.name, 'Der Name', true), posten: [] };
    if (!Array.isArray(posten) || posten.length % 2 || posten.length > GRENZEN.posten * 2) nein('die Posten sind ungültig (höchstens 20 Sorten)');
    let entfallen = 0;
    for (let i = 0; i < posten.length; i += 2) {
      const rezept = posten[i];
      if (typeof rezept !== 'string') nein('die Posten sind ungültig');
      const stueck = ganz(posten[i + 1], 1, GRENZEN.stueck, 'Die Stückzahl');
      if (!hat(REZEPT, rezept)) { entfallen++; continue; }
      const da = b.posten.find((p) => p.rezept === rezept);
      if (da) { da.stueck = ganz(da.stueck + stueck, 1, GRENZEN.stueck, 'Die Stückzahl'); continue; }
      b.posten.push({ rezept, stueck });
    }
    if (!b.posten.length) nein(entfallen ? 'keine der Sorten ist in dieser Version von Krümelwerk bekannt' : 'es ist keine Sorte bestellt');
    if (typeof ueb !== 'string' || !hat(UEBERGABE_KURZ, ueb)) nein('die Übergabe ist unbekannt');
    b.uebergabe = UEBERGABE_KURZ[ueb];
    if (b.uebergabe !== 'abholen') {
      if (!Array.isArray(adresse) || adresse.length !== 3) nein('die Adresse fehlt');
      const plz = saeubern(typeof adresse[1] === 'string' ? adresse[1] : '');
      if (!/^\d{4,5}$/.test(plz)) nein('die Postleitzahl ist ungültig');
      b.adresse = { strasse: text(adresse[0], GRENZEN.adresse, 'Die Straße', true), plz, ort: text(adresse[2], GRENZEN.adresse, 'Der Ort', true) };
    }
    const t = datum(termin, 'Der Wunschtermin');
    if (t) b.termin = t;
    const h = text(hinweis, GRENZEN.hinweis, 'Der Hinweis');
    if (h) b.hinweis = h;
    const dk = text(dank, GRENZEN.dank, 'Das Dankeschön');
    if (dk) b.dank = dk;
    b.erstellt = zeitpunkt(erstellt, 'Der Zeitpunkt der Bestellung');
    return { ok: true, bestellung: b, entfallen };
  });
}

/**
 * Prüft eine Bestellung gegen die Theke → { feld: 'Fehlertext' } (leer = in Ordnung).
 * Felder: von, posten, stueck-<rezept>, uebergabe, strasse, plz, ort, termin, hinweis, dank, schluss.
 */
export function bestellungPruefen(b, theke, heute = heuteText()) {
  const f = {};
  try {
    if (!b || typeof b !== 'object') return { posten: 'Die Bestellung ist leer.' };
    const von = saeubern(b.von);
    if (!von) f.von = 'Bitte gib deinen Namen an, damit klar ist, von wem die Bestellung kommt.';
    else if (laenge(von) > GRENZEN.name) f.von = `Dein Name darf höchstens ${GRENZEN.name} Zeichen lang sein.`;

    const angebot = new Map((theke && Array.isArray(theke.sorten) ? theke.sorten : []).map((s) => [s.rezept, s]));
    const posten = (Array.isArray(b.posten) ? b.posten : []).filter((p) => p && Number(p.stueck) !== 0);
    if (!posten.length) f.posten = 'Wähle mindestens eine Sorte und eine Stückzahl.';
    else if (posten.length > GRENZEN.posten) f.posten = `Höchstens ${GRENZEN.posten} Sorten in einer Bestellung.`;
    for (const p of posten) {
      if (!hat(REZEPT, p.rezept)) { f.posten = 'Eine der Sorten gibt es nicht.'; continue; }
      const k = `stueck-${p.rezept}`, n = Number(p.stueck), s = angebot.get(p.rezept);
      if (theke && !s) f[k] = 'Diese Sorte gibt es an dieser Theke nicht.';
      else if (!Number.isInteger(n) || n < 1) f[k] = 'Bitte eine ganze Stückzahl ab 1 eingeben.';
      else if (n > GRENZEN.stueck) f[k] = 'Mehr als 2.000 Stück einer Sorte gehen nicht.';
      else if (s && s.max && n > s.max) f[k] = `Von ${REZEPT[p.rezept].name} gibt es höchstens ${s.max} Stück.`;
    }

    const u = b.uebergabe;
    if (!hat(UEBERGABE, u)) f.uebergabe = 'Wähle aus, wie die Plätzchen zu dir kommen.';
    else if (theke && Array.isArray(theke.uebergabe) && !theke.uebergabe.includes(u)) f.uebergabe = 'Diese Übergabe bietet die Theke nicht an.';
    if (u === 'bringen' || u === 'versand') {
      const a = b.adresse || {};
      const strasse = saeubern(a.strasse), plz = saeubern(a.plz), ort = saeubern(a.ort);
      if (!strasse) f.strasse = 'Bitte Straße und Hausnummer angeben.';
      else if (laenge(strasse) > GRENZEN.adresse) f.strasse = `Höchstens ${GRENZEN.adresse} Zeichen.`;
      if (!plz) f.plz = 'Bitte die Postleitzahl angeben.';
      else if (!/^\d{4,5}$/.test(plz)) f.plz = 'Die Postleitzahl hat 4 oder 5 Ziffern.';
      if (!ort) f.ort = 'Bitte den Ort angeben.';
      else if (laenge(ort) > GRENZEN.adresse) f.ort = `Höchstens ${GRENZEN.adresse} Zeichen.`;
    }
    if (b.termin) {
      if (!datumGueltig(b.termin)) f.termin = 'Bitte ein gültiges Datum wählen.';
      else if (b.termin < heute) f.termin = 'Der Wunschtermin liegt in der Vergangenheit.';
    }
    if (laenge(saeubern(b.hinweis)) > GRENZEN.hinweis) f.hinweis = `Der Hinweis darf höchstens ${GRENZEN.hinweis} Zeichen lang sein.`;
    if (laenge(saeubern(b.dank)) > GRENZEN.dank) f.dank = `Höchstens ${GRENZEN.dank} Zeichen.`;
    if (theke && theke.schluss && theke.schluss < heute) f.schluss = `Der Bestellschluss war am ${datumText(theke.schluss, heute)}.`;
  } catch { f.posten = 'Die Bestellung ließ sich nicht prüfen.'; }
  return f;
}

// ───────── Antwort ─────────

/** Antwort { bestellung, status, zeit, von, text?, termin? } → Code; '' statt zu werfen. */
export function antwortKodieren(a) {
  try {
    return lesbar(packen(KENN.antwort, [a.bestellung, STATUS[a.status].kurz, sekunden(a.zeit), saeubern(a.von), saeubern(a.text), a.termin]), antwortLesen);
  } catch { return ''; }
}

/** Code → { ok: true, antwort } oder { ok: false, fehler }. */
export function antwortLesen(code) {
  return lesenMit(code, KENN.antwort, (d) => {
    const [bestellung, status, zeit, von, txt, termin] = d;
    if (typeof status !== 'string' || !hat(STATUS_KURZ, status)) nein('der Status ist unbekannt');
    const a = { bestellung: kennung(bestellung, 'Die Kennung der Bestellung'), status: STATUS_KURZ[status], zeit: zeitpunkt(zeit, 'Der Zeitpunkt der Antwort'), von: text(von, GRENZEN.name, 'Der Name', true) };
    const t = text(txt, GRENZEN.text, 'Die Nachricht');
    if (t) a.text = t;
    const tm = datum(termin, 'Der Termin');
    if (tm) a.termin = tm;
    return { ok: true, antwort: a };
  });
}

// ───────── Links erkennen und bauen ─────────

const CODE = '([tba])(\\d)\\.([A-Za-z0-9_-]{8,})(?:\\.([0-9a-z]{5}))?';
const SUCHE = [new RegExp(`[?&]([tba])=${CODE}`), new RegExp(`(?:^|[^A-Za-z0-9_-])${CODE}`), new RegExp(CODE)];

/**
 * Findet in beliebigem Text (ganzer Link, Nachricht mit Umbrüchen, nackter Code) einen Krümelwerk-Code.
 * → { art: 'theke' | 'bestellung' | 'antwort', code } oder null
 */
export function linkLesen(eingabe) {
  try {
    if (typeof eingabe !== 'string' || eingabe.length > 20000) return null;
    const s = eingabe.replace(UNSICHTBAR, '');
    for (const [i, re] of SUCHE.entries()) {
      const m = re.exec(s);
      if (!m) continue;
      const [k, v, nutz, pruef] = i === 0 ? m.slice(2) : m.slice(1);
      if (i === 0 && m[1] !== k) continue;
      return { art: ART[k], code: `${k}${v}.${nutz}${pruef ? `.${pruef}` : ''}` };
    }
    return null;
  } catch { return null; }
}

/** Vollständiger Link: linkBauen('bestellung', code, 'https://…/kruemelwerk/') */
export function linkBauen(art, code, basis = '') {
  return `${String(basis).replace(/#.*$/, '')}#/${LINK_PFAD[art] || ''}${code}`;
}

// ───────── Auswerten ─────────

/** Summe über alle Bestellungen außer den abgelehnten → { stueck, sorten: [{ rezept, stueck }] } (meiste zuerst). */
export function summe(bestellungen) {
  const je = new Map();
  let stueck = 0;
  try {
    for (const b of Array.isArray(bestellungen) ? bestellungen : []) {
      if (!b || b.status === 'abgelehnt' || !Array.isArray(b.posten)) continue;
      for (const p of b.posten) {
        const n = Number(p && p.stueck);
        if (!p || typeof p.rezept !== 'string' || !Number.isFinite(n) || n <= 0) continue;
        je.set(p.rezept, (je.get(p.rezept) || 0) + n);
        stueck += n;
      }
    }
  } catch { /* kaputte Einträge zählen nicht */ }
  const sorten = [...je].map(([rezept, n]) => ({ rezept, stueck: n })).sort((a, b) => b.stueck - a.stueck || a.rezept.localeCompare(b.rezept));
  return { stueck, sorten };
}

let zaehler = 0;
const eigeneId = (vor) => `${vor}${Date.now().toString(36)}${(zaehler++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * Plan-Einträge für eine Bestellung: [{ id, rezept, stueck, fuer, bis?, bestellung }].
 * id: Funktion für neue Kennungen (in der App neueId aus kern/speicher.js). Abgelehnte Bestellungen ergeben nichts.
 */
export function inPlan(b, { id = eigeneId } = {}) {
  try {
    if (!b || b.status === 'abgelehnt' || !Array.isArray(b.posten)) return [];
    return b.posten.filter((p) => p && hat(REZEPT, p.rezept) && Number.isInteger(p.stueck) && p.stueck > 0).map((p) => {
      const e = { id: id('p'), rezept: p.rezept, stueck: p.stueck, fuer: saeubern(b.von) };
      if (datumGueltig(b.termin)) e.bis = b.termin;
      e.bestellung = b.id;
      return e;
    });
  } catch { return []; }
}
/** Steht die Bestellung schon im Backplan? */
export const imPlan = (plan, bestellId) => Array.isArray(plan) && plan.some((p) => p && p.bestellung === bestellId);
/** Backplan mit den Einträgen der Bestellung – nichts doppelt. */
export function planErgaenzen(plan, b, optionen) {
  const alt = Array.isArray(plan) ? plan : [];
  if (!b || imPlan(alt, b.id)) return alt;
  return [...alt, ...inPlan(b, optionen)];
}
/** Backplan ohne die Einträge einer Bestellung. */
export const ausPlan = (plan, bestellId) => (Array.isArray(plan) ? plan.filter((p) => !p || p.bestellung !== bestellId) : []);

/**
 * Backplan an eine geänderte Bestellung anpassen: Mengen und Termin der vorhandenen Einträge ändern, nicht mehr Bestelltes
 * herausnehmen, Neues anhängen. Die Kennungen bleiben – und damit auch Tage, die von Hand gelegt wurden.
 */
export function planAnpassen(plan, b, optionen) {
  const alt = Array.isArray(plan) ? plan : [];
  if (!b || !imPlan(alt, b.id)) return alt;
  const rest = inPlan(b, optionen);
  const aus = [];
  for (const p of alt) {
    if (!p || p.bestellung !== b.id) { aus.push(p); continue; }
    const i = rest.findIndex((x) => x.rezept === p.rezept);
    if (i < 0) continue;
    const [x] = rest.splice(i, 1);
    const e = { ...p, stueck: x.stueck, fuer: x.fuer };
    if (x.bis) e.bis = x.bis; else delete e.bis;
    aus.push(e);
  }
  return [...aus, ...rest];
}

/**
 * Bestellung aus einem Link in den Eingang übernehmen. Gleiche Kennung heißt: dieselbe Bestellung. Ist sie später erstellt,
 * hat die Person sie geändert – dann ersetzt sie die alte Fassung und ist wieder „neu“ (eine frühere Antwort bleibt sichtbar).
 * → { liste, art: 'neu' | 'geaendert' | 'gleich' | 'aelter', eintrag }
 */
export function eingangUebernehmen(eingang, b, jetzt = new Date().toISOString()) {
  const liste = Array.isArray(eingang) ? eingang : [];
  const beispiel = b.theke === 'beispiel' ? { beispiel: true } : {};
  const alt = liste.find((x) => x && x.id === b.id);
  if (!alt) {
    const eintrag = { ...b, status: 'neu', empfangen: jetzt, ...beispiel };
    return { liste: [eintrag, ...liste], art: 'neu', eintrag };
  }
  const neu = String(b.erstellt || ''), vorher = String(alt.erstellt || '');
  if (neu <= vorher) return { liste, art: neu === vorher ? 'gleich' : 'aelter', eintrag: alt };
  const eintrag = { ...b, status: 'neu', empfangen: jetzt, ...(alt.antwort ? { antwort: alt.antwort } : {}), ...beispiel };
  return { liste: liste.map((x) => (x === alt ? eintrag : x)), art: 'geaendert', eintrag };
}

/** Nächster Status auf dem üblichen Weg oder null. */
export function naechsterStatus(s) {
  const i = STATUS_FOLGE.indexOf(s);
  return i >= 0 && i < STATUS_FOLGE.length - 1 ? STATUS_FOLGE[i + 1] : null;
}

// ───────── Sätze für Nachrichten ─────────

const postenText = (posten) => (posten || []).filter((p) => hat(REZEPT, p.rezept)).map((p) => `${p.stueck} ${REZEPT[p.rezept].name}`).join(', ');
const TUN = {
  neu: 'hat deine Bestellung gesehen',
  angenommen: 'hat deine Bestellung angenommen',
  inarbeit: 'backt schon an deiner Bestellung',
  fertig: 'hat deine Plätzchen fertig gebacken',
  uebergeben: 'hat deine Plätzchen übergeben',
  abgelehnt: 'kann deine Bestellung diesmal leider nicht annehmen',
};
const ICH = {
  neu: 'ich habe deine Bestellung gesehen',
  angenommen: 'ich habe deine Bestellung angenommen',
  inarbeit: 'ich backe schon an deiner Bestellung',
  fertig: 'deine Plätzchen sind fertig gebacken',
  uebergeben: 'deine Plätzchen sind übergeben',
  abgelehnt: 'ich kann deine Bestellung diesmal leider nicht annehmen',
};
const TERMIN = {
  abholen: (d) => `abholbereit ab ${d}`,
  bringen: (d) => `die Plätzchen kommen am ${d}`,
  versand: (d) => `die Plätzchen gehen am ${d} auf die Reise`,
};
function satzMitTermin(anfang, a, bestellung, heute) {
  let satz = anfang;
  if (a.termin && a.status !== 'abgelehnt' && a.status !== 'uebergeben') {
    const d = datumText(a.termin, heute);
    const u = bestellung && TERMIN[bestellung.uebergabe];
    if (d) satz += ` – ${u ? u(d) : `Termin: ${d}`}`;
  }
  return `${satz}.`;
}

/** „Oma Lotte hat deine Bestellung angenommen – abholbereit ab Sa., 19. Dezember.“ (Übergabe aus der Bestellung, wenn bekannt) */
export function antwortSatz(a, bestellung = null, heute = heuteText()) {
  if (!a || !hat(STATUS, a.status)) return '';
  return satzMitTermin(`${saeubern(a.von) || 'Die Theke'} ${TUN[a.status]}`, a, bestellung, heute);
}

/** Fertiger Nachrichtentext zum Einladungslink. */
export function nachrichtTheke(t, link, heute = heuteText()) {
  const z = [`Hallo, ich backe wieder Plätzchen. An meiner Theke „${saeubern(t.name)}“ kannst du dir aussuchen, was du möchtest – öffne einfach diesen Link:`, link];
  if (t.schluss) z.push(`Bestellschluss: ${datumText(t.schluss, heute)}.`);
  if (t.gruss) z.push(saeubern(t.gruss));
  z.push(`Liebe Grüße, ${saeubern(t.von)}`);
  return z.join('\n');
}
/** Fertiger Nachrichtentext zum Bestell-Link. */
export function nachrichtBestellung(b, link, theke = null) {
  const an = theke && theke.von ? `Hallo ${saeubern(theke.von)}, hier` : 'Hallo, hier';
  return [`${an} ist meine Plätzchen-Bestellung${theke && theke.name ? ` für „${saeubern(theke.name)}“` : ''}: ${postenText(b.posten)}.`,
    'Öffne den Link in Krümelwerk, dann liegt sie in deinem Eingang:', link, `Liebe Grüße, ${saeubern(b.von)}`].join('\n');
}
/** Fertiger Nachrichtentext zum Antwort-Link. */
export function nachrichtAntwort(a, link, bestellung = null, heute = heuteText()) {
  const z = [`Hallo${bestellung && bestellung.von ? ` ${saeubern(bestellung.von)}` : ''}, ${hat(ICH, a.status) ? satzMitTermin(ICH[a.status], a, bestellung, heute) : ''}`];
  if (a.text) z.push(saeubern(a.text));
  z.push('Öffne den Link in Krümelwerk, dann steht es auch in deinem Ausgang:', link, `Liebe Grüße, ${saeubern(a.von)}`);
  return z.join('\n');
}
