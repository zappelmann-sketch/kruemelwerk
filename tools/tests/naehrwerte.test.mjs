// Tests für naehrwerte.js und kennzahlen.js – gerechnet an einem kleinen, selbst gebauten Mini-Rezept.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { posten } from '../../docs/js/rechnen/mengen.js';
import { naehrwerte, allergene, merkmale, BACKVERLUST } from '../../docs/js/rechnen/naehrwerte.js';
import { kennzahlen, glaetten, umschreiben, passtZuSuche } from '../../docs/js/rechnen/kennzahlen.js';
import { REZEPTE } from '../../docs/js/daten/rezepte/index.js';
import vanillekipferl from '../../docs/js/daten/rezepte/vanillekipferl.js';

const nahe = (ist, soll, eps = 1e-9) => assert.ok(Math.abs(ist - soll) < eps, `${ist} ≠ ${soll}`);

// Mini-Rezept: 100 g Zucker, 200 g Mehl 405, 2 Eier (100 g), 50 g Butter (haftet zur Hälfte) → 10 Stück.
const mini = (extra = {}) => ({
  id: 'mini', name: 'Mini', untertitel: 'Test', ergibt: { stueck: 10, gewicht: 30 }, zeiten: { arbeit: 20 },
  zutaten: [{ gruppe: 'Alles', posten: [
    { z: 'zucker', m: 100 }, { z: 'weizenmehl-405', m: 200 }, { z: 'ei', m: 2 }, { z: 'butter', m: 50, haftet: 0.5 },
  ] }],
  ...extra,
});
const rechne = (r = mini(), stueck = 10) => naehrwerte(r, posten(r, { stueck }), stueck);

describe('naehrwerte: Handrechnung', () => {
  // Werte je 100 g: Zucker 400 kcal/100 kh · Mehl 348/72,3/10 Eiweiß/1,0 Fett · Ei 143/10,0/12,5/0,6 · Butter 741/82,0/0,7/0,7
  test('Summen stimmen mit der Handrechnung überein', () => {
    const n = rechne();
    nahe(n.gesamt.kcal, 400 + 696 + 143 + 741 * 0.25);   // Butter: 50 g × 0,5 = 25 g
    nahe(n.gesamt.fett, 2 + 10 + 82 * 0.25);
    nahe(n.gesamt.kh, 100 + 144.6 + 0.6 + 0.7 * 0.25);
    nahe(n.gesamt.eiweiss, 20 + 12.5 + 0.7 * 0.25);
    nahe(n.gesamt.zucker, 100 + 1.4 + 0.6 + 0.7 * 0.25);
  });
  test('Teiggewicht zählt haftet mit, Fertiggewicht zieht 10 % Backverlust ab', () => {
    const n = rechne();
    nahe(n.teiggewicht, 100 + 200 + 100 + 25);
    nahe(n.fertiggewicht, 425 * (1 - BACKVERLUST));
    nahe(n.stueckgewicht, n.fertiggewicht / 10);
    assert.equal(BACKVERLUST, 0.1);
  });
  test('Backverlust des Rezepts überstimmt den Standard', () => {
    const n = rechne(mini({ backverlust: 0.2 }));
    nahe(n.fertiggewicht, 340);
    const ohne = rechne(mini({ backverlust: 0 }));
    nahe(ohne.fertiggewicht, 425);
  });
  test('je 100 g bezieht sich auf das Fertiggewicht', () => {
    const n = rechne(mini({ backverlust: 0.2 }));
    nahe(n.je100.kcal, n.gesamt.kcal / 3.4);
    // Mit mehr Backverlust steigt der Wert je 100 g bei gleicher Gesamtmenge
    assert.ok(n.je100.kcal > rechne().je100.kcal);
  });
  test('jeStueck × Stückzahl = gesamt', () => {
    const n = rechne();
    for (const f of Object.keys(n.gesamt)) nahe(n.jeStueck[f] * 10, n.gesamt[f], 1e-9);
  });
  test('BE = Kohlenhydrate / 12, KE = / 10', () => {
    const n = rechne();
    nahe(n.be, n.jeStueck.kh / 12);
    nahe(n.ke, n.jeStueck.kh / 10);
  });
  test('Zusatzzucker und Laktose je Stück', () => {
    const n = rechne();
    nahe(n.zusatzzucker, 100 / 10);            // nur der Zucker trägt das Merkmal „zucker“
    nahe(n.laktose, (0.6 * 25 / 100) / 10);    // Butter 25 g × 0,6 g Laktose je 100 g
    assert.equal(n.polyole, 0);
  });
  test('Zuckeralkohol wird als Polyole je Stück gezählt', () => {
    const r = { ...mini(), zutaten: [{ gruppe: 'a', posten: [{ z: 'erythrit', m: 50 }] }] };
    nahe(rechne(r).polyole, 5);
  });
  test('Stückzahl ändert nur die Aufteilung, nicht die Gesamtsumme je Stück', () => {
    nahe(rechne(mini(), 20).jeStueck.kcal, rechne(mini(), 10).jeStueck.kcal, 1e-9);
  });
});

