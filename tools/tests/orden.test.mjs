// Tests für docs/js/rechnen/orden.js – Backtagebuch-Bilanz und Orden: jede Regel erreicht und nicht erreicht,
// Fortschritt, geheime Orden, gespeicherte Orden, Datumsgrenzen (1. Advent) und kaputter Zustand aus einer Sicherung.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ordenStand, neuErreicht, bilanz, tagebuchLesen, sortieren, ersterAdvent, vorDemAdvent, datumLesen, tagSchluessel } from '../../docs/js/rechnen/orden.js';
import { ORDEN, ORDEN_NACH_ID } from '../../docs/js/daten/orden.js';
import { ICON_NAMEN } from '../../docs/js/kern/icons.js';
import { REZEPT } from '../../docs/js/daten/rezepte/index.js';

const HEUTE = new Date(2026, 11, 14, 12);                 // 14. Dezember 2026, mittags Ortszeit
let nr = 0;
/** Tagebuch-Eintrag; datum als „JJJJ-MM-TT“ (Ortszeit) oder ISO. */
const e = (rezept, stueck = 20, datum = '2026-12-10', mehr = {}) => ({ id: `t${++nr}`, rezept, stueck, datum, notiz: '', sterne: 0, ...mehr });
const stand = (zustand, heute = HEUTE) => ordenStand(zustand, { heute });
const orden = (zustand, id, heute) => stand(zustand, heute).find((o) => o.id === id);
const erreicht = (zustand, id, heute) => orden(zustand, id, heute).erreicht;

describe('Daten der Orden', () => {
  test('12 bis 16 Orden mit eindeutiger Kennung, Name, Text und vorhandenem Symbol', () => {
    assert.ok(ORDEN.length >= 12 && ORDEN.length <= 16, `${ORDEN.length} Orden`);
    assert.equal(new Set(ORDEN.map((o) => o.id)).size, ORDEN.length);
    for (const o of ORDEN) {
      assert.ok(o.name && o.text, o.id);
      assert.ok(ICON_NAMEN.includes(o.icon), `Symbol ${o.icon} fehlt (${o.id})`);
      assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(o.name + o.text + (o.wink || '')), `Emoji in ${o.id}`);
      assert.equal(ORDEN_NACH_ID[o.id], o);
    }
  });
  test('geheime Orden haben einen Wink', () => {
    const geheim = ORDEN.filter((o) => o.geheim);
    assert.ok(geheim.length >= 2);
    for (const o of geheim) assert.ok(o.wink && o.wink.length > 10, o.id);
  });
  test('jeder Orden hat eine Regel: leerer Zustand erreicht keinen, Fortschritt startet bei 0', () => {
    const s = stand({});
    assert.equal(s.length, ORDEN.length);
    for (const o of s) {
      assert.equal(o.erreicht, false, o.id);
      assert.equal(o.fortschritt.ist, 0, o.id);
      assert.ok(o.fortschritt.soll >= 1, o.id);
    }
  });
});

describe('Datumsgrenzen', () => {
  test('1. Advent', () => {
    const tag = (j) => tagSchluessel(ersterAdvent(j));
    assert.equal(tag(2026), '2026-11-29');
    assert.equal(tag(2025), '2025-11-30');
    assert.equal(tag(2027), '2027-11-28');
    assert.equal(tag(2023), '2023-12-03');                 // Heiligabend ist der 4. Advent
    assert.equal(tag(2022), '2022-11-27');                 // Weihnachten an einem Sonntag
    assert.equal(ersterAdvent(2026).getDay(), 0);
  });
  test('vor dem 1. Advent: 1. Oktober bis Samstag davor', () => {
    assert.equal(vorDemAdvent(new Date(2026, 10, 28, 23, 59)), true);
    assert.equal(vorDemAdvent(new Date(2026, 10, 29, 0, 0)), false);
    assert.equal(vorDemAdvent(new Date(2026, 9, 1, 0, 0)), true);
    assert.equal(vorDemAdvent(new Date(2026, 8, 30, 12)), false);
    assert.equal(vorDemAdvent(new Date(2026, 11, 2)), false);
    assert.equal(vorDemAdvent(null), false);
  });
  test('datumLesen: Tagesangabe als Ortszeit, Unbrauchbares wird null', () => {
    const d = datumLesen('2026-11-28');
    assert.equal(tagSchluessel(d), '2026-11-28');
    assert.equal(d.getHours(), 12);
    assert.equal(tagSchluessel(datumLesen(new Date(2026, 0, 2, 0, 30).toISOString())), '2026-01-02');
    for (const x of [null, undefined, '', 'gestern', '2026-13-45x', {}, [], NaN, 0, '1970-01-01', true]) assert.equal(datumLesen(x), null, String(x));
  });
});

