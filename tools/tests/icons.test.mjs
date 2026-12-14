// Jedes Symbol, das die App beim Namen nennt, muss es im Sprite geben – sonst bleibt an der Stelle ein leeres Kästchen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON_NAMEN, SPRITE } from '../../docs/js/kern/icons.js';
import { SCHRITTE, GERAETE } from '../../docs/js/daten/begriffe.js';

const DOCS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
const vorhanden = new Set(ICON_NAMEN);

function dateien(ordner, endungen, aus = []) {
  for (const e of fs.readdirSync(ordner, { withFileTypes: true })) {
    const p = path.join(ordner, e.name);
    if (e.isDirectory()) { if (e.name !== 'vendor') dateien(p, endungen, aus); } else if (endungen.some((x) => e.name.endsWith(x))) aus.push(p);
  }
  return aus;
}

test('Schrittarten und Geräte verweisen nur auf vorhandene Symbole', () => {
  const fehlt = [];
  for (const [k, s] of Object.entries(SCHRITTE)) if (!vorhanden.has(s.icon)) fehlt.push(`Schritt ${k} → ${s.icon}`);
  for (const [k, g] of Object.entries(GERAETE)) if (!vorhanden.has(g.icon)) fehlt.push(`Gerät ${k} → ${g.icon}`);
  assert.deepEqual(fehlt, []);
});

test('alle im Code fest genannten Symbole gibt es im Sprite', () => {
  const muster = [/\bicon\(\s*'([a-z0-9-]+)'/g, /\bicon:\s*'([a-z0-9-]+)'/g, /#i-([a-z0-9-]+)/g];
  const fehlt = new Set();
  for (const datei of dateien(DOCS, ['.js', '.html'])) {
    if (datei.endsWith(path.join('kern', 'icons.js'))) continue;
    const text = fs.readFileSync(datei, 'utf8');
    for (const re of muster) for (const m of text.matchAll(re)) if (!vorhanden.has(m[1])) fehlt.add(`${path.relative(DOCS, datei).replace(/\\/g, '/')}: ${m[1]}`);
  }
  assert.deepEqual([...fehlt].sort(), []);
});

test('das Sprite ist sauber aufgebaut', () => {
  assert.equal(new Set(ICON_NAMEN).size, ICON_NAMEN.length, 'kein Name doppelt');
  for (const n of ICON_NAMEN) assert.ok(SPRITE.includes(`<symbol id="i-${n}" viewBox="0 0 24 24">`), `Symbol ${n} fehlt im Sprite`);
  assert.ok(!/<script|on[a-z]+=|javascript:/i.test(SPRITE), 'kein ausführbarer Inhalt im Sprite');
});
