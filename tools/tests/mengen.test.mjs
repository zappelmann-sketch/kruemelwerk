// Tests für docs/js/rechnen/mengen.js – Zahlenformate, Küchenmaße, Skalierung, Backofen, Platzhalter.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  bruch, gewicht, volumen, mengeTeile, mengeText, posten, bleche, temperatur, backzeitText, textFuellen, dauer, geld, zahl,
} from '../../docs/js/rechnen/mengen.js';
import vanillekipferl from '../../docs/js/daten/rezepte/vanillekipferl.js';

const K = vanillekipferl; // 60 Stück, 30 je Blech, 10–12 Minuten, 175 °C / 155 °C Umluft / Gas 2–3
const kontext = (stueck = 60, einstellungen = {}) => ({ zeilen: posten(K, { stueck }), stueck, einstellungen });
const fuellen = (text, stueck, einstellungen, markiere) => textFuellen(text, K, kontext(stueck, einstellungen), markiere);

describe('bruch', () => {
  test('rundet auf Viertel und schreibt Bruchzeichen', () => {
    assert.equal(bruch(2.5), '2½');
    assert.equal(bruch(0.25), '¼');
    assert.equal(bruch(10.75), '10¾');
    assert.equal(bruch(1), '1');
    assert.equal(bruch(1.1), '1');
    assert.equal(bruch(1.2), '1¼');
  });
  test('ist mindestens ein Viertel, nie 0', () => {
    assert.equal(bruch(0), '¼');
    assert.equal(bruch(0.05), '¼');
  });
  test('mit Schritt 0,5 gibt es keine Viertel', () => {
    assert.equal(bruch(1.3, 0.5), '1½');
    assert.equal(bruch(0.2, 0.5), '½');
  });
  test('große Zahlen bekommen den deutschen Tausenderpunkt', () => {
    assert.equal(bruch(1500), '1.500');
  });
});

describe('gewicht', () => {
  test('unter 5 g in halben Gramm mit Dezimalkomma, mindestens 0,5 g', () => {
    assert.equal(gewicht(0), '0,5 g');
    assert.equal(gewicht(0.1), '0,5 g');
    assert.equal(gewicht(1.3), '1,5 g');
    assert.equal(gewicht(2), '2 g');
    assert.equal(gewicht(4.7), '4,5 g');
  });
  test('Rundungsgrenze bei 4,75 g: ab hier ganze Gramm', () => {
    assert.equal(gewicht(4.74), '4,5 g');
    assert.equal(gewicht(4.75), '5 g');
  });
  test('bis 100 g ganze Gramm, bis 995 g in 5er-Schritten', () => {
    assert.equal(gewicht(7.4), '7 g');
    assert.equal(gewicht(85.4), '85 g');
    assert.equal(gewicht(99.6), '100 g');
    assert.equal(gewicht(102), '100 g');
    assert.equal(gewicht(103), '105 g');
    assert.equal(gewicht(994), '995 g');
  });
  test('ab 995 g Kilogramm mit zwei Stellen, ab 9,95 kg mit einer', () => {
    assert.equal(gewicht(995), '1 kg');
    assert.equal(gewicht(1250), '1,25 kg');
    assert.equal(gewicht(1234), '1,23 kg');
    assert.equal(gewicht(9949), '9,95 kg');
    assert.equal(gewicht(12345), '12,3 kg');
    assert.equal(gewicht(250000), '250 kg');
  });
});

describe('volumen', () => {
  test('unter 10 ml ganze Milliliter, mindestens 1 ml', () => {
    assert.equal(volumen(0.3), '1 ml');
    assert.equal(volumen(9.4), '9 ml');
  });
  test('Rundungsgrenzen 9,5 / 100 / 995 ml', () => {
    assert.equal(volumen(9.5), '10 ml');
    assert.equal(volumen(13), '15 ml');
    assert.equal(volumen(99), '100 ml');
    assert.equal(volumen(254), '250 ml');
    assert.equal(volumen(994), '990 ml');
    assert.equal(volumen(995), '1 l');
  });
  test('ab einem Liter mit Dezimalkomma', () => {
    assert.equal(volumen(1500), '1,5 l');
    assert.equal(volumen(1234), '1,23 l');
  });
});

