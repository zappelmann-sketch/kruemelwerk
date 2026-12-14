// Strichcodes EAN-13 und EAN-8 (UPC-A wird als EAN-13 mit führender 0 gelesen) – ohne DOM, läuft auch in Node.
//  · Prüfziffer und Gültigkeit
//  · Erzeuger für Tests und Anzeige: Ziffern → Modulfolge → Pixelzeile
//  · eigener Leser für Kamerabilder, wo der Browser keinen BarcodeDetector hat: arbeitet auf Helligkeitszeilen,
//    adaptive Schwelle, Kanten auf Bruchteile eines Pixels genau, Dekodierung über Strichbreiten-Verhältnisse
//  · Auswertung der Antworten von Open Food Facts und Open Prices (Produkt, Menge, Allergene, Zuordnung zur Zutat)
import { PREISE } from '../daten/preise.js';
import { ZUTATEN } from '../daten/zutaten.js';

// ───────── Prüfziffer ─────────

export const nurZiffern = (text) => String(text ?? '').replace(/\D/g, '');

/** Prüfziffer (Modulo 10, Gewichte 3 und 1 von rechts) zu den Ziffern ohne Prüfziffer. */
export function pruefziffer(ohnePruefziffer) {
  const z = nurZiffern(ohnePruefziffer);
  let summe = 0;
  for (let i = 0; i < z.length; i++) summe += Number(z[z.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (summe % 10)) % 10;
}

/** Hat der Code eine erlaubte Länge (8, 12, 13 oder 14 Ziffern) und stimmt die Prüfziffer? */
export function gueltig(code) {
  const roh = String(code ?? '').replace(/\s/g, '');
  if (!/^\d+$/.test(roh) || ![8, 12, 13, 14].includes(roh.length)) return false;
  return pruefziffer(roh.slice(0, -1)) === Number(roh[roh.length - 1]);
}

/** Bringt eine Eingabe in die Form, mit der die App arbeitet: EAN-8 bleibt, UPC-A (12) wird EAN-13, sonst null. */
export function normalisieren(text) {
  const z = nurZiffern(text);
  if (z.length === 12) return '0' + z;
  if (z.length === 14 && z[0] === '0') return z.slice(1);
  return z.length === 8 || z.length === 13 ? z : null;
}

/**
 * UPC-E (8 Ziffern, kurze Form amerikanischer Codes) → EAN-13 der ausgeschriebenen UPC-A-Form, sonst null.
 * Die Prüfziffer eines UPC-E gehört zur langen Form – als EAN-8 geprüft fiele sie fast immer durch.
 * 0 425261 4 → UPC-A 0 42100 00526 4 → EAN-13 0042100005264
 */
export function upcE(code) {
  const z = nurZiffern(code);
  if (z.length !== 8 || (z[0] !== '0' && z[0] !== '1')) return null;
  const [ns, a, b, c, d, e, f, pz] = z;
  const mitte = f <= '2' ? `${a}${b}${f}0000${c}${d}${e}` : f === '3' ? `${a}${b}${c}00000${d}${e}` : f === '4' ? `${a}${b}${c}${d}00000${e}` : `${a}${b}${c}${d}${e}0000${f}`;
  const lang = `0${ns}${mitte}${pz}`;
  return gueltig(lang) ? lang : null;
}

// ───────── Erzeuger ─────────

// Breiten der vier Elemente einer Ziffer in Modulen. L und R haben dieselben Breiten (R beginnt mit einem Strich),
// G ist R gespiegelt. Die erste Ziffer eines EAN-13 steckt im Wechsel von L und G der linken Hälfte.
const L = [[3, 2, 1, 1], [2, 2, 2, 1], [2, 1, 2, 2], [1, 4, 1, 1], [1, 1, 3, 2], [1, 2, 3, 1], [1, 1, 1, 4], [1, 3, 1, 2], [1, 2, 1, 3], [3, 1, 1, 2]];
const G = L.map((w) => [...w].reverse());
const PARITAET = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

const bitsAus = (breiten, dunkel) => {
  const b = [];
  for (const w of breiten) { for (let i = 0; i < w; i++) b.push(dunkel ? 1 : 0); dunkel = !dunkel; }
  return b;
};

/** Modulfolge (1 = Strich, 0 = Lücke) ohne Ruhezone: 95 Module (EAN-13) bzw. 67 (EAN-8). pruefen: false erlaubt falsche Prüfziffern (für Tests). */
export function muster(code, { pruefen = true } = {}) {
  const z = normalisieren(code);
  if (!z || (pruefen && !gueltig(z))) throw new Error(`Kein gültiger EAN-Code: ${code}`);
  const d = [...z].map(Number);
  const bits = [1, 0, 1];
  if (z.length === 13) {
    const par = PARITAET[d[0]];
    for (let i = 1; i <= 6; i++) bits.push(...bitsAus(par[i - 1] === 'L' ? L[d[i]] : G[d[i]], false));
    bits.push(0, 1, 0, 1, 0);
    for (let i = 7; i <= 12; i++) bits.push(...bitsAus(L[d[i]], true));
  } else {
    for (let i = 0; i < 4; i++) bits.push(...bitsAus(L[d[i]], false));
    bits.push(0, 1, 0, 1, 0);
    for (let i = 4; i < 8; i++) bits.push(...bitsAus(L[d[i]], true));
  }
  bits.push(1, 0, 1);
  return bits;
}

/**
 * Helligkeitszeile eines Strichcodes: `modul` Pixel je Modul (auch Bruchteile – Randpixel werden anteilig gemischt),
 * `rand` Module Ruhezone links und rechts. Rückgabe: Uint8ClampedArray mit Werten 0 (schwarz) bis 255 (weiß).
 */
export function pixelzeile(code, { modul = 3, rand = 10, hell = 255, dunkel = 0, pruefen = true } = {}) {
  const bits = [...Array(rand).fill(0), ...muster(code, { pruefen }), ...Array(rand).fill(0)];
  const breite = Math.ceil(bits.length * modul);
  const zeile = new Uint8ClampedArray(breite);
  for (let x = 0; x < breite; x++) {
    let deckung = 0;
    const a = x / modul, b = (x + 1) / modul;
    for (let m = Math.floor(a); m < Math.min(bits.length, Math.ceil(b)); m++) {
      if (!bits[m]) continue;
      deckung += Math.min(b, m + 1) - Math.max(a, m);
    }
    zeile[x] = Math.round(hell - (hell - dunkel) * (deckung * modul));
  }
  return zeile;
}

/** Macht aus einer Helligkeitszeile ein Graustufenbild (RGBA) mit `hoehe` gleichen Zeilen. */
export function bildAusZeile(zeile, hoehe = 1) {
  const breite = zeile.length;
  const daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const i = (y * breite + x) * 4;
    daten[i] = daten[i + 1] = daten[i + 2] = zeile[x]; daten[i + 3] = 255;
  }
  return { daten, breite, hoehe };
}

