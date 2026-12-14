// Rechenkern ohne DOM: Mengen umrechnen und lesbar ausgeben, Platzhalter in Schritt-Texten füllen.
// Läuft im Browser und in Node (Datenprüfung, Tests).
import { ZUTATEN, MASSE, BEUGUNG, inGrundeinheit } from '../daten/zutaten.js';

// Ein fehlender oder kaputter Wert (etwa aus einer von Hand geänderten Sicherung) wird zum Strich, statt die Ansicht abstürzen zu lassen.
const de = (n, stellen = 0) => (typeof n === 'number' && Number.isFinite(n) ? n.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: stellen }) : '–');

/** 2.5 → „2½“, 0.25 → „¼“ (auf Viertel gerundet, mindestens ¼). */
export function bruch(n, schritt = 0.25) {
  const r = Math.max(schritt, Math.round(n / schritt) * schritt);
  const ganz = Math.floor(r + 1e-9);
  const rest = Math.round((r - ganz) * 4);
  const zeichen = ['', '¼', '½', '¾'][rest];
  return (ganz ? de(ganz) : '') + zeichen || '0';
}

const runden = (n, schritt) => Math.round(n / schritt) * schritt;

/** Gramm lesbar: 7,5 g · 85 g · 1,25 kg */
export function gewicht(g) {
  if (g < 4.75) return de(Math.max(0.5, runden(g, 0.5)), 1) + ' g';
  if (g < 100) return de(runden(g, 1)) + ' g';
  if (g < 995) return de(runden(g, 5)) + ' g';
  if (g < 9950) return de(runden(g, 10) / 1000, 2) + ' kg';
  return de(runden(g, 100) / 1000, 1) + ' kg';
}
export function volumen(ml) {
  if (ml < 9.5) return de(Math.max(1, runden(ml, 1))) + ' ml';
  if (ml < 100) return de(runden(ml, 5)) + ' ml';
  if (ml < 995) return de(runden(ml, 10)) + ' ml';
  return de(runden(ml, 10) / 1000, 2) + ' l';
}

// Bis zu dieser Anzahl bleibt ein Küchenmaß lesbar; darüber wird in Gramm/Milliliter angegeben.
const GRENZE = { tl: 5, el: 6, prise: 3, msp: 3, pck: 6, tr: 20 };
const SCHRITT = { tl: 0.25, el: 0.25, prise: 1, msp: 1, pck: 0.5, tr: 1 };
// So weit darf die gerundete Angabe von der gerechneten Menge abweichen (Anteil). Passt das Maß nicht, wird ein
// feineres versucht, sonst steht die Menge in Gramm da – „½ Päckchen (≈ 1,5 g)“ soll es nicht geben.
const SPIEL = { tl: 0.25, el: 0.25, pck: 0.15 };
const FEINER = { pck: ['tl', 'msp'], el: ['tl'], tl: ['msp', 'prise'], msp: ['prise'] };
const MINDEST = { el: 0.5 };          // „¼ Esslöffel“ misst niemand ab – dann lieber Teelöffel

function kuechenmass(zt, menge, mass) {
  for (const m of [mass, ...(FEINER[mass] || [])]) {
    const je = zt.mass[m];
    if (!je) continue;
    const anzahl = menge / je;
    if (anzahl > GRENZE[m] + 0.01) { if (m === mass) return null; continue; }
    const n = Math.max(SCHRITT[m], runden(anzahl, SCHRITT[m]));
    if (SPIEL[m] && Math.abs(n - anzahl) / anzahl > SPIEL[m] + 0.001) continue;
    if (n < (MINDEST[m] || 0) && FEINER[m].some((f) => zt.mass[f])) continue;
    return { m, n };
  }
  return null;
}

/**
 * Menge einer Zutat als Text.
 * @param {string} id      Zutat
 * @param {number} menge   in Grundeinheit der Zutat (g, ml oder Stück)
 * @param {object} o       { mass: bevorzugtes Küchenmaß, loeffel: Küchenmaße erlaubt, lang: Maße ausschreiben,
 *                           halb: was mit einem angebrochenen Stück zu tun ist, wenn die Zutatenzeile es anders will als die Zutat }
 * @returns {{ zahl: string, name: string, zusatz: string, n?: number, mass?: string, halb?: string }}
 *          zahl = „2½ TL“, name = „Zimt“, zusatz = „≈ 6,5 g“; n und mass nur bei Küchenmaßen; halb = Gewicht eines angebrochenen Stücks
 */