describe('mengeTeile / mengeText', () => {
  test('Esslöffel bis zur Grenze, kurz als „EL“, Gramm als Zusatz', () => {
    const t = mengeTeile('weizenmehl-405', 30, { mass: 'el' });
    assert.deepEqual(t, { zahl: '3 EL', name: 'Weizenmehl Type 405', zusatz: '≈ 30 g', n: 3, mass: 'el' });
  });
  test('lang: Maß ausgeschrieben, Einzahl bei 1', () => {
    assert.equal(mengeTeile('weizenmehl-405', 30, { mass: 'el', lang: true }).zahl, '3 Esslöffel');
    assert.equal(mengeTeile('weizenmehl-405', 10, { mass: 'el', lang: true }).zahl, '1 Esslöffel');
  });
  test('viertel- und halbe Teelöffel', () => {
    assert.equal(mengeTeile('salz', 15, { mass: 'tl' }).zahl, '2½ TL');
    assert.equal(mengeTeile('salz', 1.5, { mass: 'tl' }).zahl, '¼ TL');
  });
  test('Grenze: 6 EL bleiben Löffel, 7 EL werden Gramm', () => {
    assert.equal(mengeTeile('weizenmehl-405', 60, { mass: 'el' }).zahl, '6 EL');
    assert.equal(mengeTeile('weizenmehl-405', 70, { mass: 'el' }).zahl, '70 g');
    assert.equal(mengeTeile('weizenmehl-405', 100, { mass: 'el' }).zahl, '100 g');
  });
  test('Einstellung loeffel: false gibt immer Gramm', () => {
    assert.equal(mengeTeile('weizenmehl-405', 30, { mass: 'el', loeffel: false }).zahl, '30 g');
    assert.equal(mengeTeile('salz', 0.4, { mass: 'prise', loeffel: false }).zahl, '0,5 g');
  });
  test('ohne Maß oder bei unbekanntem Maß der Zutat: Gramm bzw. Milliliter', () => {
    assert.equal(mengeTeile('butter', 210).zahl, '210 g');
    assert.equal(mengeTeile('butter', 210, { mass: 'pck' }).zahl, '210 g');
    assert.equal(mengeTeile('milch', 250).zahl, '250 ml');
  });
  test('Prise: Einzahl/Mehrzahl, kein Gramm-Zusatz', () => {
    assert.deepEqual(mengeTeile('salz', 0.4, { mass: 'prise' }), { zahl: '1 Prise', name: 'Salz', zusatz: '', n: 1, mass: 'prise' });
    assert.equal(mengeTeile('salz', 0.8, { mass: 'prise' }).zahl, '2 Prisen');
    assert.equal(mengeTeile('salz', 1.2, { mass: 'prise' }).zahl, '3 Prisen');
    assert.equal(mengeTeile('salz', 1.6, { mass: 'prise' }).zahl, '1,5 g');
  });
  test('Päckchen: 2 Pck. kurz, „Päckchen“ ausgeschrieben', () => {
    assert.equal(mengeTeile('vanillezucker', 16, { mass: 'pck' }).zahl, '2 Pck.');
    assert.equal(mengeTeile('vanillezucker', 16, { mass: 'pck', lang: true }).zahl, '2 Päckchen');
    assert.equal(mengeTeile('vanillezucker', 8, { mass: 'pck', lang: true }).zahl, '1 Päckchen');
    assert.equal(mengeTeile('vanillezucker', 4, { mass: 'pck' }).zahl, '½ Pck.');
  });
  test('Stück-Zutat: Einzahl, Mehrzahl, halbe Stücke', () => {
    assert.equal(mengeText('ei', 1), '1 Ei (Größe M)');
    assert.equal(mengeText('ei', 2), '2 Eier (Größe M)');
    assert.equal(mengeText('ei', 0.5), '½ Ei (Größe M)');
    assert.equal(mengeText('ei', 1.5), '1½ Eier (Größe M)');
    assert.equal(mengeText('ei', 0.2), '½ Ei (Größe M)');
  });
  test('Stück-Zutat: halbe Stücke zeigen das Gewicht, ganze nicht', () => {
    assert.equal(mengeTeile('ei', 1.5).zusatz, '≈ 75 g – verquirlen und abwiegen');
    assert.equal(mengeTeile('zitrone', 1.5).zusatz, '≈ 75 g');
    assert.equal(mengeTeile('ei', 2).zusatz, '');
  });
  test('Stück-Zutat: das Gewicht beim Abwiegen ist die wirklich gebrauchte Menge, nicht die gerundete Anzeige', () => {
    // 20 Butterplätzchen brauchen 0,2 Eier: „½ Ei“ ist die Anzeige, abgewogen werden 10 g – nicht die 25 g eines halben Eis
    assert.deepEqual(mengeTeile('ei', 0.2), { zahl: '½', name: 'Ei (Größe M)', zusatz: '≈ 10 g – verquirlen und abwiegen', halb: '≈ 10 g' });
    assert.equal(mengeTeile('eigelb', 0.73).zusatz, '≈ 14 g – verquirlen und abwiegen');
    assert.equal(mengeTeile('eiweiss', 1.33).zusatz, '≈ 41 g – verquirlen und abwiegen');
    // Die Zutatenzeile kann es anders wollen: Hart gekochtes Eigelb lässt sich nicht verquirlen.
    assert.equal(mengeTeile('eigelb', 1.5, { halb: 'zerdrücken und abwiegen' }).zusatz, '≈ 29 g – zerdrücken und abwiegen');
    assert.equal(mengeTeile('ei', 0.01).halb, '≈ 0,5 g');
  });
  test('Stück-Zutat: ab 3½ gibt es keine halben Stücke mehr', () => {
    assert.equal(mengeTeile('ei', 2.5).zahl, '2½');
    assert.equal(mengeTeile('ei', 3.4).zahl, '3');
    assert.equal(mengeTeile('ei', 3.5).zahl, '4');
    assert.equal(mengeTeile('ei', 4.6).zahl, '5');
  });
  test('Küchenmaß weicht zu stark ab: feineres Maß oder Gramm statt „½ Pck. (≈ 1,5 g)“', () => {
    assert.equal(mengeTeile('vanillezucker', 1.5, { mass: 'pck' }).zahl, '1,5 g');
    assert.equal(mengeTeile('vanillezucker', 2, { mass: 'pck' }).zahl, '½ TL');
    assert.equal(mengeTeile('vanillezucker', 6, { mass: 'pck' }).zahl, '1½ TL');
    assert.equal(mengeTeile('vanillezucker', 8.5, { mass: 'pck' }).zahl, '1 Pck.');
    assert.equal(mengeTeile('zimt', 0.9, { mass: 'tl' }).zahl, '2 Msp.');
    assert.equal(mengeTeile('salz', 0.1, { mass: 'prise' }).zahl, '1 Prise');
  });
  test('weniger als ½ Esslöffel wird in Teelöffeln angegeben', () => {
    assert.equal(mengeTeile('milch', 4, { mass: 'el' }).zahl, '¾ TL');
    assert.equal(mengeTeile('milch', 7.5, { mass: 'el' }).zahl, '½ EL');
  });
  test('Stück-Zutat ab 10 wird auf ganze Stücke gerundet', () => {
    assert.equal(mengeTeile('ei', 12.4).zahl, '12');
  });
  test('kurz: Kurzname der Zutat bzw. Stückname', () => {
    assert.equal(mengeText('ei', 3, { kurz: true }), '3 Eier');
    assert.equal(mengeText('ei', 1, { kurz: true }), '1 Ei');
  });
  test('ganz: Stück wird aufgerundet, nie auf halbe', () => {
    assert.equal(mengeTeile('backoblaten-50', 12.3).zahl, '13');
    assert.equal(mengeTeile('backoblaten-50', 12).zahl, '12');
    assert.equal(mengeTeile('backoblaten-50', 0.4).zahl, '1');
  });
  test('Vanilleschote: Einzahl und Mehrzahl', () => {
    assert.equal(mengeText('vanilleschote', 1), '1 Vanilleschote');
    assert.equal(mengeText('vanilleschote', 3), '3 Vanilleschoten');
  });
  test('unbekannte Zutat wirft', () => {
    assert.throws(() => mengeTeile('gibt-es-nicht', 1), /Unbekannte Zutat/);
  });
});

