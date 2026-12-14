// Einkaufsliste aus dem Backplan: Zutaten aller Rezepte zusammenzählen, auf ganze Packungen runden und mit Richtpreisen
// oder eigenen Preisen bewerten. Ohne DOM – läuft im Browser und in Node (Tests).
//
//   einkaufsliste(plan, { profil, vorrat, eigenePreise, markt, abgehakt, eigene })  → Liste nach Regalen (siehe unten)
//   vergleich(plan, optionen)  → [{ kette, name, art, summe }] für alle Ketten, günstigste zuerst (fester Vertrag)
//   alsText(liste, { laden })  → schlichte Textliste zum Teilen und Kopieren
//   qrText(liste, { laden })   → dieselbe Liste so kurz, dass sie als reiner Text in einen QR-Code passt (oder passt: false)
//   planZuText(plan) / planAusText(text)  → Backplan als kurze, URL-taugliche Zeichenkette („zimtsterne.100-vanillekipferl.60“)
import { ZUTATEN, REGALE } from '../daten/zutaten.js';
import { PREISE, KETTEN, PREIS_STAND } from '../daten/preise.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { posten, mengeTeile, mengeText, zahl, geld } from './mengen.js';
import { bewerten } from './eignung.js';

export const MAX_STUECK = 5000;
const MAX_REZEPTE = 60;
// Bis zu diesem Anteil darf der Bedarf über einer Packung liegen, ohne dass eine zweite gekauft wird
// (Rundung der Rezepte; für 251 g Butter kauft niemand ein zweites Päckchen).
const SPIELRAUM = 0.03;

/** Preisgüte → Wort für die Anzeige. */
export const GUETE = { 3: 'belegt', 2: 'plausibel', 1: 'geschätzt', eigen: 'dein Preis' };
export const EINHEIT = { g: 'g', ml: 'ml', stk: 'Stück' };

const cent = (n) => Math.round(n * 100) / 100;
const ganzeStueck = (n) => Math.max(0, Math.ceil(n - 0.05));

// Welche Zutaten stammen aus demselben gekauften Artikel? (Eigelb und Eiweiß aus Eiern, Saft und Schale aus Zitronen …)
const TEILE = {};
for (const [id, zt] of Object.entries(ZUTATEN)) if (zt.kauf) (TEILE[zt.kauf.id] ||= []).push(id);

/** Kauf-Artikel einer Zutat: Eigelb → Ei, Zitronensaft → Zitrone, sonst die Zutat selbst. */
export const kaufArtikel = (z) => ZUTATEN[z]?.kauf?.id || z;

/** Name auf dem Einkaufszettel (bei Stück-Zutaten die Mehrzahl: „Eier (Größe M)“, „Bio-Zitronen“). */
export const artikelName = (id) => { const zt = ZUTATEN[id]; return zt.einheit === 'stk' ? zt.mehr || zt.name : zt.name; };

/** Menge in Grundeinheit lesbar mit Einheit: „560 g“, „1,25 kg“, „45 ml“, „4 Stück“ (Stück immer ganz aufgerundet). */
export function mengeLesbar(id, menge) {
  const zt = ZUTATEN[id];
  if (zt.einheit === 'stk') { const n = Math.max(1, ganzeStueck(menge)); return `${zahl(n)} Stück`; }
  return mengeTeile(id, Math.max(menge, 0.5)).zahl;
}

/** Packungsgröße lesbar: „1 kg“, „250 g“, „10 Stück“. */
export function packungText(id, menge) {
  const zt = ZUTATEN[id];
  if (zt.einheit === 'stk') return `${zahl(menge)} Stück`;
  if (zt.einheit === 'ml') return menge >= 1000 ? `${zahl(menge / 1000, 2)} l` : `${zahl(menge)} ml`;
  return menge >= 1000 ? `${zahl(menge / 1000, 2)} kg` : `${zahl(menge)} g`;
}

const gueltigerPreis = (p) => p && typeof p === 'object' && Number(p.preis) > 0 && Number(p.menge) > 0 && Number.isFinite(Number(p.preis)) && Number.isFinite(Number(p.menge));
const kurzText = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/**
 * Packungspreis eines Artikels bei einer Kette.
 * Reihenfolge: eigener Preis → belegter Kettenpreis → Richtpreis × Preisniveau der Kette.
 * Güte: 3 belegt · 2 plausibel · 1 geschätzt · 'eigen'. Ein über das Preisniveau umgerechneter Preis gilt höchstens als plausibel.
 * Beim eigenen Preis kommen der Produktname und der Strichcode mit, falls gescannt (name, ean).
 */
