// Tests für docs/js/rechnen/strichcode.js – Prüfziffer, Erzeuger, eigener Leser (mit Störungen) und Produktdaten.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  pruefziffer, gueltig, normalisieren, upcE, muster, pixelzeile, bildAusZeile, laeufe, zeileLesen, lesen,
  allergeneAusTags, mengeLesen, produktAuswerten, zutatZumCode, zutatVorschlaege, preiseAuswerten, grundpreis,
} from '../../docs/js/rechnen/strichcode.js';
import { PREISE } from '../../docs/js/daten/preise.js';

const ALLE = Object.values(PREISE).flatMap((p) => p.ean || []);
const AUSWAHL = ALLE.filter((_, i) => i % 5 === 0);          // rund 30 Codes, EAN-13 und EAN-8 gemischt
const ACHT = ALLE.filter((e) => e.length === 8);

// Reproduzierbarer Zufall (mulberry32) und Normalverteilung (Box-Muller)
function zufall(saat) {
  let a = saat >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const gauss = (z) => Math.sqrt(-2 * Math.log(z() || 1e-9)) * Math.cos(2 * Math.PI * z());

/** Bild aus einer Zeile, mit Funktion je Pixel: f(x, y, wert) → neuer Wert. */
function bild(zeile, hoehe, f = (x, y, v) => v) {
  const breite = zeile.length, daten = new Uint8ClampedArray(breite * hoehe * 4);
  for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
    const v = f(x, y, zeile[x]); const i = (y * breite + x) * 4;
    daten[i] = daten[i + 1] = daten[i + 2] = v; daten[i + 3] = 255;
  }
  return { daten, breite, hoehe };
}
const L = (b) => lesen(b.daten, b.breite, b.hoehe);
function weichzeichnen(zeile, sigma) {
  const r = Math.ceil(sigma * 3), kern = [];
  for (let i = -r; i <= r; i++) kern.push(Math.exp(-(i * i) / (2 * sigma * sigma)));
  const s = kern.reduce((a, b) => a + b, 0);
  return Uint8ClampedArray.from(zeile, (_, x) => { let v = 0; for (let i = -r; i <= r; i++) v += zeile[Math.min(zeile.length - 1, Math.max(0, x + i))] * kern[i + r]; return v / s; });
}
const erwartet = (e) => (e.length === 12 ? '0' + e : e);

describe('Prüfziffer und Gültigkeit', () => {
  test('bekannte Beispiele', () => {
    assert.equal(pruefziffer('400638133393'), 1);   // 4006381333931
    assert.equal(pruefziffer('9638507'), 4);        // EAN-8 96385074
    assert.equal(pruefziffer('03600029145'), 2);    // UPC-A 036000291452
  });
  test('gueltig erkennt richtige und falsche Codes', () => {
    assert.ok(gueltig('4006381333931'));
    assert.ok(gueltig('96385074'));
    assert.ok(gueltig('036000291452'));
    assert.ok(!gueltig('4006381333932'));
    assert.ok(!gueltig('400638133393'));
    assert.ok(!gueltig('12345'));
    assert.ok(!gueltig('40063813a3931'));
  });
  test('alle Beispiel-Strichcodes in PREISE sind gültig', () => {
    assert.ok(ALLE.length > 100);
    assert.deepEqual(ALLE.filter((e) => !gueltig(e)), []);
  });
  test('normalisieren macht UPC-A zu EAN-13 und lehnt falsche Längen ab', () => {
    assert.equal(normalisieren('0 36000 29145 2'), '0036000291452');
    assert.equal(normalisieren('96385074'), '96385074');
    assert.equal(normalisieren('12345'), null);
  });
});