describe('Orden – erreicht und nicht erreicht', () => {
  test('Erstes Blech', () => {
    assert.equal(erreicht({ tagebuch: [e('zimtsterne')] }, 'erstes-blech'), true);
    assert.equal(erreicht({ tagebuch: [] }, 'erstes-blech'), false);
  });
  test('Tellerbunt: fünf verschiedene bekannte Sorten', () => {
    const fuenf = ['zimtsterne', 'vanillekipferl', 'spritzgebaeck', 'heidesand', 'amaretti'].map((r) => e(r));
    assert.equal(erreicht({ tagebuch: fuenf }, 'tellerbunt'), true);
    const vier = [...fuenf.slice(0, 4), e('zimtsterne'), e('gibt-es-nicht')];
    const o = orden({ tagebuch: vier }, 'tellerbunt');
    assert.equal(o.erreicht, false);
    assert.deepEqual(o.fortschritt, { ist: 4, soll: 5 });
  });
  test('Weltreise: Gebäck aus fünf Ländern', () => {
    const laender = ['vanillekipferl', 'zimtsterne', 'cantuccini', 'baklava', 'pepparkakor'];    // AT, DE, IT, TR, SE
    assert.deepEqual(new Set(laender.map((r) => REZEPT[r].land)).size, 5);
    assert.equal(erreicht({ tagebuch: laender.map((r) => e(r)) }, 'weltreise'), true);
    const o = orden({ tagebuch: ['vanillekipferl', 'zimtsterne', 'spritzgebaeck', 'cantuccini', 'baklava'].map((r) => e(r)) }, 'weltreise');
    assert.equal(o.erreicht, false);
    assert.deepEqual(o.fortschritt, { ist: 4, soll: 5 });
  });
  test('Lebkuchen-Geduld: mindestens drei Tage Reifezeit', () => {
    assert.ok(REZEPT.elisenlebkuchen.lagerung.reife >= 3);
    assert.equal(erreicht({ tagebuch: [e('elisenlebkuchen')] }, 'lebkuchen-geduld'), true);
    assert.equal(erreicht({ tagebuch: [e('zimtsterne'), e('vanillekipferl')] }, 'lebkuchen-geduld'), false);   // 1 und 2 Tage
  });
  test('Frühaufsteher: vor dem 1. Advent (29.11.2026)', () => {
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, '2026-11-28')] }, 'fruehaufsteher'), true);
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, '2026-11-29')] }, 'fruehaufsteher'), false);
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, '2026-09-30')] }, 'fruehaufsteher'), false);   // zu früh, noch keine Plätzchenzeit
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, new Date(2026, 10, 28, 23, 30).toISOString())] }, 'fruehaufsteher'), true);
    // Einträge aus der Zukunft (kaputte Sicherung, falsche Uhr) zählen nicht
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, '2026-11-20')] }, 'fruehaufsteher', new Date(2026, 10, 10)), false);
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 20, '2026-11-20')] }, 'fruehaufsteher', '2026-11-20'), true);
  });
  test('Hundertschaft: 100 Stück an einem Tag, auch aus mehreren Einträgen', () => {
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 60, '2026-12-10'), e('heidesand', 40, '2026-12-10')] }, 'hundertschaft'), true);
    const o = orden({ tagebuch: [e('zimtsterne', 60, '2026-12-10'), e('heidesand', 40, '2026-12-11')] }, 'hundertschaft');
    assert.equal(o.erreicht, false);
    assert.deepEqual(o.fortschritt, { ist: 60, soll: 100 });
  });
  test('Ofenwarm: fünf verschiedene Backtage', () => {
    const tage = ['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-08', '2026-12-12'];
    assert.equal(erreicht({ tagebuch: tage.map((t) => e('zimtsterne', 10, t)) }, 'ofenwarm'), true);
    const o = orden({ tagebuch: [...tage.slice(0, 4), '2026-12-01', '2026-12-03'].map((t) => e('zimtsterne', 10, t)) }, 'ofenwarm');
    assert.equal(o.erreicht, false);
    assert.equal(o.fortschritt.ist, 4);
  });
  test('Tausendsassa: 1.000 Stück insgesamt (auch unbekannte Rezepte zählen)', () => {
    assert.equal(erreicht({ tagebuch: [e('zimtsterne', 600), e('alt-und-weg', 400)] }, 'tausendsassa'), true);
    const o = orden({ tagebuch: [e('zimtsterne', 999)] }, 'tausendsassa');
    assert.equal(o.erreicht, false);
    assert.deepEqual(o.fortschritt, { ist: 999, soll: 1000 });
  });
  test('Feinschmecker: fünf bewertete Einträge', () => {
    const t = Array.from({ length: 5 }, (_, i) => e('zimtsterne', 10, '2026-12-10', { sterne: i + 1 }));
    assert.equal(erreicht({ tagebuch: t }, 'feinschmecker'), true);
    assert.equal(erreicht({ tagebuch: [...t.slice(0, 4), e('zimtsterne', 10, '2026-12-10', { sterne: 0 })] }, 'feinschmecker'), false);
  });
  test('Omas Notizbuch: drei Notizen, Leerzeichen zählen nicht', () => {
    const n = (notiz) => e('zimtsterne', 10, '2026-12-10', { notiz });
    assert.equal(erreicht({ tagebuch: [n('1 Min. kürzer'), n('mehr Zimt'), n('dünner ausrollen')] }, 'omas-notizbuch'), true);
    assert.equal(erreicht({ tagebuch: [n('1 Min. kürzer'), n('mehr Zimt'), n('   ')] }, 'omas-notizbuch'), false);
  });
  test('Herzenssache: drei bekannte Lieblingsrezepte', () => {
    assert.equal(erreicht({ favoriten: ['zimtsterne', 'heidesand', 'amaretti'] }, 'herzenssache'), true);
    assert.equal(erreicht({ favoriten: ['zimtsterne', 'zimtsterne', 'weg', 'heidesand'] }, 'herzenssache'), false);
  });
  test('Gut geplant: drei Sorten im Backplan', () => {
    const p = (rezept) => ({ id: `p${++nr}`, rezept, stueck: 40 });
    assert.equal(erreicht({ plan: [p('zimtsterne'), p('heidesand'), p('amaretti')] }, 'gut-geplant'), true);
    assert.equal(erreicht({ plan: [p('zimtsterne'), p('zimtsterne'), p('zimtsterne')] }, 'gut-geplant'), false);
  });
  test('An alle gedacht: ein Gesundheitsprofil aktiv', () => {
    assert.equal(erreicht({ profil: { aktiv: ['glutenfrei'] } }, 'an-alle-gedacht'), true);
    assert.equal(erreicht({ profil: { aktiv: [] } }, 'an-alle-gedacht'), false);
  });
  test('Familienbäckerei: angenommene Bestellung, aber nicht die Beispiel-Bestellung', () => {
    const b = (status, mehr = {}) => ({ id: `b${++nr}`, status, posten: [{ rezept: 'zimtsterne', stueck: 40 }], ...mehr });
    for (const s of ['angenommen', 'inarbeit', 'fertig', 'uebergeben']) assert.equal(erreicht({ familie: { eingang: [b(s)] } }, 'familienbaeckerei'), true, s);
    assert.equal(erreicht({ familie: { eingang: [b('neu'), b('abgelehnt')] } }, 'familienbaeckerei'), false);
    assert.equal(erreicht({ familie: { eingang: [b('angenommen', { beispiel: true })] } }, 'familienbaeckerei'), false);
    // Plan-Eintrag aus einer Bestellung zählt – außer er stammt aus der Beispiel-Bestellung
    assert.equal(erreicht({ plan: [{ id: 'p', rezept: 'zimtsterne', stueck: 40, bestellung: 'b-echt' }] }, 'familienbaeckerei'), true);
    assert.equal(erreicht({ familie: { eingang: [b('angenommen', { id: 'b-demo', beispiel: true })] }, plan: [{ id: 'p', rezept: 'zimtsterne', stueck: 40, bestellung: 'b-demo' }] }, 'familienbaeckerei'), false);
  });
  test('Kitzelmeister und Puderzucker-Schnee: geheim, aus „gesehen“', () => {
    for (const [id, schluessel] of [['kitzelmeister', 'kitzeln'], ['puderzucker-schnee', 'puderzucker']]) {
      const vorher = orden({ gesehen: { kruemelHallo: true } }, id);
      assert.equal(vorher.erreicht, false);
      assert.equal(vorher.geheim, true);
      assert.ok(vorher.wink);
      assert.equal(erreicht({ gesehen: { [schluessel]: true } }, id), true);
      assert.equal(erreicht({ gesehen: { [schluessel]: 'ja' } }, id), false);
    }
  });
});