describe('posten', () => {
  test('Grundmenge: Zeilen in Grundeinheit, Schlüssel k, Standardwerte', () => {
    const z = posten(K);
    const mehl = z.find((x) => x.k === 'weizenmehl-405');
    assert.equal(mehl.menge, 280);
    assert.equal(mehl.gramm, 280);
    assert.equal(mehl.haftet, 1);
    assert.equal(mehl.getauscht, false);
    assert.equal(mehl.gruppe, 'Für den Teig');
    assert.equal(z.find((x) => x.k === 'puderzucker-teig').z, 'puderzucker');
    assert.equal(z.find((x) => x.k === 'puderzucker-mantel').haftet, 0.6);
  });
  test('Küchenmaß wird in Gramm umgerechnet, Maß bleibt gemerkt', () => {
    const vz = posten(K).find((x) => x.k === 'vanillezucker');
    assert.equal(vz.menge, 16);
    assert.equal(vz.mass, 'pck');
  });
  test('Stück-Zutat: gramm = Stück × Stückgewicht', () => {
    const ei = posten({ id: 't', ergibt: { stueck: 10 }, zutaten: [{ gruppe: 'a', posten: [{ z: 'ei', m: 2 }] }] }, { stueck: 20 })[0];
    assert.equal(ei.menge, 4);
    assert.equal(ei.gramm, 200);
  });
  test('Skalierung linear mit der Stückzahl', () => {
    const z = posten(K, { stueck: 120 });
    assert.equal(z.find((x) => x.k === 'butter').menge, 420);
    assert.equal(z.find((x) => x.k === 'vanilleschote').menge, 2);
    assert.equal(posten(K, { stueck: 30 }).find((x) => x.k === 'butter').menge, 105);
  });
  test('Tausch mit Faktor ersetzt Zutat und Menge, ohne Küchenmaß', () => {
    const z = posten(K, { tausch: { butter: { zu: 'margarine', faktor: 0.8 } } }).find((x) => x.k === 'butter');
    assert.equal(z.z, 'margarine');
    assert.equal(z.original, 'butter');
    assert.ok(Math.abs(z.menge - 168) < 1e-9);
    assert.equal(z.getauscht, true);
    assert.equal(z.mass, null);
  });
  test('Tausch ohne Faktor behält die Menge', () => {
    const z = posten(K, { tausch: { butter: { zu: 'margarine' } } }).find((x) => x.k === 'butter');
    assert.equal(z.menge, 210);
  });
  test('Tausch merkt sich die Original-Zutat (vorher), ungetauschte Zeilen nicht', () => {
    const z = posten(K, { stueck: 120, tausch: { butter: { zu: 'margarine', faktor: 0.8 } } });
    assert.deepEqual(z.find((x) => x.k === 'butter').vorher, { z: 'butter', menge: 420, mass: null });
    assert.equal(z.find((x) => x.k === 'weizenmehl-405').vorher, null);
  });
  test('Tausch behält das Küchenmaß, wenn der Ersatz es kennt – sonst Gramm/Milliliter', () => {
    const r = { id: 't', ergibt: { stueck: 10 }, zutaten: [{ gruppe: '', posten: [{ z: 'milch', m: 1.5, e: 'el' }, { z: 'vanillezucker', m: 1, e: 'pck' }] }] };
    const z = posten(r, { tausch: { milch: { zu: 'wasser', faktor: 1 }, vanillezucker: { zu: 'erythrit', faktor: 1 } } });
    const milch = z.find((x) => x.k === 'milch');
    assert.equal(milch.mass, 'el');
    assert.equal(mengeTeile(milch.z, milch.menge, { mass: milch.mass }).zahl, '1½ EL');      // vorher „25 ml“ (22,5 ml gerundet)
    assert.deepEqual(milch.vorher, { z: 'milch', menge: 22.5, mass: 'el' });
    assert.equal(z.find((x) => x.k === 'vanillezucker').mass, null);                          // Erythrit kennt kein Päckchen
  });
  test('Tausch gegen unbekannte Zutat wirft', () => {
    assert.throws(() => posten(K, { tausch: { butter: { zu: 'nichts' } } }), /unbekannte Zutat/);
  });
});

