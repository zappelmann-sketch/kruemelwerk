// Tests für das Speichern eigener Rezepte und Zutaten (docs/js/kern/eigene.js): Was der Browser nicht annimmt, gilt nicht als
// gespeichert; eingelesene Dateien ändern bei einem Fehler nichts; Einheiten benutzter Zutaten bleiben; gleiche Kennungen
// verwechseln keine Zutaten. Fotos (IndexedDB, Canvas) gibt es in Node nicht – die prüft der Rundgang im Browser.
import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Node kennt kein localStorage: ein kleiner Ersatz mit einstellbarem Kontingent (wie im Browser, dort rund 5 Mio. Zeichen).
const ablage = new Map();
let kontingent = Infinity;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: (k) => (ablage.has(k) ? ablage.get(k) : null),
  setItem: (k, v) => { if (String(v).length > kontingent) { const e = new Error('Quota exceeded'); e.name = 'QuotaExceededError'; throw e; } ablage.set(k, String(v)); },
  removeItem: (k) => { ablage.delete(k); },
} });
const imBrowser = () => JSON.parse(ablage.get('kruemelwerk.v1') || '{}');
const voll = () => { kontingent = JSON.stringify(lesen('')).length + 10; };   // kein Platz mehr für irgendetwas Neues

const { lesen, setzen, allesLoeschen, sofortSchreiben } = await import('../../docs/js/kern/speicher.js');
const e = await import('../../docs/js/kern/eigene.js');
const { REZEPT } = await import('../../docs/js/daten/rezepte/index.js');
const { ZUTATEN } = await import('../../docs/js/daten/zutaten.js');
const { dateiInhalt, GRENZEN } = await import('../../docs/js/rechnen/eigene.js');
const { EIGENES_REZEPT, EIGENE_ZUTATEN } = await import('../beispiel-eigenes.mjs');

const kopie = (o) => JSON.parse(JSON.stringify(o));
const MANDELMUS = { name: 'Mandelmus', einheit: 'g', regal: 'back', al: ['nuss'], alBekannt: true, m: [], naehr: null };

beforeEach(() => {
  kontingent = Infinity;
  allesLoeschen();
  setzen('eigene.zutaten', kopie(EIGENE_ZUTATEN));
  sofortSchreiben();
});

describe('Speichern nur, wenn der Browser es annimmt', () => {
  test('ein gespeichertes Rezept steht sofort im Browser', async () => {
    const erg = await e.rezeptSpeichern(kopie(EIGENES_REZEPT));
    assert.deepEqual(erg.fehler, []);
    assert.ok(REZEPT[erg.id]);
    assert.ok(imBrowser().eigene.rezepte.some((r) => r.id === erg.id), 'nach dem Neuladen wäre es da');
  });
  test('bei vollem Speicher: ehrliche Meldung, nichts gespeichert, der alte Stand gilt weiter', async () => {
    voll();
    const erg = await e.rezeptSpeichern(kopie(EIGENES_REZEPT));
    assert.equal(erg.speicherFehler, true);
    assert.match(erg.fehler[0].text, /^„Omas Nusskipferl“ ist nicht gespeichert – der Speicher dieses Browsers ist voll\.$/);
    assert.deepEqual(lesen('eigene.rezepte'), []);
    assert.equal(REZEPT['mein-omas-nusskipferl'], undefined, 'auch keine andere Ansicht zeigt es');
    assert.ok(!JSON.stringify(imBrowser()).includes('Nusskipferl'));
  });
  test('eine Kopie bei vollem Speicher meldet den wahren Grund', async () => {
    const { id } = await e.rezeptSpeichern(kopie(EIGENES_REZEPT));
    voll();
    await assert.rejects(e.rezeptVerdoppeln(id), /ist nicht gespeichert – der Speicher dieses Browsers ist voll/);
    assert.equal(lesen('eigene.rezepte').length, 1);
  });
  test('eine eigene Zutat bei vollem Speicher: Fehler mit Text, Zutat und Preis unverändert', () => {
    const preise = kopie(lesen('preise'));
    voll();
    assert.throws(() => e.zutatSpeichern(MANDELMUS, '', { preis: 3.49, menge: 250 }), /„Mandelmus“ ist nicht gespeichert – der Speicher dieses Browsers ist voll/);
    assert.deepEqual(Object.keys(lesen('eigene.zutaten')), ['mein-dinkelgriess']);
    assert.deepEqual(lesen('preise'), preise);
    assert.equal(ZUTATEN['mein-mandelmus'], undefined);
  });
  test('der Entwurf aus einer Datei wird bei vollem Speicher nicht angelegt', async () => {
    const roh = kopie(EIGENES_REZEPT);
    roh.schritte = [];
    const erg = await e.rezeptAusDatei(dateiInhalt(roh, EIGENE_ZUTATEN));
    assert.ok(erg.roh);
    voll();
    await assert.rejects(e.entwurfAusDatei(erg), /Der Entwurf für „Omas Nusskipferl“ ist nicht gespeichert – der Speicher dieses Browsers ist voll/);
    assert.equal(lesen('eigene.entwurf'), null);
  });
});

