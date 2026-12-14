// Backplan „Was backe ich wann?“ – Rechenkern ohne DOM (läuft im Browser und in Node für Tests).
//
//   saison(heute)                    → { jahr, advent1, advente, nikolaus, heiligabend }
//   abschnitte(rezept, stueck, o)    → Arbeitskette eines Rezepts: [{ art: 'arbeit'|'ruhe'|'ofen', minuten, titel, … }]
//   kennwerte(rezept, stueck, o)     → { arbeit, ruhe, ofen, bleche, durchgaenge, vortag, temp } für Listen
//   kalender(plan, o)                → welche Sorte an welchem Backtag (Reife, Haltbarkeit, Vortag, Auslastung, eigene Termine)
//   tagesablauf(eintraege, o)        → Zeitleiste eines Backtags für eine Person und einen Ofen
//   alsIcs(kalender, o)              → Kalenderdatei nach RFC 5545
//   vorschlaege()                    → drei Start-Zusammenstellungen
//
// Datumsangaben sind Zeichenketten 'JJJJ-MM-TT' und werden als ganze Tage gerechnet (Tageszahl seit 1970 über Date.UTC) –
// so gibt es weder Zeitzonen- noch Sommerzeitfallen. Das heutige Datum kommt immer als Parameter, nie aus new Date().
// Alle Zeiten stammen aus den Rezepten (zeiten, schritte, ofen, lagerung); geschätzt wird nur, wie sie mit der Menge wachsen.
import { REZEPT, REZEPTE } from '../daten/rezepte/index.js';
import { bleche, temperatur, temperaturKuehler, dauer, zahl } from './mengen.js';

const TAG_MS = 86400000;
const MAX_STUECK = 5000;
const pad = (n) => String(n).padStart(2, '0');

// ───────── Datum ─────────

