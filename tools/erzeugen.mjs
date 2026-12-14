#!/usr/bin/env node
// Schreibt die erzeugten Dateien neu:
//   docs/js/daten/rezepte/index.js   – bündelt alle Rezeptdateien des Ordners in einer festen Reihenfolge
// Aufruf: node tools/erzeugen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ORDNER = path.resolve(HIER, '..', 'docs', 'js', 'daten', 'rezepte');

// Reihenfolge der Übersicht: erst die Klassiker, dann durch die Gebäckarten, zum Schluss die Reise um die Welt.
const WUNSCH = [
  'vanillekipferl', 'zimtsterne', 'butterplaetzchen', 'elisenlebkuchen', 'spritzgebaeck', 'kokosmakronen',
  'spitzbuben', 'nussecken', 'aachener-printen', 'engelsaugen', 'spekulatius', 'bethmaennchen',
  'schwarz-weiss-gebaeck', 'heidesand', 'haselnussmakronen', 'honiglebkuchen', 'pfeffernuesse', 'dominosteine',
  'mandelhoernchen', 'florentiner', 'springerle', 'stollenkonfekt', 'haferflockenplaetzchen', 'basler-brunsli',
  'cantuccini', 'amaretti', 'kourabiedes', 'melomakarona', 'baklava', 'maamoul', 'pepparkakor', 'joulutorttu',
  'kruidnoten', 'shortbread', 'alfajores', 'schoko-crinkles',
];

const vorhanden = fs.readdirSync(ORDNER).filter((f) => f.endsWith('.js') && f !== 'index.js').map((f) => f.slice(0, -3));
const ids = [...WUNSCH.filter((id) => vorhanden.includes(id)), ...vorhanden.filter((id) => !WUNSCH.includes(id)).sort()];
const name = (id) => id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

const text = `// Erzeugt von tools/erzeugen.mjs – nicht von Hand ändern.
${ids.map((id) => `import ${name(id)} from './${id}.js';`).join('\n')}

/** Alle Rezepte in der Reihenfolge der Übersicht. */
export const REZEPTE = [${ids.map(name).join(', ')}];
/** Rezept zu einer Kennung. Ohne geerbte Namen: REZEPT['constructor'] ist undefined, auch wenn eine Sicherung so etwas enthält. */
export const REZEPT = Object.assign(Object.create(null), Object.fromEntries(REZEPTE.map((r) => [r.id, r])));
`;
fs.writeFileSync(path.join(ORDNER, 'index.js'), text);
console.log(`rezepte/index.js: ${ids.length} Rezepte`);
const fehlen = WUNSCH.filter((id) => !vorhanden.includes(id));
if (fehlen.length) console.log(`  noch nicht vorhanden: ${fehlen.join(', ')}`);