// ───────── Leser ─────────

const MIN_KONTRAST = 20;      // darunter gilt eine Stelle als einfarbig (kein Strichcode)

/** Minimum und Maximum im gleitenden Fenster [i − r, i + r] (Monoton-Warteschlange, linear). */
function gleitendMinMax(v, r) {
  const n = v.length, lo = new Float32Array(n), hi = new Float32Array(n);
  const qa = new Int32Array(n), qb = new Int32Array(n);
  let a0 = 0, a1 = 0, b0 = 0, b1 = 0, j = 0;
  for (let i = 0; i < n; i++) {
    const rechts = Math.min(n - 1, i + r);
    for (; j <= rechts; j++) {
      while (a1 > a0 && v[qa[a1 - 1]] >= v[j]) a1--;
      qa[a1++] = j;
      while (b1 > b0 && v[qb[b1 - 1]] <= v[j]) b1--;
      qb[b1++] = j;
    }
    while (qa[a0] < i - r) a0++;
    while (qb[b0] < i - r) b0++;
    lo[i] = v[qa[a0]]; hi[i] = v[qb[b0]];
  }
  return [lo, hi];
}

/**
 * Zerlegt eine Helligkeitszeile in Läufe gleicher Farbe: [hell, dunkel, hell, …] als Breiten in Pixeln (Bruchteile möglich).
 * Schwelle = Mitte zwischen örtlichem Minimum und Maximum (gleicht ungleichmäßige Beleuchtung aus), mit kleiner
 * Hysterese gegen Rauschen; die Kante liegt dort, wo die Helligkeit die Schwelle kreuzt (linear zwischen zwei Pixeln).
 * `fenster` = halbe Fensterbreite in Pixeln (Standard: 1/16 der Zeile). Ein kleines Fenster folgt bei unscharfen
 * Bildern den schmalen Strichen besser, ein großes ist ruhiger.
 */