describe('bleche', () => {
  test('ein Blech bis zur Blechgröße, auch bei 1 Stück', () => {
    assert.deepEqual(bleche(K, 1), { bleche: 1, durchgaenge: 1, minuten: 11, parallel: 1 });
    assert.equal(bleche(K, 30).bleche, 1);
  });
  test('mehrere Bleche nacheinander in Ober-/Unterhitze', () => {
    const b = bleche(K, 61);
    assert.equal(b.bleche, 3);
    assert.equal(b.durchgaenge, 3);
    assert.equal(b.minuten, 33);
  });
  test('kleine Überschreitung (unter 2 %) zählt nicht als neues Blech', () => {
    assert.equal(bleche(K, 30.5).bleche, 1);
  });
  test('Umluft mit mehreren Blechen gleichzeitig spart Durchgänge', () => {
    const b = bleche(K, 150, { ofen: 'umluft', gleichzeitig: 2 });
    assert.equal(b.bleche, 5);
    assert.equal(b.durchgaenge, 3);
    assert.equal(b.minuten, 33);
    assert.equal(bleche(K, 150, { ofen: 'umluft', gleichzeitig: 3 }).durchgaenge, 2);
    assert.equal(bleche(K, 150, { ofen: 'umluft', gleichzeitig: 0 }).durchgaenge, 5);
  });
  test('Gas und Ober-/Unterhitze backen immer ein Blech nach dem anderen', () => {
    assert.equal(bleche(K, 150, { ofen: 'gas', gleichzeitig: 3 }).durchgaenge, 5);
    assert.equal(bleche(K, 150, { ofen: 'ober', gleichzeitig: 3 }).durchgaenge, 5);
  });
  test('Umluft, aber Rezept erlaubt nur ein Blech: kein Parallelbacken', () => {
    const r = { ...K, ofen: { ...K.ofen, mehrereBleche: false } };
    assert.equal(bleche(r, 150, { ofen: 'umluft', gleichzeitig: 3 }).durchgaenge, 5);
  });
  test('Rezept ohne Ofen: nichts zu backen', () => {
    assert.deepEqual(bleche({ ...K, ofen: undefined }, 60), { bleche: 0, durchgaenge: 0, minuten: 0 });
  });
});

