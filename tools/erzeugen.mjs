#!/usr/bin/env node
// Schreibt die erzeugten Dateien neu:
//   docs/js/daten/rezepte/alle.js    – alle Rezepte in einer Datei, in der Reihenfolge der Liste unten (die App lädt nur diese)
//   docs/js/daten/rezepte/index.js   – REZEPTE, REZEPT, EINGEBAUT und eigeneSetzen() auf Grundlage des Bündels
// Quelle bleiben die einzelnen Dateien <id>.js: Nach jeder Änderung an einem Rezept dieses Skript laufen lassen
// (tools/tests/buendel.test.mjs schlägt sonst an).
// Aufruf: node tools/erzeugen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
  'russisch-brot', 'vollkorn-honigtaler', 'vollkorn-gewuerzschnitten', 'vollkorn-fruechtebrot-schnitten', 'vollkorn-aprikosenkissen',
  // Österreich und Schweiz
  'ischler-toertchen', 'windbaeckerei', 'basler-brunsli', 'basler-laeckerli', 'mailaenderli', 'chraebeli', 'totenbeinli',
  // Italien, Frankreich, Spanien
  'cantuccini', 'amaretti', 'ricciarelli', 'baci-di-dama', 'canestrelli', 'brutti-ma-buoni', 'cuccidati', 'savoiardi',
  'macarons', 'madeleines', 'palmiers', 'sables-bretons', 'polvorones', 'roscos-de-vino',
  // Griechenland, Orient und Nordafrika
  'kourabiedes', 'melomakarona', 'koulourakia-nistisima', 'baklava', 'maamoul', 'sekerpare', 'barazek', 'tahin-sesam-kekse', 'nan-e-nokhodchi', 'nankhatai',
  'ghriba', 'gazellenhoernchen',
  // Norden
  'pepparkakor', 'joulutorttu', 'vaniljekranse', 'brunkager', 'serinakaker', 'berlinerkranser', 'droemmar', 'havreflarn',
  'chokladbollar', 'soerur',
  // Niederlande, Britische Inseln, östliches Europa
  'kruidnoten', 'jan-hagel', 'shortbread', 'gingerbread-men', 'mince-pies', 'empire-biscuits',
  'kolaczki', 'zserbo', 'paprenjaci',
  // Amerika, Asien, Ozeanien
  'alfajores', 'schoko-crinkles', 'chocolate-chip-cookies', 'snickerdoodles', 'erdnussbutter-cookies', 'rugelach',
  'nanaimo-bars', 'hochzeitskekse', 'brigadeiros', 'nastar', 'chinesische-erdnusskekse', 'anzac-biscuits', 'melting-moments',
  // Für die Ernährungsweisen: wenig Kohlenhydrate (Nussmehl und Erythrit statt Mehl und Zucker)
  'mandel-schneekugeln', 'haselnuss-taler', 'walnuss-zimt-kugeln', 'mohn-mandel-taler', 'zitronen-mandel-plaetzchen',
  'lebkuchen-gewuerzbaellchen', 'pekan-butterkekse', 'kakao-mandel-taler', 'kakao-trueffelkugeln', 'kokos-tannenbaeumchen',
  // … viel Eiweiß (Eiweiß, Magerquark, Proteinpulver)
  'sesam-mohn-eiweisstaler', 'mandel-eiweiss-makronen', 'protein-mandelplaetzchen', 'protein-haferflocken-cookies', 'schoko-protein-taler',
  'quark-zitronen-taler', 'erdnuss-protein-cookies', 'protein-lebkuchenstangen', 'protein-zimtkugeln', 'quark-lebkuchenkugeln', 'quark-kokos-baellchen',
  // … ohne Getreide, Milch und Zucker (Nüsse, Trockenfrüchte, Honig)
  'mandel-honig-makronen', 'mandel-ahorn-taler', 'pekannuss-haeufchen', 'aprikosen-mandel-schnitten', 'schoko-walnuss-kekse',
  'kokos-dattel-konfekt', 'dattel-walnuss-kugeln', 'lebkuchen-dattelkugeln', 'haselnuss-kakao-trueffel', 'feigen-pistazien-konfekt', 'aprikosen-mandel-kugeln',
];
// Zweite Welle: Diese Rezepte entstehen gerade – sie kommen erst in den Index, wenn sie geprüft sind.
const ZURUECKGEHALTEN = new Set([]);   // Kennungen, die schon als Datei da sind, aber noch nicht in die App sollen

const vorhanden = fs.readdirSync(ORDNER).filter((f) => f.endsWith('.js') && f !== 'index.js' && f !== 'alle.js').map((f) => f.slice(0, -3));
const ids = REIHENFOLGE.filter((id) => vorhanden.includes(id) && !ZURUECKGEHALTEN.has(id));
const name = (id) => id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

// Ein Bündel statt ${ids.length} einzelner Abrufe: Die App soll auch am Handy mit langsamem Netz zügig starten.
const rezepte = [];
for (const id of ids) {
  const r = (await import(pathToFileURL(path.join(ORDNER, `${id}.js`)).href)).default;
  if (!r || r.id !== id) { console.error(`${id}.js: Kennung im Rezept (${r && r.id}) passt nicht zum Dateinamen.`); process.exit(1); }
  rezepte.push(r);
}
const buendel = `// Erzeugt von tools/erzeugen.mjs aus den einzelnen Rezeptdateien – nicht von Hand ändern.
// Quelle ist jeweils <id>.js in diesem Ordner; nach einer Änderung dort: node tools/erzeugen.mjs
export default [
${rezepte.map((r) => JSON.stringify(r)).join(',\n')},
];
`;
fs.writeFileSync(path.join(ORDNER, 'alle.js'), buendel);

const text = `// Erzeugt von tools/erzeugen.mjs – nicht von Hand ändern.
import ALLE from './alle.js';

/** Alle Rezepte in der Reihenfolge der Übersicht – dahinter die eigenen Rezepte dieses Geräts (siehe eigeneSetzen). */
export const REZEPTE = [...ALLE];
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
console.log(`rezepte/alle.js und index.js: ${ids.length} Rezepte, ${Math.round(Buffer.byteLength(buendel) / 1024)} KB`);
const fehlen = REIHENFOLGE.filter((id) => !vorhanden.includes(id));
if (fehlen.length) console.log(`  noch nicht vorhanden: ${fehlen.join(', ')}`);
const wartend = REIHENFOLGE.filter((id) => vorhanden.includes(id) && ZURUECKGEHALTEN.has(id));
if (wartend.length) console.log(`  zurückgehalten: ${wartend.join(', ')}`);
const fremd = vorhanden.filter((id) => !REIHENFOLGE.includes(id));
if (fremd.length) console.log(`  nicht in der Reihenfolge und deshalb nicht im Index: ${fremd.join(', ')}`);
if (new Set(REIHENFOLGE).size !== REIHENFOLGE.length) console.log('  Achtung: doppelte Kennung in der Reihenfolge');