export function laeufe(werte, { fenster } = {}) {
  const n = werte.length;
  if (n < 30) return [n];
  const [lo, hi] = gleitendMinMax(werte, Math.max(3, Math.round(fenster ?? n / 16)));
  const kanten = [];
  let dunkel = false, zuletzt = 0, letzteKante = 0;
  for (let i = 0; i < n; i++) {
    const k = hi[i] - lo[i], t = (hi[i] + lo[i]) / 2;
    if (k < MIN_KONTRAST) continue;                       // einfarbig: Zustand bleibt
    if (!(dunkel ? werte[i] > t + k * 0.06 : werte[i] < t - k * 0.06)) continue;
    const neu = !dunkel;
    let pos = i;
    if (i > 0) {
      let j = i - 1;
      while (j > zuletzt && (neu ? werte[j] < t : werte[j] > t)) j--;
      const a = werte[j], b = werte[j + 1];
      pos = j + 0.5 + (a !== b ? Math.min(1, Math.max(0, (a - t) / (a - b))) : 0.5);
    }
    pos = Math.max(pos, letzteKante);
    kanten.push(pos);
    letzteKante = pos; zuletzt = i; dunkel = neu;
  }
  const aus = [];
  let vorher = 0;
  for (const p of kanten) { aus.push(p - vorher); vorher = p; }
  aus.push(n - vorher);
  return aus;
}

const TAB_LINKS = [...L.map((w, d) => ({ d, w, g: false })), ...G.map((w, d) => ({ d, w, g: true }))];
const TAB_L = L.map((w, d) => ({ d, w, g: false }));

/** Eine Ziffer aus vier Läufen: Breiten auf 7 Module normiert und mit den Mustern verglichen. */
function zifferLesen(lf, start, tabelle) {
  const s = lf[start] + lf[start + 1] + lf[start + 2] + lf[start + 3];
  if (!(s > 0)) return null;
  let beste = null, bestWert = Infinity;
  for (const m of tabelle) {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const diff = Math.abs((lf[start + i] * 7) / s - m.w[i]);
      if (diff > 0.85) { v = Infinity; break; }
      v += diff;
    }
    if (v < bestWert) { bestWert = v; beste = m; }
  }
  return bestWert <= 2.2 ? beste : null;
}

/** Versucht ab Lauf k (erster Strich der Randzeichen) ein Symbol zu lesen; art 13 oder 8. */
function symbolLesen(lf, k, art) {
  const laenge = art === 13 ? 59 : 43, module = art === 13 ? 95 : 67, halb = art === 13 ? 6 : 4;
  if (k < 1 || k + laenge >= lf.length) return null;
  // Schnelltest an den Randzeichen, bevor die ganze Breite summiert wird
  const u0 = (lf[k] + lf[k + 1] + lf[k + 2]) / 3;
  if (lf[k - 1] < 1.5 * u0) return null;
  let s = 0;
  for (let i = k; i < k + laenge; i++) s += lf[i];
  const u = s / module;                                   // Breite eines Moduls in Pixeln
  if (u < 0.7) return null;
  const ruheVorn = k - 1 === 0 ? 2 : 5, ruheHinten = k + laenge === lf.length - 1 ? 2 : 5;
  if (lf[k - 1] < ruheVorn * u || lf[k + laenge] < ruheHinten * u) return null;
  const wache = (a, n) => { for (let i = a; i < a + n; i++) { const x = lf[i] / u; if (x < 0.4 || x > 1.8) return false; } return true; };
  const mitte = k + 3 + 4 * halb, ende = mitte + 5 + 4 * halb;
  if (!wache(k, 3) || !wache(mitte, 5) || !wache(ende, 3)) return null;
  const ziffern = [];
  let par = '';
  for (let i = 0; i < halb; i++) {
    const m = zifferLesen(lf, k + 3 + 4 * i, art === 13 ? TAB_LINKS : TAB_L);
    if (!m) return null;
    ziffern.push(m.d); par += m.g ? 'G' : 'L';
  }
  for (let i = 0; i < halb; i++) {
    const m = zifferLesen(lf, mitte + 5 + 4 * i, TAB_L);
    if (!m) return null;
    ziffern.push(m.d);
  }
  let code;
  if (art === 13) {
    const erste = PARITAET.indexOf(par);
    if (erste < 0) return null;
    code = erste + ziffern.join('');
  } else code = ziffern.join('');
  return gueltig(code) ? code : null;
}

