// Auswahl je Ernährungsweise: Wer eine Ernährungsweise einschaltet, soll genug Rezepte finden, die ohne Tausch und ohne
// Unsicherheit passen. Die Zahl ist eine Zusage der Sammlung (vierter Auftrag) – fällt ein Rezept durch eine Änderung an
// Zutaten oder Schwellen heraus, meldet sich dieser Test.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { REZEPTE, EINGEBAUT } from '../../docs/js/daten/rezepte/index.js';
import { PROFILE } from '../../docs/js/daten/profile.js';
import { ZUTATEN } from '../../docs/js/daten/zutaten.js';
import { bewerten } from '../../docs/js/rechnen/eignung.js';

const MINDESTENS = 10;
const weisen = PROFILE.filter((p) => p.gruppe === 'ernaehrung');
const eingebaut = REZEPTE.slice(0, EINGEBAUT);

describe('Auswahl je Ernährungsweise', () => {
  test('es gibt zehn Ernährungsweisen', () => assert.equal(weisen.length, 10));

  for (const w of weisen) {
    test(`${w.id}: mindestens ${MINDESTENS} Rezepte passen sicher und ohne Tausch`, () => {
      const sicher = eingebaut.filter((r) => {
        const u = bewerten(r, { aktiv: [w.id], nurPassende: false, anpassen: true });
        return u.stufe === 'ok' && u.ursprung === 'geeignet' && !u.unsicher;
      });
      assert.ok(sicher.length >= MINDESTENS, `${w.id}: nur ${sicher.length} sichere Rezepte (${sicher.map((r) => r.id).join(', ')})`);
    });
  }

  test('ein Rezept, das sicher passt, verstößt gegen kein Ausschlussmerkmal seiner Ernährungsweise', () => {
    // Stichprobe gegen die Rohdaten, unabhängig von bewerten(): Vegan ohne tierische Zutat, Paleo ohne Getreide und Hülsenfrüchte.
    for (const [id, pruefe] of [
      ['vegan', (z) => !(z.m || []).includes('tier') && !(z.m || []).includes('honig') && !(z.al || []).some((a) => a === 'milch' || a === 'ei')],
      ['paleo', (z) => !(z.w || []).some((x) => ['getreide', 'huelse', 'raffiniert', 'verarbeitet'].includes(x)) && !(z.al || []).includes('milch')],
      ['vollwert', (z) => !(z.w || []).some((x) => ['auszug', 'raffiniert', 'verarbeitet'].includes(x))],
    ]) {
      for (const r of eingebaut) {
        const u = bewerten(r, { aktiv: [id], nurPassende: false, anpassen: true });
        if (!(u.stufe === 'ok' && u.ursprung === 'geeignet' && !u.unsicher)) continue;
        for (const g of r.zutaten) for (const p of g.posten) assert.ok(pruefe(ZUTATEN[p.z]), `${id}: ${r.id} enthält ${p.z}`);
      }
    }
  });
});
