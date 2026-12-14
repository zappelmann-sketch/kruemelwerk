// Tests für docs/js/rechnen/familie.js – Bestellservice ohne Server: Codes im Link, strenges Lesen, Prüfregeln,
// Link-Erkennung in Messenger-Texten, Summen und Backplan-Einträge.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../../docs/js/rechnen/familie.js';
import { REZEPTE } from '../../docs/js/daten/rezepte/index.js';

const HEUTE = '2026-12-14';
const BASIS = 'https://zappelmann-sketch.github.io/kruemelwerk/';
const zz = (...cp) => String.fromCodePoint(...cp);
const KOCHIN = zz(0x1f469, 0x200d, 0x1f373); // Emoji mit Verbinder (ZWJ)

// Codes von Hand bauen, um gefälschte oder kaputte Inhalte mit gültiger Prüfsumme zu erzeugen.
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 60466176).toString(36).padStart(5, '0');
}
function faelschen(k, daten, v = 1) {
  const bytes = daten instanceof Uint8Array ? Buffer.from(daten) : Buffer.from(typeof daten === 'string' ? daten : JSON.stringify(daten));
  const kopf = `${k}${v}.${bytes.toString('base64url')}`;
  return `${kopf}.${fnv(kopf)}`;
}
const nutzlast = (code) => JSON.parse(Buffer.from(code.split('.')[1], 'base64url').toString('utf8'));

