#!/usr/bin/env node
// Gibt ein Rezept so aus, wie die App es zeigt: Zutaten und Schritte mit eingesetzten Mengen – zum Gegenlesen.
// Aufruf:  node tools/lies-rezept.mjs <rezept-id> [stückzahl] [--umluft] [--gramm]
//          node tools/lies-rezept.mjs alle 20        (alle Rezepte nacheinander, hier mit 20 Stück)
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const lade = (rel) => import(pathToFileURL(path.resolve(HIER, '..', 'docs', 'js', rel)).href);
const { REZEPTE, REZEPT } = await lade('daten/rezepte/index.js');
const { posten, mengeTeile, textFuellen, bleche, temperatur, backzeitText, dauer } = await lade('rechnen/mengen.js');
const { naehrwerte } = await lade('rechnen/naehrwerte.js');

const args = process.argv.slice(2);
const schalter = args.filter((a) => a.startsWith('--'));
const [wer, wieViel] = args.filter((a) => !a.startsWith('--'));
if (!wer) { console.log('Aufruf: node tools/lies-rezept.mjs <rezept-id|alle> [stückzahl] [--umluft] [--gramm]\nRezepte: ' + REZEPTE.map((r) => r.id).join(', ')); process.exit(1); }
const einstellungen = { ofen: schalter.includes('--umluft') ? 'umluft' : 'ober', grad: 'C', blecheGleichzeitig: 2, loeffel: !schalter.includes('--gramm') };

function zeigen(r, stueck) {
  const zeilen = posten(r, { stueck });
  const n = naehrwerte(r, zeilen, stueck);
  const b = bleche(r, stueck, { ofen: einstellungen.ofen, gleichzeitig: 2 });
  console.log(`\n════ ${r.name} (${r.id}) · ${stueck} Stück · Grundrezept ${r.ergibt.stueck} ════`);
  console.log(`${r.untertitel} · Arbeit ${dauer(r.zeiten.arbeit)}, Ruhe ${dauer(r.zeiten.ruhe || 0)}${r.ofen ? ` · ${temperatur(r, einstellungen)}, ${backzeitText(r)}, ${b.bleche} Blech(e)` : ' · ohne Backen'} · ${Math.round(n.jeStueck.kcal)} kcal/Stück, ${Math.round(n.stueckgewicht)} g/Stück`);
  let gruppe = null;
  for (const p of zeilen) {
    if (p.gruppe !== gruppe) { gruppe = p.gruppe; console.log(`  [${gruppe}]`); }
    const t = mengeTeile(p.z, p.menge, { mass: p.mass, loeffel: einstellungen.loeffel, halb: p.halb });
    console.log(`    ${t.zahl} ${t.name}${t.zusatz ? ` (${t.zusatz})` : ''}${p.hinweis ? ` – ${p.hinweis}` : ''}`);
  }
  r.schritte.forEach((s, i) => {
    console.log(`  ${i + 1}. ${s.titel} [${s.art}${s.minuten ? `, ${s.minuten} Min.` : ''}${s.timer ? `, Wecker ${s.timer.minuten} Min.` : ''}${s.backen ? ', BACKEN' : ''}]`);
    console.log(`     ${textFuellen(s.text, r, { zeilen, stueck, einstellungen })}`);
    if (s.tipp) console.log(`     Tipp: ${s.tipp}`);
    if (s.warnung) console.log(`     Achtung: ${s.warnung}`);
  });
}

// Ein einzelnes Rezept kommt direkt aus seiner Datei – so lässt es sich gegenlesen, bevor der Index neu erzeugt ist.
let liste = REZEPTE;
if (wer !== 'alle') {
  try { liste = [(await lade(`daten/rezepte/${wer}.js`)).default]; } catch { liste = [REZEPT[wer]]; }
}
if (!liste[0]) { console.error(`Unbekanntes Rezept: ${wer}`); process.exit(1); }
for (const r of liste) zeigen(r, wieViel ? Number(wieViel) : r.ergibt.stueck);
