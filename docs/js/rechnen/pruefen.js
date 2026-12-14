// Prüft ein Rezept gegen die Stammdaten und rechnet es einmal durch – ohne DOM, läuft im Browser und in Node.
// Zwei Nutzer: tools/pruefe-daten.mjs (streng: die eingebauten Rezepte müssen vollständig sein) und die Eingabemaske für
// eigene Rezepte (nachsichtig: Geschichte, Omas Tricks und Pannenhilfe dürfen fehlen, das Stückgewicht wird berechnet).
import { ZUTATEN } from '../daten/zutaten.js';
import { KATEGORIEN, LAENDER, SCHRITTE, GERAETE } from '../daten/begriffe.js';
import { posten, textFuellen, bleche } from './mengen.js';
import { naehrwerte, allergene } from './naehrwerte.js';

export const TAGS = ['klassiker', 'ausstecher', 'ohne-ausstecher', 'verschenken', 'schnell', 'ohne-backen', 'kinderleicht', 'festlich', 'lange-haltbar', 'resteverwertung', 'vollkorn'];
export const ANPASSUNGEN = ['glutenfrei', 'milchfrei', 'zuckerarm', 'alkoholfrei', 'eifrei', 'nussmehl', 'vollkorn', 'natursuess', 'olivenoel'];
const PFLICHT = ['id', 'name', 'untertitel', 'land', 'kategorie', 'schwierigkeit', 'geschichte', 'ergibt', 'zeiten', 'zutaten', 'geraete', 'schritte', 'omasTipps', 'pannen', 'lagerung'];
const PFLICHT_EIGEN = ['id', 'name', 'land', 'kategorie', 'schwierigkeit', 'ergibt', 'zeiten', 'zutaten', 'geraete', 'schritte', 'lagerung'];

/** Feste Mengenangabe in einem Schritt-Text („100 g“): Sie stimmt nach dem Umrechnen auf eine andere Stückzahl nicht mehr. */
export const FESTE_MENGE = /\d+\s?(g|kg|ml|EL|TL)\b/;
/** Platzhalter, die eine Zutatenzeile nennen: {butter}, {mehl*0.5}, {zucker:d} */
// Nachschlagen ohne geerbte Namen: „constructor“ ist weder ein Land noch eine Zutat.
const hat = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const ZUTAT_IM_TEXT = /\{([a-z0-9-]+)(?:\*[0-9.]+)?(?::[mdn])?\}/g;

/**
 * Prüft ein Rezept.
 * optionen: streng (Vorgabe true) – alle Pflichtfelder und die Teigbilanz der eingebauten Rezepte; kennung – erwartete id (Dateiname)
 * → { fehler: [{ feld, text }], hinweise: [{ feld, text }], werte }
 *   feld = Pfad im Rezept („name“, „ofen.ober“, „zutaten.0.2.m“, „schritte.3.text“), damit eine Maske zum Feld springen kann.
 *   werte = null oder { naehr, soll, abweichung, allergene: [Kürzel], bleche } – nur wenn sich das Rezept durchrechnen ließ.
 */