/** 'JJJJ-MM-TT', Date (lokale Datumsteile) oder Tageszahl → Tageszahl seit 1970-01-01; ungültig → NaN */
export function tagNr(d) {
  if (typeof d === 'number') return Number.isFinite(d) ? Math.floor(d) : NaN;
  if (d instanceof Date) return Number.isNaN(d.getTime()) ? NaN : Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d ?? '').trim());
  if (!m) return NaN;
  const j = Number(m[1]), mo = Number(m[2]), t = Number(m[3]);
  const ms = Date.UTC(j, mo - 1, t);
  const x = new Date(ms);
  if (x.getUTCFullYear() !== j || x.getUTCMonth() !== mo - 1 || x.getUTCDate() !== t) return NaN;   // 2026-02-30
  return ms / TAG_MS;
}
/** Tageszahl (oder Datum) → 'JJJJ-MM-TT' */
export function datum(d) {
  const x = new Date(tagNr(d) * TAG_MS);
  return `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
}
export const gueltig = (d) => d !== '' && d != null && Number.isFinite(tagNr(d));
/** 0 = Sonntag … 6 = Samstag */
export const wochentag = (d) => new Date(tagNr(d) * TAG_MS).getUTCDay();
export const plusTage = (d, n) => datum(tagNr(d) + n);
export const tageZwischen = (von, bis) => tagNr(bis) - tagNr(von);

export const WOCHENTAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const WOCHENTAGE_KURZ = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** „Sa., 5. Dezember“ · lang: „Samstag, 5. Dezember“ · jahr: mit Jahreszahl */
export function datumText(d, { lang = false, jahr = false } = {}) {
  const x = new Date(tagNr(d) * TAG_MS);
  return `${(lang ? WOCHENTAGE : WOCHENTAGE_KURZ)[x.getUTCDay()]}, ${x.getUTCDate()}. ${MONATE[x.getUTCMonth()]}${jahr ? ` ${x.getUTCFullYear()}` : ''}`;
}
/** „5.12.“ */
export function datumKurz(d) { const x = new Date(tagNr(d) * TAG_MS); return `${x.getUTCDate()}.${x.getUTCMonth() + 1}.`; }
/** „heute“, „morgen“, „noch 19 Tage“, „vor 2 Tagen“ */
export function nochText(d, heute) {
  const n = tageZwischen(heute, d);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === 2) return 'übermorgen';
  if (n === -1) return 'gestern';
  return n > 0 ? `noch ${n} Tage` : `vor ${-n} Tagen`;
}
/** '09:30' → 570; Unsinn → ersatz */
export function minutenAus(text, ersatz = 540) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? '').trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return ersatz;
  return Number(m[1]) * 60 + Number(m[2]);
}
/** 570 → '09:30' (über Mitternacht hinaus zählt die Uhr von vorn) */
export function uhrzeit(minuten) {
  const m = ((Math.round(minuten) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
/** Haltbarkeit lesbar: „einen Tag“, „5 Tage“, „4 Wochen“, „3 Monate“ */
export function tageText(n) {
  if (n === 1) return 'einen Tag';
  if (n >= 60 && n % 30 === 0) return `${n / 30} Monate`;
  if (n >= 14 && n % 7 === 0) return `${n / 7} Wochen`;
  return `${n} Tage`;
}

/** Die Daten der Weihnachtssaison zu „heute“. Nach Heiligabend beginnt die nächste Saison. 1. Advent = vierter Sonntag vor dem 25.12. */
export function saison(heute) {
  const h = tagNr(heute);
  if (!Number.isFinite(h)) throw new Error('saison(): „heute“ fehlt oder ist kein Datum');
  let jahr = new Date(h * TAG_MS).getUTCFullYear();
  if (h > tagNr(`${jahr}-12-24`)) jahr += 1;
  const heiligabend = `${jahr}-12-24`;
  const advent4 = plusTage(heiligabend, -wochentag(heiligabend));      // Sonntag am oder vor dem 24.12.
  const advente = [21, 14, 7, 0].map((n) => plusTage(advent4, -n));
  return { jahr, advent1: advente[0], advente, nikolaus: `${jahr}-12-06`, heiligabend };
}

// ───────── Ein Rezept als Kette aus Arbeit, Ruhe und Ofen ─────────

const RASTER = 5;                       // Zeitleiste in 5-Minuten-Schritten
export const LANGE_RUHE = 480;          // ab 8 Stunden Ruhe wird der Teig an einem Vortag angesetzt
/** Faustwerte für einen Haushaltsbackofen (die meisten brauchen 10 bis 15 Minuten zum Vorheizen). */
export const OFEN = { vorheizen: 15, hochJeGrad: 0.2, runterJeGrad: 0.4, ausNach: 30 };
/** So viele Minuten darf ein Backtag länger dauern, damit der Ofen nicht zwischendurch herunterregeln muss. */
export const UMSTELLEN_SPAETER = 15;
// Arbeit je Stück (wächst mit der Stückzahl) – alles andere ist Teigarbeit, die mit der Menge nur halb so stark wächst.
const STUECKARBEIT = new Set(['formen', 'ausstechen', 'ausrollen', 'spritzen', 'fuellen', 'bestreichen', 'verzieren', 'schneiden']);
const TEIGARBEIT = new Set(['kneten', 'ruehren', 'aufschlagen', 'unterheben']);
// Ein Wecker mit „schlagen“ oder „köcheln“ läuft, während man dabeisteht; alle anderen (kühlen, ruhen, trocknen …) laufen allein.
const aktiverWecker = (s) => s.art === 'aufschlagen' || /schlag|köchel/i.test(s.timer.name || '');
const runden = (m) => Math.max(RASTER, Math.round(m / RASTER) * RASTER);
const rezeptVon = (r) => (r && typeof r === 'object' ? r : REZEPT[r]);
const stueckVon = (n, r) => { const x = Math.round(Number(n)); return Number.isFinite(x) && x >= 1 ? Math.min(MAX_STUECK, x) : r.ergibt.stueck; };
const summe = (liste, fn) => liste.reduce((s, x) => s + fn(x), 0);

/** Backtemperatur als Zahl (für die Reihenfolge im Ofen): Umluft-Wert bei Umluft, sonst Ober-/Unterhitze. */
export function ofenTemp(rezept, ofen = 'ober') {
  const o = rezept.ofen;
  if (!o) return null;
  return ofen === 'umluft' ? o.umluft ?? o.ober - 20 : o.ober;
}

function hauptTitel(schritte) {
  const mit = schritte.filter((s) => s.minuten || (s.timer && aktiverWecker(s)));
  const liste = (mit.length ? mit : schritte).slice();
  const top = liste.sort((a, b) => (b.minuten || 0) - (a.minuten || 0)).slice(0, 2);
  return schritte.filter((s) => top.includes(s)).map((s) => s.titel).join(' · ');
}

const merk = new Map();
/**
 * Arbeitskette eines Rezepts für eine Stückzahl, aus den Schritten abgeleitet:
 * Schritt-Minuten und mitlaufende Wecker sind Arbeit, ruhende Wecker sind Ruhe, der Backschritt ist Ofen.
 * Die Arbeit wird auf zeiten.arbeit des Rezepts abgeglichen und wächst mit der Menge (Formen voll, Teig halb).
 * → [{ art, minuten, titel, schritte, stueckarbeit?, temp?, bleche?, durchgaenge?, jeDurchgang?, haupt? }]
 */
export function abschnitte(rezept, stueck = rezept.ergibt.stueck, { ofen = 'ober', gleichzeitig = 2 } = {}) {
  const schluessel = `${rezept.id}|${stueck}|${ofen}|${gleichzeitig}`;
  const da = merk.get(schluessel);
  if (da && da.rezept === rezept) return da.kette;
  const f = Math.max(0.01, stueck / rezept.ergibt.stueck);
  const teig = 0.5 + 0.5 * f;
  const b = rezept.ofen ? bleche(rezept, stueck, { ofen, gleichzeitig }) : null;
  const [von, bis] = rezept.ofen ? rezept.ofen.minuten : [0, 0];
  const roh = [];
  for (const s of rezept.schritte) {
    if (b && s.backen) { roh.push({ art: 'ofen', minuten: b.minuten, schritte: [s], haupt: true, durchgaenge: b.durchgaenge, jeDurchgang: (von + bis) / 2 }); continue; }
    if (b && s.art === 'backen' && s.timer) { roh.push({ art: 'ofen', minuten: b.durchgaenge * s.timer.minuten, schritte: [s], durchgaenge: b.durchgaenge, jeDurchgang: s.timer.minuten }); continue; }
    if (s.minuten) roh.push({ art: 'arbeit', roh: s.minuten, skal: STUECKARBEIT.has(s.art) ? f : teig, schritte: [s] });
    if (s.timer) {
      if (aktiverWecker(s)) roh.push({ art: 'arbeit', roh: s.timer.minuten, skal: teig, schritte: [s] });
      else roh.push({ art: 'ruhe', minuten: s.timer.minuten, schritte: [s] });
    }
  }
  const gesamt = summe(roh.filter((x) => x.art === 'arbeit'), (x) => x.roh);
  if (gesamt > 0) {
    const faktor = (rezept.zeiten.arbeit || gesamt) / gesamt;
    for (const x of roh) if (x.art === 'arbeit') x.minuten = x.roh * faktor * x.skal;
  } else roh.unshift({ art: 'arbeit', minuten: (rezept.zeiten.arbeit || 30) * teig, schritte: [] });

  // Gleichartige Nachbarn zusammenfassen, dann runden und benennen
  const kette = [];
  for (const x of roh) {
    const l = kette[kette.length - 1];
    if (l && l.art === x.art && x.art !== 'ofen') { l.minuten += x.minuten; for (const s of x.schritte) if (!l.schritte.includes(s)) l.schritte.push(s); }
    else kette.push({ ...x, schritte: [...x.schritte] });
  }
  const name = rezept.name;
  let ersteArbeit = true;
  for (const k of kette) {
    delete k.roh; delete k.skal;
    k.minuten = runden(k.minuten);
    if (k.art === 'arbeit') {
      k.titel = ersteArbeit && k.schritte.some((s) => TEIGARBEIT.has(s.art)) ? `Teig für ${name}` : `${name}: ${hauptTitel(k.schritte) || 'vorbereiten'}`;
      k.stueckarbeit = k.schritte.some((s) => STUECKARBEIT.has(s.art));
      ersteArbeit = false;
    } else if (k.art === 'ruhe') {
      k.titel = `${name}: ${[...new Set(k.schritte.map((s) => s.timer.name))].join(', ')}`;
    } else {
      k.temp = ofenTemp(rezept, ofen);
      if (k.haupt) {
        k.bleche = b.bleche;
        const wie = b.durchgaenge > 1 ? `${zahl(b.bleche)} Bleche in ${zahl(b.durchgaenge)} Durchgängen` : b.bleche > 1 ? `${zahl(b.bleche)} Bleche zugleich` : '1 Blech';
        k.titel = `${name} backen (${wie})`;
      } else k.titel = `${name}: ${k.schritte[0].titel}`;
    }
  }
  if (merk.size > 3000) merk.clear();
  merk.set(schluessel, { rezept, kette });
  return kette;
}

/** Index des langen Ruhens (≥ 8 Std.) vor dem Backen – bis dahin wird der Teig am Vortag angesetzt; −1 wenn keins. */
function langeRuheIndex(kette) {
  const ofenAb = kette.findIndex((s) => s.art === 'ofen');
  const bis = ofenAb < 0 ? kette.length : ofenAb;
  for (let i = 0; i < bis; i++) if (kette[i].art === 'ruhe' && kette[i].minuten >= LANGE_RUHE) return i;
  return -1;
}
const vortageAus = (kette) => { const i = langeRuheIndex(kette); return i >= 0 ? Math.max(1, Math.ceil(kette[i].minuten / 1440)) : 0; };

/** Kennzahlen für die Liste: Arbeit (für diese Menge), Ruhe (laut Rezept), Ofen, Bleche, Vortage, Temperatur. */
export function kennwerte(rezept, stueck = rezept.ergibt.stueck, { ofen = 'ober', gleichzeitig = 2 } = {}) {
  const kette = abschnitte(rezept, stueck, { ofen, gleichzeitig });
  const b = rezept.ofen ? bleche(rezept, stueck, { ofen, gleichzeitig }) : { bleche: 0, durchgaenge: 0 };
  return {
    arbeit: summe(kette.filter((k) => k.art === 'arbeit'), (k) => k.minuten),
    ruhe: rezept.zeiten.ruhe || 0,
    ofen: summe(kette.filter((k) => k.art === 'ofen'), (k) => k.minuten),
    bleche: b.bleche, durchgaenge: b.durchgaenge, vortag: vortageAus(kette), temp: ofenTemp(rezept, ofen),
  };
}

// ───────── Tagesablauf: eine Person, ein Ofen ─────────

const ORDNUNG = { arbeit: 0, vorheizen: 1, ofen: 2, ruhe: 3 };

/**
 * Zeitleiste eines Backtags.
 * eintraege: [{ id?, rezept: '<id>' | Rezept, stueck, teil?: 'auto'|'ganz'|'backen'|'ansetzen' }]
 *   auto = bei langem Ruhen nur der Teil nach dem Ruhen (Teig ist am Vortag angesetzt), sonst alles.
 *   Gleiche Sorte und gleicher Teil werden zu einem Backgang zusammengefasst.
 * o: { start: '09:00' | Minuten, ofen, gleichzeitig, grad, kuehler }
 *   kuehler: { <Rezept>: Grad } – so viel kühler backt eine Sorte, deren Zutaten fürs Gesundheitsprofil getauscht sind
 *   (grad aus ofenAnpassung() in eignung.js); ohne Angabe gilt die Temperatur des Rezepts.
 * → { start, bloecke: [{ art, rezept, name, ids, stueck, titel, von, bis, temp?, wie? }], ende, nachlauf, arbeit, ofenzeit,
 *     vorheizen (wie oft aus dem Kalten), temperaturen (Backtemperatur der Sorten in ihrer Reihenfolge), steigend, ansetzen: [Namen] }
 *   Zeiten in Minuten ab Mitternacht. ende = letzte Arbeit oder letztes Blech; nachlauf = auch das letzte Ruhen/Trocknen.
 *   Müsste der Ofen herunterregeln, wird geprüft, ob die kühlere Sorte zuerst backen kann (siehe UMSTELLEN_SPAETER).
 */
export function tagesablauf(eintraege, { start = '09:00', ofen = 'ober', gleichzeitig = 2, grad = 'C', kuehler = null } = {}) {
  const absenkung = (r) => (kuehler && Number(kuehler[r.id])) || 0;
  const t0 = typeof start === 'number' && Number.isFinite(start) ? Math.round(start) : minutenAus(start);
  const raster = (t) => t0 + Math.ceil((t - t0) / RASTER - 1e-9) * RASTER;

  // 1. Gruppen bilden
  const gruppen = [];
  const nachSchluessel = new Map();
  for (const e of Array.isArray(eintraege) ? eintraege : []) {
    if (!e) continue;
    const r = rezeptVon(e.rezept);
    if (!r || !r.schritte) continue;
    const stueck = stueckVon(e.stueck, r);
    const teil = ['ansetzen', 'backen', 'ganz'].includes(e.teil) ? e.teil : 'auto';
    const k = `${r.id}|${teil}`;
    const da = nachSchluessel.get(k);
    if (da) { da.stueck = Math.min(MAX_STUECK, da.stueck + stueck); if (e.id != null) da.ids.push(e.id); continue; }
    const g = { r, stueck, teil, ids: e.id != null ? [e.id] : [], nr: gruppen.length };
    nachSchluessel.set(k, g);
    gruppen.push(g);
  }
  for (const g of gruppen) {
    const voll = abschnitte(g.r, g.stueck, { ofen, gleichzeitig });
    const lr = langeRuheIndex(voll);
    const teil = g.teil === 'auto' ? (lr >= 0 ? 'backen' : 'ganz') : g.teil;
    g.teil = teil;
    g.kette = teil === 'ansetzen' ? (lr >= 0 ? voll.slice(0, lr) : []) : teil === 'backen' && lr >= 0 ? voll.slice(lr + 1) : voll;
    g.langeRuhe = lr >= 0 ? voll[lr].minuten : 0;
    g.temp = (ofenTemp(g.r, ofen) ?? 0) - absenkung(g.r);
  }

  // 2. Durchspielen. sperre: Gruppe → Gruppen, die vorher im Ofen gewesen sein müssen (nur heißere warten auf kühlere,
  //    darum kann keine Sperre im Kreis laufen). Ergebnis null, wenn trotzdem etwas übrig bliebe.
  const durchspielen = (sperre) => {
    for (const g of gruppen) { g.i = 0; g.bereit = t0; g.wartet = false; g.ofenBereit = undefined; g.minEnde = undefined; g.warImOfen = false; }
    const bloecke = [];
    const neu = (art, g, titel, von, bis, mehr = {}) => bloecke.push({ art, rezept: g.r.id, name: g.r.name, ids: g.ids, stueck: g.stueck, titel, von, bis, ...mehr });
    const ofenZ = { frei: t0, temp: null, nr: null };
    const wartend = [];
    const temperaturen = [];
    const runter = [];         // [{ heiss, kuehl }] – nach welcher Gruppe der Ofen für welche herunterregeln musste
    let kalt = 0;

    const weiter = (g) => {
      while (g.i < g.kette.length) {
        const s = g.kette[g.i];
        if (s.art === 'ruhe') { neu('ruhe', g, s.titel, g.bereit, g.bereit + s.minuten); g.bereit += s.minuten; g.i++; continue; }
        if (s.art === 'ofen' && !g.wartet) { wartend.push({ g, s, bereit: g.ofenBereit ?? g.bereit, minEnde: g.minEnde ?? 0 }); g.wartet = true; }
        return;
      }
    };

    // Ofen: Wer bereit ist, kommt hinein; bei mehreren die Temperatur, die am wenigsten Umstellen kostet (lieber hoch als runter).
    const einschieben = (w, warm) => {
      const { g, s } = w;
      const ziel = g.temp;
      let wechsel = OFEN.vorheizen, wie = 'kalt';
      if (warm) {
        const d = ziel - ofenZ.temp;
        wechsel = d > 0 ? Math.ceil((d * OFEN.hochJeGrad) / RASTER) * RASTER : d < 0 ? Math.ceil((-d * OFEN.runterJeGrad) / RASTER) * RASTER : 0;
        wie = d > 0 ? 'hoch' : d < 0 ? 'runter' : 'gleich';
      }
      let von = raster(Math.max(w.bereit, ofenZ.frei + wechsel));
      if (warm && von - wechsel - ofenZ.frei > OFEN.ausNach) { wechsel = OFEN.vorheizen; wie = 'kalt'; von = raster(Math.max(w.bereit, ofenZ.frei + wechsel)); }
      if (wechsel > 0) {
        const t = (absenkung(g.r) && temperaturKuehler(g.r, { ofen, grad }, absenkung(g.r))) || temperatur(g.r, { ofen, grad });
        const titel = wie === 'kalt' ? `Ofen vorheizen auf ${t}` : wie === 'hoch' ? `Ofen höher stellen auf ${t}` : `Ofen herunterregeln auf ${t} – Tür kurz öffnen`;
        neu('vorheizen', g, titel, von - wechsel, von, { temp: ziel, wie });
      }
      if (wie === 'kalt') kalt++;
      if (wie === 'runter') runter.push({ heiss: ofenZ.nr, kuehl: g.nr });
      const bis = raster(Math.max(von + s.minuten, w.minEnde));
      neu('ofen', g, s.titel, von, bis, { temp: ziel });
      if (s.haupt) temperaturen.push(ziel);       // Reihenfolge der Sorten (ein zweites Backen wie bei Cantuccini zählt nicht neu)
      ofenZ.frei = bis; ofenZ.temp = ziel; ofenZ.nr = g.nr;
      g.bereit = bis; g.i++; g.wartet = false; g.ofenBereit = undefined; g.minEnde = undefined; g.warImOfen = true;
      weiter(g);
    };
    const darf = (w) => (sperre.get(w.g.nr) || []).every((nr) => gruppen[nr].warImOfen);
    const ofenPlanen = (horizont) => {
      let etwas = false;
      for (;;) {
        const bereit = wartend.filter(darf);
        if (!bereit.length) break;
        const c = Math.max(ofenZ.frei, Math.min(...bereit.map((w) => w.bereit)));
        const warm = ofenZ.temp != null && c - ofenZ.frei <= OFEN.ausNach;
        // Kalter Ofen heizt ohnehin vor: Wer in dieser Zeit fertig wird, darf mitbewerben (die kühlere Sorte zuerst).
        const fenster = warm ? c : c + OFEN.vorheizen;
        if (fenster > horizont) break;
        const preis = (w) => (!warm ? w.g.temp : w.g.temp >= ofenZ.temp ? w.g.temp - ofenZ.temp : (ofenZ.temp - w.g.temp) * 3);
        const kand = bereit.filter((w) => w.bereit <= fenster).sort((a, b) => preis(a) - preis(b) || a.bereit - b.bereit || a.g.nr - b.g.nr);
        wartend.splice(wartend.indexOf(kand[0]), 1);
        einschieben(kand[0], warm);
        etwas = true;
      }
      return etwas;
    };

    // Person: erst die Teige von heute ansetzen, die ruhen müssen (längere Ruhe zuerst, bei ähnlicher Ruhe die kühlere Sorte –
    // so kommt sie auch zuerst in den Ofen), dann was in den Ofen soll (kühlste Temperatur zuerst), zuletzt Verzieren und
    // Teig für einen späteren Backtag – das füllt Lücken.
    const ruheDanach = (g) => { const n = g.kette[g.i + 1]; return n && n.art === 'ruhe' ? n.minuten : 0; };
    const klasse = (g) => {
      const vorOfen = g.kette.slice(g.i).some((s) => s.art === 'ofen');
      if (vorOfen && ruheDanach(g) >= 20) return 0;
      return vorOfen ? 1 : 2;
    };
    const vorrang = (a, b) => {
      const ka = klasse(a), kb = klasse(b);
      if (ka !== kb) return ka - kb;
      if (ka === 0) return Math.round(ruheDanach(b) / 30) - Math.round(ruheDanach(a) / 30) || a.temp - b.temp || a.nr - b.nr;
      if (ka === 1) return a.temp - b.temp || a.nr - b.nr;
      return a.bereit - b.bereit || a.nr - b.nr;
    };

    for (const g of gruppen) weiter(g);
    let T = t0;
    for (let schutz = 0; schutz < 10000; schutz++) {
      const offen = gruppen.filter((g) => g.i < g.kette.length && g.kette[g.i].art === 'arbeit');
      const frueh = offen.length ? Math.min(...offen.map((g) => Math.max(T, g.bereit))) : Infinity;
      if (ofenPlanen(frueh)) continue;
      if (!offen.length) break;
      const g = offen.filter((x) => Math.max(T, x.bereit) <= frueh).sort(vorrang)[0];
      const s = g.kette[g.i];
      const von = frueh, bis = von + s.minuten;
      neu('arbeit', g, s.titel, von, bis);
      T = bis; g.bereit = bis;
      // Blech für Blech: Der Ofen darf anfangen, sobald das erste Blech belegt ist.
      let j = g.i + 1, kurz = 0;
      while (j < g.kette.length && g.kette[j].art === 'ruhe' && g.kette[j].minuten <= 30) { kurz += g.kette[j].minuten; j++; }
      const naechster = g.kette[j];
      if (naechster && naechster.art === 'ofen' && naechster.durchgaenge > 1 && s.stueckarbeit) {
        g.ofenBereit = von + Math.ceil((bis - von) / naechster.durchgaenge) + kurz;
        g.minEnde = bis + kurz + naechster.jeDurchgang;
      }
      g.i++;
      weiter(g);
    }
    if (wartend.length) return null;

    bloecke.sort((a, b) => a.von - b.von || ORDNUNG[a.art] - ORDNUNG[b.art] || a.bis - b.bis);
    const haupt = bloecke.filter((b) => b.art !== 'ruhe');
    const ende = haupt.length ? Math.max(...haupt.map((b) => b.bis)) : bloecke.length ? Math.max(...bloecke.map((b) => b.bis)) : t0;
    let ofenzeit = 0, letzte = null;
    for (const b of bloecke.filter((x) => x.art === 'ofen' || x.art === 'vorheizen')) {
      ofenzeit += b.bis - b.von;
      if (letzte != null && !(b.art === 'vorheizen' && b.wie === 'kalt')) ofenzeit += Math.max(0, b.von - letzte);
      letzte = b.bis;
    }
    return { bloecke, temperaturen, runter, kalt, ende, ofenzeit, sperre };
  };

  // Muss der Ofen herunterregeln, probeweise die heißere Sorte warten lassen, bis die kühlere im Ofen war. Übernommen wird
  // das nur, wenn der Ofen dabei nicht öfter vorheizt und nicht länger läuft und der Tag höchstens UMSTELLEN_SPAETER Minuten länger dauert.
  const grund = durchspielen(new Map());
  let lauf = grund;
  for (let versuch = 0; versuch < 6 && lauf.runter.length; versuch++) {
    const { heiss, kuehl } = lauf.runter[0];
    const sperre = new Map([...lauf.sperre].map(([k, v]) => [k, [...v]]));
    sperre.set(heiss, [...(sperre.get(heiss) || []), kuehl]);
    const probe = durchspielen(sperre);
    if (!probe || probe.runter.length >= lauf.runter.length || probe.kalt > grund.kalt || probe.ofenzeit > grund.ofenzeit
      || probe.ende > grund.ende + UMSTELLEN_SPAETER) break;
    lauf = probe;
  }

  // 3. Auswerten
  const { bloecke, temperaturen, kalt, ende, ofenzeit } = lauf;
  const nachlauf = bloecke.length ? Math.max(...bloecke.map((b) => b.bis)) : t0;
  return {
    start: t0, bloecke, ende, nachlauf,
    arbeit: summe(bloecke.filter((b) => b.art === 'arbeit'), (b) => b.bis - b.von),
    ofenzeit, vorheizen: kalt, temperaturen,
    steigend: temperaturen.every((t, i) => i === 0 || t >= temperaturen[i - 1]),
    ansetzen: gruppen.filter((g) => g.teil === 'ansetzen' && g.kette.length).map((g) => g.r.name),
  };
}

// ───────── Backkalender ─────────

/**
 * Verteilt den Backplan auf Backtage.
 * plan:    [{ id, rezept, stueck, fuer?, bis?, bestellung? }]
 * o:       { heute (Pflicht), ziel ('' = Heiligabend der Saison), tage (Wochentage 0–6), minuten (Zeit je Backtag),
 *            termine ({ <id>: 'JJJJ-MM-TT' } – von Hand gelegt), ofen, gleichzeitig, start }
 * Regeln:  Reifezeit (lagerung.reife) muss bis zum Termin reichen, Haltbarkeit (lagerung.tage) darf nicht überschritten werden;
 *          innerhalb dieses Fensters so spät wie möglich, Empfindliches zuerst; volle Tage → früherer Backtag;
 *          langes Ruhen (≥ 8 Std.) → Teig am Vortag ansetzen; eigener Termin `bis` statt Zieldatum; nichts in der Vergangenheit.
 * →        { heute, ziel, limit, backtage: ['JJJJ-MM-TT'], warnungen: [text],
 *            tage: [{ datum, backtag, minuten, frei, arbeit, warnungen,
 *                     eintraege: [{ id, rezept, stueck, grund, vortag?, warnungen, fest, frist, fuer?, bis?, bestellung? }],
 *                     ansetzen: [{ id, rezept, stueck, fuer (Backtag), minuten }] }],
 *            ungeplant: [{ id, rezept, stueck, grund }] }
 */
export function kalender(plan, { heute, ziel = '', tage = [6, 0], minuten = 240, termine = {}, ofen = 'ober', gleichzeitig = 2, start = '09:00', kuehler = null } = {}) {
  const h = tagNr(heute);
  if (!Number.isFinite(h)) throw new Error('kalender(): „heute“ fehlt oder ist kein Datum');
  const s = saison(heute);
  const zielD = gueltig(ziel) ? datum(ziel) : s.heiligabend;
  const Z = tagNr(zielD);
  const limit = Number(minuten) > 0 ? Math.round(Number(minuten)) : 240;
  const wtage = new Set((Array.isArray(tage) ? tage : []).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6));
  const opt = { ofen, gleichzeitig, start, kuehler };
  const warnungen = [];
  const ungeplant = [];
  if (Z < h) warnungen.push(`Das Zieldatum (${datumText(Z)}) liegt in der Vergangenheit – wähl ein neues.`);
  if (!wtage.size) warnungen.push('Kreuz mindestens einen Backtag an – sonst kann ich nichts verteilen.');

  const posten = [];
  (Array.isArray(plan) ? plan : []).forEach((e, index) => {
    if (!e) return;
    const id = e.id ?? `#${index}`;
    const r = rezeptVon(e.rezept);
    if (!r || !r.schritte) { ungeplant.push({ id, rezept: String(e.rezept ?? ''), stueck: Number(e.stueck) || 0, grund: 'Dieses Rezept kennt Krümelwerk nicht.' }); return; }
    const stueck = stueckVon(e.stueck, r);
    const eigen = gueltig(e.bis);
    posten.push({
      e, id, index, r, stueck, eigen, F: eigen ? tagNr(e.bis) : Z,
      R: Math.max(0, Math.round(r.lagerung?.reife || 0)), H: Math.max(1, Math.round(r.lagerung?.tage || 7)),
      k: vortageAus(abschnitte(r, stueck, opt)), termin: termine && typeof termine === 'object' ? termine[id] : null,
    });
  });

  const maxF = Math.max(h, ...posten.map((p) => p.F));
  const istBacktag = (n) => wtage.has(wochentag(n));
  const backtage = [];
  for (let n = h; n <= maxF; n++) if (istBacktag(n)) backtage.push(n);

  // Belegung je Tag; die Last eines Tages ist die Dauer seines Tagesablaufs
  const belegt = new Map();
  const angesetzt = new Map();
  const cache = new Map();
  const posten2item = (p, teil) => ({ id: p.id, rezept: p.r, stueck: p.stueck, teil });
  const items = (n, plus = null, plusAnsetzen = null) => [
    ...(belegt.get(n) || []).map((p) => posten2item(p, p.k ? 'backen' : 'ganz')),
    ...(plus ? [posten2item(plus, plus.k ? 'backen' : 'ganz')] : []),
    ...(angesetzt.get(n) || []).map((p) => posten2item(p, 'ansetzen')),
    ...(plusAnsetzen ? [posten2item(plusAnsetzen, 'ansetzen')] : []),
  ];
  const last = (n, plus = null, plusAnsetzen = null) => {
    const merken = !plus && !plusAnsetzen;
    if (merken && cache.has(n)) return cache.get(n);
    const liste = items(n, plus, plusAnsetzen);
    const a = liste.length ? tagesablauf(liste, opt) : null;
    const m = a ? a.ende - a.start : 0;
    if (merken) cache.set(n, m);
    return m;
  };
  const passt = (n, p) => last(n, p) <= limit && (!p.k || !istBacktag(n - p.k) || last(n - p.k, null, p) <= limit);
  const legen = (p, n) => {
    p.tag = n;
    if (!belegt.has(n)) belegt.set(n, []);
    belegt.get(n).push(p); cache.delete(n);
    if (p.k && n - p.k >= h) {
      if (!angesetzt.has(n - p.k)) angesetzt.set(n - p.k, []);
      angesetzt.get(n - p.k).push(p); cache.delete(n - p.k);
    }
  };

  // 1. Von Hand gelegte Termine zuerst – in der Vergangenheit zählen sie nicht mehr
  const auto = [];
  for (const p of posten) {
    if (p.termin && gueltig(p.termin)) {
      const n = tagNr(p.termin);
      if (n >= h) { p.fest = true; legen(p, n); continue; }
      p.vorbei = `Dein Termin am ${datumText(n)} ist vorbei – neu eingeplant.`;
    }
    auto.push(p);
  }
  // 2. Automatisch: wer die wenigsten passenden Tage hat, wählt zuerst; dann das Empfindlichste
  for (const p of auto) {
    p.lo = Math.max(h + p.k, p.F - p.H);
    p.hi = Math.min(p.F - p.R, p.F);
    p.fenster = backtage.filter((n) => n >= p.lo && n <= p.hi);
  }
  auto.sort((a, b) => a.fenster.length - b.fenster.length || a.H - b.H || b.R - a.R || a.index - b.index);
  for (const p of auto) {
    const raus = (grund) => ungeplant.push({ id: p.id, rezept: p.r.id, stueck: p.stueck, grund, fuer: p.e.fuer, bis: p.e.bis });
    if (p.F < h) { raus(`Der Termin (${datumText(p.F)}) ist schon vorbei.`); continue; }
    const moeglich = backtage.filter((n) => n >= h + p.k && n <= p.F);
    if (!moeglich.length) {
      raus(!wtage.size ? 'Es ist noch kein Backtag angekreuzt.'
        : p.k ? `Bis ${datumText(p.F)} bleibt kein Backtag, vor dem der Teig noch ${p.k === 1 ? 'einen Tag' : `${p.k} Tage`} ruhen kann – nimm einen Backtag dazu.`
          : `Bis ${datumText(p.F)} liegt kein Backtag mehr – nimm einen Backtag dazu.`);
      continue;
    }
    let n, art;
    if (p.fenster.length) {
      const spaet = [...p.fenster].reverse();
      p.ideal = spaet[0];
      n = spaet.find((x) => passt(x, p));
      if (n != null) art = n === spaet[0] ? 'ideal' : 'frueher';
      else { n = spaet.reduce((best, x) => (last(x, p) < last(best, p) ? x : best), spaet[0]); art = 'voll'; }
    } else {
      const frueher = moeglich.filter((x) => x <= p.hi).reverse();
      if (frueher.length) { n = frueher.find((x) => passt(x, p)) ?? frueher[0]; art = 'haltbar'; }
      else { n = moeglich.find((x) => passt(x, p)) ?? moeglich[0]; art = 'reife'; }
    }
    p.art = art;
    legen(p, n);
  }

  // 3. Ausgabe
  const grund = (p) => {
    if (p.fest) return 'von dir auf diesen Tag gelegt';
    let satz;
    if (p.art === 'reife') satz = `reift ${p.R} Tage in der Dose – darum so früh wie möglich`;
    else if (p.art === 'haltbar') satz = `hält nur ${tageText(p.H)} – so spät, wie deine Backtage es erlauben`;
    else if (p.R >= 2) satz = `reift ${p.R} Tage in der Dose`;
    else if (p.H <= 14) satz = `hält nur ${tageText(p.H)} – so spät wie möglich`;
    else if (p.R === 1) satz = 'schmeckt nach einem Tag in der Dose am besten';
    else satz = `hält ${tageText(p.H)} – so frisch wie möglich`;
    if (p.art === 'frueher') satz += `; der ${datumText(p.ideal)} ist schon voll`;
    if (p.art === 'voll') satz += '; alle passenden Backtage sind schon voll';
    return satz;
  };
  const eintragAus = (p) => {
    const n = p.tag, a = p.F - n;
    const w = [];
    if (p.vorbei) w.push(p.vorbei);
    if (n > p.F) w.push(`Liegt nach ${p.eigen ? 'dem Termin' : 'dem Zieldatum'} (${datumText(p.F)}) – zu spät.`);
    else {
      if (a < p.R) w.push(`Reifezeit reicht nicht mehr ganz (${a} statt ${p.R} Tage) – schmeckt trotzdem.`);
      if (a > p.H) w.push(`Am ${datumText(p.F)} schon ${a} Tage alt – hält nur ${tageText(p.H)}. Ein späterer Backtag wäre besser.`);
    }
    if (p.k && n - p.k < h) w.push(`Der Teig muss ${p.k === 1 ? 'am Vortag' : `${p.k} Tage vorher`} angesetzt werden – dafür ist es zu spät. Nimm einen späteren Tag.`);
    const aus = { id: p.id, rezept: p.r.id, stueck: p.stueck, grund: grund(p), warnungen: w, fest: !!p.fest, frist: datum(p.F) };
    if (p.k && n - p.k >= h) aus.vortag = datum(n - p.k);
    if (p.e.fuer) aus.fuer = p.e.fuer;
    if (p.e.bis) aus.bis = p.e.bis;
    if (p.e.bestellung) aus.bestellung = p.e.bestellung;
    return aus;
  };
  const alle = [...new Set([...belegt.keys(), ...angesetzt.keys()])].sort((a, b) => a - b);
  const tageAus = alle.map((n) => {
    const liste = items(n);
    const a = liste.length ? tagesablauf(liste, opt) : null;
    const m = a ? a.ende - a.start : 0;
    const eintraege = (belegt.get(n) || []).slice().sort((x, y) => x.index - y.index).map(eintragAus);
    const ansetzen = (angesetzt.get(n) || []).slice().sort((x, y) => x.index - y.index).map((p) => ({
      id: p.id, rezept: p.r.id, stueck: p.stueck, fuer: datum(p.tag),
      minuten: summe(abschnitte(p.r, p.stueck, opt).slice(0, Math.max(0, langeRuheIndex(abschnitte(p.r, p.stueck, opt)))).filter((x) => x.art === 'arbeit'), (x) => x.minuten),
    }));
    const w = [];
    if (eintraege.length && m > limit) w.push('An diesem Tag zu viel – Backtag dazunehmen oder Menge verkleinern.');
    return { datum: datum(n), backtag: istBacktag(n), eintraege, ansetzen, minuten: m, frei: limit - m, arbeit: a ? a.arbeit : 0, warnungen: w };
  });
  return { heute: datum(h), ziel: zielD, limit, backtage: backtage.map(datum), tage: tageAus, warnungen, ungeplant };
}