describe('Gespeicherte Orden', () => {
  test('einmal verdient bleibt verdient – auch wenn der Grund weg ist', () => {
    const o = orden({ plan: [], orden: { 'gut-geplant': '2026-12-01T10:00:00.000Z' } }, 'gut-geplant');
    assert.equal(o.erreicht, true);
    assert.equal(o.abgeleitet, false);
    assert.equal(o.seit, '2026-12-01T10:00:00.000Z');
    assert.deepEqual(o.fortschritt, { ist: 3, soll: 3 });
  });
  test('kaputte gespeicherte Daten zählen nicht', () => {
    assert.equal(erreicht({ orden: { tellerbunt: 'irgendwann' } }, 'tellerbunt'), false);
    assert.equal(erreicht({ orden: { tellerbunt: true } }, 'tellerbunt'), false);
    assert.equal(stand({ orden: { unbekannt: '2026-12-01' } }).length, ORDEN.length);
  });
  test('neuErreicht nennt nur Orden ohne gespeichertes Datum', () => {
    const z = { tagebuch: [e('elisenlebkuchen')], orden: { 'erstes-blech': '2026-12-01T10:00:00.000Z' } };
    assert.deepEqual(neuErreicht(stand(z)).sort(), ['lebkuchen-geduld']);
    assert.deepEqual(neuErreicht(null), []);
  });
});