export function mengeTeile(id, menge, { mass = null, loeffel = true, lang = false, kurz = false, halb: halbTun = null } = {}) {
  const zt = ZUTATEN[id];
  if (!zt) throw new Error('Unbekannte Zutat: ' + id);
  let name = kurz && zt.kurz ? zt.kurz : zt.name;
  if (zt.einheit === 'stk') {
    let n = zt.ganz ? Math.max(1, Math.ceil(menge - 0.05)) : menge >= 10 ? Math.round(menge) : Math.max(0.5, runden(menge, 0.5));
    // Halbe Stücke nur bei kleinen Mengen: Ab 3½ wird auf ganze gerundet – so stark schwanken Eier ohnehin.
    if (n % 1 !== 0 && n > 3) n = Math.round(menge);
    const einzahl = n <= 1;
    name = kurz ? (einzahl ? zt.stueck : zt.stuecke) : (einzahl ? zt.name : zt.mehr);
    // Angebrochenes Stück: Das Gewicht nennt, was wirklich gebraucht wird – „½ Ei“ ist nur die gerundete Anzeige.
    // Wer für 20 Stück 0,2 Eier braucht, soll 10 g abwiegen, nicht die 25 g eines halben Eis.
    const halb = n % 1 !== 0 && zt.gJe > 5 ? `≈ ${gewicht(menge * zt.gJe)}` : '';
    const tun = halbTun || zt.halb;
    return { zahl: bruch(n, 0.5), name, zusatz: halb && tun ? `${halb} – ${tun}` : halb, halb };
  }
  const einheit = zt.einheit === 'ml' ? volumen : gewicht;
  const k = mass && loeffel && zt.mass && zt.mass[mass] ? kuechenmass(zt, menge, mass) : null;
  if (k) {
    const m = MASSE[k.m];
    const wort = lang || !m[2] ? (k.n <= 1 ? m[0] : m[1]) : m[2];
    return { zahl: `${bruch(k.n, SCHRITT[k.m])} ${wort}`, name, zusatz: k.m === 'prise' || k.m === 'tr' ? '' : `≈ ${einheit(menge)}`, n: k.n, mass: k.m };
  }
  return { zahl: einheit(menge), name, zusatz: '' };
}
export function mengeText(id, menge, o) { const t = mengeTeile(id, menge, o); return `${t.zahl} ${t.name}`; }

/**
 * Alle Zutatenzeilen eines Rezepts für eine Stückzahl, mit angewandten Tauschen.
 * tausch: { '<zutat>': { zu: '<zutat>', faktor: 1 } }
 * Jede Zeile: { k, z, original, gruppe, menge (Grundeinheit), gramm, mass, hinweis, halb, haftet, optional, getauscht, vorher }
 * vorher: nur bei getauschten Zeilen – die Zutat, wie das Rezept sie nennt: { z, menge (Grundeinheit), mass }
 */
export function posten(rezept, { stueck = rezept.ergibt.stueck, tausch = null } = {}) {
  const f = stueck / rezept.ergibt.stueck;
  const aus = [];
  for (const g of rezept.zutaten) {
    for (const p of g.posten) {
      const t = tausch && tausch[p.z];
      const z = t ? t.zu : p.z;
      const roh = inGrundeinheit(p.z, p.m, p.e) * f;
      const grund = roh * (t ? t.faktor ?? 1 : 1);
      const zt = ZUTATEN[z];
      if (!zt) throw new Error(`Rezept ${rezept.id}: unbekannte Zutat ${z}`);
      // Das Küchenmaß bleibt beim Tausch, wenn der Ersatz es auch kennt („1½ EL Milch“ → „1½ EL Wasser“, nicht „25 ml“).
      const mass = p.e && (!t || (zt.mass && zt.mass[p.e])) ? p.e : null;
      aus.push({
        k: p.k || p.z, z, original: p.z, gruppe: g.gruppe, menge: grund, gramm: grund * (zt.gJe ?? 1),
        mass, hinweis: p.hinweis || '', halb: t ? '' : p.halb || '', haftet: p.haftet ?? 1, optional: !!p.optional, getauscht: !!t,
        vorher: t ? { z: p.z, menge: roh, mass: p.e || null } : null,
      });
    }
  }
  return aus;
}