export function packungspreis(id, markt = 'aldi', eigenePreise = {}) {
  const eigen = eigenePreise && eigenePreise[id];
  if (gueltigerPreis(eigen)) {
    return { preis: Number(eigen.preis), menge: Number(eigen.menge), guete: 'eigen', quelle: 'eigen', markt: KETTEN[eigen.markt] ? eigen.markt : '', name: kurzText(eigen.name, 80), ean: /^\d{8,14}$/.test(eigen.ean || '') ? eigen.ean : '' };
  }
  const p = PREISE[id];
  if (!p) return null;
  const kette = KETTEN[markt] ? markt : 'aldi';
  const belegt = p.ketten && p.ketten[kette];
  if (belegt != null) return { preis: belegt, menge: p.menge, guete: p.sicher, quelle: 'kette', markt: kette };
  const faktor = KETTEN[kette].faktor;
  const umgerechnet = faktor !== 1 || (p.ketten && Object.keys(p.ketten).length > 0);
  return { preis: cent(p.preis * faktor), menge: p.menge, guete: umgerechnet ? Math.min(p.sicher, 2) : p.sicher, quelle: umgerechnet ? 'niveau' : 'richt', markt: kette };
}

/** Plan-Einträge zusammenfassen: gleiche Rezepte addieren, Unbekanntes und Unsinniges weglassen. */
function planOrdnen(plan) {
  const aus = new Map();
  for (const e of Array.isArray(plan) ? plan : []) {
    if (!e) continue;
    const r = typeof e.rezept === 'object' && e.rezept ? e.rezept : REZEPT[e.rezept];
    const stueck = Number(e.stueck);
    if (!r || !r.zutaten || !Number.isFinite(stueck) || stueck <= 0) continue;
    const da = aus.get(r.id);
    if (da) da.stueck = Math.min(MAX_STUECK, da.stueck + stueck); else aus.set(r.id, { r, stueck: Math.min(MAX_STUECK, stueck) });
  }
  return [...aus.values()];
}

/** Bedarf je Kauf-Artikel über alle Rezepte (ohne Preise). */
function bedarfErmitteln(plan, profil) {
  const artikel = new Map();
  const fuer = [];
  for (const { r, stueck } of planOrdnen(plan)) {
    fuer.push({ id: r.id, name: r.name, stueck });
    const tausch = profil && profil.anpassen && (profil.aktiv || []).length ? bewerten(r, profil).tausch : null;
    for (const p of posten(r, { stueck, tausch })) {
      const zt = ZUTATEN[p.z];
      if (!zt || zt.ohneKauf) continue;
      const id = kaufArtikel(p.z);
      let a = artikel.get(id);
      if (!a) artikel.set(id, (a = { id, direkt: 0, teile: new Map(), rezepte: new Map(), optional: true }));
      if (zt.kauf) {
        const t = a.teile.get(p.z) || { z: p.z, pro: zt.kauf.pro, menge: 0 };
        t.menge += p.menge;
        a.teile.set(p.z, t);
      } else a.direkt += p.menge;
      a.optional = a.optional && p.optional;
      const rz = a.rezepte.get(r.id) || { id: r.id, name: r.name, stueck, zutaten: new Map() };
      rz.zutaten.set(p.z, (rz.zutaten.get(p.z) || 0) + p.menge);
      a.rezepte.set(r.id, rz);
    }
  }
  for (const a of artikel.values()) {
    // Teile aus demselben Stück werden nicht addiert: 3 Eiweiß und 2 Eigelb brauchen 3 Eier, nicht 5.
    a.ausTeilen = Math.max(0, ...[...a.teile.values()].map((t) => t.menge / t.pro));
    a.menge = a.direkt + a.ausTeilen;
    if (!(a.menge > 0)) artikel.delete(a.id);
  }
  return { artikel, fuer };
}

/** Was von angebrochenen Stücken übrig bleibt (nur zählbare Teile wie Eigelb/Eiweiß). */
function uebrigeTeile(a) {
  const aus = [];
  if (!a.teile.size) return aus;
  for (const z of TEILE[a.id] || []) {
    const zt = ZUTATEN[z];
    if (zt.einheit !== 'stk') continue;
    const t = a.teile.get(z);
    const frei = Math.floor(a.ausTeilen - (t ? t.menge / t.pro : 0) + 0.05);
    if (frei >= 1) aus.push({ z, menge: frei, text: `${zahl(frei)} ${frei === 1 ? zt.stueck : zt.stuecke}` });
  }
  return aus;
}