describe('Kaputter Zustand', () => {
  const kaputt = [
    null, undefined, 42, 'text', [], true,
    { tagebuch: 'x', favoriten: {}, plan: 5, gesehen: null, familie: [], profil: 'x', orden: [] },
    { tagebuch: [null, 1, 'a', [], { rezept: 5, stueck: 'viel', sterne: 9, datum: 'gestern', notiz: 7 }] },
    { familie: { eingang: 'x' }, profil: { aktiv: 'glutenfrei' }, plan: [null, { rezept: 7 }] },
    { tagebuch: [{ rezept: 'zimtsterne', stueck: -5, datum: { a: 1 }, sterne: -3 }, { rezept: 'zimtsterne', stueck: Infinity, datum: 99999999999999999 }] },
  ];
  test('ordenStand wirft nie und liefert immer alle Orden', () => {
    for (const z of kaputt) {
      const s = ordenStand(z, { heute: HEUTE });
      assert.equal(s.length, ORDEN.length);
      for (const o of s) {
        assert.equal(typeof o.erreicht, 'boolean');
        assert.ok(Number.isFinite(o.fortschritt.ist) && Number.isFinite(o.fortschritt.soll));
        assert.ok(o.fortschritt.ist <= o.fortschritt.soll);
      }
    }
    assert.doesNotThrow(() => ordenStand({}, { heute: 'kein Datum', rezepte: null }));
    assert.doesNotThrow(() => ordenStand());
  });
  test('Kennungen wie „constructor“ oder „toString“ sind kein Rezept', () => {
    const z = { tagebuch: [e('constructor', 0), e('toString', 5), e('__proto__', 5)], favoriten: ['constructor', 'toString', 'valueOf'], plan: [{ id: 'p', rezept: 'hasOwnProperty', stueck: 10 }] };
    const b = bilanz(tagebuchLesen(z));
    assert.equal(b.sorten, 0);
    assert.deepEqual(b.jeSorte, []);
    assert.equal(b.stueck, 10);
    for (const id of ['tellerbunt', 'herzenssache', 'gut-geplant', 'weltreise']) assert.equal(orden(z, id).fortschritt.ist, 0, id);
  });
  test('tagebuchLesen vereinheitlicht und wirft kaputte Einträge heraus', () => {
    const l = tagebuchLesen(kaputt[7]);
    assert.equal(l.length, 1);
    assert.deepEqual({ ...l[0], datum: null }, { id: 'eintrag-4', rezept: '', stueck: 0, datum: null, tag: null, notiz: '', sterne: 5, index: 4 });
    const m = tagebuchLesen(kaputt[9]);
    assert.equal(m[0].stueck, 0);
    assert.equal(m[0].sterne, 0);
    assert.equal(m[1].stueck, 0);
    assert.equal(m[1].datum, null);
    assert.deepEqual(tagebuchLesen(null), []);
  });
});