describe('allergene', () => {
  const zeilen = (...ids) => ids.map((z) => ({ z }));
  test('enthaltene Allergene mit Auslöser', () => {
    const a = allergene(zeilen('weizenmehl-405', 'ei', 'butter'));
    assert.deepEqual(a.enthalten.map((x) => x.id).sort(), ['ei', 'gluten', 'milch']);
    assert.deepEqual(a.enthalten.find((x) => x.id === 'milch').durch, ['Butter']);
    assert.deepEqual(a.spuren, []);
  });
  test('Spuren werden mit Auslöser aufgeführt', () => {
    const a = allergene(zeilen('zartbitterschokolade'));
    assert.deepEqual(a.enthalten.map((x) => x.id), ['soja']);
    assert.deepEqual(a.spuren.map((x) => x.id).sort(), ['milch', 'nuss']);
    assert.deepEqual(a.spuren[0].durch, ['Zartbitterschokolade (mind. 50 % Kakao)']);
  });
  test('Spur entfällt, wenn das Allergen ohnehin enthalten ist', () => {
    const a = allergene(zeilen('zartbitterschokolade', 'butter'));
    assert.ok(a.enthalten.some((x) => x.id === 'milch'));
    assert.deepEqual(a.spuren.map((x) => x.id), ['nuss']);
  });
  test('Nussarten werden gesammelt, ohne Doppelte', () => {
    const a = allergene(zeilen('mandeln-gemahlen', 'mandeln-ganz', 'haselnuesse-ganz'));
    const nuss = a.enthalten.find((x) => x.id === 'nuss');
    assert.deepEqual(nuss.arten, ['Mandeln', 'Haselnüsse']);
    assert.equal(nuss.durch.length, 3);
  });
  test('gleiche Zutat zweimal: Auslöser nur einmal', () => {
    const a = allergene(zeilen('butter', 'butter'));
    assert.deepEqual(a.enthalten[0].durch, ['Butter']);
  });
  test('Allergen erhält den lesbaren Namen', () => {
    assert.equal(allergene(zeilen('ei')).enthalten[0].name, 'Eier');
  });
});

describe('merkmale', () => {
  test('sammelt Merkmale mit Zutatennamen', () => {
    const m = merkmale([{ z: 'butter' }, { z: 'zucker' }, { z: 'rum' }]);
    assert.deepEqual(m.tier, ['Butter']);
    assert.deepEqual(m.zucker, ['Zucker']);
    assert.deepEqual(m.alkohol, ['Rum (40 % vol.)']);
  });
  test('gleiche Zutat zweimal erscheint nur einmal', () => {
    assert.deepEqual(merkmale([{ z: 'puderzucker' }, { z: 'puderzucker' }]).zucker, ['Puderzucker']);
  });
  test('Zutaten ohne Merkmal ergeben ein leeres Objekt', () => {
    assert.deepEqual(merkmale([{ z: 'weizenmehl-405' }]), {});
  });
});