const umdrehen = (lf) => { const r = [...lf].reverse(); return lf.length % 2 === 0 ? [0, ...r] : r; };

/** Liest eine einzelne Helligkeitszeile vorwärts und rückwärts. Rückgabe { code, format } oder null. */
export function zeileLesen(werte) {
  const n = werte.length;
  for (const fenster of [n / 16, n / 32, n / 64]) {               // erst ruhig, dann fein (hilft bei Unschärfe)
    const lf = laeufe(werte, { fenster });
    if (lf.length < 44) continue;
    for (const folge of [lf, umdrehen(lf)]) {
      for (let k = 1; k < folge.length; k += 2) {
        const c13 = symbolLesen(folge, k, 13);
        if (c13) return { code: c13, format: 'ean_13' };
        const c8 = symbolLesen(folge, k, 8);
        if (c8) return { code: c8, format: 'ean_8' };
      }
    }
  }
  return null;
}

/**
 * Sucht in einem Bild (RGBA wie ImageData.data) nach einem EAN-13 oder EAN-8. Gelesen werden mehrere Zeilen in
 * verschiedenen Höhen (aus der Mitte nach außen, je ein schmales Band gemittelt) und auf Wunsch auch Spalten
 * (gedrehter Strichcode), jeweils vorwärts und rückwärts. Ein Ergebnis gilt erst, wenn es `mindestens` Linien
 * übereinstimmend liefern – das verhindert Fehlalarme.
 * Rückgabe: { code, format, treffer, richtung: 'waagerecht' | 'senkrecht' } oder null.
 */
export function lesen(daten, breite, hoehe, { linien = 12, senkrecht = true, mindestens } = {}) {
  if (!daten || breite < 30 && hoehe < 30) return null;
  const grau = new Float32Array(breite * hoehe);
  for (let i = 0, p = 0; i < grau.length; i++, p += 4) grau[i] = 0.299 * daten[p] + 0.587 * daten[p + 1] + 0.114 * daten[p + 2];
  const plan = [];
  const verteilen = (anzahl, laenge) => {
    const n = Math.min(anzahl, laenge);
    const pos = Array.from({ length: n }, (_, i) => Math.round(((i + 1) / (n + 1)) * (laenge - 1)));
    return pos.sort((a, b) => Math.abs(a - laenge / 2) - Math.abs(b - laenge / 2));
  };
  if (breite >= 30) for (const y of verteilen(linien, hoehe)) plan.push(['waagerecht', y]);
  if (senkrecht && hoehe >= 30) for (const x of verteilen(linien, breite)) plan.push(['senkrecht', x]);
  const noetig = mindestens ?? (plan.length >= 4 ? 2 : 1);
  const funde = new Map();
  for (const [richtung, stelle] of plan) {
    const waag = richtung === 'waagerecht';
    const laenge = waag ? breite : hoehe, quer = waag ? hoehe : breite;
    const band = Math.min(2, Math.floor(quer / (linien * 2)));
    const werte = new Float32Array(laenge);
    const von = Math.max(0, stelle - band), bis = Math.min(quer - 1, stelle + band);
    for (let q = von; q <= bis; q++) {
      for (let i = 0; i < laenge; i++) werte[i] += waag ? grau[q * breite + i] : grau[i * breite + q];
    }
    const anzahl = bis - von + 1;
    for (let i = 0; i < laenge; i++) werte[i] /= anzahl;
    const fund = zeileLesen(werte);
    if (!fund) continue;
    const alt = funde.get(fund.code) || { ...fund, treffer: 0, richtung };
    alt.treffer++;
    funde.set(fund.code, alt);
    if (alt.treffer >= noetig) return alt;
  }
  return null;
}

// ───────── Produktdaten (Open Food Facts, Open Prices) ─────────

/** Allergen-Kennungen von Open Food Facts → Kürzel aus ALLERGENE (zutaten.js). */
export const OFF_ALLERGENE = {
  'en:gluten': 'gluten', 'en:milk': 'milch', 'en:eggs': 'ei', 'en:nuts': 'nuss', 'en:peanuts': 'erdnuss', 'en:soybeans': 'soja',
  'en:sesame-seeds': 'sesam', 'en:sulphur-dioxide-and-sulphites': 'sulfit', 'en:lupin': 'lupine', 'en:celery': 'sellerie',
  'en:mustard': 'senf', 'en:fish': 'fisch', 'en:crustaceans': 'krebs', 'en:molluscs': 'weich',
};
/** Kurze Namen für Sätze wie „enthält laut Datenbank Milch“. */
export const ALLERGEN_KURZ = {
  gluten: 'Gluten', milch: 'Milch', ei: 'Ei', nuss: 'Schalenfrüchte (Nüsse)', erdnuss: 'Erdnüsse', soja: 'Soja', sesam: 'Sesam',
  sulfit: 'Sulfite', lupine: 'Lupinen', sellerie: 'Sellerie', senf: 'Senf', fisch: 'Fisch', krebs: 'Krebstiere', weich: 'Weichtiere',
};