// ───────── Kalenderdatei (RFC 5545) ─────────

/** Text für iCalendar maskieren: Backslash, Semikolon, Komma, Zeilenumbruch. */
export const icsText = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
const oktette = (ch) => { const c = ch.codePointAt(0); return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4; };
/** Zeile auf höchstens 75 Oktette falten (Fortsetzung beginnt mit einem Leerzeichen); Zeichen werden nie zerteilt. */
export function falten(zeile) {
  const teile = [];
  let akt = '', n = 0;
  for (const ch of zeile) {
    const b = oktette(ch);
    if (n + b > 75) { teile.push(akt); akt = ' '; n = 1; }
    akt += ch; n += b;
  }
  teile.push(akt);
  return teile.join('\r\n');
}
function stempelAus(x) {
  if (x instanceof Date && !Number.isNaN(x.getTime())) {
    return `${x.getUTCFullYear()}${pad(x.getUTCMonth() + 1)}${pad(x.getUTCDate())}T${pad(x.getUTCHours())}${pad(x.getUTCMinutes())}${pad(x.getUTCSeconds())}Z`;
  }
  if (gueltig(x)) return `${datum(x).replace(/-/g, '')}T000000Z`;
  const d = new Date(String(x ?? ''));
  return Number.isNaN(d.getTime()) ? '19700101T000000Z' : stempelAus(d);
}