describe('temperatur', () => {
  test('Ober-/Unterhitze ist die Standardeinstellung', () => {
    assert.equal(temperatur(K), '175 °C Ober-/Unterhitze');
  });
  test('Umluft nimmt den Wert des Rezepts', () => {
    assert.equal(temperatur(K, { ofen: 'umluft' }), '155 °C Umluft');
  });
  test('Umluft ohne eigenen Wert: 20 Grad weniger', () => {
    const r = { ...K, ofen: { ...K.ofen, umluft: undefined } };
    assert.equal(temperatur(r, { ofen: 'umluft' }), '155 °C Umluft');
  });
  test('Gas: Stufe aus dem Rezept, sonst Hinweis auf Gasherd', () => {
    assert.equal(temperatur(K, { ofen: 'gas' }), 'Gas Stufe 2–3');
    const r = { ...K, ofen: { ...K.ofen, gas: undefined } };
    assert.equal(temperatur(r, { ofen: 'gas' }), '175 °C (Gasherd: entsprechende Stufe)');
  });
  test('Fahrenheit auf 5 Grad gerundet', () => {
    assert.equal(temperatur(K, { grad: 'F' }), '345 °F Ober-/Unterhitze');
    assert.equal(temperatur(K, { ofen: 'umluft', grad: 'F' }), '310 °F Umluft');
  });
  test('abweichende Temperatur: Umluft 20 Grad weniger', () => {
    assert.equal(temperatur(K, {}, 160), '160 °C Ober-/Unterhitze');
    assert.equal(temperatur(K, { ofen: 'umluft' }, 160), '140 °C Umluft');
    assert.equal(temperatur(K, { ofen: 'gas' }, 160), '160 °C (Gasherd: entsprechende Stufe)');
    assert.equal(temperatur(K, { grad: 'F' }, 160), '320 °F Ober-/Unterhitze');
  });
});