const teilText = (z, menge) => mengeText(z, menge, { kurz: true });
function rezeptText(a, rz) {
  return [...rz.zutaten].map(([z, menge]) => (z === a.id ? mengeLesbar(z, menge) : teilText(z, menge))).join(', ');
}

/** Einen Artikel mit Preisen der gewählten Kette bewerten. */
function bewertenArtikel(a, { vorrat, eigenePreise, markt, abgehakt }) {
  const zt = ZUTATEN[a.id];
  const stk = zt.einheit === 'stk';
  const gesamt = stk ? Math.max(1, ganzeStueck(a.menge)) : a.menge;
  const daheim = Math.max(0, Number(vorrat[a.id]) || 0);
  const offen = Math.max(0, gesamt - daheim);
  const vorhanden = offen <= (stk ? 0 : Math.max(gesamt * SPIELRAUM, 1e-6));
  const pp = packungspreis(a.id, markt, eigenePreise);
  let packungen = 0;
  if (!vorhanden) packungen = pp ? Math.max(1, Math.ceil(offen / pp.menge - (stk ? 1e-9 : SPIELRAUM))) : null;
  const summe = pp && packungen != null ? cent(packungen * pp.preis) : null;
  const rest = pp && packungen != null ? Math.max(0, packungen * pp.menge + daheim - gesamt) : Math.max(0, daheim - gesamt);
  return {
    id: a.id, name: artikelName(a.id), regal: zt.regal, einheit: zt.einheit,
    bedarf: offen, bedarfText: mengeLesbar(a.id, offen || gesamt), gesamt, gesamtText: mengeLesbar(a.id, gesamt),
    vorrat: daheim, vorratText: daheim ? mengeLesbar(a.id, daheim) : '', vorhanden,
    packungen, packMenge: pp ? pp.menge : null, packText: pp ? packungText(a.id, pp.menge) : '', packPreis: pp ? pp.preis : null,
    summe, rest, restText: rest >= 0.5 ? mengeLesbar(a.id, rest) : '',
    verbacken: pp ? (gesamt / pp.menge) * pp.preis : 0,
    guete: pp ? pp.guete : null, gueteText: pp ? GUETE[pp.guete] : 'ohne Preis', quelle: pp ? pp.quelle : null, preisMarkt: pp ? pp.markt : '',
    produkt: pp && pp.name ? pp.name : '', ean: pp && pp.ean ? pp.ean : '',
    rezepte: [...a.rezepte.values()].map((rz) => ({ id: rz.id, name: rz.name, stueck: rz.stueck, text: rezeptText(a, rz) })),
    teile: [...a.teile.values()].map((t) => ({ z: t.z, menge: t.menge, text: teilText(t.z, t.menge) })),
    uebrig: uebrigeTeile(a),
    tipp: zt.tipp || '', optional: a.optional, abgehakt: !!abgehakt[a.id],
  };
}

function bepreisen(bedarf, { vorrat = {}, eigenePreise = {}, markt = 'aldi', abgehakt = {}, eigene = [] } = {}) {
  const kette = KETTEN[markt] ? markt : 'aldi';
  const alle = [...bedarf.artikel.values()].map((a) => bewertenArtikel(a, { vorrat: vorrat || {}, eigenePreise: eigenePreise || {}, markt: kette, abgehakt: abgehakt || {} }));
  const nachName = (x, y) => x.name.localeCompare(y.name, 'de');
  const kaufen = alle.filter((a) => !a.vorhanden);
  const gruppen = Object.entries(REGALE).map(([id, name]) => ({
    id, name,
    artikel: kaufen.filter((a) => a.regal === id).sort((x, y) => (x.abgehakt - y.abgehakt) || nachName(x, y)),
  })).filter((g) => g.artikel.length);
  // Regale, die REGALE nicht kennt, landen zur Sicherheit am Ende.
  const fremd = kaufen.filter((a) => !REGALE[a.regal]);
  if (fremd.length) gruppen.push({ id: 'sonst', name: 'Sonstiges', artikel: fremd.sort(nachName) });
  const kasse = cent(kaufen.reduce((s, a) => s + (a.summe || 0), 0));
  const geschaetzt = kaufen.filter((a) => a.guete === 1).reduce((s, a) => s + (a.summe || 0), 0);
  const eigeneListe = (Array.isArray(eigene) ? eigene : []).filter((e) => e && String(e.text || '').trim())
    .map((e) => ({ id: e.id, text: String(e.text).trim(), menge: String(e.menge || '').trim(), abgehakt: !!(abgehakt || {})['eigen:' + e.id] }));
  return {
    markt: kette, kette: { id: kette, name: KETTEN[kette].name, art: KETTEN[kette].art }, stand: PREIS_STAND,
    fuer: bedarf.fuer, gruppen, artikel: kaufen, zuHause: alle.filter((a) => a.vorhanden).sort(nachName), eigene: eigeneListe,
    summen: {
      kasse,
      verbacken: cent(alle.reduce((s, a) => s + a.verbacken, 0)),
      geschaetzt: kasse > 0 ? geschaetzt / kasse : 0,
      ohnePreis: kaufen.filter((a) => a.summe == null).length,
      anzahl: kaufen.length + eigeneListe.length,
      abgehakt: kaufen.filter((a) => a.abgehakt).length + eigeneListe.filter((e) => e.abgehakt).length,
    },
  };
}