describe('Erzeuger', () => {
  test('Modulfolge hat 95 bzw. 67 Module und die Randzeichen', () => {
    const m13 = muster('4006381333931'), m8 = muster('96385074');
    assert.equal(m13.length, 95); assert.equal(m8.length, 67);
    assert.deepEqual(m13.slice(0, 3), [1, 0, 1]); assert.deepEqual(m13.slice(45, 50), [0, 1, 0, 1, 0]); assert.deepEqual(m13.slice(-3), [1, 0, 1]);
    assert.equal(m13.filter(Boolean).length % 1, 0);
  });
  test('verweigert falsche Prüfziffern, außer ausdrücklich gewünscht', () => {
    assert.throws(() => muster('4006381333932'));
    assert.equal(muster('4006381333932', { pruefen: false }).length, 95);
  });
  test('Pixelzeile: Breite, Ruhezone, Bruchteile werden gemischt', () => {
    const z = pixelzeile('4006381333931', { modul: 2.5, rand: 10 });
    assert.equal(z.length, Math.ceil(115 * 2.5));
    assert.equal(z[0], 255); assert.equal(z[24], 255);
    assert.equal(z[25], 0);                                   // erster Strich beginnt bei Modul 10
    assert.ok([...z].some((v) => v > 0 && v < 255));          // anteilig gemischte Randpixel
  });
});

describe('Leser: saubere Bilder', () => {
  test('alle Beispiel-Codes in mehreren Maßstäben (1,5 bis 6 Pixel je Modul)', () => {
    for (const modul of [1.5, 2, 3.3, 6]) for (const e of ALLE) {
      const r = zeileLesen(pixelzeile(e, { modul }));
      assert.ok(r, `nicht gelesen: ${e} bei ${modul}`);
      assert.equal(r.code, erwartet(e));
    }
  });
  test('EAN-8 und EAN-13 werden unterschieden', () => {
    assert.equal(zeileLesen(pixelzeile(ACHT[0], { modul: 3 })).format, 'ean_8');
    assert.equal(zeileLesen(pixelzeile('4006381333931', { modul: 3 })).format, 'ean_13');
  });
  test('UPC-A wird als EAN-13 mit führender 0 gelesen', () => {
    const b = bildAusZeile(pixelzeile('036000291452', { modul: 3 }), 30);
    assert.equal(L(b).code, '0036000291452');
  });
  test('ganzes Bild: mehrere Zeilen stimmen überein', () => {
    const r = L(bildAusZeile(pixelzeile('4061458229326', { modul: 3 }), 40));
    assert.equal(r.code, '4061458229326'); assert.ok(r.treffer >= 2); assert.equal(r.richtung, 'waagerecht');
  });
});

describe('Leser: gestörte Bilder', () => {
  test('mit Rauschen (Standardabweichung 22 von 255)', () => {
    const z = zufall(7);
    for (const e of AUSWAHL) {
      const b = bild(pixelzeile(e, { modul: 3 }), 30, (x, y, v) => v + gauss(z) * 22);
      assert.equal(L(b)?.code, erwartet(e), e);
    }
  });
  test('mit leichter Unschärfe (Gauß, halbe Modulbreite)', () => {
    for (const e of AUSWAHL) {
      const b = bild(weichzeichnen(pixelzeile(e, { modul: 3 }), 1.5), 20);
      assert.equal(L(b)?.code, erwartet(e), e);
    }
  });
  test('mit ungleichmäßiger Beleuchtung (Verlauf und Schatten)', () => {
    for (const e of AUSWAHL) {
      const zl = pixelzeile(e, { modul: 3 });
      const b = bild(zl, 20, (x, y, v) => v * (0.3 + 0.7 * (x / zl.length)) + 25 * Math.sin(x / 40) + 20);
      assert.equal(L(b)?.code, erwartet(e), e);
    }
  });
  test('mit schwachem Kontrast (Grau auf Grau)', () => {
    for (const e of AUSWAHL) assert.equal(L(bildAusZeile(pixelzeile(e, { modul: 2.5, hell: 175, dunkel: 95 }), 20))?.code, erwartet(e), e);
  });
  test('umgedreht (auf dem Kopf)', () => {
    for (const e of AUSWAHL) {
      const zl = pixelzeile(e, { modul: 2.5 }).reverse();
      assert.equal(L(bildAusZeile(zl, 20))?.code, erwartet(e), e);
    }
  });
  test('hochkant (um 90 Grad gedreht) über die Spalten', () => {
    const zl = pixelzeile('4311501408506', { modul: 3 });
    const breite = 40, hoehe = zl.length, daten = new Uint8ClampedArray(breite * hoehe * 4);
    for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) { const i = (y * breite + x) * 4; daten[i] = daten[i + 1] = daten[i + 2] = zl[y]; daten[i + 3] = 255; }
    const r = lesen(daten, breite, hoehe);
    assert.equal(r?.code, '4311501408506'); assert.equal(r.richtung, 'senkrecht');
  });
  test('klein und außermittig in einem größeren, verrauschten Bild', () => {
    const z = zufall(3), zl = pixelzeile('20954406', { modul: 2 });
    const breite = 400, hoehe = 160, daten = new Uint8ClampedArray(breite * hoehe * 4);
    for (let y = 0; y < hoehe; y++) for (let x = 0; x < breite; x++) {
      const innen = x >= 230 && x < 230 + zl.length && y >= 40 && y < 120;
      const v = (innen ? zl[x - 230] : 140 + 30 * Math.sin(x / 13) * Math.cos(y / 9)) + gauss(z) * 10;
      const i = (y * breite + x) * 4; daten[i] = daten[i + 1] = daten[i + 2] = v; daten[i + 3] = 255;
    }
    assert.equal(lesen(daten, breite, hoehe)?.code, '20954406');
  });
});

