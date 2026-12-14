// Tests für docs/js/rechnen/backplan.js – Saison, Datumsrechnung, Backkalender, Tagesablauf, Kalenderdatei, Vorschläge.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  tagNr, datum, gueltig, wochentag, plusTage, tageZwischen, datumText, nochText, minutenAus, uhrzeit, tageText,
  saison, abschnitte, kennwerte, kalender, tagesablauf, alsIcs, icsText, falten, vorschlaege, LANGE_RUHE,
} from '../../docs/js/rechnen/backplan.js';
import { REZEPTE, REZEPT } from '../../docs/js/daten/rezepte/index.js';

const SA_SO = [6, 0];
const ALLE_TAGE = [0, 1, 2, 3, 4, 5, 6];
const eintraegeVon = (k) => k.tage.flatMap((t) => t.eintraege.map((e) => ({ ...e, tag: t.datum })));
const finde = (k, id) => eintraegeVon(k).find((e) => e.id === id);
const okt = (s) => Buffer.byteLength(s, 'utf8');

describe('Datum ohne Zeitzonenfallen', () => {
  test('Hin- und Rückweg, ungültige Daten', () => {
    assert.equal(datum(tagNr('2026-12-24')), '2026-12-24');
    assert.equal(datum('2027-01-01'), '2027-01-01');
    assert.ok(Number.isNaN(tagNr('2026-02-30')));
    assert.ok(Number.isNaN(tagNr('24.12.2026')));
    assert.ok(Number.isNaN(tagNr('')));
    assert.equal(gueltig(''), false);
    assert.equal(gueltig('2026-12-06'), true);
  });
  test('über den Jahreswechsel', () => {
    assert.equal(plusTage('2026-12-30', 3), '2027-01-02');
    assert.equal(plusTage('2027-01-02', -3), '2026-12-30');
    assert.equal(tageZwischen('2026-12-24', '2027-01-06'), 13);
    assert.equal(wochentag('2027-01-01'), 5);   // Freitag
  });
  test('über die Zeitumstellung (März und Oktober)', () => {
    assert.equal(tageZwischen('2026-03-28', '2026-03-30'), 2);
    assert.equal(tageZwischen('2026-10-24', '2026-10-26'), 2);
    assert.equal(plusTage('2026-03-28', 1), '2026-03-29');
    assert.equal(plusTage('2026-10-25', 1), '2026-10-26');
    assert.equal(wochentag('2026-03-29'), 0);
    assert.equal(wochentag('2026-10-25'), 0);
  });
  test('Date-Objekte zählen mit ihren lokalen Datumsteilen', () => {
    assert.equal(datum(new Date(2026, 2, 29, 0, 30)), '2026-03-29');
    assert.equal(datum(new Date(2026, 2, 29, 23, 30)), '2026-03-29');
    assert.equal(datum(new Date(2026, 9, 25, 2, 30)), '2026-10-25');
    assert.equal(datum(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
  });
  test('Texte', () => {
    assert.equal(datumText('2026-12-05'), 'Sa., 5. Dezember');
    assert.equal(datumText('2026-12-24', { lang: true, jahr: true }), 'Donnerstag, 24. Dezember 2026');
    assert.equal(nochText('2026-12-05', '2026-11-16'), 'noch 19 Tage');
    assert.equal(nochText('2026-12-14', '2026-12-14'), 'heute');
    assert.equal(nochText('2026-12-15', '2026-12-14'), 'morgen');
    assert.equal(minutenAus('09:30'), 570);
    assert.equal(minutenAus('25:00'), 540);
    assert.equal(uhrzeit(570), '09:30');
    assert.equal(uhrzeit(1440 + 75), '01:15');
    assert.equal(tageText(1), 'einen Tag');
    assert.equal(tageText(5), '5 Tage');
    assert.equal(tageText(28), '4 Wochen');
    assert.equal(tageText(90), '3 Monate');
  });
});

describe('saison', () => {
  test('1. Advent, Nikolaus und Heiligabend mehrerer Jahre', () => {
    assert.deepEqual(
      (({ jahr, advent1, nikolaus, heiligabend }) => ({ jahr, advent1, nikolaus, heiligabend }))(saison('2026-12-14')),
      { jahr: 2026, advent1: '2026-11-29', nikolaus: '2026-12-06', heiligabend: '2026-12-24' },
    );
    assert.equal(saison('2027-03-01').advent1, '2027-11-28');
    assert.equal(saison('2025-10-01').advent1, '2025-11-30');
    assert.equal(saison('2023-12-01').advent1, '2023-12-03');     // Heiligabend ist dort selbst der 4. Advent
    assert.deepEqual(saison('2026-12-14').advente, ['2026-11-29', '2026-12-06', '2026-12-13', '2026-12-20']);
  });
  test('der 1. Advent ist immer ein Sonntag zwischen 27.11. und 3.12.', () => {
    for (let j = 2020; j <= 2040; j++) {
      const a = saison(`${j}-06-01`).advent1;
      assert.equal(wochentag(a), 0, a);
      const tag = tageZwischen(`${j}-11-27`, a);
      assert.ok(tag >= 0 && tag <= 6, a);
      assert.equal(tageZwischen(a, `${j}-12-25`) >= 22 && tageZwischen(a, `${j}-12-25`) <= 28, true, a);
    }
  });
  test('nach Heiligabend beginnt die nächste Saison, am 24.12. noch nicht', () => {
    assert.equal(saison('2026-12-24').heiligabend, '2026-12-24');
    assert.equal(saison('2026-12-25').heiligabend, '2027-12-24');
    assert.equal(saison('2026-12-31').advent1, '2027-11-28');
    assert.equal(saison(new Date(2027, 0, 2)).jahr, 2027);
  });
  test('ohne Datum gibt es einen klaren Fehler statt eines stillen new Date()', () => {
    assert.throws(() => saison(undefined), /heute/);
    assert.throws(() => kalender([], {}), /heute/);
  });
});

describe('abschnitte und kennwerte', () => {
  test('jedes Rezept: genau ein Backgang, Arbeit passt zur Rezeptangabe, Vortag genau bei Ruhe ab 8 Stunden', () => {
    for (const r of REZEPTE) {
      const kette = abschnitte(r, r.ergibt.stueck);
      assert.equal(kette.filter((k) => k.art === 'ofen' && k.haupt).length, r.ofen ? 1 : 0, r.id);
      const arbeit = kette.filter((k) => k.art === 'arbeit');
      const summe = arbeit.reduce((s, k) => s + k.minuten, 0);
      assert.ok(Math.abs(summe - r.zeiten.arbeit) <= 2.5 * arbeit.length + 0.01, `${r.id}: ${summe} statt ${r.zeiten.arbeit}`);
      for (const k of kette) { assert.ok(k.minuten > 0 && k.minuten % 5 === 0, `${r.id}: ${k.titel}`); assert.ok(k.titel.includes(r.name), k.titel); }
      assert.equal(kennwerte(r).vortag > 0, r.zeiten.ruhe >= LANGE_RUHE, r.id);
    }
  });
  test('mehr Stück: mehr Arbeit und mehr Bleche, gleiche Ruhe', () => {
    const r = REZEPT.vanillekipferl;
    const a = kennwerte(r, 60), b = kennwerte(r, 240);
    assert.ok(b.arbeit > a.arbeit && b.arbeit < a.arbeit * 4);
    assert.ok(b.bleche > a.bleche);
    assert.equal(a.ruhe, b.ruhe);
    assert.equal(a.arbeit, 50);
  });
  test('Umluft mit mehreren Blechen spart Durchgänge', () => {
    const r = REZEPT.vanillekipferl;
    assert.ok(kennwerte(r, 120, { ofen: 'umluft', gleichzeitig: 2 }).durchgaenge < kennwerte(r, 120, { ofen: 'ober' }).durchgaenge);
  });
  test('Aachener Printen ruhen zwei Tage, Honiglebkuchen einen', () => {
    assert.equal(kennwerte(REZEPT['aachener-printen']).vortag, 2);
    assert.equal(kennwerte(REZEPT.honiglebkuchen).vortag, 1);
    assert.equal(kennwerte(REZEPT.vanillekipferl).vortag, 0);
  });
});

describe('kalender', () => {
  const basis = { heute: '2026-11-20', tage: SA_SO, minuten: 240 };

  test('leerer Plan', () => {
    const k = kalender([], basis);
    assert.deepEqual(k.tage, []);
    assert.deepEqual(k.ungeplant, []);
    assert.deepEqual(k.warnungen, []);
    assert.equal(k.ziel, '2026-12-24');
    assert.ok(k.backtage.every((d) => [0, 6].includes(wochentag(d))));
  });

  test('Reifezeit: Printen kommen mindestens 7 Tage vor dem Ziel aus dem Ofen', () => {
    const k = kalender([{ id: 'p1', rezept: 'aachener-printen', stueck: 40 }], basis);
    const e = finde(k, 'p1');
    assert.ok(tageZwischen(e.tag, '2026-12-24') >= 7, e.tag);
    assert.match(e.grund, /reift 7 Tage in der Dose/);
    assert.deepEqual(e.warnungen, []);
    assert.equal(e.vortag, plusTage(e.tag, -2));
  });

  test('Reifezeit reicht nicht mehr: früh wie möglich und ehrlich warnen', () => {
    const k = kalender([{ id: 'p1', rezept: 'springerle', stueck: 48 }], { ...basis, heute: '2026-12-14' });
    const e = finde(k, 'p1');
    assert.equal(e.tag, '2026-12-19');                      // erster Samstag, Teig am Freitag
    assert.equal(e.vortag, '2026-12-18');
    assert.ok(e.warnungen.some((w) => /Reifezeit reicht nicht mehr ganz/.test(w)));
  });

  test('Empfindliches so spät wie möglich, zu frühe Backtage werden angemahnt', () => {
    const alle = kalender([{ id: 'j', rezept: 'joulutorttu', stueck: 30 }], { ...basis, tage: ALLE_TAGE });
    const e = finde(alle, 'j');
    assert.equal(e.tag, '2026-12-24');
    assert.match(e.grund, /hält nur 3 Tage – so spät wie möglich/);
    const wochenende = kalender([{ id: 'j', rezept: 'joulutorttu', stueck: 30 }], basis);
    const w = finde(wochenende, 'j');
    assert.equal(w.tag, '2026-12-20');
    assert.ok(w.warnungen.some((x) => /schon 4 Tage alt/.test(x)));
  });

  test('langes Ruhen: Teig am Vortag ansetzen, der Vortag steht im Kalender', () => {
    const k = kalender([{ id: 'h', rezept: 'honiglebkuchen', stueck: 45 }], basis);
    const e = finde(k, 'h');
    assert.equal(e.vortag, plusTage(e.tag, -1));
    const vortag = k.tage.find((t) => t.datum === e.vortag);
    assert.ok(vortag && vortag.ansetzen.some((a) => a.id === 'h' && a.fuer === e.tag && a.minuten > 0));
  });

  test('der Vortag liegt nie in der Vergangenheit', () => {
    // Heute ist Samstag: Honiglebkuchen können frühestens morgen gebacken werden.
    const k = kalender([{ id: 'h', rezept: 'honiglebkuchen', stueck: 45 }], { ...basis, heute: '2026-12-19' });
    const e = finde(k, 'h');
    assert.equal(e.tag, '2026-12-20');
    assert.equal(e.vortag, '2026-12-19');
    assert.ok(k.tage.every((t) => t.datum >= '2026-12-19'));
  });

  test('Auslastung: volle Tage schieben auf frühere Backtage', () => {
    const plan = ['butterplaetzchen', 'spritzgebaeck', 'schwarz-weiss-gebaeck', 'heidesand'].map((r, i) => ({ id: `p${i}`, rezept: r, stueck: 100 }));
    const k = kalender(plan, { ...basis, minuten: 300 });
    for (const t of k.tage) if (t.eintraege.length > 1) assert.ok(t.minuten <= 300, `${t.datum}: ${t.minuten}`);
    assert.ok(k.tage.filter((t) => t.eintraege.length).length >= 2);
    assert.ok(eintraegeVon(k).some((e) => /schon voll/.test(e.grund)));
  });

  test('zu viel für die Backtage: Warnung am Tag', () => {
    const plan = REZEPTE.slice(0, 8).map((r, i) => ({ id: `p${i}`, rezept: r.id, stueck: r.ergibt.stueck }));
    const k = kalender(plan, { ...basis, heute: '2026-12-19', minuten: 180 });
    const voll = k.tage.filter((t) => t.minuten > 180 && t.eintraege.length);
    assert.ok(voll.length > 0);
    for (const t of voll) assert.ok(t.warnungen.some((w) => /zu viel – Backtag dazunehmen oder Menge verkleinern/.test(w)));
    for (const t of k.tage) assert.equal(t.frei, 180 - t.minuten);
  });

  test('eigener Termin wird respektiert und Konflikte angezeigt', () => {
    const plan = [{ id: 'a', rezept: 'vanillekipferl', stueck: 60 }, { id: 'b', rezept: 'zimtsterne', stueck: 50 }, { id: 'c', rezept: 'elisenlebkuchen', stueck: 24 }];
    const termine = { a: '2026-12-02', b: '2026-12-26', c: '2026-11-20' };
    const k = kalender(plan, { ...basis, termine });
    const a = finde(k, 'a'), b = finde(k, 'b'), c = finde(k, 'c');
    assert.equal(a.tag, '2026-12-02');                    // Mittwoch, kein Backtag – trotzdem so gewollt
    assert.equal(a.fest, true);
    assert.equal(a.grund, 'von dir auf diesen Tag gelegt');
    assert.equal(b.tag, '2026-12-26');
    assert.ok(b.warnungen.some((w) => /nach dem Zieldatum/.test(w)));
    assert.equal(c.tag, '2026-11-20');
    assert.ok(c.warnungen.some((w) => /zu spät/.test(w)));  // Vortag wäre gestern gewesen
    assert.equal(c.vortag, undefined);
    assert.ok(k.tage.every((t) => t.datum >= '2026-11-20'));
  });

  test('ein Termin in der Vergangenheit zählt nicht mehr', () => {
    const k = kalender([{ id: 'a', rezept: 'vanillekipferl', stueck: 60 }], { ...basis, heute: '2026-12-14', termine: { a: '2026-12-12' } });
    const a = finde(k, 'a');
    assert.ok(a.tag >= '2026-12-14');
    assert.equal(a.fest, false);
    assert.ok(a.warnungen.some((w) => /ist vorbei – neu eingeplant/.test(w)));
  });

  test('Bestellungen richten sich nach `bis` statt nach dem Zieldatum', () => {
    const plan = [
      { id: 'eigen', rezept: 'vanillekipferl', stueck: 60 },
      { id: 'oma', rezept: 'vanillekipferl', stueck: 40, fuer: 'Oma Erna', bis: '2026-12-08', bestellung: 'b1' },
    ];
    const k = kalender(plan, basis);
    const oma = finde(k, 'oma'), eigen = finde(k, 'eigen');
    assert.ok(oma.tag <= '2026-12-06' && tageZwischen(oma.tag, '2026-12-08') >= 2, oma.tag);
    assert.equal(oma.frist, '2026-12-08');
    assert.equal(oma.fuer, 'Oma Erna');
    assert.equal(oma.bestellung, 'b1');
    assert.ok(eigen.tag > oma.tag);
    assert.equal(eintraegeVon(k).length, 2);              // in der Liste getrennt
  });

  test('dieselbe Sorte am selben Tag ist ein Backgang', () => {
    const plan = [{ id: 'x', rezept: 'vanillekipferl', stueck: 60 }, { id: 'y', rezept: 'vanillekipferl', stueck: 60 }];
    const k = kalender(plan, { ...basis, termine: { x: '2026-12-19', y: '2026-12-19' } });
    const tag = k.tage.find((t) => t.datum === '2026-12-19');
    assert.equal(tag.eintraege.length, 2);
    const einzeln = tagesablauf([{ rezept: 'vanillekipferl', stueck: 60 }]).ende - 540;
    assert.ok(tag.minuten < 2 * einzeln);
    const a = tagesablauf(plan);
    assert.equal(a.bloecke.filter((b) => b.art === 'ofen').length, 1);
    assert.deepEqual(a.bloecke.find((b) => b.art === 'ofen').ids, ['x', 'y']);
  });

  test('nichts in der Vergangenheit, Ziel vorbei, keine Backtage, unbekannte Rezepte', () => {
    const vorbei = kalender([{ id: 'a', rezept: 'zimtsterne', stueck: 50 }], { ...basis, ziel: '2026-11-01' });
    assert.equal(vorbei.tage.length, 0);
    assert.equal(vorbei.ungeplant.length, 1);
    assert.ok(vorbei.warnungen.some((w) => /Vergangenheit/.test(w)));
    const ohne = kalender([{ id: 'a', rezept: 'zimtsterne', stueck: 50 }], { ...basis, tage: [] });
    assert.equal(ohne.ungeplant.length, 1);
    assert.ok(ohne.warnungen.some((w) => /Backtag an/.test(w)));
    const fremd = kalender([{ id: 'z', rezept: 'gibtsnicht', stueck: 5 }], basis);
    assert.equal(fremd.ungeplant[0].id, 'z');
  });

  test('alle Rezepte auf einmal: wirft nicht, nichts doppelt, nichts verloren, immer gleich', () => {
    const plan = REZEPTE.map((r, i) => ({ id: `p${i}`, rezept: r.id, stueck: r.ergibt.stueck }));
    for (const o of [basis, { ...basis, heute: '2026-12-14' }, { ...basis, heute: '2026-12-21' }, { ...basis, tage: ALLE_TAGE, ofen: 'umluft' }]) {
      const k = kalender(plan, o);
      const ids = [...eintraegeVon(k).map((e) => e.id), ...k.ungeplant.map((u) => u.id)];
      assert.equal(ids.length, REZEPTE.length);
      assert.equal(new Set(ids).size, REZEPTE.length);
      assert.ok(k.tage.every((t) => t.datum >= o.heute));
      assert.ok(eintraegeVon(k).every((e) => !e.vortag || e.vortag >= o.heute));
      assert.deepEqual(kalender(plan, o), k);
    }
  });

  test('über den Jahreswechsel: nach Weihnachten zählt die nächste Saison', () => {
    const k = kalender([{ id: 'a', rezept: 'spekulatius', stueck: 70 }], { ...basis, heute: '2026-12-28' });
    assert.equal(k.ziel, '2027-12-24');
    assert.ok(finde(k, 'a').tag.startsWith('2027-12'));
  });
});

describe('tagesablauf', () => {
  const vier = [{ rezept: 'vanillekipferl', stueck: 60 }, { rezept: 'zimtsterne', stueck: 50 }, { rezept: 'kokosmakronen', stueck: 40 }, { rezept: 'butterplaetzchen', stueck: 100 }];
  const ueberlappt = (liste) => {
    const s = liste.slice().sort((a, b) => a.von - b.von);
    return s.some((b, i) => i > 0 && b.von < s[i - 1].bis);
  };

  test('leer', () => {
    const a = tagesablauf([], { start: '10:00' });
    assert.deepEqual(a.bloecke, []);
    assert.equal(a.ende, 600);
  });

  test('eine Person und ein Ofen: keine Überschneidung in den Spuren Arbeit und Ofen', () => {
    for (const liste of [vier, REZEPTE.slice(0, 12).map((r) => ({ rezept: r.id, stueck: r.ergibt.stueck })), REZEPTE.map((r) => ({ rezept: r.id, stueck: 100 }))]) {
      for (const ofen of ['ober', 'umluft', 'gas']) {
        const a = tagesablauf(liste, { ofen, gleichzeitig: 2 });
        assert.equal(ueberlappt(a.bloecke.filter((b) => b.art === 'arbeit')), false, `Arbeit (${ofen})`);
        assert.equal(ueberlappt(a.bloecke.filter((b) => b.art === 'ofen' || b.art === 'vorheizen')), false, `Ofen (${ofen})`);
        assert.ok(a.bloecke.every((b) => b.bis > b.von && b.von >= a.start));
      }
    }
  });

  test('Reihenfolge je Sorte bleibt erhalten: Teig vor Ruhe vor Ofen', () => {
    const a = tagesablauf(vier);
    for (const r of ['vanillekipferl', 'zimtsterne', 'butterplaetzchen']) {
      const teig = a.bloecke.find((b) => b.rezept === r && b.art === 'arbeit');
      const ruhe = a.bloecke.find((b) => b.rezept === r && b.art === 'ruhe');
      const ofen = a.bloecke.find((b) => b.rezept === r && b.art === 'ofen');
      assert.ok(teig.bis <= ruhe.von && ruhe.bis <= ofen.von, r);
    }
  });

  test('Teige mit Ruhezeit zuerst, gebacken mit steigender Temperatur, nur einmal vorheizen', () => {
    const a = tagesablauf(vier, { start: '09:00' });
    const ersteArbeit = a.bloecke.filter((b) => b.art === 'arbeit').slice(0, 3).map((b) => b.rezept);
    assert.deepEqual(ersteArbeit.sort(), ['butterplaetzchen', 'vanillekipferl', 'zimtsterne']);
    assert.deepEqual(a.temperaturen, [150, 160, 175, 180]);
    assert.equal(a.steigend, true);
    assert.equal(a.vorheizen, 1);
    // Ohne lange Kühlzeiten: die kühlste Sorte zuerst, auch wenn eine heißere einen Moment früher fertig wäre
    const ohneRuhe = tagesablauf([{ rezept: 'florentiner', stueck: 36 }, { rezept: 'cantuccini', stueck: 60 }, { rezept: 'kokosmakronen', stueck: 40 }]);
    assert.equal(ohneRuhe.steigend, true, ohneRuhe.temperaturen.join(' '));
    assert.equal(ohneRuhe.temperaturen[0], 160);
  });

  test('lieber die kühlere Sorte zuerst, als den Ofen herunterzuregeln – wenn es den Tag kaum verlängert', () => {
    // Ohne Vorausschau: Cantuccini (175 °C) sofort, dann herunter auf 150 °C für Zimtsterne, wieder hoch für Vanillekipferl (fertig 12:10).
    const a = tagesablauf([{ rezept: 'cantuccini' }, { rezept: 'zimtsterne' }, { rezept: 'vanillekipferl' }], { start: '09:00' });
    assert.deepEqual(a.temperaturen, [150, 175, 175]);
    assert.equal(a.steigend, true);
    assert.equal(a.bloecke.some((b) => b.wie === 'runter'), false);
    assert.equal(a.vorheizen, 1);
    assert.ok(a.ende <= minutenAus('12:25'), uhrzeit(a.ende));           // höchstens 15 Minuten später
    assert.ok(a.ofenzeit <= 160, String(a.ofenzeit));                    // und der Ofen läuft nicht länger
    // Die Reihenfolge je Sorte bleibt: Cantuccini erst backen, dann schneiden, dann zum zweiten Mal backen.
    const c = a.bloecke.filter((b) => b.rezept === 'cantuccini' && b.art !== 'ruhe' && b.art !== 'vorheizen').map((b) => b.art);
    assert.deepEqual(c, ['arbeit', 'ofen', 'arbeit', 'ofen']);
  });

  test('Umstellen verliert nichts: jeder Schritt jeder Sorte genau einmal, keine Überschneidung', () => {
    const ids = REZEPTE.slice(0, 14).map((r) => r.id);
    let mitRunter = 0;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        for (let k = j + 1; k < ids.length; k += 3) {
          const liste = [ids[i], ids[j], ids[k]].map((rezept) => ({ rezept, teil: 'ganz' }));
          const a = tagesablauf(liste);
          const soll = liste.reduce((s, e) => s + abschnitte(REZEPT[e.rezept], REZEPT[e.rezept].ergibt.stueck).filter((x) => x.art !== 'ruhe').length, 0);
          assert.equal(a.bloecke.filter((b) => b.art === 'arbeit' || b.art === 'ofen').length, soll, ids.join());
          assert.equal(ueberlappt(a.bloecke.filter((b) => b.art === 'ofen' || b.art === 'vorheizen')), false);
          assert.equal(ueberlappt(a.bloecke.filter((b) => b.art === 'arbeit')), false);
          if (a.bloecke.some((b) => b.wie === 'runter')) mitRunter++;
        }
      }
    }
    assert.ok(mitRunter > 0, 'es bleiben Tage, an denen Herunterregeln die bessere Wahl ist');
  });

  test('Ende ist plausibel', () => {
    for (const liste of [vier, [{ rezept: 'dominosteine', stueck: 96 }], REZEPTE.slice(10, 20).map((r) => ({ rezept: r.id, stueck: r.ergibt.stueck, teil: 'ganz' }))]) {
      const a = tagesablauf(liste, { start: '08:30' });
      const ofen = a.bloecke.filter((b) => b.art === 'ofen').reduce((s, b) => s + b.bis - b.von, 0);
      assert.ok(a.ende >= a.start + a.arbeit);
      assert.ok(a.ende >= a.start + ofen);
      const alles = a.bloecke.reduce((s, b) => s + b.bis - b.von, 0);
      assert.ok(a.ende <= a.start + alles);
      assert.ok(a.nachlauf >= a.ende);
      assert.ok(a.ofenzeit >= ofen);
      const soll = liste.reduce((s, e) => s + kennwerte(REZEPT[e.rezept], e.stueck).arbeit, 0);
      assert.equal(a.arbeit, soll);
    }
    const a = tagesablauf(vier, { start: '09:00' });
    assert.ok(a.ende > 600 && a.ende < 900, uhrzeit(a.ende));   // vier Sorten: irgendwann am frühen Nachmittag
  });

  test('Teig ansetzen und Backen nach dem langen Ruhen', () => {
    const an = tagesablauf([{ rezept: 'honiglebkuchen', stueck: 45, teil: 'ansetzen' }]);
    assert.ok(an.bloecke.length > 0);
    assert.ok(an.bloecke.every((b) => b.art !== 'ofen' && b.art !== 'vorheizen'));
    assert.ok(an.bloecke.every((b) => b.bis - b.von < LANGE_RUHE));
    assert.deepEqual(an.ansetzen, ['Honiglebkuchen']);
    const backen = tagesablauf([{ rezept: 'honiglebkuchen', stueck: 45 }]);
    assert.ok(backen.bloecke.some((b) => b.art === 'ofen'));
    assert.ok(!backen.bloecke.some((b) => b.art === 'ruhe' && b.bis - b.von >= LANGE_RUHE));
    assert.ok(!backen.bloecke.some((b) => /^Teig für/.test(b.titel)));
  });

  test('Titel nennen Temperatur und Bleche', () => {
    const a = tagesablauf([{ rezept: 'vanillekipferl', stueck: 60 }], { start: '09:00' });
    assert.ok(a.bloecke.some((b) => b.art === 'vorheizen' && b.titel === 'Ofen vorheizen auf 175 °C Ober-/Unterhitze'));
    assert.ok(a.bloecke.some((b) => b.art === 'ofen' && /Vanillekipferl backen \(2 Bleche/.test(b.titel)));
    assert.equal(a.bloecke[0].titel, 'Teig für Vanillekipferl');
    assert.equal(a.bloecke[0].von, 540);
  });
});

describe('alsIcs', () => {
  const plan = [
    { id: 'a', rezept: 'vanillekipferl', stueck: 60 },
    { id: 'b', rezept: 'honiglebkuchen', stueck: 45, fuer: 'Oma; Opa, Tante\nund Ü', bis: '2026-12-31' },
  ];
  const k = kalender(plan, { heute: '2026-12-14', tage: [4, 6, 0], minuten: 600 });
  const ics = alsIcs(k, { name: 'Krümelwerk – Backtage', stempel: new Date(Date.UTC(2026, 11, 14, 8, 5, 9)) });

  test('Aufbau nach RFC 5545', () => {
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.ok(!/[^\r]\n/.test(ics), 'nur CRLF');
    const ungefaltet = ics.replace(/\r\n /g, '');
    const ereignisse = ungefaltet.split('BEGIN:VEVENT').length - 1;
    assert.equal(ereignisse, k.tage.length);
    assert.equal(ungefaltet.split('END:VEVENT').length - 1, ereignisse);
    assert.equal((ungefaltet.match(/^DTSTAMP:20261214T080509Z$/gm) || []).length, ereignisse);
    for (const t of k.tage) {
      const d = t.datum.replace(/-/g, '');
      assert.ok(ungefaltet.includes(`UID:backtag-${t.datum}@kruemelwerk\r\n`));
      assert.ok(ungefaltet.includes(`DTSTART;VALUE=DATE:${d}\r\nDTEND;VALUE=DATE:${plusTage(t.datum, 1).replace(/-/g, '')}\r\n`));
    }
    assert.ok(ungefaltet.includes('DTEND;VALUE=DATE:20270101') || !k.tage.some((t) => t.datum === '2026-12-31'));
  });

  test('Zeilen höchstens 75 Oktette, Zeichen werden nicht zerteilt', () => {
    for (const z of ics.split('\r\n').filter(Boolean)) assert.ok(okt(z) <= 75, `${okt(z)}: ${z}`);
    const lang = 'DESCRIPTION:' + 'Äpfel, Nüsse & Zimtsterne für die Großmutter – '.repeat(12);
    const f = falten(lang);
    for (const z of f.split('\r\n')) { assert.ok(okt(z) <= 75); assert.ok(!z.includes('�')); }
    assert.equal(f.replace(/\r\n /g, ''), lang);
    assert.equal(falten('KURZ:ok'), 'KURZ:ok');
  });

  test('Text wird maskiert: Komma, Semikolon, Backslash, Zeilenumbruch', () => {
    assert.equal(icsText('a,b;c\\d\ne'), 'a\\,b\\;c\\\\d\\ne');
    const ungefaltet = ics.replace(/\r\n /g, '');
    assert.ok(ungefaltet.includes('für Oma\\; Opa\\, Tante\\nund Ü'));
    const beschreibung = ungefaltet.split('\r\n').filter((z) => z.startsWith('DESCRIPTION:'));
    assert.ok(beschreibung.length > 0);
    for (const z of beschreibung) assert.ok(!/[^\\][,;]/.test(z.slice('DESCRIPTION:'.length).replace(/\\\\/g, '')), z);
  });

  test('ohne Stempel: heute aus dem Ergebnis', () => {
    assert.match(alsIcs(k), /DTSTAMP:20261214T000000Z/);
  });
});

describe('vorschlaege', () => {
  test('drei Zusammenstellungen aus echten Rezepten, je Sorte eine andere Kategorie', () => {
    const v = vorschlaege();
    assert.deepEqual(v.map((x) => x.id), ['teller', 'verschenken', 'kinder']);
    assert.deepEqual(v.map((x) => x.titel), ['Bunter Teller für 4', 'Plätzchen zum Verschenken', 'Backen mit Kindern']);
    for (const x of v) {
      assert.ok(x.eintraege.length >= 3, x.id);
      const r = x.eintraege.map((e) => REZEPT[e.rezept]);
      assert.ok(r.every(Boolean));
      assert.equal(new Set(r.map((y) => y.kategorie)).size, r.length);
      assert.ok(x.eintraege.every((e) => e.stueck >= 20 && e.stueck <= 100));
    }
    assert.ok(v[1].eintraege.every((e) => REZEPT[e.rezept].lagerung.tage >= 21 && REZEPT[e.rezept].tags.includes('verschenken')));
    assert.ok(v[2].eintraege.every((e) => REZEPT[e.rezept].kinder && REZEPT[e.rezept].tags.includes('kinderleicht')));
  });
});