describe('kennzahlen', () => {
  test('Zeiten: Arbeit, Ruhe, Backen (alle Bleche nacheinander), Summe', () => {
    const k = kennzahlen(vanillekipferl);
    assert.equal(k.aktiv, 50);
    assert.equal(k.ruhe, 60);
    assert.equal(k.backen, 22);          // 2 Bleche × 11 Minuten
    assert.equal(k.gesamt, 132);
  });
  test('Rezept ohne Ofen und ohne Ruhe: Backen und Ruhe sind 0', () => {
    const k = kennzahlen({ ...mini({ id: 'mini-ohne-ofen' }) });
    assert.equal(k.backen, 0);
    assert.equal(k.ruhe, 0);
    assert.equal(k.gesamt, 20);
  });
  test('Werte stammen aus der Grundmenge', () => {
    const n = rechne(vanillekipferl, 60);
    const k = kennzahlen(vanillekipferl);
    nahe(k.kcal, n.jeStueck.kcal);
    nahe(k.be, n.be);
    assert.ok(k.zutaten.has('butter'));
  });
  test('Suchtext: klein geschrieben mit Name, Region, Tags und Zutaten', () => {
    const t = kennzahlen(vanillekipferl).suchtext;
    assert.equal(t, t.toLowerCase());
    for (const s of ['vanillekipferl', 'wien', 'klassiker', 'butter', 'mandeln, gemahlen', 'vanillezucker-mantel']) assert.ok(t.includes(s), s);
  });
  test('Ergebnis wird gemerkt (gleiches Objekt)', () => {
    assert.equal(kennzahlen(vanillekipferl), kennzahlen(vanillekipferl));
  });
});

describe('glaetten', () => {
  test('Umlaute, Akzente und ß werden angeglichen', () => {
    assert.equal(glaetten('Crème brûlée'), 'creme brulee');
    assert.equal(glaetten('Mandelhörnchen'), 'mandelhornchen');
    assert.equal(glaetten('Straße'), 'strasse');
    assert.equal(glaetten('KIPFERL'), 'kipferl');
  });
  test('Suchbegriff und Text treffen sich nach dem Glätten', () => {
    assert.ok(glaetten('Pfeffernüsse').includes(glaetten('pfeffernusse')));
  });
  test('Nicht-Text wird als Text behandelt', () => {
    assert.equal(glaetten(42), '42');
  });
});

describe('umschreiben und passtZuSuche', () => {
  test('Umlaute werden zu ae/oe/ue, Akzente und ß wie beim Glätten', () => {
    assert.equal(umschreiben('Pfeffernüsse'), 'pfeffernuesse');
    assert.equal(umschreiben('Bethmännchen'), 'bethmaennchen');
    assert.equal(umschreiben('Mandelhörnchen'), 'mandelhoernchen');
    assert.equal(umschreiben('Crème'), 'creme');
  });
  test('Suche findet mit Umlaut, ohne Umlaut und mit ae/oe/ue', () => {
    const text = 'Pfeffernüsse aus Bethmännchen-Land';
    for (const q of ['pfeffernüsse', 'pfeffernusse', 'pfeffernuesse', 'bethmaennchen', 'bethmannchen']) assert.ok(passtZuSuche(text, [glaetten(q)]), q);
    assert.ok(passtZuSuche(text, ['pfeffernuesse', 'bethmannchen']));
    assert.ok(!passtZuSuche(text, ['zimtsterne']));
    assert.ok(!passtZuSuche(text, ['pfeffernuesse', 'zimt']));
  });
  test('alle Rezepte lassen sich mit umschriebenem Namen finden', () => {
    for (const r of REZEPTE) assert.ok(passtZuSuche(kennzahlen(r).suchtext, umschreiben(r.name).split(/\s+/)), r.name);
  });
});