/** Allergen-Tags → { ids: ['milch', …], fremd: ['…'] } (fremd = nicht zugeordnete Angaben, lesbar gemacht). */
export function allergeneAusTags(tags) {
  const ids = [], fremd = [];
  for (const t of Array.isArray(tags) ? tags : []) {
    const id = OFF_ALLERGENE[t];
    if (id) { if (!ids.includes(id)) ids.push(id); } else if (typeof t === 'string' && t.trim()) fremd.push(t.replace(/^[a-z]{2}:/, '').replace(/-/g, ' '));
  }
  return { ids, fremd };
}

/**
 * Liest eine Mengenangabe wie „250 g“, „1 kg“, „0,5 l“, „6 x 7 g“, „10 Stück“ → { wert, einheit: 'g' | 'ml' | 'stk' } oder null.
 */
export function mengeLesen(text) {
  if (text == null) return null;
  const t = String(text).slice(0, 80).toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/\b([1-9]\d{0,2})[.,](\d{3})(?=\s*(?:g|gr|ml)\b)/g, '$1$2')   // „1.000 g“ ist ein Kilo (Tausenderpunkt), kein Gramm
    .replace(/,/g, '.');
  const m = /(?:(\d+(?:\.\d+)?)\s*[x×*]\s*)?(\d+(?:\.\d+)?)\s*(kg|g|gr|mg|l|ltr|liter|ml|cl|dl|stück|stk|st|eier|er)\b/.exec(t);
  if (!m) { const nur = /^(\d+)$/.exec(t); return nur ? { wert: Number(nur[1]), einheit: 'stk' } : null; }
  const anzahl = m[1] ? Number(m[1]) : 1, n = Number(m[2]);
  const faktor = { kg: [1000, 'g'], g: [1, 'g'], gr: [1, 'g'], mg: [0.001, 'g'], l: [1000, 'ml'], ltr: [1000, 'ml'], liter: [1000, 'ml'], ml: [1, 'ml'], cl: [10, 'ml'], dl: [100, 'ml'], 'stück': [1, 'stk'], stk: [1, 'stk'], st: [1, 'stk'], eier: [1, 'stk'], er: [1, 'stk'] }[m[3]];
  const wert = Math.round(anzahl * n * faktor[0] * 1000) / 1000;
  return wert > 0 ? { wert, einheit: faktor[1] } : null;
}

// Fremde Antworten sind nicht vertrauenswürdig: nur Text annehmen (Zahlen werden Text), Länge begrenzen.
const text = (v, max = 120) => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/\s+/g, ' ').trim().slice(0, max) : '');
const textListe = (v, max = 60) => (Array.isArray(v) ? v.filter((t) => typeof t === 'string' && t.length <= 200).slice(0, max) : []);

/** Wertet eine Antwort von /api/v2/product/<ean> aus. null, wenn das Produkt unbekannt ist. */
export function produktAuswerten(antwort) {
  const p = antwort && typeof antwort === 'object' ? antwort.product : null;
  if (!p || typeof p !== 'object' || antwort.status === 0) return null;
  const name = text(p.product_name_de) || text(p.product_name) || text(p.generic_name_de);
  const al = allergeneAusTags(textListe(p.allergens_tags)), sp = allergeneAusTags(textListe(p.traces_tags));
  let menge = null;
  const pq = typeof p.product_quantity === 'number' ? p.product_quantity : /^\d+(\.\d+)?$/.test(text(p.product_quantity)) ? Number(text(p.product_quantity)) : NaN;
  if (Number.isFinite(pq) && pq > 0 && pq < 1e6) {
    const einheit = text(p.product_quantity_unit, 5).toLowerCase();
    if (einheit === 'g' || einheit === 'ml') menge = { wert: pq, einheit };
  }
  if (!menge) menge = mengeLesen(text(p.quantity, 80) || null);
  const labels = textListe(p.labels_tags);
  const nutri = text(p.nutriscore_grade, 2);
  const code = nurZiffern(text(antwort.code, 20) || text(p.code, 20));
  return {
    code,
    name: name || null,
    marke: text(p.brands, 200).split(',')[0].trim().slice(0, 60) || null,
    mengeText: text(p.quantity, 40) || null,
    menge,
    kategorien: textListe(p.categories_tags, 100),
    allergene: al.ids,
    allergeneFremd: al.fremd.slice(0, 10).map((a) => a.slice(0, 40)),
    spuren: sp.ids.filter((id) => !al.ids.includes(id)),
    nutriscore: /^[a-e]$/i.test(nutri) ? nutri.toUpperCase() : null,
    laktosefrei: labels.some((l) => /lactose-free|no-lactose|laktosefrei/.test(l)),
    vegan: labels.includes('en:vegan'),
  };
}