export function rezeptPruefen(r, { streng = true, kennung = null } = {}) {
  const fehler = [], hinweise = [];
  const f = (feld, text) => fehler.push({ feld, text }), h = (feld, text) => hinweise.push({ feld, text });
  let werte = null;
  try {
    if (!r || typeof r !== 'object') throw new Error('kein Rezept (default-Export fehlt)');
    for (const p of streng ? PFLICHT : PFLICHT_EIGEN) if (r[p] == null) f(p, `Pflichtfeld fehlt: ${p}`);
    if (kennung != null && r.id !== kennung) f('id', `id „${r.id}“ passt nicht zum Dateinamen`);
    if (r.name != null && !String(r.name).trim()) f('name', 'Das Rezept braucht einen Namen.');
    if (!hat(LAENDER, r.land)) f('land', `Unbekanntes Land „${r.land}“.`);
    if (!hat(KATEGORIEN, r.kategorie)) f('kategorie', `Unbekannte Kategorie „${r.kategorie}“.`);
    if (![1, 2, 3].includes(r.schwierigkeit)) f('schwierigkeit', 'Die Schwierigkeit muss 1, 2 oder 3 sein.');
    if (!(r.ergibt?.stueck > 0)) f('ergibt.stueck', 'Gib an, wie viele Stück das Rezept ergibt.');
    if (streng && !(r.ergibt?.gewicht > 0)) f('ergibt.gewicht', 'ergibt.gewicht (Gramm je Stück) fehlt.');
    if (!(r.zeiten?.arbeit > 0)) f('zeiten.arbeit', 'Die Arbeitszeit in Minuten fehlt.');
    if (r.zeiten?.ruhe == null) f('zeiten.ruhe', 'zeiten.ruhe (Minuten, 0 wenn keine) fehlt.');
    if (streng && (r.geschichte || '').length < 80) h('geschichte', 'Die Geschichte ist sehr kurz.');
    for (const t of r.tags || []) if (!TAGS.includes(t)) f('tags', `Unbekannter Tag „${t}“ (erlaubt: ${TAGS.join(', ')}).`);
    for (const a of Object.keys(r.anpassung || {})) {
      if (!ANPASSUNGEN.includes(a)) f('anpassung', `Unbekannte Anpassung „${a}“.`);
      else if (typeof r.anpassung[a]?.ok !== 'boolean') f('anpassung', `anpassung.${a}.ok fehlt.`);
    }

    // Ofen
    const o = r.ofen;
    if (o) {
      if (!(o.ober >= 100 && o.ober <= 250)) f('ofen.ober', 'Die Backtemperatur für Ober-/Unterhitze muss zwischen 100 und 250 °C liegen.');
      if (!(o.umluft >= 90 && o.umluft < o.ober)) f('ofen.umluft', 'Die Umluft-Temperatur muss mindestens 90 °C betragen und unter der für Ober-/Unterhitze liegen.');
      if (!o.gas) f('ofen.gas', 'Die Gasstufe (als Text) fehlt.');
      if (!o.schiene) f('ofen.schiene', 'Die Schiene im Ofen fehlt.');
      if (!Array.isArray(o.minuten) || o.minuten.length !== 2 || !(o.minuten[0] > 0) || !(o.minuten[1] >= o.minuten[0])) f('ofen.minuten', 'Die Backzeit braucht zwei Werte in Minuten: von und bis (bis nicht kleiner als von).');
      if (!(o.proBlech > 0)) f('ofen.proBlech', 'Gib an, wie viele Stück auf ein Blech passen.');
      if (typeof o.mehrereBleche !== 'boolean') f('ofen.mehrereBleche', 'ofen.mehrereBleche (true/false) fehlt.');
      if (!o.braeunung || !(o.braeunung.stufe >= 1 && o.braeunung.stufe <= 5) || (streng && !o.braeunung.text)) f('ofen.braeunung', 'ofen.braeunung { stufe 1–5, text } fehlt.');
      if (o.ober > 190) h('ofen.ober', `Backtemperatur ${o.ober} °C liegt über 190 °C (Acrylamid-Empfehlung) – nur wenn das Gebäck es wirklich braucht.`);
    } else if (streng && !(r.tags || []).includes('ohne-backen')) f('ofen', 'ofen fehlt (oder Tag „ohne-backen“ setzen)');

    // Zutaten
    const schluessel = new Set();
    const nameVon = new Map();
    for (const [gi, g] of (Array.isArray(r.zutaten) ? r.zutaten : []).entries()) {
      if (!g || (streng && !g.gruppe) || !Array.isArray(g.posten) || !g.posten.length) { f(`zutaten.${gi}`, 'Eine Zutatengruppe braucht einen Namen (gruppe) und mindestens eine Zutat (posten).'); continue; }
      for (const [pi, p] of g.posten.entries()) {
        const wo = `zutaten.${gi}.${pi}`;
        const zt = p && hat(ZUTATEN, p.z) ? ZUTATEN[p.z] : null;
        if (!zt) { f(wo, `Unbekannte Zutat „${p && p.z}“.`); continue; }
        if (!(p.m > 0)) f(`${wo}.m`, `Bei „${zt.name}“ fehlt die Menge.`);
        if (p.e && !(zt.mass && zt.mass[p.e])) f(`${wo}.e`, `„${zt.name}“ kennt das Maß „${p.e}“ nicht (möglich: ${Object.keys(zt.mass || {}).join(', ') || 'keins'}).`);
        const k = p.k || p.z;
        if (schluessel.has(k)) f(wo, `Zutat „${k}“ kommt doppelt vor – der zweiten Zeile ein eigenes k geben.`);
        schluessel.add(k);
        nameVon.set(k, zt.kurz || zt.name);
        if (p.haftet != null && !(p.haftet > 0 && p.haftet <= 1)) f(wo, `haftet bei „${k}“ muss zwischen 0 und 1 liegen.`);
      }
    }
    if (r.zutaten != null && !schluessel.size) f('zutaten', 'Das Rezept braucht mindestens eine Zutat.');

    // Geräte
    for (const g of r.geraete || []) if (!hat(GERAETE, g)) f('geraete', `Unbekanntes Gerät „${g}“.`);

    // Schritte
    const benutzt = new Set();
    let backSchritte = 0;
    const sauber = !fehler.length;
    let z = null;
    if (sauber) z = posten(r);
    else { try { if (r.ergibt?.stueck > 0 && schluessel.size) z = posten(r); } catch { z = null; } }   // Platzhalter trotzdem prüfen, wenn es geht
    for (const [i, s] of (Array.isArray(r.schritte) ? r.schritte : []).entries()) {
      const wo = `Schritt ${i + 1}`, feld = `schritte.${i}`;
      if (!s || typeof s !== 'object') { f(feld, `${wo} ist leer.`); continue; }
      if (!hat(SCHRITTE, s.art)) f(`${feld}.art`, `${wo}: unbekannte Art „${s.art}“.`);
      if (!s.titel || !s.text) f(`${feld}.text`, `${wo}: Überschrift und Text sind nötig.`);
      if (s.text && s.text.length > 520) h(`${feld}.text`, `${wo}: Der Text ist lang (${s.text.length} Zeichen) – lieber in zwei Schritte teilen.`);
      for (const n of s.nimm || []) { if (!schluessel.has(n)) f(`${feld}.nimm`, `${wo}: nimm „${n}“ ist keine Zutatenzeile.`); benutzt.add(n); }
      for (const g of s.geraete || []) {
        if (!hat(GERAETE, g)) f(`${feld}.geraete`, `${wo}: unbekanntes Gerät „${g}“.`);
        else if (!(r.geraete || []).includes(g)) f(`${feld}.geraete`, `${wo}: Gerät „${g}“ fehlt in der Geräteliste des Rezepts.`);
      }
      if (s.timer && !(s.timer.minuten > 0 && s.timer.name)) f(`${feld}.timer`, `${wo}: Der Wecker braucht einen Namen und Minuten.`);
      if (s.backen) backSchritte++;
      if (s.backen && s.art !== 'backen') f(`${feld}.art`, `${wo}: backen: true nur bei art „backen“.`);
      for (const m of (s.text || '').matchAll(ZUTAT_IM_TEXT)) if (schluessel.has(m[1])) benutzt.add(m[1]);
      if (z) {
        // Tipp und Warnung zeigt die App wörtlich an – ein Platzhalter stünde dort als {butter} auf dem Bildschirm
        for (const teil of ['tipp', 'warnung']) {
          if (s[teil] && /\{[^{}]+\}/.test(s[teil])) f(`${feld}.${teil}`, `${wo}: Mengen-Platzhalter gehören nur in den Text des Schritts – ${teil === 'tipp' ? 'den Tipp' : 'die Warnung'} zeigt die App wörtlich an.`);
        }
        const ofenlos = !r.ofen && s.text ? /\{(?:temp|backzeit|bleche)\b[^{}]*\}/.exec(s.text) : null;
        if (ofenlos) f(`${feld}.text`, `${wo}: ${ofenlos[0]} braucht Backangaben – dieses Rezept kommt aber ohne Ofen aus.`);
        else if (s.text) {
          try { textFuellen(s.text, r, { zeilen: z, stueck: r.ergibt.stueck, einstellungen: {} }); } catch (e) { f(`${feld}.text`, `${wo}: ${String(e.message).replace(/^Rezept [^:]*: /, '')}`); }
        }
      }
      const fest = FESTE_MENGE.exec(s.text || '');
      if (fest) h(`${feld}.text`, `${wo}: feste Mengenangabe im Text („${fest[0]}“) – Platzhalter nehmen, sonst stimmt sie nach dem Umrechnen nicht.`);
    }
    if (r.schritte != null && !(Array.isArray(r.schritte) && r.schritte.length)) f('schritte', 'Das Rezept braucht mindestens einen Arbeitsschritt.');
    else if (o && backSchritte !== 1) {
      f('schritte', streng ? `Genau ein Schritt braucht backen: true (gefunden: ${backSchritte}).`
        : 'Das Rezept wird gebacken, aber kein Schritt hat die Art „Backen“. Lege einen Backschritt an oder schalte „Wird gebacken“ aus.');
    }
    const unbenutzt = [...schluessel].filter((k) => !benutzt.has(k));
    if (streng) for (const k of unbenutzt) h('zutaten', `Zutat „${k}“ kommt in keinem Schritt vor (nimm oder Platzhalter).`);
    else if (unbenutzt.length) h('schritte', `In keinem Schritt als Menge genannt: ${unbenutzt.map((k) => nameVon.get(k) || k).join(', ')}. Mit „Menge einfügen“ steht die Menge im Text und rechnet sich mit um.`);
    if (streng) {
      if ((r.schritte || []).length < 5) h('schritte', 'Weniger als 5 Schritte – ausführlicher beschreiben.');
      if ((r.omasTipps || []).length < 2) h('omasTipps', 'Mindestens 2 Oma-Tipps.');
      if ((r.pannen || []).length < 2) h('pannen', 'Mindestens 2 Pannen mit Lösung.');
    }
    if (!(r.lagerung?.tage > 0) || !r.lagerung?.ort) f('lagerung', 'Zum Aufbewahren fehlen Ort und Tage (lagerung.ort, lagerung.tage).');

    // Durchrechnen
    if (z && sauber) {
      const n = naehrwerte(r, z, r.ergibt.stueck);
      const soll = r.ergibt.stueck * r.ergibt.gewicht;
      const abw = (n.fertiggewicht - soll) / soll;
      if (streng) {
        if (Math.abs(abw) > 0.2) f('ergibt.gewicht', `Teigbilanz: Zutaten ergeben ${Math.round(n.fertiggewicht)} g Gebäck, angegeben sind ${r.ergibt.stueck} × ${r.ergibt.gewicht} g = ${soll} g (${(abw * 100).toFixed(0)} %)`);
        else if (Math.abs(abw) > 0.1) h('ergibt.gewicht', `Teigbilanz weicht ${(abw * 100).toFixed(0)} % ab (${Math.round(n.fertiggewicht)} g statt ${soll} g)`);
      }
      werte = { naehr: n, soll, abweichung: abw, allergene: allergene(z).enthalten.map((a) => a.id), bleche: o ? bleche(r, r.ergibt.stueck).bleche : 0 };
    }
  } catch (e) { f('', 'Abbruch: ' + e.message); }
  return { fehler, hinweise, werte };
}
