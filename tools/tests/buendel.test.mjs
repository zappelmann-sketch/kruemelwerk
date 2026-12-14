// Das erzeugte Rezept-Bündel (docs/js/daten/rezepte/alle.js) muss den einzelnen Rezeptdateien entsprechen –
// sonst zeigt die App einen alten Stand. Abhilfe: node tools/erzeugen.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ALLE from '../../docs/js/daten/rezepte/alle.js';
import { REZEPTE, REZEPT, EINGEBAUT } from '../../docs/js/daten/rezepte/index.js';

const ORDNER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'js', 'daten', 'rezepte');

test('das Bündel enthält jedes Rezept genau so, wie es in seiner Datei steht', async () => {
  assert.ok(ALLE.length >= 36);
  assert.equal(new Set(ALLE.map((r) => r.id)).size, ALLE.length, 'doppelte Kennung im Bündel');
  for (const r of ALLE) {
    const datei = path.join(ORDNER, `${r.id}.js`);
    assert.ok(fs.existsSync(datei), `${r.id}.js fehlt`);
    const quelle = (await import(pathToFileURL(datei).href)).default;
    assert.deepEqual(r, JSON.parse(JSON.stringify(quelle)), `${r.id}: Bündel veraltet – node tools/erzeugen.mjs`);
    assert.deepEqual(JSON.parse(JSON.stringify(quelle)), quelle, `${r.id}: Rezeptdatei enthält etwas, das keine reinen Daten sind`);
  }
});

test('der Index reicht das Bündel in derselben Reihenfolge weiter', () => {
  assert.equal(EINGEBAUT, ALLE.length);
  assert.deepEqual(REZEPTE.slice(0, EINGEBAUT).map((r) => r.id), ALLE.map((r) => r.id));
  for (const r of ALLE) assert.equal(REZEPT[r.id], r);
});