const glatt = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
const worte = (s) => glatt(s).split(/[^a-z]+/).filter((w) => w.length >= 4 && !['type', 'mit', 'oder', 'ganz', 'hell'].includes(w));

/** Zutat zu einem Strichcode aus den Beispielprodukten in PREISE (ohne Netz). */
export function zutatZumCode(code, preise = PREISE) {
  const z = normalisieren(code) || nurZiffern(code);
  if (!z) return null;
  for (const [id, p] of Object.entries(preise)) {
    for (const e of p.ean || []) { if (e === z || normalisieren(e) === z || e.replace(/^0+/, '') === z.replace(/^0+/, '')) return id; }
  }
  return null;
}

/**
 * Welche Zutat passt zu einem Produkt? Bewertet die Kategorien von Open Food Facts gegen die `off`-Listen in PREISE
 * (je spezieller die passende Kategorie, desto mehr Punkte) und Wörter des Produktnamens gegen die Zutatennamen.
 * Rückgabe: [{ id, punkte }] absteigend, höchstens `hoechstens` Einträge.
 */
export function zutatVorschlaege(produkt, { preise = PREISE, zutaten = ZUTATEN, hoechstens = 5 } = {}) {
  if (!produkt) return [];
  const kat = produkt.kategorien || [];
  const nameWorte = worte(`${produkt.name || ''}`);
  const aus = [];
  for (const [id, p] of Object.entries(preise)) {
    let punkte = 0;
    const treffer = (p.off || []).map((t) => kat.indexOf(t)).filter((i) => i >= 0);
    if (treffer.length) punkte += 2 + Math.max(...treffer) + treffer.length * 0.25;
    const zw = worte(zutaten[id] ? zutaten[id].name : id);
    for (const w of zw) if (nameWorte.some((n) => n === w || (w.length >= 5 && n.endsWith(w)))) punkte += 1.5;
    if (punkte > 0) aus.push({ id, punkte });
  }
  return aus.sort((a, b) => b.punkte - a.punkte).slice(0, hoechstens);
}

/** Jüngste gemeldete Preise aus /api/v1/prices: [{ preis, waehrung, datum, ort, je }] neueste zuerst. */
export function preiseAuswerten(antwort) {
  const items = antwort && Array.isArray(antwort.items) ? antwort.items.slice(0, 50) : [];
  return items.filter((x) => x && typeof x === 'object' && typeof x.price === 'number' && Number.isFinite(x.price) && x.price > 0 && x.price < 10000).map((x) => {
    const l = x.location && typeof x.location === 'object' ? x.location : {};
    const ort = [text(l.osm_name, 60), text(l.osm_address_city, 40)].filter(Boolean).join(', ') || null;
    const waehrung = x.currency == null ? 'EUR' : /^[A-Z]{3}$/.test(text(x.currency, 4)) ? text(x.currency, 4) : null;   // unklare Währung: weglassen
    const datum = /^\d{4}-\d{2}-\d{2}/.test(text(x.date, 30)) ? text(x.date, 10) : null;
    return waehrung && { preis: x.price, waehrung, datum, ort, je: x.price_per === 'KILOGRAM' ? 'kg' : x.price_per === 'UNIT' ? 'Stück' : null };
  }).filter(Boolean).sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
}

/** Grundpreis: Euro je 1000 Grundeinheiten (kg bzw. l) oder je Stück. */
export function grundpreis(preis, menge, einheit) {
  if (!(preis > 0) || !(menge > 0)) return null;
  return einheit === 'stk' ? preis / menge : (preis / menge) * 1000;
}
