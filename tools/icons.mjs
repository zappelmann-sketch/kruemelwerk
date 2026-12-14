#!/usr/bin/env node
// Baut den Icon-Satz der App: docs/js/kern/icons.js (ein SVG-Sprite als Text).
// Quellen: 1. Lucide (ISC-Lizenz, https://lucide.dev) – allgemeine Symbole, einmalig nach tools/vendor/lucide/ geladen;
//          2. tools/icons-eigen.mjs – selbst gezeichnete Back-Symbole im selben Stil (24er-Raster, runde Linien).
// Aufruf:  node tools/icons.mjs        (lädt fehlende Lucide-Dateien nach und schreibt das Sprite neu)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const LAGER = path.join(HIER, 'vendor', 'lucide');
const ZIEL = path.resolve(HIER, '..', 'docs', 'js', 'kern', 'icons.js');
const VERSION = '0.468.0';

// unser Name → Name bei Lucide
const LUCIDE = {
  plaetzchen: 'cookie', plan: 'calendar-clock', korb: 'shopping-basket', wecker: 'alarm-clock', familie: 'users', herzpuls: 'heart-pulse', regler: 'sliders-horizontal',
  kreuz: 'x', haken: 'check', plus: 'plus', minus: 'minus', herz: 'heart', suche: 'search', uhr: 'clock', flamme: 'flame', euro: 'euro', teilen: 'share-2', drucken: 'printer',
  laut: 'volume-2', stumm: 'volume-x', pause: 'pause', start: 'play', stopp: 'square', rechts: 'arrow-right', links: 'arrow-left', weiter: 'chevron-right', runter: 'chevron-down',
  warnung: 'triangle-alert', info: 'info', frage: 'circle-help', stern: 'star', funkeln: 'sparkles', globus: 'globe', kamera: 'camera', barcode: 'scan-barcode', ort: 'map-pin',
  navi: 'navigation', laster: 'truck', mikro: 'mic', mond: 'moon', sonne: 'sun', kontrast: 'contrast', muell: 'trash-2', stift: 'pencil', herunter: 'download', hoch: 'upload',
  link: 'link', kopieren: 'copy', qr: 'qr-code', kalender: 'calendar', blitz: 'zap', blatt: 'leaf', wuerfel: 'dices', kind: 'baby', markt: 'store', bon: 'receipt',
  glocke: 'bell-ring', liste: 'list-checks', neu: 'refresh-cw', zurueck: 'rotate-ccw', auge: 'eye', senden: 'send', brief: 'mail', tasten: 'keyboard', handy: 'smartphone',
  zugang: 'accessibility', schrift: 'type', schild: 'shield-check', buch: 'book-open', notiz: 'notebook-pen', sprechblase: 'message-circle', feier: 'party-popper',
  orden: 'award', geschenk: 'gift', paket: 'package', aussen: 'external-link', filter: 'filter', sortieren: 'arrow-up-down', haus: 'house', person: 'user', schloss: 'lock',
  offline: 'wifi-off', vollbild: 'maximize', gut: 'circle-check', schlecht: 'circle-x', achtung: 'circle-alert', geld: 'wallet', karte: 'credit-card', schein: 'banknote',
  bild: 'image', tropfen: 'droplet', schichten: 'layers', ei: 'egg', korn: 'wheat', milch: 'milk', nuss: 'nut', zitrone: 'citrus', bonbon: 'candy',
  kuehlschrank: 'refrigerator', besteck: 'utensils', topf: 'cooking-pot', kochmuetze: 'chef-hat', schneeflocke: 'snowflake', sanduhr: 'hourglass', thermometer: 'thermometer',
  lineal: 'ruler', haende: 'hand', pinsel: 'paintbrush', tanne: 'tree-pine', timer: 'timer', lupe: 'zoom-in', menue: 'menu', ziel: 'target', rakete: 'rocket', wein: 'wine',
  gewicht: 'weight', anhang: 'paperclip', pin: 'pin', daumen: 'thumbs-up', lampe: 'lightbulb', verlauf: 'history', mehr: 'ellipsis', hand: 'pointer', karteort: 'map',
  tuer: 'door-open', luefter: 'fan', 'pfeil-hoch': 'arrow-up', 'pfeil-runter': 'arrow-down', datei: 'file-text', paragraf: 'scale', wlan: 'wifi',
  // Ernährungsweisen
  spiegelei: 'egg-fried', kornlos: 'wheat-off', feder: 'feather', hantel: 'dumbbell', knochen: 'bone', traube: 'grape', tacho: 'gauge', keim: 'sprout', salat: 'salad',
};

fs.mkdirSync(LAGER, { recursive: true });
const fehlt = [];
for (const [unser, name] of Object.entries(LUCIDE)) {
  const datei = path.join(LAGER, name + '.svg');
  if (fs.existsSync(datei)) continue;
  const antwort = await fetch(`https://cdn.jsdelivr.net/npm/lucide-static@${VERSION}/icons/${name}.svg`);
  if (!antwort.ok) { fehlt.push(`${unser} → ${name} (${antwort.status})`); continue; }
  fs.writeFileSync(datei, await antwort.text());
}

const innen = (svg) => svg.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '').trim();
const symbole = [];
for (const [unser, name] of Object.entries(LUCIDE)) {
  const datei = path.join(LAGER, name + '.svg');
  if (fs.existsSync(datei)) symbole.push([unser, innen(fs.readFileSync(datei, 'utf8'))]);
}
let eigen = {};
const eigenDatei = path.join(HIER, 'icons-eigen.mjs');
if (fs.existsSync(eigenDatei)) eigen = (await import(pathToFileURL(eigenDatei).href)).default;
for (const [name, inhalt] of Object.entries(eigen)) {
  const i = symbole.findIndex((s) => s[0] === name);
  if (i >= 0) symbole[i][1] = inhalt; else symbole.push([name, inhalt]);
}
symbole.sort((a, b) => a[0].localeCompare(b[0]));

const sprite = symbole.map(([n, inhalt]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${inhalt}</symbol>`).join('\n');
const aus = `// Automatisch erzeugt von tools/icons.mjs – nicht von Hand ändern.
// Allgemeine Symbole: Lucide ${VERSION} (ISC-Lizenz, siehe docs/vendor/LUCIDE-LICENSE.txt). Back-Symbole: eigene Zeichnungen (tools/icons-eigen.mjs).
export const ICON_NAMEN = ${JSON.stringify(symbole.map((s) => s[0]))};
export const SPRITE = \`<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
${sprite.replace(/`/g, '\\`')}
</svg>\`;
`;
fs.mkdirSync(path.dirname(ZIEL), { recursive: true });
fs.writeFileSync(ZIEL, aus, 'utf8');
console.log(`${symbole.length} Symbole geschrieben (${Object.keys(eigen).length} eigene).`);
if (fehlt.length) { console.log('Nicht gefunden bei Lucide:\n  ' + fehlt.join('\n  ')); process.exitCode = 1; }