/** Bleche und Backdurchgänge für eine Stückzahl. */
export function bleche(rezept, stueck, { ofen = 'ober', gleichzeitig = 2 } = {}) {
  if (!rezept.ofen) return { bleche: 0, durchgaenge: 0, minuten: 0 };
  const n = Math.max(1, Math.ceil(stueck / rezept.ofen.proBlech - 0.02));
  const parallel = ofen === 'umluft' && rezept.ofen.mehrereBleche ? Math.max(1, gleichzeitig) : 1;
  const durch = Math.ceil(n / parallel);
  const [a, b] = rezept.ofen.minuten;
  return { bleche: n, durchgaenge: durch, minuten: durch * ((a + b) / 2), parallel };
}

const fahrenheit = (c) => Math.round((c * 9 / 5 + 32) / 5) * 5;
/** Temperaturangabe passend zur Ofen-Einstellung. ober = Grad für Ober-/Unterhitze laut Rezept. */
export function temperatur(rezept, { ofen = 'ober', grad = 'C' } = {}, ober = null) {
  const o = rezept.ofen || {};
  const basis = ober ?? o.ober;
  const umluft = ober != null ? ober - 20 : o.umluft ?? basis - 20;
  const g = (c) => (grad === 'F' ? `${fahrenheit(c)} °F` : `${c} °C`);
  if (ofen === 'umluft') return `${g(umluft)} Umluft`;
  if (ofen === 'gas') return ober == null && o.gas ? `Gas Stufe ${o.gas}` : `${g(basis)} (Gasherd: entsprechende Stufe)`;
  return `${g(basis)} Ober-/Unterhitze`;
}

/**
 * Die Backtemperatur des Rezepts, um einige Grad abgesenkt – für den Ofen des Nutzers („160 °C Ober-/Unterhitze“).
 * null, wo sich das nicht in Grad sagen lässt: am Gasherd (dort gibt es nur Stufen) und bei Rezepten ohne Ofen.
 */
export function temperaturKuehler(rezept, { ofen = 'ober', grad = 'C' } = {}, absenkung = 0) {
  const o = rezept.ofen;
  if (!o || ofen === 'gas' || !(o.ober > 0)) return null;
  const g = (c) => (grad === 'F' ? `${fahrenheit(c)} °F` : `${c} °C`);
  return ofen === 'umluft' ? `${g((o.umluft ?? o.ober - 20) - absenkung)} Umluft` : `${g(o.ober - absenkung)} Ober-/Unterhitze`;
}

export function backzeitText(rezept) {
  const [a, b] = rezept.ofen.minuten;
  return a === b ? `${a} Minuten` : `${a} bis ${b} Minuten`;
}

/**
 * Füllt die Platzhalter eines Schritt-Textes:
 *   {schluessel}        „210 g Butter“ (Akkusativ: „100 g braunen Zucker“)
 *   {schluessel:d}      Dativ, hinter mit/aus/zu/von/nach/bei: „mit 50 g gemahlenen Mandeln“, „mit 2 Esslöffeln Wasser“
 *   {schluessel:n}      Nominativ („100 g brauner Zucker“)   {schluessel:m}   nur die Menge
 *   {schluessel*0.5}    die Hälfte davon          {stueck}         Stückzahl
 *   {bleche}            „2 Backbleche“            {n:4}            Anzahl, die mit der Menge wächst
 *   {n:2|Rolle|Rollen}  „1 Rolle“ / „4 Rollen“ (Anzahl mit passendem Hauptwort)
 *   {temp}              Backtemperatur            {temp:160}       andere Temperatur (Ober-/Unterhitze) umgerechnet
 *   {backzeit}          „10 bis 12 Minuten“
 * kontext: { zeilen (von posten()), stueck, einstellungen }; markiere(text, art) umschließt eingesetzte Mengen (z. B. mit <b>);
 * art ist 'n' bei {n:…}, dessen Wörter aus dem Text selbst stammen (in schon maskiertem Text also nicht noch einmal maskieren).
 *
 * Getauschte Zutaten (Gesundheitsprofil): Der Satz bleibt so, wie das Rezept ihn schreibt – mit der Original-Zutat und
 * ihrer Menge –, und am Ende steht „Getauscht: Statt 1 Ei nimmst du 45 ml Milch.“ Den Ersatz in den Satz zu setzen,
 * ergäbe Unsinn wie „Verquirle 15 ml Milch mit 1 Esslöffel Milch“ oder „Nimm 45 ml Milch aus dem Kühlschrank: Eiskalt
 * verbindet sich Ei schlechter“ – der Satz spricht ja über die Eigenschaften der Original-Zutat.
 */
