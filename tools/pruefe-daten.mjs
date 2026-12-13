#!/usr/bin/env node
// Prüft alle Rezeptdateien in docs/js/daten/rezepte/ gegen die Stammdaten und rechnet jedes Rezept einmal durch.
// Aufruf:  node tools/pruefe-daten.mjs [rezept-id …]      (ohne Angabe: alle)
// Ergebnis: Tabelle mit Kennzahlen, darunter Fehler (müssen weg) und Hinweise (bitte ansehen). Exit-Code 1 bei Fehlern.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const DATEN = path.resolve(HIER, '..', 'docs', 'js', 'daten');
const lade = (rel) => import(pathToFileURL(path.resolve(HIER, '..', 'docs', 'js', rel)).href);

const { ZUTATEN } = await lade('daten/zutaten.js');
const { KATEGORIEN, LAENDER, SCHRITTE, GERAETE } = await lade('daten/begriffe.js');
const { posten, textFuellen, bleche } = await lade('rechnen/mengen.js');
const { naehrwerte, allergene } = await lade('rechnen/naehrwerte.js');

const ordner = path.join(DATEN, 'rezepte');
const wunsch = process.argv.slice(2);
const dateien = fs.readdirSync(ordner).filter((f) => f.endsWith('.js') && f !== 'index.js').filter((f) => !wunsch.length || wunsch.includes(f.replace(/\.js$/, ''))).sort();

const PFLICHT = ['id', 'name', 'untertitel', 'land', 'kategorie', 'schwierigkeit', 'geschichte', 'ergibt', 'zeiten', 'zutaten', 'geraete', 'schritte', 'omasTipps', 'pannen', 'lagerung'];
const ANPASSUNGEN = ['glutenfrei', 'milchfrei', 'zuckerarm', 'alkoholfrei', 'eifrei'];
const TAGS = ['klassiker', 'ausstecher', 'ohne-ausstecher', 'verschenken', 'schnell', 'ohne-backen', 'kinderleicht', 'festlich', 'lange-haltbar', 'resteverwertung', 'vollkorn'];
let fehlerGesamt = 0;
const zeilen = [];