/**
 * Einkaufsliste für einen Backplan.
 * plan: [{ rezept: '<id>' | Rezeptobjekt, stueck }] · vorrat: { '<artikel>': Menge in Grundeinheit } ·
 * eigenePreise: { '<artikel>': { preis, menge, markt, … } } · abgehakt: { '<artikel>': true, 'eigen:<id>': true } · eigene: [{ id, text, menge }]
 * → { markt, kette, stand, fuer, gruppen: [{ id, name, artikel }], artikel, zuHause, eigene, summen: { kasse, verbacken, geschaetzt, ohnePreis, anzahl, abgehakt } }
 * Je Artikel: bedarf/bedarfText (noch zu kaufen), gesamt/gesamtText, vorrat, packungen, packMenge, packText, packPreis, summe, rest/restText,
 * guete (3|2|1|'eigen'), gueteText, rezepte [{ id, name, stueck, text }], teile, uebrig, tipp, optional, abgehakt.
 */
export function einkaufsliste(plan, { profil = null, ...optionen } = {}) {
  return bepreisen(bedarfErmitteln(plan, profil), optionen);
}

/** Summe der Liste bei jeder Kette, günstigste zuerst: [{ kette, name, art, summe }]. */
export function vergleich(plan, { profil = null, ...optionen } = {}) {
  const bedarf = bedarfErmitteln(plan, profil);
  return Object.entries(KETTEN)
    .map(([kette, k]) => ({ kette, name: k.name, art: k.art, summe: bepreisen(bedarf, { ...optionen, markt: kette }).summen.kasse }))
    .sort((a, b) => a.summe - b.summe || a.name.localeCompare(b.name, 'de'));
}

/**
 * Zahl aus einem Eingabefeld, deutsch oder englisch geschrieben: „1,29“ · „1.29“ · „1.000“ (tausend) · „1.234,5“ · „ 250 g “ → NaN bei Unsinn.
 * Die Felder der App zeigen Mengen mit Tausenderpunkt an (zahl(1000) → „1.000“); wer so ein Feld unverändert
 * abschickt, muss wieder 1000 bekommen – nicht 1.
 */