const THEKE = {
  id: 'tk7', name: 'Ömas „Backstübchen“ 🎄 & <Co>', von: `Oma Lotte ${KOCHIN}`,
  sorten: [{ rezept: 'vanillekipferl' }, { rezept: 'zimtsterne', max: 100 }, { rezept: 'elisenlebkuchen' }],
  uebergabe: ['abholen', 'bringen', 'versand'], schluss: '2026-12-20', gruss: 'Ich backe wieder – sucht euch aus, worauf ihr Lust habt! 🍪 "Zitat" \\ Ende',
};
const BESTELLUNG = {
  id: 'b9k2', theke: 'tk7', von: 'Jonas Ärmel', posten: [{ rezept: 'vanillekipferl', stueck: 40 }, { rezept: 'zimtsterne', stueck: 60 }, { rezept: 'elisenlebkuchen', stueck: 20 }],
  uebergabe: 'bringen', adresse: { strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt' }, termin: '2026-12-19',
  hinweis: 'Bitte ohne Nüsse – die Zimtsterne extra verpacken. ✨', dank: 'Ein Glas Honig 🍯', erstellt: '2026-12-14T09:30:00.000Z', status: 'neu',
};
const ANTWORT = { bestellung: 'b9k2', status: 'angenommen', zeit: '2026-12-14T18:05:00.000Z', von: 'Oma Lotte', text: 'Ich freu mich – die Kipferl sind schon im Ofen. 😊', termin: '2026-12-19' };

// Grundgerüst einer gefälschten Bestellung im Link-Format:
// [id, theke, von, posten, übergabe, erstellt (s), adresse|0, termin, hinweis, dank]
const ERSTELLT = 1797240000; // Dezember 2026
const ROH_B = () => ['b1x', 'tk1', 'Jonas', ['zimtsterne', 20], 'b', ERSTELLT, ['Musterweg 1', '12345', 'Musterstadt']];
const mitB = (i, wert) => { const d = ROH_B(); d[i] = wert; return F.bestellungLesen(faelschen('b', d)); };
const ROH_T = () => ['tk1', 'Omas Backstube', 'Oma Lotte', ['zimtsterne', ['vanillekipferl', 50]], 'ab'];
const mitT = (i, wert) => { const d = ROH_T(); d[i] = wert; return F.thekeLesen(faelschen('t', d)); };
const ROH_A = () => ['b1x', 'a', ERSTELLT, 'Oma Lotte'];
const mitA = (i, wert) => { const d = ROH_A(); d[i] = wert; return F.antwortLesen(faelschen('a', d)); };

const ungueltig = (r, muster) => {
  assert.equal(r.ok, false, `sollte abgelehnt werden: ${JSON.stringify(r)}`);
  assert.equal(typeof r.fehler, 'string');
  if (muster) assert.match(r.fehler, muster);
};

describe('Hin und zurück', () => {
  test('Theke mit Umlauten, Emojis und Sonderzeichen', () => {
    const code = F.thekeKodieren(THEKE);
    assert.match(code, /^t1\.[A-Za-z0-9_-]+\.[0-9a-z]{5}$/);
    const r = F.thekeLesen(code);
    assert.equal(r.ok, true);
    assert.equal(r.entfallen, 0);
    assert.deepEqual(r.theke, THEKE);
  });

  test('Bestellung mit Adresse, Termin, Hinweis und Dankeschön', () => {
    const code = F.bestellungKodieren(BESTELLUNG);
    assert.match(code, /^b1\.[A-Za-z0-9_-]+\.[0-9a-z]{5}$/);
    const r = F.bestellungLesen(code);
    assert.equal(r.ok, true);
    const { status, ...ohneStatus } = BESTELLUNG;
    assert.equal(status, 'neu');
    assert.deepEqual(r.bestellung, ohneStatus); // der Status ist Sache des Empfängers, er reist nicht mit
  });

  test('Antwort mit Nachricht und Termin, alle Status', () => {
    const r = F.antwortLesen(F.antwortKodieren(ANTWORT));
    assert.equal(r.ok, true);
    assert.deepEqual(r.antwort, ANTWORT);
    for (const status of Object.keys(F.STATUS)) {
      const x = F.antwortLesen(F.antwortKodieren({ ...ANTWORT, status }));
      assert.equal(x.ok, true);
      assert.equal(x.antwort.status, status);
    }
  });

  test('Abholen nimmt keine Adresse mit, leere Felder fehlen am Ende', () => {
    const b = { ...BESTELLUNG, uebergabe: 'abholen', termin: undefined, hinweis: '', dank: undefined };
    const code = F.bestellungKodieren(b);
    const d = nutzlast(code);
    assert.equal(d.length, 6, 'Adresse, Termin, Hinweis und Dank fallen weg');
    const r = F.bestellungLesen(code);
    assert.equal(r.ok, true);
    assert.equal(r.bestellung.adresse, undefined);
    assert.equal('termin' in r.bestellung, false);
    assert.equal('hinweis' in r.bestellung, false);
  });

  test('Format: kompaktes Array ohne Feldnamen, Kürzel für Übergabe und Status', () => {
    assert.deepEqual(nutzlast(F.thekeKodieren(THEKE)).slice(3, 5), [['vanillekipferl', ['zimtsterne', 100], 'elisenlebkuchen'], 'abv']);
    const b = nutzlast(F.bestellungKodieren(BESTELLUNG));
    assert.deepEqual(b.slice(3, 6), [['vanillekipferl', 40, 'zimtsterne', 60, 'elisenlebkuchen', 20], 'b', Date.parse(BESTELLUNG.erstellt) / 1000]);
    assert.equal(nutzlast(F.antwortKodieren(ANTWORT))[1], 'a');
  });

  test('Kodieren mit Unsinn liefert einen leeren Text statt zu werfen', () => {
    for (const x of [null, undefined, {}, 42, 'text']) {
      assert.equal(F.thekeKodieren(x), '');
      assert.equal(F.bestellungKodieren(x), '');
      assert.equal(F.antwortKodieren(x), '');
    }
  });

  test('Eine voll ausgeschöpfte Bestellung (20 Sorten, alle Texte am Limit) passt noch', () => {
    const lang = 'Ä'.repeat(200);
    const b = {
      ...BESTELLUNG, von: 'Ü'.repeat(40), hinweis: lang, dank: lang,
      adresse: { strasse: 'ß'.repeat(60), plz: '01234', ort: 'Ö'.repeat(60) },
      posten: REZEPTE.slice(0, 20).map((r) => ({ rezept: r.id, stueck: 2000 })),
    };
    const code = F.bestellungKodieren(b);
    assert.ok(code.length < F.GRENZEN.code, `Code zu lang: ${code.length}`);
    const r = F.bestellungLesen(code);
    assert.equal(r.ok, true);
    assert.equal(r.bestellung.posten.length, 20);
    assert.equal(r.bestellung.adresse.plz, '01234', 'führende Null bleibt erhalten');
  });
});

describe('Kaputte, abgeschnittene und fremde Codes', () => {
  const code = F.bestellungKodieren(BESTELLUNG);

  test('abgeschnitten', () => {
    ungueltig(F.bestellungLesen(code.slice(0, -10)), /unvollständig/);
    ungueltig(F.bestellungLesen(code.slice(0, 20)), /unvollständig/);
    ungueltig(F.bestellungLesen(code.slice(0, code.lastIndexOf('.'))), /unvollständig/); // ohne Prüfsumme
  });

  test('ein Zeichen verändert', () => {
    const i = 12;
    const anders = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
    ungueltig(F.bestellungLesen(anders), /unvollständig/);
    const pruef = code.slice(0, -1) + (code.endsWith('0') ? '1' : '0');
    ungueltig(F.bestellungLesen(pruef), /unvollständig/);
  });

  test('fremder Text und falsche Typen werfen nicht', () => {
    for (const x of ['', 'hallo welt', 'https://example.org/?b=123', 'b1.', 'b1..', null, undefined, 42, {}, [], 'x1.abcdefgh.abcde']) {
      for (const lesen of [F.thekeLesen, F.bestellungLesen, F.antwortLesen]) {
        const r = lesen(x);
        assert.equal(r.ok, false, `${JSON.stringify(x)} wurde angenommen`);
        assert.equal(typeof r.fehler, 'string');
      }
    }
  });

  test('falsche Art wird freundlich erklärt', () => {
    ungueltig(F.thekeLesen(code), /eine Bestellung und keine Einladung/);
    ungueltig(F.bestellungLesen(F.thekeKodieren(THEKE)), /eine Einladung zu einer Theke und keine Bestellung/);
    ungueltig(F.antwortLesen(code), /keine Antwort/);
  });

  test('neuere und unbekannte Version', () => {
    ungueltig(F.bestellungLesen(faelschen('b', ROH_B(), 2)), /neueren Version/);
    ungueltig(F.bestellungLesen(faelschen('b', ROH_B(), 0)), /kennt Krümelwerk nicht/);
  });

  test('zu lang', () => {
    ungueltig(F.bestellungLesen(`b1.${'A'.repeat(7000)}.abcde`), /zu lang/);
  });

  test('gültige Prüfsumme, aber kein JSON, kein Array oder kein UTF-8', () => {
    ungueltig(F.bestellungLesen(faelschen('b', 'kein json')), /unvollständig/);
    ungueltig(F.bestellungLesen(faelschen('b', { id: 'b1' })), /unvollständig/);
    ungueltig(F.bestellungLesen(faelschen('b', new Uint8Array([0x5b, 0xff, 0xfe, 0x5d]))), /unvollständig/);
    ungueltig(F.bestellungLesen(faelschen('b', '')), /unvollständig/);
  });

  test('Leerzeichen, Umbrüche und unsichtbare Zeichen im Code stören nicht', () => {
    const zerlegt = `${code.slice(0, 30)}\n  ${code.slice(30, 60)}${zz(0x200b)}${code.slice(60)} `;
    assert.equal(F.bestellungLesen(zerlegt).ok, true);
  });
});

describe('Strenges Lesen', () => {
  test('das Grundgerüst ist gültig', () => {
    const r = F.bestellungLesen(faelschen('b', ROH_B()));
    assert.equal(r.ok, true);
    assert.deepEqual(r.bestellung.posten, [{ rezept: 'zimtsterne', stueck: 20 }]);
    assert.equal(F.thekeLesen(faelschen('t', ROH_T())).ok, true);
    assert.equal(F.antwortLesen(faelschen('a', ROH_A())).ok, true);
  });

  test('Namen höchstens 40 Zeichen (ein Emoji zählt eins)', () => {
    assert.equal(mitB(2, 'J'.repeat(40)).ok, true);
    assert.equal(mitB(2, '🍪'.repeat(40)).ok, true);
    ungueltig(mitB(2, 'J'.repeat(41)), /zu lang/);
    ungueltig(mitT(1, 'T'.repeat(41)), /zu lang/);
    ungueltig(mitT(2, 'V'.repeat(41)), /zu lang/);
    ungueltig(mitA(3, 'A'.repeat(41)), /zu lang/);
    ungueltig(mitB(2, ''), /fehlt/);
    ungueltig(mitB(2, '   '), /fehlt/);
    ungueltig(mitB(2, 42), /falsches Format/);
  });

  test('Gruß, Hinweis, Dankeschön und Nachricht höchstens 200 Zeichen', () => {
    const t = ROH_T(); t[5] = 0; t[6] = 'g'.repeat(200);
    assert.equal(F.thekeLesen(faelschen('t', t)).ok, true);
    t[6] = 'g'.repeat(201);
    ungueltig(F.thekeLesen(faelschen('t', t)), /Gruß ist zu lang/);
    const b = ROH_B(); b[7] = 0; b[8] = 'h'.repeat(201);
    ungueltig(F.bestellungLesen(faelschen('b', b)), /Hinweis ist zu lang/);
    b[8] = 'h'.repeat(200); b[9] = 'd'.repeat(201);
    ungueltig(F.bestellungLesen(faelschen('b', b)), /Dankeschön ist zu lang/);
    const a = ROH_A(); a[4] = 'n'.repeat(201);
    ungueltig(F.antwortLesen(faelschen('a', a)), /Nachricht ist zu lang/);
  });

  test('Adressfelder höchstens 60 Zeichen, PLZ 4–5 Ziffern', () => {
    assert.equal(mitB(6, ['s'.repeat(60), '1234', 'o'.repeat(60)]).ok, true);
    ungueltig(mitB(6, ['s'.repeat(61), '12345', 'Ort']), /Straße ist zu lang/);
    ungueltig(mitB(6, ['Weg 1', '12345', 'o'.repeat(61)]), /Ort ist zu lang/);
    for (const plz of ['123', '123456', '12a45', '', 12345, null]) ungueltig(mitB(6, ['Weg 1', plz, 'Ort']), /Postleitzahl/);
    ungueltig(mitB(6, ['Weg 1', '12345']), /Adresse fehlt/);
    ungueltig(mitB(6, 0), /Adresse fehlt/);
    ungueltig(mitB(6, ['', '12345', 'Ort']), /Straße fehlt/);
  });

  test('Stückzahlen ganzzahlig von 1 bis 2000', () => {
    assert.equal(mitB(3, ['zimtsterne', 1]).ok, true);
    assert.equal(mitB(3, ['zimtsterne', 2000]).ok, true);
    for (const n of [0, -10, 2001, 1.5, '10', null]) ungueltig(mitB(3, ['zimtsterne', n]), /ganze Zahl von 1 bis 2000/);
    ungueltig(mitB(3, ['zimtsterne', 1500, 'zimtsterne', 600]), /ganze Zahl/); // zusammengelegt über 2000
    ungueltig(mitT(3, [['zimtsterne', 0]]), /Höchstmenge/);
    ungueltig(mitT(3, [['zimtsterne', 2001]]), /Höchstmenge/);
  });

  test('höchstens 20 Posten, doppelte werden zusammengelegt', () => {
    const viele = REZEPTE.slice(0, 21).flatMap((r) => [r.id, 10]);
    assert.equal(viele.length, 42);
    ungueltig(mitB(3, viele), /höchstens 20/);
    assert.equal(mitB(3, viele.slice(0, 40)).ok, true);
    ungueltig(mitB(3, ['zimtsterne']), /Posten/);
    ungueltig(mitB(3, 'zimtsterne'), /Posten/);
    assert.deepEqual(mitB(3, ['zimtsterne', 10, 'zimtsterne', 20]).bestellung.posten, [{ rezept: 'zimtsterne', stueck: 30 }]);
  });

  test('unbekannte Rezepte fallen weg und werden gezählt', () => {
    const r = mitB(3, ['zimtsterne', 10, 'gibtsnicht', 5, '__proto__', 5, 'constructor', 5]);
    assert.equal(r.ok, true);
    assert.equal(r.entfallen, 3);
    assert.deepEqual(r.bestellung.posten, [{ rezept: 'zimtsterne', stueck: 10 }]);
    ungueltig(mitB(3, ['gibtsnicht', 5]), /keine der Sorten/);
    ungueltig(mitB(3, []), /keine Sorte bestellt/);
    const t = mitT(3, ['zimtsterne', 'gibtsnicht', ['toString', 3]]);
    assert.equal(t.ok, true);
    assert.equal(t.entfallen, 2);
    assert.deepEqual(t.theke.sorten, [{ rezept: 'zimtsterne' }]);
    ungueltig(mitT(3, ['gibtsnicht']), /keine der Sorten/);
    ungueltig(mitT(3, []), /keine Sorte/);
    ungueltig(mitT(3, [42]), /Sortenliste/);
  });

  test('Datumsangaben JJJJ-MM-TT und plausibel', () => {
    const b = ROH_B();
    for (const d of ['2026-02-30', '2026-12-1', '19.12.2026', '1999-12-24', '2101-01-01', 20261219]) {
      b[7] = d;
      ungueltig(F.bestellungLesen(faelschen('b', b)), /Wunschtermin ist kein gültiges Datum/);
    }
    b[7] = '2028-02-29';
    assert.equal(F.bestellungLesen(faelschen('b', b)).bestellung.termin, '2028-02-29');
    const t = ROH_T(); t[5] = '2026-13-01';
    ungueltig(F.thekeLesen(faelschen('t', t)), /Bestellschluss/);
    const a = ROH_A(); a[4] = 0; a[5] = '2026-00-10';
    ungueltig(F.antwortLesen(faelschen('a', a)), /Termin/);
  });

  test('Zeitpunkte zwischen 2020 und 2100', () => {
    ungueltig(mitB(5, 1000), /Zeitpunkt/);
    ungueltig(mitB(5, 5000000000), /Zeitpunkt/);
    ungueltig(mitB(5, '1797240000'), /Zeitpunkt/);
    ungueltig(mitA(2, 1.5), /Zeitpunkt/);
    assert.equal(mitB(5, ERSTELLT).bestellung.erstellt, new Date(ERSTELLT * 1000).toISOString());
  });

  test('Steuerzeichen und überzählige Leerzeichen werden entfernt', () => {
    const von = `  Jo${zz(0x07)}nas${zz(0x202e)}  \n\t Ärmel${zz(0xfeff)} `;
    assert.equal(mitB(2, von).bestellung.von, 'Jo nas Ärmel');
    assert.equal(F.saeubern(`a${zz(0x2028)}b${zz(0x200b)}c${zz(0xd800)}`), 'a b c');
    assert.equal(F.saeubern(KOCHIN), KOCHIN, 'Emoji-Verbinder bleiben erhalten');
    assert.equal(F.saeubern(null), '');
    assert.equal(F.saeubern(42), '');
  });

  test('unbekannte Übergabe und unbekannter Status werden abgelehnt', () => {
    for (const u of ['x', 'abholen', 'B', '', 0, 'ab']) ungueltig(mitB(4, u), /Übergabe/);
    ungueltig(mitT(4, 'az'), /Übergabe ist unbekannt/);
    ungueltig(mitT(4, ''), /Übergabe fehlt/);
    ungueltig(mitT(4, 'abva'), /Übergabe fehlt/);
    assert.deepEqual(mitT(4, 'vaa').theke.uebergabe, ['abholen', 'versand'], 'doppelte fallen weg, feste Reihenfolge');
    for (const s of ['q', 'angenommen', 'N', '', 1]) ungueltig(mitA(1, s), /Status/);
  });

  test('Kennungen nur aus Buchstaben, Ziffern, _ und -', () => {
    for (const id of ['a b', '<script>', 'x'.repeat(33), '', 7, 'ä']) {
      ungueltig(mitB(0, id), /Kennung/);
      ungueltig(mitT(0, id), /Kennung/);
      ungueltig(mitA(0, id), /Kennung/);
    }
    ungueltig(mitB(1, 'tk 1'), /Kennung der Theke/);
  });

  test('fremder Text bleibt reiner Text (das Maskieren übernimmt html``)', () => {
    const r = mitB(2, '<img src=x onerror=alert(1)>');
    assert.equal(r.ok, true);
    assert.equal(r.bestellung.von, '<img src=x onerror=alert(1)>');
  });
});

describe('thekePruefen', () => {
  const gut = { name: 'Omas Backstube', von: 'Oma Lotte', sorten: [{ rezept: 'zimtsterne', max: 100 }], uebergabe: ['abholen'] };

  test('gültige Theke ergibt keine Fehler', () => {
    assert.deepEqual(F.thekePruefen(gut, HEUTE), {});
    assert.deepEqual(F.thekePruefen({ ...gut, schluss: HEUTE, sorten: [{ rezept: 'zimtsterne', max: '' }] }, HEUTE), {});
  });

  test('leere Theke meldet alle Pflichtfelder', () => {
    assert.deepEqual(Object.keys(F.thekePruefen({}, HEUTE)).sort(), ['name', 'sorten', 'uebergabe', 'von']);
    assert.ok(F.thekePruefen(null, HEUTE).name);
  });

  test('Längen, Höchstmengen, Übergabe, Bestellschluss, Gruß', () => {
    assert.ok(F.thekePruefen({ ...gut, name: 'n'.repeat(41) }, HEUTE).name);
    assert.ok(F.thekePruefen({ ...gut, von: 'v'.repeat(41) }, HEUTE).von);
    for (const max of [0, 2001, 1.5, 'zehn']) assert.ok(F.thekePruefen({ ...gut, sorten: [{ rezept: 'zimtsterne', max }] }, HEUTE)['max-zimtsterne'], `max ${max}`);
    assert.ok(F.thekePruefen({ ...gut, sorten: [{ rezept: 'gibtsnicht' }] }, HEUTE).sorten);
    assert.ok(F.thekePruefen({ ...gut, uebergabe: ['teleportieren'] }, HEUTE).uebergabe);
    assert.ok(F.thekePruefen({ ...gut, uebergabe: [] }, HEUTE).uebergabe);
    assert.match(F.thekePruefen({ ...gut, schluss: '2026-12-13' }, HEUTE).schluss, /Vergangenheit/);
    assert.match(F.thekePruefen({ ...gut, schluss: '2026-12-32' }, HEUTE).schluss, /gültiges Datum/);
    assert.ok(F.thekePruefen({ ...gut, gruss: 'g'.repeat(201) }, HEUTE).gruss);
    assert.deepEqual(F.thekePruefen({ ...gut, gruss: 'g'.repeat(200) }, HEUTE), {});
  });
});

describe('bestellungPruefen', () => {
  const theke = { id: 'tk1', name: 'Omas Backstube', von: 'Oma Lotte', sorten: [{ rezept: 'zimtsterne', max: 100 }, { rezept: 'vanillekipferl' }], uebergabe: ['abholen', 'bringen'], schluss: '2026-12-20' };
  const gut = { von: 'Jonas', posten: [{ rezept: 'zimtsterne', stueck: 60 }, { rezept: 'vanillekipferl', stueck: 0 }], uebergabe: 'abholen' };
  const pruefen = (aenderung, t = theke, heute = HEUTE) => F.bestellungPruefen({ ...gut, ...aenderung }, t, heute);

  test('gültige Bestellung ergibt keine Fehler (Sorten mit 0 Stück zählen nicht)', () => {
    assert.deepEqual(pruefen({}), {});
    assert.deepEqual(pruefen({ uebergabe: 'bringen', adresse: { strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt' }, termin: HEUTE }), {});
  });

  test('Name und Posten', () => {
    assert.ok(pruefen({ von: '  ' }).von);
    assert.ok(pruefen({ von: 'j'.repeat(41) }).von);
    assert.ok(pruefen({ posten: [] }).posten);
    assert.ok(pruefen({ posten: [{ rezept: 'zimtsterne', stueck: 0 }] }).posten);
    assert.ok(F.bestellungPruefen(null, theke, HEUTE).posten);
    const viele = Array.from({ length: 21 }, () => ({ rezept: 'zimtsterne', stueck: 10 }));
    assert.match(pruefen({ posten: viele }, null).posten, /Höchstens 20/);
    assert.match(pruefen({ posten: [{ rezept: 'gibtsnicht', stueck: 10 }] }).posten, /gibt es nicht/);
  });

  test('Höchstmenge, Angebot der Theke und Stückzahlen', () => {
    assert.match(pruefen({ posten: [{ rezept: 'zimtsterne', stueck: 150 }] })['stueck-zimtsterne'], /höchstens 100 Stück/);
    assert.match(pruefen({ posten: [{ rezept: 'elisenlebkuchen', stueck: 10 }] })['stueck-elisenlebkuchen'], /an dieser Theke nicht/);
    assert.match(pruefen({ posten: [{ rezept: 'vanillekipferl', stueck: 2500 }] })['stueck-vanillekipferl'], /2\.000/);
    assert.match(pruefen({ posten: [{ rezept: 'vanillekipferl', stueck: 1.5 }] })['stueck-vanillekipferl'], /ganze Stückzahl/);
    assert.match(pruefen({ posten: [{ rezept: 'vanillekipferl', stueck: -5 }] })['stueck-vanillekipferl'], /ganze Stückzahl/);
    assert.deepEqual(pruefen({ posten: [{ rezept: 'elisenlebkuchen', stueck: 10 }] }, null), {}, 'ohne Theke zählt nur die Grenze');
  });

  test('Übergabe und Adresse', () => {
    assert.ok(pruefen({ uebergabe: undefined }).uebergabe);
    assert.ok(pruefen({ uebergabe: 'beamen' }).uebergabe);
    assert.match(pruefen({ uebergabe: 'versand', adresse: { strasse: 'Weg 1', plz: '12345', ort: 'Ort' } }).uebergabe, /bietet die Theke nicht an/);
    assert.deepEqual(Object.keys(pruefen({ uebergabe: 'bringen' })).sort(), ['ort', 'plz', 'strasse']);
    assert.match(pruefen({ uebergabe: 'bringen', adresse: { strasse: 'Weg 1', plz: '123', ort: 'Ort' } }).plz, /4 oder 5 Ziffern/);
    assert.ok(pruefen({ uebergabe: 'bringen', adresse: { strasse: 's'.repeat(61), plz: '1234', ort: 'o'.repeat(61) } }).ort);
  });

  test('Wunschtermin, Bestellschluss und Textlängen', () => {
    assert.match(pruefen({ termin: '2026-12-13' }).termin, /Vergangenheit/);
    assert.match(pruefen({ termin: '2026-02-30' }).termin, /gültiges Datum/);
    assert.match(pruefen({}, theke, '2026-12-21').schluss, /Bestellschluss war am So\., 20\. Dezember/);
    assert.equal(pruefen({}, theke, '2026-12-20').schluss, undefined, 'am Tag des Bestellschlusses geht es noch');
    assert.ok(pruefen({ hinweis: 'h'.repeat(201) }).hinweis);
    assert.ok(pruefen({ dank: 'd'.repeat(201) }).dank);
    assert.deepEqual(pruefen({ hinweis: 'h'.repeat(200), dank: 'd'.repeat(200) }), {});
  });
});

describe('linkLesen', () => {
  const bCode = F.bestellungKodieren(BESTELLUNG);
  const tCode = F.thekeKodieren(THEKE);
  const aCode = F.antwortKodieren(ANTWORT);
  const bLink = F.linkBauen('bestellung', bCode, BASIS);

  test('ganzer Link und nackter Code, alle drei Arten', () => {
    assert.equal(bLink, `${BASIS}#/familie/eingang?b=${bCode}`);
    assert.deepEqual(F.linkLesen(bLink), { art: 'bestellung', code: bCode });
    assert.deepEqual(F.linkLesen(F.linkBauen('theke', tCode, `${BASIS}#/familie`)), { art: 'theke', code: tCode });
    assert.deepEqual(F.linkLesen(F.linkBauen('antwort', aCode, BASIS)), { art: 'antwort', code: aCode });
    assert.deepEqual(F.linkLesen(bCode), { art: 'bestellung', code: bCode });
    assert.deepEqual(F.linkLesen(`Code: ${tCode}`), { art: 'theke', code: tCode });
  });

  test('Messenger-Text mit Umbrüchen, Satzzeichen und unsichtbaren Zeichen', () => {
    const nachricht = F.nachrichtBestellung(BESTELLUNG, bLink, THEKE);
    assert.deepEqual(F.linkLesen(nachricht), { art: 'bestellung', code: bCode });
    const umgebrochen = `[14.12., 09:31] Jonas: Hallo Oma!\n${bLink.slice(0, 70)}\n${bLink.slice(70, 140)}${zz(0x200b)}\n${bLink.slice(140)}).\nLiebe Grüße 🎄`;
    assert.deepEqual(F.linkLesen(umgebrochen), { art: 'bestellung', code: bCode });
    assert.equal(F.bestellungLesen(F.linkLesen(umgebrochen).code).ok, true);
    const inKlammern = `<${bLink}>`;
    assert.equal(F.linkLesen(inKlammern).code, bCode);
  });

  test('URL-kodierter Link wird erkannt', () => {
    const kodiert = `${BASIS}%23/familie/eingang%3Fb%3D${bCode}`;
    assert.deepEqual(F.linkLesen(kodiert), { art: 'bestellung', code: bCode });
  });

  test('Link ohne Prüfsumme wird erkannt, das Lesen meldet ihn als unvollständig', () => {
    const ohne = bCode.slice(0, bCode.lastIndexOf('.'));
    const r = F.linkLesen(`${BASIS}#/familie/eingang?b=${ohne}`);
    assert.equal(r.art, 'bestellung');
    ungueltig(F.bestellungLesen(r.code), /unvollständig/);
  });

  test('nichts Erkennbares ergibt null', () => {
    for (const x of ['', 'Hallo Oma, bis Samstag!', 'https://example.org/?b=1', 'ab 1. Januar', 'b1.kurz', null, 42, {}, 'x'.repeat(20001)]) {
      assert.equal(F.linkLesen(x), null, JSON.stringify(x).slice(0, 40));
    }
  });
});

describe('Linklänge', () => {
  test('eine typische Bestellung bleibt deutlich unter 700 Zeichen', () => {
    const link = F.linkBauen('bestellung', F.bestellungKodieren(BESTELLUNG), BASIS);
    assert.ok(link.length < 700, `Bestell-Link hat ${link.length} Zeichen`);
    assert.ok(link.length < 500, `Bestell-Link hat ${link.length} Zeichen`);
  });

  test('Einladung und Antwort bleiben kurz', () => {
    const theke = F.linkBauen('theke', F.thekeKodieren(THEKE), BASIS);
    const antwort = F.linkBauen('antwort', F.antwortKodieren(ANTWORT), BASIS);
    assert.ok(theke.length < 700, `Einladung hat ${theke.length} Zeichen`);
    assert.ok(antwort.length < 400, `Antwort hat ${antwort.length} Zeichen`);
  });
});

describe('Summe und Backplan', () => {
  const b1 = { id: 'b1', von: 'Jonas', status: 'angenommen', termin: '2026-12-19', posten: [{ rezept: 'zimtsterne', stueck: 60 }, { rezept: 'vanillekipferl', stueck: 40 }] };
  const b2 = { id: 'b2', von: 'Mia', status: 'neu', posten: [{ rezept: 'vanillekipferl', stueck: 30 }] };
  const b3 = { id: 'b3', von: 'Paul', status: 'abgelehnt', posten: [{ rezept: 'elisenlebkuchen', stueck: 500 }] };

  test('summe zählt alles außer abgelehnten, meiste zuerst', () => {
    assert.deepEqual(F.summe([b1, b2, b3]), { stueck: 130, sorten: [{ rezept: 'vanillekipferl', stueck: 70 }, { rezept: 'zimtsterne', stueck: 60 }] });
    assert.deepEqual(F.summe([]), { stueck: 0, sorten: [] });
    assert.deepEqual(F.summe(null), { stueck: 0, sorten: [] });
    assert.deepEqual(F.summe([null, { posten: 'kaputt' }, { posten: [null, { rezept: 'zimtsterne', stueck: 'x' }, { rezept: 'zimtsterne', stueck: 5 }] }]), { stueck: 5, sorten: [{ rezept: 'zimtsterne', stueck: 5 }] });
  });

  test('inPlan baut Einträge mit Für, Bis und Bestellung', () => {
    let n = 0;
    const id = (vor) => `${vor}${++n}`;
    assert.deepEqual(F.inPlan(b1, { id }), [
      { id: 'p1', rezept: 'zimtsterne', stueck: 60, fuer: 'Jonas', bis: '2026-12-19', bestellung: 'b1' },
      { id: 'p2', rezept: 'vanillekipferl', stueck: 40, fuer: 'Jonas', bis: '2026-12-19', bestellung: 'b1' },
    ]);
    assert.deepEqual(F.inPlan(b2, { id }), [{ id: 'p3', rezept: 'vanillekipferl', stueck: 30, fuer: 'Mia', bestellung: 'b2' }]);
    assert.deepEqual(F.inPlan(b3, { id }), [], 'abgelehnte Bestellungen kommen nicht in den Plan');
    assert.deepEqual(F.inPlan({ ...b2, posten: [{ rezept: 'gibtsnicht', stueck: 5 }, { rezept: 'zimtsterne', stueck: 0 }] }, { id }), []);
    assert.deepEqual(F.inPlan(null), []);
    assert.match(F.inPlan(b2)[0].id, /^p[0-9a-z]+$/, 'ohne eigene Funktion entsteht eine Kennung');
  });

  test('planErgaenzen legt nichts doppelt an, ausPlan nimmt nur die eine Bestellung heraus', () => {
    const alt = [{ id: 'p0', rezept: 'vanillekipferl', stueck: 60 }];
    const einmal = F.planErgaenzen(alt, b1);
    assert.equal(einmal.length, 3);
    assert.equal(einmal[0], alt[0]);
    assert.ok(F.imPlan(einmal, 'b1'));
    assert.equal(F.imPlan(einmal, 'b2'), false);
    assert.equal(F.planErgaenzen(einmal, b1), einmal, 'zweites Mal ändert nichts');
    const beide = F.planErgaenzen(einmal, b2);
    assert.equal(beide.length, 4);
    assert.deepEqual(F.ausPlan(beide, 'b1').map((p) => p.bestellung), [undefined, 'b2']);
    assert.deepEqual(F.planErgaenzen(null, b2).length, 1);
    assert.deepEqual(F.ausPlan(null, 'b1'), []);
  });

  test('eingangUebernehmen: neu, schon da, älterer Link und geänderte Bestellung', () => {
    const jetzt = '2026-12-15T08:00:00.000Z';
    const erst = { ...b1, status: undefined, erstellt: '2026-12-14T09:30:00.000Z' };
    delete erst.status;
    const a = F.eingangUebernehmen([b2], erst, jetzt);
    assert.equal(a.art, 'neu');
    assert.deepEqual(a.liste.map((x) => x.id), ['b1', 'b2']);
    assert.equal(a.eintrag.status, 'neu');
    assert.equal(a.eintrag.empfangen, jetzt);
    // Die Bäckerin hat angenommen und geantwortet …
    const angenommen = a.liste.map((x) => (x.id === 'b1' ? { ...x, status: 'angenommen', antwort: { zeit: '2026-12-14T10:00:00.000Z', text: 'Gern' } } : x));
    // … derselbe Link noch einmal: nichts ändert sich
    const gleich = F.eingangUebernehmen(angenommen, erst, jetzt);
    assert.equal(gleich.art, 'gleich');
    assert.equal(gleich.liste, angenommen);
    // Jonas ändert seine Bestellung (gleiche Kennung, später erstellt): der neue Stand ersetzt den alten und ist wieder „neu“
    const geaendert = { ...erst, erstellt: '2026-12-14T11:00:00.000Z', posten: [{ rezept: 'zimtsterne', stueck: 80 }] };
    const g = F.eingangUebernehmen(angenommen, geaendert, jetzt);
    assert.equal(g.art, 'geaendert');
    assert.equal(g.liste.length, 2);
    assert.deepEqual(g.liste[0].posten, [{ rezept: 'zimtsterne', stueck: 80 }]);
    assert.equal(g.liste[0].status, 'neu');
    assert.deepEqual(g.liste[0].antwort, { zeit: '2026-12-14T10:00:00.000Z', text: 'Gern' }, 'die frühere Antwort bleibt sichtbar');
    // Danach noch einmal der alte Link: er überschreibt die neuere Fassung nicht
    const aelter = F.eingangUebernehmen(g.liste, erst, jetzt);
    assert.equal(aelter.art, 'aelter');
    assert.equal(aelter.liste, g.liste);
    assert.equal(F.eingangUebernehmen(null, { ...b2, theke: 'beispiel' }, jetzt).eintrag.beispiel, true);
  });

  test('planAnpassen: geänderte Mengen und Sorten, Kennungen und andere Einträge bleiben', () => {
    let n = 0;
    const id = (vor) => `${vor}x${++n}`;
    const plan = [{ id: 'p0', rezept: 'vanillekipferl', stueck: 60 }, ...F.inPlan(b1, { id })];
    assert.deepEqual(plan.map((p) => p.id), ['p0', 'px1', 'px2']);
    const neu = { ...b1, termin: undefined, posten: [{ rezept: 'zimtsterne', stueck: 90 }, { rezept: 'elisenlebkuchen', stueck: 12 }] };
    const p = F.planAnpassen(plan, neu, { id });
    assert.deepEqual(p, [
      { id: 'p0', rezept: 'vanillekipferl', stueck: 60 },
      { id: 'px1', rezept: 'zimtsterne', stueck: 90, fuer: 'Jonas', bestellung: 'b1' },
      { id: 'px4', rezept: 'elisenlebkuchen', stueck: 12, fuer: 'Jonas', bestellung: 'b1' },
    ]);
    assert.equal(F.planAnpassen(plan, b2), plan, 'nicht im Plan: nichts ändern');
    assert.deepEqual(F.planAnpassen(plan, { ...b1, status: 'abgelehnt' }).map((x) => x.id), ['p0']);
  });

  test('naechsterStatus folgt dem üblichen Weg', () => {
    assert.equal(F.naechsterStatus('neu'), 'angenommen');
    assert.equal(F.naechsterStatus('fertig'), 'uebergeben');
    assert.equal(F.naechsterStatus('uebergeben'), null);
    assert.equal(F.naechsterStatus('abgelehnt'), null);
  });
});

describe('Datum und Sätze', () => {
  test('datumGueltig, tagePlus, datumText', () => {
    assert.ok(F.datumGueltig('2028-02-29'));
    assert.equal(F.datumGueltig('2027-02-29'), false);
    assert.equal(F.tagePlus('2026-12-28', 7), '2027-01-04');
    assert.equal(F.tagePlus('kaputt', 7), '');
    assert.equal(F.datumText('2026-12-19', HEUTE), 'Sa., 19. Dezember');
    assert.equal(F.datumText('2027-01-02', HEUTE), 'Sa., 2. Januar 2027');
    assert.equal(F.datumText('19.12.2026', HEUTE), '');
    assert.match(F.heuteText(new Date(2026, 11, 4)), /^2026-12-04$/);
  });

  test('antwortSatz passt den Termin an die Übergabe an', () => {
    const a = { status: 'angenommen', von: 'Oma Lotte', termin: '2026-12-19' };
    assert.equal(F.antwortSatz(a, { uebergabe: 'abholen' }, HEUTE), 'Oma Lotte hat deine Bestellung angenommen – abholbereit ab Sa., 19. Dezember.');
    assert.equal(F.antwortSatz(a, { uebergabe: 'bringen' }, HEUTE), 'Oma Lotte hat deine Bestellung angenommen – die Plätzchen kommen am Sa., 19. Dezember.');
    assert.equal(F.antwortSatz(a, { uebergabe: 'versand' }, HEUTE), 'Oma Lotte hat deine Bestellung angenommen – die Plätzchen gehen am Sa., 19. Dezember auf die Reise.');
    assert.equal(F.antwortSatz(a, null, HEUTE), 'Oma Lotte hat deine Bestellung angenommen – Termin: Sa., 19. Dezember.');
    assert.equal(F.antwortSatz({ ...a, status: 'abgelehnt' }, null, HEUTE), 'Oma Lotte kann deine Bestellung diesmal leider nicht annehmen.');
    assert.equal(F.antwortSatz({ status: 'fertig', von: '' }, null, HEUTE), 'Die Theke hat deine Plätzchen fertig gebacken.');
    assert.equal(F.antwortSatz({ status: 'unbekannt', von: 'X' }), '');
    assert.equal(F.antwortSatz(null), '');
  });

  test('Nachrichtentexte enthalten Link, Namen und Bestellschluss', () => {
    const link = F.linkBauen('theke', F.thekeKodieren(THEKE), BASIS);
    const t = F.nachrichtTheke(THEKE, link, HEUTE);
    assert.ok(t.includes(link));
    assert.match(t, /Bestellschluss: So\., 20\. Dezember\./);
    assert.match(t, /Liebe Grüße, Oma Lotte/);
    const b = F.nachrichtBestellung(BESTELLUNG, 'LINK', THEKE);
    assert.match(b, /^Hallo Oma Lotte/);
    assert.match(b, /40 Vanillekipferl, 60 Zimtsterne, 20 Elisenlebkuchen/);
    const a = F.nachrichtAntwort(ANTWORT, 'LINK', BESTELLUNG, HEUTE);
    assert.match(a, /^Hallo Jonas Ärmel, ich habe deine Bestellung angenommen – die Plätzchen kommen am Sa\., 19\. Dezember\./);
    assert.ok(a.includes(ANTWORT.text));
  });
});