describe('backzeitText', () => {
  test('Spanne und feste Zeit', () => {
    assert.equal(backzeitText(K), '10 bis 12 Minuten');
    assert.equal(backzeitText({ ofen: { minuten: [15, 15] } }), '15 Minuten');
  });
});

describe('textFuellen', () => {
  test('{schluessel} und {schluessel:m}', () => {
    assert.equal(fuellen('{butter}', 60), '210 g Butter');
    assert.equal(fuellen('{butter:m}', 60), '210 g');
    assert.equal(fuellen('{butter}', 120), '420 g Butter');
  });
  test('{x*0.5} nimmt die Hälfte, auch mit :m', () => {
    assert.equal(fuellen('{butter*0.5}', 60), '105 g Butter');
    assert.equal(fuellen('{butter*0.5:m}', 60), '105 g');
  });
  test('Küchenmaße ausgeschrieben, loeffel: false gibt Gramm', () => {
    assert.equal(fuellen('{vanillezucker}', 60), '2 Päckchen Vanillezucker');
    assert.equal(fuellen('{vanillezucker:m}', 60), '2 Päckchen');
    assert.equal(fuellen('{vanillezucker}', 60, { loeffel: false }), '16 g Vanillezucker');
    assert.equal(fuellen('{salz}', 60), '1 Prise Salz');
  });
  test('{stueck}', () => {
    assert.equal(fuellen('{stueck} Stück', 60), '60 Stück');
    assert.equal(fuellen('{stueck}', 1500), '1.500');
  });
  test('{n:4} wächst mit der Menge, mindestens 1', () => {
    assert.equal(fuellen('{n:4}', 60), '4');
    assert.equal(fuellen('{n:4}', 120), '8');
    assert.equal(fuellen('{n:4}', 7), '1');
  });
  test('{n:2|Rolle|Rollen} mit Ein- und Mehrzahl', () => {
    assert.equal(fuellen('{n:2|Rolle|Rollen}', 30), '1 Rolle');
    assert.equal(fuellen('{n:2|Rolle|Rollen}', 60), '2 Rollen');
    assert.equal(fuellen('{n:2|Rolle|Rollen}', 120), '4 Rollen');
    assert.equal(fuellen('{n:2|Rolle}', 120), '4 Rolle');
  });
  test('{temp} je nach Ofen, {temp:160} umgerechnet', () => {
    assert.equal(fuellen('{temp}', 60), '175 °C Ober-/Unterhitze');
    assert.equal(fuellen('{temp}', 60, { ofen: 'umluft' }), '155 °C Umluft');
    assert.equal(fuellen('{temp:160}', 60), '160 °C Ober-/Unterhitze');
    assert.equal(fuellen('{temp:160}', 60, { ofen: 'umluft' }), '140 °C Umluft');
  });
  test('{backzeit}', () => {
    assert.equal(fuellen('{backzeit}', 60), '10 bis 12 Minuten');
  });
  test('{bleche}: ein Blech, bis vier, darüber „die Backbleche“', () => {
    assert.equal(fuellen('{bleche}', 20), '1 Backblech');
    assert.equal(fuellen('{bleche}', 60), '2 Backbleche');
    assert.equal(fuellen('{bleche}', 120), '4 Backbleche');
    assert.equal(fuellen('{bleche}', 150), 'die Backbleche (insgesamt 5 Blechladungen)');
  });
  test('markiere umschließt jeden eingesetzten Wert', () => {
    const m = (s) => `<b>${s}</b>`;
    assert.equal(fuellen('{butter} und {stueck}', 60, {}, m), '<b>210 g Butter</b> und <b>60</b>');
  });
  test('Text ohne Platzhalter bleibt unverändert', () => {
    assert.equal(fuellen('Knete 3 Minuten.', 60), 'Knete 3 Minuten.');
  });
  test('unbekannter Platzhalter wirft', () => {
    assert.throws(() => fuellen('{gibtsnicht}', 60), /keine Zutatenzeile/);
    assert.throws(() => fuellen('{Gross Geschrieben}', 60), /nicht verstanden/);
  });
});