export function zahlLesen(wert) {
  let s = String(wert ?? '').replace(/\s|€|eur/gi, '');
  if (s === '') return NaN;
  if (s.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

/** „2026-12“ → „Dezember 2026“ */
export function standText(stand = PREIS_STAND) {
  const [j, m] = String(stand).split('-').map(Number);
  const monate = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  return m >= 1 && m <= 12 ? `${monate[m - 1]} ${j}` : String(stand);
}

/** Gewählter Markt aus der Marktsuche (liste.laden) als eine Zeile: „Aldi Süd, Zimtsternweg 4“ – oder '' ohne gültigen Eintrag. */
export function ladenText(laden) {
  if (!laden || typeof laden !== 'object') return '';
  const name = kurzText(laden.name, 80);
  if (!name) return '';
  const adresse = kurzText(laden.adresse, 120);
  return adresse ? `${name}, ${adresse}` : name;
}

/** Schlichte Textliste zum Teilen, Kopieren und Speichern. laden: gewählter Markt (liste.laden), erscheint als eigene Zeile. */
export function alsText(liste, { mitPreisen = true, laden = null } = {}) {
  const z = ['Einkaufsliste – Krümelwerk'];
  const meiner = ladenText(laden);
  if (liste.fuer.length) z.push('Für: ' + liste.fuer.map((f) => `${zahl(f.stueck)} ${f.name}`).join(', '));
  if (meiner) z.push(`Mein Markt: ${meiner}`);
  if (mitPreisen && liste.artikel.length) z.push(`${meiner ? 'Preise' : 'Markt'}: ${liste.kette.name} (Richtpreise, Stand ${standText(liste.stand)})`);
  for (const g of liste.gruppen) {
    z.push('', g.name.toUpperCase());
    for (const a of g.artikel) {
      const pack = a.packungen ? ` (${a.packungen} × ${a.packText}${mitPreisen && a.summe != null ? `, ${geld(a.summe)}` : ''})` : '';
      z.push(`[${a.abgehakt ? 'x' : ' '}] ${a.name}: ${a.bedarfText}${pack}${a.produkt ? ` – ${a.produkt}` : ''}`);
    }
  }
  if (liste.eigene.length) {
    z.push('', 'EIGENE POSTEN');
    for (const e of liste.eigene) z.push(`[${e.abgehakt ? 'x' : ' '}] ${e.text}${e.menge ? `: ${e.menge}` : ''}`);
  }
  if (liste.zuHause.length) z.push('', 'Schon zu Hause: ' + liste.zuHause.map((a) => a.name).join(', '));
  if (mitPreisen && liste.artikel.length) z.push('', `Voraussichtlich an der Kasse: ${geld(liste.summen.kasse)}`);
  return z.join('\n');
}

// So viele Bytes trägt ein QR-Code, den eine Handykamera vom Bildschirm noch sicher liest (etwa Version 25, Fehlerkorrektur M).
export const QR_GRENZE = 1000;
const bytes = (s) => new TextEncoder().encode(s).length;

/**
 * Die Liste als reiner Text für einen QR-Code: erst vollständig (ohne Preise), passt das nicht, knapp – nur was noch
 * fehlt, ohne Regal-Überschriften und Packungen. → { text, bytes, passt, knapp }
 * passt: false heißt, auch die knappe Form ist zu lang für einen gut lesbaren Code.
 */
export function qrText(liste, { laden = null, grenze = QR_GRENZE } = {}) {
  const voll = alsText(liste, { mitPreisen: false, laden });
  if (bytes(voll) <= grenze) return { text: voll, bytes: bytes(voll), passt: true, knapp: false };
  const z = ['Einkaufsliste – Krümelwerk (noch offen)'];
  const meiner = ladenText(laden);
  if (meiner) z.push(`Mein Markt: ${meiner}`);
  for (const g of liste.gruppen) for (const a of g.artikel) if (!a.abgehakt) z.push(`- ${a.name}: ${a.bedarfText}`);
  for (const e of liste.eigene) if (!e.abgehakt) z.push(`- ${e.text}${e.menge ? `: ${e.menge}` : ''}`);
  const knapp = z.join('\n');
  return { text: knapp, bytes: bytes(knapp), passt: bytes(knapp) <= grenze, knapp: true };
}

/** Backplan → „zimtsterne.100-vanillekipferl.60“ (Rezeptkennungen enthalten nur a–z, 0–9 und Bindestriche). */
export function planZuText(plan) {
  return planOrdnen(plan).slice(0, MAX_REZEPTE).map(({ r, stueck }) => `${r.id}.${Math.round(stueck)}`).join('-');
}

/**
 * „zimtsterne.100-vanillekipferl.60“ → [{ rezept, stueck }]; unbekannte Rezepte und unsinnige Zahlen fallen weg – und eigene
 * Rezepte („mein-…“): Ein Link kommt von einem anderen Gerät, und dort meint dieselbe Kennung ein anderes Rezept.
 */
export function planAusText(text) {
  if (typeof text !== 'string' || text.length > 4000) return [];
  const aus = new Map();
  const muster = /(?:^|-)([a-z0-9]+(?:-[a-z0-9]+)*)\.(\d{1,6})(?=-|$)/g;
  for (const [, id, zahlText] of text.trim().toLowerCase().matchAll(muster)) {
    const stueck = Number(zahlText);
    if (!REZEPT[id] || id.startsWith('mein-') || !Number.isInteger(stueck) || stueck < 1 || stueck > MAX_STUECK) continue;
    aus.set(id, Math.min(MAX_STUECK, (aus.get(id) || 0) + stueck));
    if (aus.size >= MAX_REZEPTE) break;
  }
  return [...aus].map(([rezept, stueck]) => ({ rezept, stueck }));
}