describe('Leser: keine Fehlalarme', () => {
  test('falsche Prüfziffer wird verworfen', () => {
    for (const e of ['4006381333932', '4061458229327', '96385075']) {
      assert.equal(zeileLesen(pixelzeile(e, { modul: 3, pruefen: false })), null, e);
      assert.equal(L(bildAusZeile(pixelzeile(e, { modul: 3, pruefen: false }), 20)), null, e);
    }
  });
  test('reines Rauschen ergibt nichts', () => {
    for (let s = 1; s <= 25; s++) {
      const z = zufall(s), breite = 320, hoehe = 120, daten = new Uint8ClampedArray(breite * hoehe * 4);
      for (let i = 0; i < daten.length; i += 4) { daten[i] = daten[i + 1] = daten[i + 2] = z() * 255; daten[i + 3] = 255; }
      assert.equal(lesen(daten, breite, hoehe), null, `Saat ${s}`);
    }
  });
  test('zufällige Streifenmuster ergeben nichts', () => {
    for (let s = 1; s <= 200; s++) {
      const z = zufall(1000 + s), werte = [];
      for (let i = 0; i < 40; i++) werte.push(255);
      while (werte.length < 600) { const w = 2 + Math.floor(z() * 10); const v = werte.length % 2 ? 255 : 0; for (let i = 0; i < w; i++) werte.push(Math.round(z()) ? 0 : 255 - v); }
      for (let i = 0; i < 40; i++) werte.push(255);
      assert.equal(zeileLesen(Uint8ClampedArray.from(werte)), null, `Saat ${s}`);
    }
  });
  test('einfarbige Fläche ergibt nichts', () => {
    assert.deepEqual(laeufe(new Uint8ClampedArray(200).fill(200)), [200]);
    assert.equal(lesen(new Uint8ClampedArray(100 * 50 * 4).fill(255), 100, 50), null);
  });
});