for (const datei of dateien) {
  const fehler = [], hinweise = [];
  const f = (t) => fehler.push(t), h = (t) => hinweise.push(t);
  let r;
  try { r = (await import(pathToFileURL(path.join(ordner, datei)).href)).default; } catch (e) { console.log(`\n✗ ${datei}: lässt sich nicht laden – ${e.message}`); fehlerGesamt++; continue; }
  const id = datei.replace(/\.js$/, '');
  try {
    if (!r || typeof r !== 'object') throw new Error('kein default-Export');
    for (const p of PFLICHT) if (r[p] == null) f(`Pflichtfeld fehlt: ${p}`);
    if (r.id !== id) f(`id „${r.id}“ passt nicht zum Dateinamen`);
    if (!LAENDER[r.land]) f(`unbekanntes Land ${r.land}`);
    if (!KATEGORIEN[r.kategorie]) f(`unbekannte Kategorie ${r.kategorie}`);
    if (![1, 2, 3].includes(r.schwierigkeit)) f('schwierigkeit muss 1, 2 oder 3 sein');
    if (!(r.ergibt?.stueck > 0) || !(r.ergibt?.gewicht > 0)) f('ergibt.stueck und ergibt.gewicht (g je Stück) angeben');
    if (!(r.zeiten?.arbeit > 0)) f('zeiten.arbeit (Minuten) fehlt');
    if (r.zeiten?.ruhe == null) f('zeiten.ruhe (Minuten, 0 wenn keine) fehlt');
    if ((r.geschichte || '').length < 80) h('geschichte ist sehr kurz');
    for (const t of r.tags || []) if (!TAGS.includes(t)) f(`unbekannter Tag „${t}“ (erlaubt: ${TAGS.join(', ')})`);
    for (const a of Object.keys(r.anpassung || {})) { if (!ANPASSUNGEN.includes(a)) f(`unbekannte Anpassung „${a}“`); else if (typeof r.anpassung[a].ok !== 'boolean') f(`anpassung.${a}.ok fehlt`); }

    // Ofen
    const o = r.ofen;
    if (o) {
      if (!(o.ober >= 100 && o.ober <= 250)) f('ofen.ober unplausibel');
      if (!(o.umluft >= 90 && o.umluft < o.ober)) f('ofen.umluft muss unter ofen.ober liegen');
      if (!o.gas) f('ofen.gas (Stufe als Text) fehlt');
      if (!o.schiene) f('ofen.schiene fehlt');
      if (!Array.isArray(o.minuten) || o.minuten.length !== 2 || !(o.minuten[0] > 0) || o.minuten[1] < o.minuten[0]) f('ofen.minuten = [von, bis]');
      if (!(o.proBlech > 0)) f('ofen.proBlech fehlt');
      if (typeof o.mehrereBleche !== 'boolean') f('ofen.mehrereBleche (true/false) fehlt');
      if (!o.braeunung || !(o.braeunung.stufe >= 1 && o.braeunung.stufe <= 5) || !o.braeunung.text) f('ofen.braeunung { stufe 1–5, text } fehlt');
      if (o.ober > 190) h(`Backtemperatur ${o.ober} °C liegt über 190 °C (Acrylamid-Empfehlung) – nur wenn das Gebäck es wirklich braucht`);
    } else if (!(r.tags || []).includes('ohne-backen')) f('ofen fehlt (oder Tag „ohne-backen“ setzen)');

    // Zutaten
    const schluessel = new Set();
    for (const g of r.zutaten || []) {
      if (!g.gruppe || !Array.isArray(g.posten) || !g.posten.length) { f('Zutatengruppe braucht gruppe und posten'); continue; }
      for (const p of g.posten) {
        const zt = ZUTATEN[p.z];
        if (!zt) { f(`unbekannte Zutat „${p.z}“`); continue; }
        if (!(p.m > 0)) f(`Menge fehlt bei ${p.z}`);
        if (p.e && !(zt.mass && zt.mass[p.e])) f(`Zutat ${p.z} kennt das Maß „${p.e}“ nicht (möglich: ${Object.keys(zt.mass || {}).join(', ') || 'keins'})`);
        const k = p.k || p.z;
        if (schluessel.has(k)) f(`Zutat „${k}“ kommt doppelt vor – der zweiten Zeile ein eigenes k geben`);
        schluessel.add(k);
        if (p.haftet != null && !(p.haftet > 0 && p.haftet <= 1)) f(`haftet bei ${k} muss zwischen 0 und 1 liegen`);
      }
    }

    // Geräte
    for (const g of r.geraete || []) if (!GERAETE[g]) f(`unbekanntes Gerät „${g}“`);

    // Schritte
    const benutzt = new Set();
    let backSchritte = 0;
    const z = fehler.length ? null : posten(r);
    for (const [i, s] of (r.schritte || []).entries()) {
      const wo = `Schritt ${i + 1}`;
      if (!SCHRITTE[s.art]) f(`${wo}: unbekannte art „${s.art}“`);
      if (!s.titel || !s.text) f(`${wo}: titel und text nötig`);
      if (s.text && s.text.length > 520) h(`${wo}: Text ist lang (${s.text.length} Zeichen) – lieber teilen`);
      for (const n of s.nimm || []) { if (!schluessel.has(n)) f(`${wo}: nimm „${n}“ ist keine Zutatenzeile`); benutzt.add(n); }
      for (const g of s.geraete || []) { if (!GERAETE[g]) f(`${wo}: unbekanntes Gerät „${g}“`); else if (!(r.geraete || []).includes(g)) f(`${wo}: Gerät „${g}“ fehlt in der Geräteliste des Rezepts`); }
      if (s.timer && !(s.timer.minuten > 0 && s.timer.name)) f(`${wo}: timer braucht name und minuten`);
      if (s.backen) backSchritte++;
      if (s.backen && s.art !== 'backen') f(`${wo}: backen: true nur bei art „backen“`);
      for (const m of (s.text || '').matchAll(/\{([a-z0-9-]+)(?:\*[0-9.]+)?(?::[mdn])?\}/g)) if (schluessel.has(m[1])) benutzt.add(m[1]);
      if (z) for (const feld of ['text', 'tipp', 'warnung']) if (s[feld]) { try { textFuellen(s[feld], r, { zeilen: z, stueck: r.ergibt.stueck, einstellungen: {} }); } catch (e) { f(`${wo}: ${e.message}`); } }
      if (/\d+\s?(g|kg|ml|EL|TL)\b/.test(s.text || '')) h(`${wo}: feste Mengenangabe im Text („${(s.text.match(/\d+\s?(g|kg|ml|EL|TL)\b/) || [''])[0]}“) – Platzhalter nehmen, sonst stimmt sie nach dem Umrechnen nicht`);
    }
    if (o && backSchritte !== 1) f(`genau ein Schritt braucht backen: true (gefunden: ${backSchritte})`);
    for (const k of schluessel) if (!benutzt.has(k)) h(`Zutat „${k}“ kommt in keinem Schritt vor (nimm oder Platzhalter)`);
    if ((r.schritte || []).length < 5) h('weniger als 5 Schritte – ausführlicher beschreiben');
    if ((r.omasTipps || []).length < 2) h('mindestens 2 Oma-Tipps');
    if ((r.pannen || []).length < 2) h('mindestens 2 Pannen mit Lösung');
    if (!(r.lagerung?.tage > 0) || !r.lagerung?.ort) f('lagerung.ort und lagerung.tage nötig');

    // Durchrechnen
    if (z) {
      const n = naehrwerte(r, z, r.ergibt.stueck);
      const soll = r.ergibt.stueck * r.ergibt.gewicht;
      const abw = (n.fertiggewicht - soll) / soll;
      if (Math.abs(abw) > 0.2) f(`Teigbilanz: Zutaten ergeben ${Math.round(n.fertiggewicht)} g Gebäck, angegeben sind ${r.ergibt.stueck} × ${r.ergibt.gewicht} g = ${soll} g (${(abw * 100).toFixed(0)} %)`);
      else if (Math.abs(abw) > 0.1) h(`Teigbilanz weicht ${(abw * 100).toFixed(0)} % ab (${Math.round(n.fertiggewicht)} g statt ${soll} g)`);
      const al = allergene(z).enthalten.map((a) => a.id).join(',');
      const b = o ? bleche(r, r.ergibt.stueck) : { bleche: 0 };
      zeilen.push([id, r.ergibt.stueck, r.ergibt.gewicht + ' g', Math.round(n.jeStueck.kcal) + ' kcal', n.jeStueck.kh.toFixed(1) + ' g KH', (abw * 100).toFixed(0) + ' %', b.bleche + ' Bl.', (r.schritte || []).length + ' Schr.', al || '–']);
    }
  } catch (e) { f('Abbruch: ' + e.message); }
  if (fehler.length || hinweise.length) {
    console.log(`\n${fehler.length ? '✗' : '•'} ${id}`);
    for (const t of fehler) console.log('   FEHLER  ' + t);
    for (const t of hinweise) console.log('   Hinweis ' + t);
  }
  fehlerGesamt += fehler.length;
}

console.log('\nRezept | Stück | je Stück | Energie | Kohlenhydrate | Bilanz | Bleche | Schritte | Allergene');
for (const z of zeilen) console.log(z.join(' | '));
console.log(`\n${dateien.length} Rezepte geprüft, ${fehlerGesamt} Fehler.`);
process.exit(fehlerGesamt ? 1 : 0);
