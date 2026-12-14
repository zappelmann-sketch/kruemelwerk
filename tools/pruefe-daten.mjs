#!/usr/bin/env node
// Prüft alle Rezeptdateien in docs/js/daten/rezepte/ gegen die Stammdaten und rechnet jedes Rezept einmal durch.
// Aufruf:  node tools/pruefe-daten.mjs [rezept-id …]      (ohne Angabe: alle)
// Ergebnis: Tabelle mit Kennzahlen, darunter Fehler (müssen weg) und Hinweise (bitte ansehen). Exit-Code 1 bei Fehlern.
// Die Prüfregeln selbst stehen in docs/js/rechnen/pruefen.js – dieselben nutzt die Eingabemaske für eigene Rezepte.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const DATEN = path.resolve(HIER, '..', 'docs', 'js', 'daten');
const lade = (rel) => import(pathToFileURL(path.resolve(HIER, '..', 'docs', 'js', rel)).href);

const { rezeptPruefen } = await lade('rechnen/pruefen.js');

const ordner = path.join(DATEN, 'rezepte');
const wunsch = process.argv.slice(2);
const dateien = fs.readdirSync(ordner).filter((f) => f.endsWith('.js') && f !== 'index.js' && f !== 'alle.js').filter((f) => !wunsch.length || wunsch.includes(f.replace(/\.js$/, ''))).sort();

let fehlerGesamt = 0;
const zeilen = [];

for (const datei of dateien) {
  let r;
  try { r = (await import(pathToFileURL(path.join(ordner, datei)).href)).default; } catch (e) { console.log(`\n✗ ${datei}: lässt sich nicht laden – ${e.message}`); fehlerGesamt++; continue; }
  const id = datei.replace(/\.js$/, '');
  const { fehler, hinweise, werte } = rezeptPruefen(r, { streng: true, kennung: id });
  if (werte) {
    const n = werte.naehr;
    zeilen.push([id, r.ergibt.stueck, r.ergibt.gewicht + ' g', Math.round(n.jeStueck.kcal) + ' kcal', n.jeStueck.kh.toFixed(1) + ' g KH', (werte.abweichung * 100).toFixed(0) + ' %', werte.bleche + ' Bl.', (r.schritte || []).length + ' Schr.', werte.allergene.join(',') || '–']);
  }
  if (fehler.length || hinweise.length) {
    console.log(`\n${fehler.length ? '✗' : '•'} ${id}`);
    for (const t of fehler) console.log('   FEHLER  ' + t.text);
    for (const t of hinweise) console.log('   Hinweis ' + t.text);
  }
  fehlerGesamt += fehler.length;
}

console.log('\nRezept | Stück | je Stück | Energie | Kohlenhydrate | Bilanz | Bleche | Schritte | Allergene');
for (const z of zeilen) console.log(z.join(' | '));
console.log(`\n${dateien.length} Rezepte geprüft, ${fehlerGesamt} Fehler.`);
process.exit(fehlerGesamt ? 1 : 0);
