// Rezeptbilder und ihre Nachweise: Jedes Bild ist ein frei lizenziertes Foto oder – wo es keines gab – ein mit KI erzeugtes,
// realistisches Bild, das als solches gekennzeichnet ist. Gezeichnete Bilder gibt es nicht; alle Bilder liegen als WebP vor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { REZEPTE, EINGEBAUT } from '../../docs/js/daten/rezepte/index.js';
import { BILDER } from '../../docs/js/daten/bildnachweise.js';

const ordner = fileURLToPath(new URL('../../docs/bilder/rezepte/', import.meta.url));
const gibt = (name) => fs.existsSync(ordner + name);
const eingebaut = REZEPTE.slice(0, EINGEBAUT);

// Für diese Sorten gab es kein frei lizenziertes Foto ohne Menschen und Marken. Bis ihr Bild da ist, zeigt die App das
// Plätzchen-Zeichen. Die Liste darf nur schrumpfen: Wer hier steht, hat kein Bild – und sonst fehlt keinem Rezept eines.
const NOCH_OHNE_BILD = new Set([
  'baerentatzen', 'schwaebische-butter-s', 'nougat-taler', 'nussstangen', 'zitronenherzen', 'schneefloeckchen', 'vanillebrezeln',
  'schokoladenbrot', 'dattelmakronen', 'ochsenaugen', 'mandelsplitter', 'totenbeinli', 'ricciarelli', 'brutti-ma-buoni',
  'berlinerkranser', 'soerur', 'jan-hagel', 'empire-biscuits', 'paprenjaci',
]);

test('jedes Rezept hat ein Bild mit Nachweis und Alternativtext – bis auf die bekannte Lücke', () => {
  for (const r of eingebaut) {
    const b = BILDER[r.id];
    if (NOCH_OHNE_BILD.has(r.id)) {
      assert.ok(!b, `${r.id}: hat jetzt ein Bild – aus NOCH_OHNE_BILD streichen`);
      for (const s of ['', '-k']) assert.ok(!gibt(`${r.id}${s}.webp`), `${r.id}${s}.webp liegt ohne Nachweis im Ordner`);
      continue;
    }
    assert.ok(b, `${r.id}: kein Bildnachweis`);
    assert.ok(typeof b.alt === 'string' && b.alt.length > 15, `${r.id}: Alternativtext fehlt`);
    assert.ok(b.lizenz, `${r.id}: Lizenz fehlt`);
    assert.ok(b.urheber, `${r.id}: Urheber fehlt`);
    if (!b.ki) assert.ok(b.lizenzUrl && b.quelle, `${r.id}: Lizenzadresse oder Quelle fehlt`);
    for (const s of ['', '-k']) assert.ok(gibt(`${r.id}${s}.webp`), `${r.id}${s}.webp fehlt`);
  }
  for (const id of NOCH_OHNE_BILD) assert.ok(eingebaut.some((r) => r.id === id), `${id}: steht in NOCH_OHNE_BILD, ist aber kein Rezept`);
});

test('im Bildordner liegen nur WebP-Bilder, und zu jedem gehört ein Nachweis', () => {
  for (const datei of fs.readdirSync(ordner)) {
    const treffer = /^(.+?)(-k)?\.webp$/.exec(datei);
    assert.ok(treffer, `${datei}: nur WebP-Bilder sind erlaubt, keine Zeichnungen`);
    assert.ok(BILDER[treffer[1]], `${datei}: kein Nachweis`);
  }
});

test('mit KI erzeugte Bilder sind als solche ausgewiesen', () => {
  for (const [id, b] of Object.entries(BILDER)) {
    assert.ok(!('zeichnung' in b), `${id}: gezeichnete Bilder gibt es nicht`);
    if (!b.ki) {
      assert.notEqual(b.lizenz, 'KI-generiert', `${id}: Lizenz „KI-generiert“ ohne Kennzeichen ki`);
      continue;
    }
    assert.equal(b.lizenz, 'KI-generiert', `${id}: KI-Bild ohne passende Lizenzangabe`);
    assert.ok(b.urheber && b.titel, `${id}: Werkzeug oder Titel fehlt`);
    assert.ok(REZEPTE.some((r) => r.id === id), `${id}: KI-Bild ohne Rezept`);
  }
});