describe('dauer, geld, zahl', () => {
  test('dauer', () => {
    assert.equal(dauer(45), '45 Min.');
    assert.equal(dauer(59.6), '1 Std.');
    assert.equal(dauer(80), '1 Std. 20 Min.');
    assert.equal(dauer(120), '2 Std.');
    assert.equal(dauer(1500), '25 Std.');
    assert.equal(dauer(2880), '2 Tage');
    assert.equal(dauer(4320), '3 Tage');
  });
  test('geld: Euro mit Komma und Tausenderpunkt', () => {
    assert.match(geld(1.5), /^1,50\s€$/);
    assert.match(geld(1234.5), /^1\.234,50\s€$/);
    assert.match(geld(0), /^0,00\s€$/);
  });
  test('zahl: deutsche Schreibweise', () => {
    assert.equal(zahl(1234), '1.234');
    assert.equal(zahl(2.5, 1), '2,5');
  });
});

describe('Beugung im Fließtext', () => {
  const rezept = { id: 'probe', ergibt: { stueck: 10, gewicht: 10 }, zutaten: [{ gruppe: '', posten: [
    { z: 'brauner-zucker', m: 100 }, { z: 'mandeln-gemahlen', m: 50 }, { z: 'wasser', m: 2, e: 'el' }, { z: 'ei', m: 1 }, { z: 'zimt', m: 1, e: 'tl' },
  ] }] };
  const fuelle = (text, stueck = 10) => textFuellen(text, rezept, { zeilen: posten(rezept, { stueck }), stueck });
  test('ohne Zusatz steht der Akkusativ', () => {
    assert.equal(fuelle('Gib {brauner-zucker} dazu.'), 'Gib 100 g braunen Zucker dazu.');
    assert.equal(fuelle('Wiege {mandeln-gemahlen} ab.'), 'Wiege 50 g gemahlene Mandeln ab.');
  });
  test(':d setzt den Dativ, auch beim Löffel', () => {
    assert.equal(fuelle('mit {brauner-zucker:d}'), 'mit 100 g braunem Zucker');
    assert.equal(fuelle('mit {mandeln-gemahlen:d}'), 'mit 50 g gemahlenen Mandeln');
    assert.equal(fuelle('mit {wasser:d}'), 'mit 2 Esslöffeln Wasser');
    assert.equal(fuelle('mit {zimt:d}'), 'mit 1 Teelöffel Zimt');
    assert.equal(fuelle('mit {ei:d}', 30), 'mit 3 Eiern');
  });
  test(':n lässt den Nominativ stehen, :m nennt nur die Menge', () => {
    assert.equal(fuelle('{brauner-zucker:n} schmeckt nach Karamell'), '100 g brauner Zucker schmeckt nach Karamell');
    assert.equal(fuelle('{brauner-zucker:m}'), '100 g');
  });
  test('halbe Eier nennen im Text das Gewicht', () => {
    assert.equal(fuelle('Gib {ei} dazu.', 5), 'Gib ½ Ei (≈ 25 g) dazu.');
    assert.equal(fuelle('Gib {ei} dazu.', 2), 'Gib ½ Ei (≈ 10 g) dazu.');
  });
});