function mengeImText(z, menge, mass, fall, loeffel, mitHalb = true) {
  const t = mengeTeile(z, menge, { mass, loeffel, lang: true, kurz: true });
  const dativ = fall === 'd';
  const zahl = dativ && t.n > 1 ? t.zahl.replace(/löffel$/, 'löffeln') : t.zahl;
  if (fall === 'm') return zahl;
  const form = fall === 'n' ? null : BEUGUNG[t.name];
  const name = (form && form[dativ ? 1 : 0]) || t.name;
  return `${zahl} ${name}${mitHalb && t.halb ? ` (${t.halb})` : ''}`;
}

export function textFuellen(text, rezept, kontext, markiere = (s) => s) {
  const { zeilen, stueck } = kontext;
  const e = kontext.einstellungen || {};
  const f = stueck / rezept.ergibt.stueck;
  const loeffel = e.loeffel !== false;
  const tausche = [];                     // [{ von, zu }] in der Reihenfolge des Textes, ohne Doppelte
  const aus = text.replace(/\{([^}]+)\}/g, (_, inhalt) => {
    if (inhalt === 'stueck') return markiere(de(stueck));
    if (inhalt === 'backzeit') return markiere(backzeitText(rezept));
    if (inhalt === 'temp') return markiere(temperatur(rezept, e));
    if (inhalt.startsWith('temp:')) return markiere(temperatur(rezept, e, Number(inhalt.slice(5))));
    if (inhalt === 'bleche') { const n = bleche(rezept, stueck, { ofen: e.ofen, gleichzeitig: e.blecheGleichzeitig }).bleche; return markiere(n === 1 ? '1 Backblech' : n <= 4 ? `${n} Backbleche` : `die Backbleche (insgesamt ${n} Blechladungen)`); }
    if (inhalt.startsWith('n:')) {
      const [zahlText, ein, mehr] = inhalt.slice(2).split('|');
      const n = Math.max(1, Math.round(Number(zahlText) * f));
      // 'n': Die Wörter stammen aus dem Text selbst – wer ihn vorher maskiert hat, maskiert sie nicht noch einmal
      return markiere(ein ? `${de(n)} ${n === 1 ? ein : mehr || ein}` : de(n), 'n');
    }
    const m = /^([a-z0-9-]+)(?:\*([0-9.]+))?(?::([mdn]))?$/.exec(inhalt);
    if (!m) throw new Error(`Rezept ${rezept.id}: Platzhalter {${inhalt}} nicht verstanden`);
    const zeile = zeilen.find((x) => x.k === m[1]);
    if (!zeile) throw new Error(`Rezept ${rezept.id}: Platzhalter {${inhalt}} – keine Zutatenzeile „${m[1]}“`);
    const teil = m[2] ? Number(m[2]) : 1;
    const v = zeile.getauscht && zeile.vorher;
    if (v) {
      const von = markiere(mengeImText(v.z, v.menge * teil, v.mass, 'a', loeffel, false));
      const zu = markiere(mengeImText(zeile.z, zeile.menge * teil, zeile.mass, 'a', loeffel, false));
      if (!tausche.some((x) => x.von === von && x.zu === zu)) tausche.push({ von, zu });
      return markiere(mengeImText(v.z, v.menge * teil, v.mass, m[3], loeffel));
    }
    return markiere(mengeImText(zeile.z, zeile.menge * teil, zeile.mass, m[3], loeffel));
  });
  if (!tausche.length) return aus;
  const [erst, ...rest] = tausche;
  return `${aus} Getauscht: Statt ${erst.von} nimmst du ${erst.zu}${rest.map((x) => `, statt ${x.von} ${x.zu}`).join('')}.`;
}

/** Dauer lesbar: 45 Min. · 1 Std. 20 Min. · 2 Tage */
export function dauer(minuten) {
  const m = Math.round(minuten);
  if (m >= 2880) return `${de(Math.round(m / 1440))} Tage`;
  if (m < 60) return `${m} Min.`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} Std. ${r} Min.` : `${h} Std.`;
}
export const geld = (n) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
export const zahl = de;