describe('Produktdaten', () => {
  test('Mengenangaben', () => {
    assert.deepEqual(mengeLesen('250 g'), { wert: 250, einheit: 'g' });
    assert.deepEqual(mengeLesen('1 kg'), { wert: 1000, einheit: 'g' });
    assert.deepEqual(mengeLesen('1,5kg'), { wert: 1500, einheit: 'g' });
    assert.deepEqual(mengeLesen('0,5 l'), { wert: 500, einheit: 'ml' });
    assert.deepEqual(mengeLesen('6 x 7 g'), { wert: 42, einheit: 'g' });
    assert.deepEqual(mengeLesen('10 Stück'), { wert: 10, einheit: 'stk' });
    assert.deepEqual(mengeLesen('10'), { wert: 10, einheit: 'stk' });
    assert.equal(mengeLesen(''), null);
    assert.equal(mengeLesen('eine Packung'), null);
  });
  test('Allergene von Open Food Facts', () => {
    assert.deepEqual(allergeneAusTags(['en:milk', 'en:nuts', 'en:milk', 'de:haselnusse']), { ids: ['milch', 'nuss'], fremd: ['haselnusse'] });
    assert.deepEqual(allergeneAusTags(undefined), { ids: [], fremd: [] });
  });
  test('Produkt auswerten', () => {
    const p = produktAuswerten({ code: '4061458229326', status: 1, product: {
      product_name: 'Deutsche Markenbutter', brands: 'Musterhof, Andere', quantity: '250 g', product_quantity: 250, product_quantity_unit: 'g',
      categories_tags: ['en:dairies', 'en:butters'], allergens_tags: ['en:milk'], traces_tags: ['en:milk', 'en:nuts'], nutriscore_grade: 'e', labels_tags: [] } });
    assert.equal(p.name, 'Deutsche Markenbutter'); assert.equal(p.marke, 'Musterhof');
    assert.deepEqual(p.menge, { wert: 250, einheit: 'g' });
    assert.deepEqual(p.allergene, ['milch']); assert.deepEqual(p.spuren, ['nuss']);
    assert.equal(p.nutriscore, 'E');
    assert.equal(produktAuswerten({ status: 0, status_verbose: 'product not found' }), null);
  });
  test('Zutat zum Code ohne Netz', () => {
    assert.equal(zutatZumCode('4061458229326'), 'butter');
    assert.equal(zutatZumCode('20003142'), 'weizenmehl-405');
    assert.equal(zutatZumCode('4000000000006'), null);
  });
  test('Zutat aus Kategorien und Namen: das Speziellere gewinnt', () => {
    const puder = zutatVorschlaege({ name: 'Puderzucker', kategorien: ['en:sweeteners', 'en:sugars', 'en:powdered-sugars'] });
    assert.equal(puder[0].id, 'puderzucker');
    const rohr = zutatVorschlaege({ name: 'Bio-Rohrohrzucker', kategorien: ['en:sweeteners', 'en:sugars', 'en:cane-sugars'] });
    assert.equal(rohr[0].id, 'brauner-zucker');
    assert.ok(rohr.some((v) => v.id === 'zucker'));
    const butter = zutatVorschlaege({ name: 'Deutsche Markenbutter', kategorien: [] });
    assert.equal(butter[0].id, 'butter');
    assert.deepEqual(zutatVorschlaege(null), []);
  });
  test('Open Prices: neueste zuerst, mit Ort', () => {
    const p = preiseAuswerten({ items: [
      { price: 1.19, currency: 'EUR', date: '2026-11-02', location: { osm_name: 'Markt A', osm_address_city: 'Musterstadt' } },
      { price: 0.99, currency: 'EUR', date: '2026-12-09', location: { osm_name: 'Markt B' }, price_per: 'UNIT' },
      { price: null, date: '2026-12-10' },
    ] });
    assert.equal(p.length, 2);
    assert.deepEqual(p[0], { preis: 0.99, waehrung: 'EUR', datum: '2026-12-09', ort: 'Markt B', je: 'Stück' });
    assert.equal(p[1].ort, 'Markt A, Musterstadt');
    assert.deepEqual(preiseAuswerten(null), []);
  });
  test('Open Food Facts: Felder vom falschen Typ bringen die Auswertung nicht zum Absturz', () => {
    const p = produktAuswerten({ status: 1, code: 4061458229326, product: {
      product_name: 12345, quantity: 250, nutriscore_grade: ['a'], brands: { x: 1 }, product_quantity: '250 g', product_quantity_unit: 'g',
      allergens_tags: 'en:milk', traces_tags: [null, 'en:nuts'], labels_tags: [{}], categories_tags: [1, 'en:butters'],
    } });
    assert.equal(p.name, '12345');
    assert.equal(p.mengeText, '250');
    assert.equal(p.nutriscore, null);
    assert.equal(p.marke, null);
    assert.equal(p.code, '4061458229326');
    assert.deepEqual(p.allergene, []);
    assert.deepEqual(p.spuren, ['nuss']);
    assert.deepEqual(p.kategorien, ['en:butters']);
    assert.ok(p.menge === null || Number.isFinite(p.menge.wert), '„250 g“ in product_quantity darf nicht als NaN durchrutschen');
    const q = produktAuswerten({ status: 1, product: { product_quantity: '250 g', product_quantity_unit: 'g', quantity: '250 g' } });
    assert.deepEqual(q.menge, { wert: 250, einheit: 'g' }, 'dann zählt die Angabe in quantity');
    assert.equal(produktAuswerten({ status: 1, product: 'kaputt' }), null);
  });
  test('Open Food Facts: lange Texte werden gekürzt, unsinnige Mengen verworfen', () => {
    const p = produktAuswerten({ status: 1, product: { product_name: 'Mehl '.repeat(200), brands: 'B'.repeat(500), product_quantity: -5, product_quantity_unit: 'g', quantity: '1 kg' } });
    assert.ok(p.name.length <= 120);
    assert.ok(p.marke.length <= 60);
    assert.deepEqual(p.menge, { wert: 1000, einheit: 'g' });
  });
  test('Mengen mit Tausenderpunkt', () => {
    assert.deepEqual(mengeLesen('1.000 g'), { wert: 1000, einheit: 'g' });
    assert.deepEqual(mengeLesen('1.500 ml'), { wert: 1500, einheit: 'ml' });
    assert.deepEqual(mengeLesen('1,5 kg'), { wert: 1500, einheit: 'g' });
    assert.deepEqual(mengeLesen('0,5 l'), { wert: 500, einheit: 'ml' });
    assert.deepEqual(mengeLesen('0,125 g'), { wert: 0.125, einheit: 'g' });
  });
  test('Open Prices: kaputte Einträge fallen weg', () => {
    const p = preiseAuswerten({ items: [null, 'x', { price: 1e9 }, { price: 1.29, currency: { x: 1 } }, { price: 0.99, currency: 'EUR', date: 12345, location: { osm_name: 'M'.repeat(300) } }, { price: 1.09 }] });
    assert.equal(p.length, 2);
    assert.equal(p.find((x) => x.preis === 0.99).datum, null);
    assert.ok(p.find((x) => x.preis === 0.99).ort.length <= 60);
    assert.equal(p.find((x) => x.preis === 1.09).waehrung, 'EUR');
  });
  test('UPC-E: Prüfziffer gehört zur ausgeschriebenen UPC-A-Form', () => {
    assert.equal(gueltig('04252614'), false, 'als EAN-8 gelesen fällt ein UPC-E fast immer durch');
    assert.equal(upcE('04252614'), '0042100005264');
    assert.equal(gueltig(upcE('04252614')), true);
    // Alle vier Bildungsregeln (letzte Datenziffer 0–2, 3, 4, 5–9)
    for (const [kurz, lang] of [['01234505', '0012000003455'], ['01234531', '0012300000451'], ['01234542', '0012340000052'], ['01234565', '0012345000065']]) {
      const ohne = lang.slice(0, -1);
      assert.equal(upcE(kurz.slice(0, -1) + String(pruefziffer(ohne))), ohne + String(pruefziffer(ohne)), kurz);
    }
    assert.equal(upcE('04252615'), null, 'falsche Prüfziffer');
    assert.equal(upcE('24252614'), null, 'Zahlensystem muss 0 oder 1 sein');
    assert.equal(upcE('1234'), null);
  });
  test('Grundpreis je kg bzw. Stück', () => {
    assert.equal(grundpreis(0.99, 250, 'g'), 3.96);
    assert.equal(grundpreis(2.5, 10, 'stk'), 0.25);
    assert.equal(grundpreis(0, 250, 'g'), null);
  });
});