describe('Getauschte Zutaten im Fließtext', () => {
  const rezept = { id: 'probe', ergibt: { stueck: 10, gewicht: 10 }, zutaten: [{ gruppe: '', posten: [
    { z: 'ei', m: 1 }, { z: 'eigelb', m: 1 }, { z: 'milch', m: 1, e: 'el' }, { z: 'butter', m: 100 }, { z: 'brauner-zucker', m: 80 }, { z: 'zimt', m: 1, e: 'tl' },
  ] }] };
  const TAUSCH = { ei: { zu: 'milch', faktor: 45 }, eigelb: { zu: 'milch', faktor: 15 }, milch: { zu: 'wasser', faktor: 1 }, butter: { zu: 'margarine', faktor: 1 }, 'brauner-zucker': { zu: 'erythrit', faktor: 1 } };
  const fuelle = (text, { stueck = 10, markiere } = {}) => textFuellen(text, rezept, { zeilen: posten(rezept, { stueck, tausch: TAUSCH }), stueck }, markiere);
  test('der Satz bleibt beim Original, der Tausch steht als Zusatz dahinter', () => {
    // vorher: „Nimm 45 ml Milch schon jetzt aus dem Kühlschrank: Eiskalt verbindet sich Ei schlechter mit dem Teig.“
    assert.equal(fuelle('Nimm {ei} schon jetzt aus dem Kühlschrank: Eiskalt verbindet sich Ei schlechter mit dem Teig.'),
      'Nimm 1 Ei schon jetzt aus dem Kühlschrank: Eiskalt verbindet sich Ei schlechter mit dem Teig. Getauscht: Statt 1 Ei nimmst du 45 ml Milch.');
  });
  test('zwei Tausche in einem Satz – kein „Verquirle 15 ml Milch mit 1 Esslöffel Milch“', () => {
    assert.equal(fuelle('Verquirle {eigelb} mit {milch:d}.'),
      'Verquirle 1 Eigelb mit 1 Esslöffel Milch. Getauscht: Statt 1 Eigelb nimmst du 15 ml Milch, statt 1 Esslöffel Milch 1 Esslöffel Wasser.');
  });
  test('Beugung im Satz bleibt richtig, der Zusatz steht im Akkusativ', () => {
    assert.equal(fuelle('Bestreue sie mit {brauner-zucker:d}.'), 'Bestreue sie mit 80 g braunem Zucker. Getauscht: Statt 80 g braunen Zucker nimmst du 80 g Erythrit.');
    assert.equal(fuelle('{brauner-zucker:n} schmilzt.'), '80 g brauner Zucker schmilzt. Getauscht: Statt 80 g braunen Zucker nimmst du 80 g Erythrit.');
  });
  test('Teilmengen und :m rechnen den Zusatz mit derselben Teilmenge', () => {
    assert.equal(fuelle('Schmilz {butter*0.5:m} Butter.', { stueck: 20 }), 'Schmilz 100 g Butter. Getauscht: Statt 100 g Butter nimmst du 100 g Margarine.');
  });
  test('derselbe Tausch zweimal im Satz wird nur einmal genannt', () => {
    assert.equal(fuelle('Erst {butter*0.5}, dann {butter*0.5}.'), 'Erst 50 g Butter, dann 50 g Butter. Getauscht: Statt 50 g Butter nimmst du 50 g Margarine.');
  });
  test('ungetauschte Platzhalter und Texte ohne Tausch bleiben, wie sie sind', () => {
    assert.equal(fuelle('Gib {zimt} dazu.'), 'Gib 1 Teelöffel Zimt dazu.');
  });
  test('markiere umschließt auch die Mengen im Zusatz', () => {
    assert.equal(fuelle('Gib {ei} dazu.', { markiere: (s) => `<b>${s}</b>` }), 'Gib <b>1 Ei</b> dazu. Getauscht: Statt <b>1 Ei</b> nimmst du <b>45 ml Milch</b>.');
  });
  test('halbe Eier: im Satz mit Gewicht, im Zusatz knapp', () => {
    assert.equal(fuelle('Gib {ei} dazu.', { stueck: 5 }), 'Gib ½ Ei (≈ 25 g) dazu. Getauscht: Statt ½ Ei nimmst du 25 ml Milch.');
  });
});
