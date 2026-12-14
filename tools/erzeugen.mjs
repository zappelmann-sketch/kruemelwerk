#!/usr/bin/env node
// Schreibt die erzeugten Dateien neu:
//   docs/js/daten/rezepte/index.js   – bündelt die Rezeptdateien in der Reihenfolge der Liste unten
// Aufruf: node tools/erzeugen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const ORDNER = path.resolve(HIER, '..', 'docs', 'js', 'daten', 'rezepte');

// Reihenfolge der Übersicht: erst die deutschen Klassiker, dann Österreich und die Schweiz, danach die Reise um die Welt.
// In den Index kommen genau die Rezepte dieser Liste – eine neue Rezeptdatei wird erst sichtbar, wenn ihre Kennung hier steht
// (und `node tools/pruefe-daten.mjs` sie ohne Fehler durchlässt).
const REIHENFOLGE = [
  // Deutschland
  'vanillekipferl', 'zimtsterne', 'butterplaetzchen', 'elisenlebkuchen', 'spritzgebaeck', 'kokosmakronen',
  'spitzbuben', 'nussecken', 'aachener-printen', 'engelsaugen', 'spekulatius', 'bethmaennchen',
  'schwarz-weiss-gebaeck', 'heidesand', 'haselnussmakronen', 'honiglebkuchen', 'pfeffernuesse', 'dominosteine',
  'mandelhoernchen', 'florentiner', 'springerle', 'stollenkonfekt', 'haferflockenplaetzchen',
  'terrassenplaetzchen', 'baerentatzen', 'schwaebische-butter-s', 'nougat-taler', 'berliner-brot', 'magenbrot',
  'nussstangen', 'wespennester', 'zitronenherzen', 'schneefloeckchen', 'vanillebrezeln', 'schokoladenbrot',
  'dattelmakronen', 'ochsenaugen', 'frankfurter-brenten', 'marzipankartoffeln', 'rumkugeln', 'mandelsplitter',
  // Österreich und Schweiz
  'ischler-toertchen', 'windbaeckerei', 'basler-brunsli', 'basler-laeckerli', 'mailaenderli', 'chraebeli', 'totenbeinli',
  // Italien, Frankreich, Spanien
  'cantuccini', 'amaretti', 'ricciarelli', 'baci-di-dama', 'canestrelli', 'brutti-ma-buoni', 'cuccidati',
  'macarons', 'madeleines', 'palmiers', 'sables-bretons', 'polvorones',
  // Griechenland, Orient und Nordafrika
  'kourabiedes', 'melomakarona', 'baklava', 'maamoul', 'sekerpare', 'barazek', 'nan-e-nokhodchi', 'nankhatai',
  'ghriba', 'gazellenhoernchen',
  // Norden
  'pepparkakor', 'joulutorttu', 'vaniljekranse', 'brunkager', 'serinakaker', 'berlinerkranser', 'droemmar', 'havreflarn',
  'chokladbollar', 'soerur',
  // Niederlande, Britische Inseln, östliches Europa
  'kruidnoten', 'jan-hagel', 'shortbread', 'gingerbread-men', 'mince-pies', 'empire-biscuits',
  'kolaczki', 'zserbo', 'paprenjaci',
  // Amerika, Asien, Ozeanien
  'alfajores', 'schoko-crinkles', 'chocolate-chip-cookies', 'snickerdoodles', 'erdnussbutter-cookies', 'rugelach',
  'nanaimo-bars', 'hochzeitskekse', 'brigadeiros', 'nastar', 'anzac-biscuits', 'melting-moments',
];
// Zweite Welle: Diese Rezepte entstehen gerade – sie kommen erst in den Index, wenn sie geprüft sind.
const ZURUECKGEHALTEN = new Set([
  'polvorones', 'ghriba', 'gazellenhoernchen', 'soerur', 'kolaczki', 'zserbo', 'paprenjaci', 'nastar', 'anzac-biscuits', 'melting-moments',
]);

const vorhanden = fs.readdirSync(ORDNER).filter((f) => f.endsWith('.js') && f !== 'index.js').map((f) => f.slice(0, -3));
const ids = REIHENFOLGE.filter((id) => vorhanden.includes(id) && !ZURUECKGEHALTEN.has(id));
const name = (id) => id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

const text = `// Erzeugt von tools/erzeugen.mjs – nicht von Hand ändern.
${ids.map((id) => `import ${name(id)} from './${id}.js';`).join('\n')}

/** Alle Rezepte in der Reihenfolge der Übersicht – dahinter die eigenen Rezepte dieses Geräts (siehe eigeneSetzen). */
export const REZEPTE = [${ids.map(name).join(', ')}];
/** Rezept zu einer Kennung. Ohne geerbte Namen: REZEPT['constructor'] ist undefined, auch wenn eine Sicherung so etwas enthält. */
export const REZEPT = Object.assign(Object.create(null), Object.fromEntries(REZEPTE.map((r) => [r.id, r])));
/** So viele Rezepte bringt die App mit. */
export const EINGEBAUT = REZEPTE.length;

/**
 * Hängt die eigenen Rezepte dieses Geräts hinter die eingebauten und nimmt die bisherigen heraus (kern/eigene.js ruft das
 * beim Start und nach jeder Änderung auf). Eingebaute Rezepte lassen sich so nicht überschreiben.
 */
export function eigeneSetzen(liste) {
  for (const r of REZEPTE.splice(EINGEBAUT)) delete REZEPT[r.id];
  for (const r of liste || []) {
    if (!r || typeof r.id !== 'string' || !r.id.startsWith('mein-') || r.id in REZEPT) continue;
    REZEPTE.push(r);
    REZEPT[r.id] = r;
  }
}
`;
fs.writeFileSync(path.join(ORDNER, 'index.js'), text);
console.log(`rezepte/index.js: ${ids.length} Rezepte`);
const fehlen = REIHENFOLGE.filter((id) => !vorhanden.includes(id));
if (fehlen.length) console.log(`  noch nicht vorhanden: ${fehlen.join(', ')}`);
const wartend = REIHENFOLGE.filter((id) => vorhanden.includes(id) && ZURUECKGEHALTEN.has(id));
if (wartend.length) console.log(`  zurückgehalten: ${wartend.join(', ')}`);
const fremd = vorhanden.filter((id) => !REIHENFOLGE.includes(id));
if (fremd.length) console.log(`  nicht in der Reihenfolge und deshalb nicht im Index: ${fremd.join(', ')}`);
if (new Set(REIHENFOLGE).size !== REIHENFOLGE.length) console.log('  Achtung: doppelte Kennung in der Reihenfolge');