describe('Einheit einer benutzten Zutat', () => {
  test('lässt sich nicht mehr umstellen, solange Rezepte die Zutat verwenden', async () => {
    assert.equal(e.einheitGesperrt('mein-dinkelgriess'), '', 'unbenutzt: frei');
    assert.equal(e.zutatSpeichern({ ...EIGENE_ZUTATEN['mein-dinkelgriess'], einheit: 'stk', gJe: 5 }, 'mein-dinkelgriess'), 'mein-dinkelgriess');
    e.zutatSpeichern(EIGENE_ZUTATEN['mein-dinkelgriess'], 'mein-dinkelgriess');
    await e.rezeptSpeichern(kopie(EIGENES_REZEPT));
    assert.equal(e.einheitGesperrt('mein-dinkelgriess'), 'g');
    assert.throws(() => e.zutatSpeichern({ ...EIGENE_ZUTATEN['mein-dinkelgriess'], einheit: 'ml' }, 'mein-dinkelgriess'), /Die Einheit lässt sich nicht mehr ändern – „Dinkelgrieß“ steckt schon in: Omas Nusskipferl/);
    assert.equal(lesen('eigene.zutaten')['mein-dinkelgriess'].einheit, 'g');
    // Alles andere lässt sich weiter ändern
    assert.equal(e.zutatSpeichern({ ...EIGENE_ZUTATEN['mein-dinkelgriess'], alBekannt: true }, 'mein-dinkelgriess'), 'mein-dinkelgriess');
    assert.equal(lesen('eigene.zutaten')['mein-dinkelgriess'].alBekannt, true);
  });
});