describe('Bilanz und Reihenfolge', () => {
  const t = [
    e('zimtsterne', 50, '2026-12-01', { sterne: 4 }),
    e('zimtsterne', 30, '2026-12-05', { sterne: 2 }),
    e('heidesand', 60, '2026-12-05', { sterne: 5 }),
    e('vanillekipferl', 100, '2026-12-08'),
    e('gibt-es-nicht', 10, '2026-12-08'),
    e('heidesand', 5, 'kaputt'),
  ];
  test('Stück, Sorten, Backtage, Stück je Sorte', () => {
    const b = bilanz(tagebuchLesen({ tagebuch: t }));
    assert.equal(b.eintraege, 6);
    assert.equal(b.stueck, 255);
    assert.equal(b.sorten, 3);
    assert.equal(b.backtage, 3);
    assert.deepEqual(b.jeSorte.map((s) => [s.rezept, s.stueck, s.mal]), [['vanillekipferl', 100, 1], ['zimtsterne', 80, 2], ['heidesand', 65, 2]]);
  });
  test('Lieblingsrezept: beste Sterne, sonst am häufigsten gebacken', () => {
    const b = bilanz(tagebuchLesen({ tagebuch: t }));
    assert.equal(b.liebling.rezept, 'heidesand');
    assert.equal(b.liebling.grund, 'sterne');
    const ohne = bilanz(tagebuchLesen({ tagebuch: [e('zimtsterne'), e('zimtsterne'), e('heidesand', 500)] }));
    assert.deepEqual([ohne.liebling.rezept, ohne.liebling.grund, ohne.liebling.mal], ['zimtsterne', 'oft', 2]);
    assert.equal(bilanz([]).liebling, null);
    assert.equal(bilanz(null).stueck, 0);
  });
  test('sortieren: neueste zuerst, ohne Datum am Ende', () => {
    const s = sortieren(tagebuchLesen({ tagebuch: t }));
    assert.deepEqual(s.map((x) => x.tag), ['2026-12-08', '2026-12-08', '2026-12-05', '2026-12-05', '2026-12-01', null]);
    assert.equal(s[0].rezept, 'vanillekipferl');            // gleicher Tag: Reihenfolge im Tagebuch bleibt
  });
});