/**
 * Backtage als Kalenderdatei: je Tag ein ganztägiger Termin mit den Sorten in der Beschreibung.
 * o: { name (Kalendername), stempel (DTSTAMP: Date, ISO-Zeit oder 'JJJJ-MM-TT'; Standard: heute aus dem Ergebnis) }
 */
export function alsIcs(ergebnis, { name = 'Krümelwerk – Backtage', stempel = null } = {}) {
  const dt = stempelAus(stempel ?? ergebnis.heute);
  const nameVon = (id) => REZEPT[id]?.name || id;
  const z = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Kruemelwerk//Backplan//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsText(name)}`];
  for (const t of ergebnis.tage || []) {
    if (!t.eintraege.length && !t.ansetzen.length) continue;
    const sorten = t.eintraege.map((e) => nameVon(e.rezept));
    const titel = t.eintraege.length ? `Backtag: ${[...new Set(sorten)].join(', ')}` : `Teig ansetzen: ${[...new Set(t.ansetzen.map((a) => nameVon(a.rezept)))].join(', ')}`;
    const zeilen = [];
    if (t.eintraege.length) {
      zeilen.push('Backen:');
      for (const e of t.eintraege) zeilen.push(`- ${zahl(e.stueck)} ${nameVon(e.rezept)}${e.fuer ? ` (für ${e.fuer})` : ''} – ${e.grund}`);
    }
    if (t.ansetzen.length) {
      zeilen.push('Teig ansetzen:');
      for (const a of t.ansetzen) zeilen.push(`- ${nameVon(a.rezept)} für ${datumText(a.fuer)}`);
    }
    if (t.minuten) zeilen.push(`Ungefähr ${dauer(t.minuten)} in der Küche.`);
    zeilen.push('Geplant mit Krümelwerk.');
    z.push('BEGIN:VEVENT', `UID:backtag-${t.datum}@kruemelwerk`, `DTSTAMP:${dt}`,
      `DTSTART;VALUE=DATE:${t.datum.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${plusTage(t.datum, 1).replace(/-/g, '')}`,
      `SUMMARY:${icsText(titel)}`, `DESCRIPTION:${icsText(zeilen.join('\n'))}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  z.push('END:VCALENDAR');
  return z.map(falten).join('\r\n') + '\r\n';
}

// ───────── Start-Zusammenstellungen ─────────

/**
 * Drei Vorschläge für einen leeren Backplan, aus den Rezepten zusammengestellt (je Sorte eine andere Kategorie):
 * Bunter Teller (Klassiker, einfach bis mittel), Verschenken (lange haltbar), Backen mit Kindern (kinderleicht, kurze Wartezeit).
 * → [{ id, titel, text, icon, eintraege: [{ rezept, stueck }] }]
 */
export function vorschlaege(rezepte = REZEPTE) {
  const hat = (r, t) => (r.tags || []).includes(t);
  const pos = new Map(rezepte.map((r, i) => [r.id, i]));
  const vielfalt = (liste, n) => {
    const kat = new Set(), aus = [];
    for (const r of liste) { if (kat.has(r.kategorie)) continue; kat.add(r.kategorie); aus.push(r); if (aus.length >= n) break; }
    return aus;
  };
  const teller = vielfalt(rezepte.filter((r) => r.ofen && hat(r, 'klassiker') && r.schwierigkeit <= 2)
    .sort((a, b) => a.schwierigkeit - b.schwierigkeit || pos.get(a.id) - pos.get(b.id)), 5);
  const geschenk = vielfalt(rezepte.filter((r) => r.ofen && hat(r, 'verschenken') && r.schwierigkeit <= 2 && (r.lagerung?.tage || 0) >= 21)
    .sort((a, b) => b.lagerung.tage - a.lagerung.tage || pos.get(a.id) - pos.get(b.id)), 4);
  const kinder = vielfalt(rezepte.filter((r) => r.ofen && r.kinder && hat(r, 'kinderleicht') && r.schwierigkeit === 1 && (r.zeiten?.ruhe || 0) <= 180)
    .sort((a, b) => hat(b, 'ausstecher') - hat(a, 'ausstecher') || a.zeiten.ruhe - b.zeiten.ruhe || pos.get(a.id) - pos.get(b.id)), 3);
  const aus = (id, titel, text, ic, liste, stueck) => ({ id, titel, text, icon: ic, eintraege: liste.map((r) => ({ rezept: r.id, stueck })) });
  return [
    aus('teller', 'Bunter Teller für 4', `${teller.length} Sorten, je 30 Stück – von mürbe bis würzig, für die ganze Adventszeit.`, 'plaetzchen', teller, 30),
    aus('verschenken', 'Plätzchen zum Verschenken', `${geschenk.length} Sorten, je 60 Stück – alle halten mindestens drei Wochen in der Dose.`, 'geschenk', geschenk, 60),
    aus('kinder', 'Backen mit Kindern', `${kinder.length} einfache Sorten, je 40 Stück – mit kurzen Wartezeiten und viel zum Mitmachen.`, 'kind', kinder, 40),
  ];
}