describe('Rezept aus einer Datei', () => {
  test('eine gleichnamige Kennung mit anderer Zutat bekommt eine neue – das Rezept rechnet mit der aus der Datei', async () => {
    // Hier: Dinkelgrieß in Gramm. In der Datei: dieselbe Kennung, aber in Stück und ohne Gluten.
    const fremd = { 'mein-dinkelgriess': { ...EIGENE_ZUTATEN['mein-dinkelgriess'], einheit: 'stk', gJe: 4, al: [] } };
    const erg = await e.rezeptAusDatei(dateiInhalt(kopie(EIGENES_REZEPT), fremd));
    assert.deepEqual(erg.fehler, []);
    const zeile = REZEPT[erg.id].zutaten.flatMap((g) => g.posten).find((p) => p.z.startsWith('mein-'));
    assert.notEqual(zeile.z, 'mein-dinkelgriess');
    assert.equal(ZUTATEN[zeile.z].einheit, 'stk');
    assert.equal(ZUTATEN[zeile.z].name, 'Dinkelgrieß (eingelesen)');
    assert.equal(zeile.k, 'mein-dinkelgriess', 'der Platzhalter im Schritt meint weiter diese Zeile');
    assert.equal(ZUTATEN['mein-dinkelgriess'].einheit, 'g', 'die eigene Zutat bleibt, wie sie war');
    assert.deepEqual(erg.neueZutaten, ['Dinkelgrieß (eingelesen)']);
  });
  test('dieselbe Zutat unter derselben Kennung wird nicht verdoppelt', async () => {
    const erg = await e.rezeptAusDatei(dateiInhalt(kopie(EIGENES_REZEPT), EIGENE_ZUTATEN));
    assert.deepEqual(erg.fehler, []);
    assert.deepEqual(erg.neueZutaten, []);
    assert.deepEqual(Object.keys(lesen('eigene.zutaten')), ['mein-dinkelgriess']);
  });
  test('ein unvollständiges Rezept ändert nichts – sein gekürzter Entwurf entsteht erst auf Wunsch, samt Zutaten', async () => {
    setzen('eigene.zutaten', {});
    const roh = { ...kopie(EIGENES_REZEPT), geschichte: 'x'.repeat(5_000_000), ofen: { ...EIGENES_REZEPT.ofen, schiene: 5 }, boese: '<script>' };
    roh.schritte[0].text = '';
    roh.schritte[1].text = 'Gib {zimt} dazu.';
    const erg = await e.rezeptAusDatei(dateiInhalt(roh, EIGENE_ZUTATEN));
    assert.ok(erg.fehler.length > 0);
    assert.deepEqual(lesen('eigene.zutaten'), {}, 'die neuen Zutaten sind nicht schon angelegt');
    assert.deepEqual(lesen('eigene.rezepte'), []);
    assert.equal(erg.roh.geschichte.length, GRENZEN.geschichte);
    assert.equal(erg.roh.ofen.schiene, 'mittlere Schiene');
    assert.equal('boese' in erg.roh, false);
    assert.deepEqual(Object.keys(erg.zutaten), ['mein-dinkelgriess']);
    const { fotoFehler } = await e.entwurfAusDatei(erg);
    assert.equal(fotoFehler, false);
    assert.equal(lesen('eigene.entwurf').rezept.name, 'Omas Nusskipferl');
    assert.equal(lesen('eigene.entwurf').foto, 'bleibt');
    assert.ok(imBrowser().eigene.zutaten['mein-dinkelgriess'], 'die Zutaten des Entwurfs stehen im Browser');
    assert.ok(JSON.stringify(imBrowser().eigene.entwurf).length < 20000);
  });
  test('ist die Liste voll, entsteht auch kein Entwurf', async () => {
    setzen('eigene.rezepte', Array.from({ length: GRENZEN.rezepte }, (_, i) => ({ id: `mein-r${i}`, name: `R${i}` })));
    const erg = await e.rezeptAusDatei(dateiInhalt(kopie(EIGENES_REZEPT), EIGENE_ZUTATEN));
    assert.equal(erg.roh, null);
    assert.match(erg.fehler[0].text, /Mehr als 300 eigene Rezepte/);
  });
});

describe('Kennungen und Sicherung', () => {
  test('eine Kennung, die noch im Backtagebuch steht, wird nicht neu vergeben', async () => {
    setzen('tagebuch', [{ id: 't1', rezept: 'mein-omas-nusskipferl', name: 'Omas Nusskipferl', datum: '2026-12-01' }]);
    const erg = await e.rezeptSpeichern({ ...kopie(EIGENES_REZEPT), id: '' });
    assert.equal(erg.id, 'mein-omas-nusskipferl-2');
  });
  test('Fotos, die sich nicht lesen lassen, werden für die Sicherung gezählt und genannt', async () => {
    setzen('eigene.rezepte', [{ ...kopie(EIGENES_REZEPT), foto: true }, { ...kopie(EIGENES_REZEPT), id: 'mein-ohne', name: 'Ohne Foto' }]);
    const { fotos, fehlen } = await e.fotosFuerSicherung();
    assert.deepEqual(fotos, {});
    assert.deepEqual(fehlen, ['Omas Nusskipferl']);
  });
  test('unbrauchbare Zutaten aus einer Sicherung bringen die Liste nicht zum Absturz', () => {
    setzen('eigene.zutaten', { 'mein-gut': MANDELMUS, 'mein-kaputt': { name: { toString: 1 } }, 'mein-leer': { name: '' } });
    assert.deepEqual(e.eigeneZutaten().map((z) => z.id), ['mein-gut']);
    setzen('eigene.rezepte', [{ id: 'mein-x', name: { toString: 1 }, zutaten: [{ posten: [{ z: 'mein-gut', m: 1 }] }] }]);
    assert.doesNotThrow(() => e.zutatVerwendetIn('mein-gut'));
  });
});
