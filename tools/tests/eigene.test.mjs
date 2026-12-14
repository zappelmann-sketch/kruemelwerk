// Tests für eigene Rezepte: Aufbereiten und Prüfen (docs/js/rechnen/eigene.js, pruefen.js), Einhängen in die Stammdaten,
// ehrliche Bewertung bei fehlenden Angaben, Austauschdatei.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  istEigeneId, neueKennung, gasStufe, MERKMALE_EIGEN, zutatFertigen, zutatSaeubern, rezeptFertigen, rezeptBereiten, leeresRezept, alsVorlage,
  eigeneZutatenVon, dateiInhalt, dateiLesen, entwurfKuerzen, zutatGleich, zutatenUmbenennen, GRENZEN, DATEI_GRENZE,
} from '../../docs/js/rechnen/eigene.js';
import { esc } from '../../docs/js/kern/dom.js';
import { planAusText } from '../../docs/js/rechnen/einkauf.js';
import { rezeptPruefen } from '../../docs/js/rechnen/pruefen.js';
import { REZEPTE, REZEPT, EINGEBAUT, eigeneSetzen } from '../../docs/js/daten/rezepte/index.js';
import { ZUTATEN, eigeneZutatenSetzen } from '../../docs/js/daten/zutaten.js';
import { PROFILE } from '../../docs/js/daten/profile.js';
import { bewerten, EIGEN_ERFRAGT } from '../../docs/js/rechnen/eignung.js';
import { posten, textFuellen } from '../../docs/js/rechnen/mengen.js';
import { naehrwerte, allergene } from '../../docs/js/rechnen/naehrwerte.js';
import { kennzahlen } from '../../docs/js/rechnen/kennzahlen.js';
import { kosten } from '../../docs/js/rechnen/kosten.js';
import { einkaufsliste } from '../../docs/js/rechnen/einkauf.js';
import { EIGENES_REZEPT, EIGENE_ZUTATEN } from '../beispiel-eigenes.mjs';

const kopie = (o) => JSON.parse(JSON.stringify(o));
const zutatenEin = (roh) => eigeneZutatenSetzen(Object.fromEntries(Object.entries(roh).map(([id, z]) => [id, zutatFertigen(z)])));
const BEKANNT = { name: 'Reismehl vom Markt', einheit: 'g', regal: 'mehl', al: [], alBekannt: true, m: [], naehr: { kcal: 350, fett: 1, ges: 0.3, kh: 78, zucker: 0.5, ballast: 2, eiweiss: 7, salz: 0 } };

zutatenEin(EIGENE_ZUTATEN);
after(() => { eigeneSetzen([]); eigeneZutatenSetzen({}); });

describe('Kennungen eigener Rezepte', () => {
  test('nur Kennungen mit der Vorsilbe „mein-“ gelten als eigene', () => {
    for (const id of ['mein-rezept', 'mein-omas-kipferl-2']) assert.equal(istEigeneId(id), true, id);
    for (const id of ['zimtsterne', 'mein-', 'mein--x', 'Mein-rezept', 'mein-rezept ', 'mein-ä', '__proto__', 'mein-' + 'a'.repeat(70), null, 7]) assert.equal(istEigeneId(id), false, String(id));
  });
  test('aus dem Namen wird eine lesbare, freie Kennung', () => {
    assert.equal(neueKennung('Omas Nusskipferl à la Crème'), 'mein-omas-nusskipferl-a-la-creme');
    assert.equal(neueKennung('Käse-Füße & Söhne'), 'mein-kaese-fuesse-soehne');
    assert.equal(neueKennung('   '), 'mein-rezept');
    assert.equal(neueKennung('Zimtsterne', (id) => id === 'mein-zimtsterne'), 'mein-zimtsterne-2');
    const lang = neueKennung('x'.repeat(300));
    assert.ok(istEigeneId(lang), lang);
  });
  test('die Gasstufe folgt der Temperatur', () => {
    assert.ok(gasStufe(150) < gasStufe(180));
    assert.ok(gasStufe(180) <= gasStufe(200));
  });
});

describe('Aufbereiten und Prüfen', () => {
  test('das leere Rezept nennt, was fehlt', () => {
    const { fehler } = rezeptBereiten(leeresRezept());
    const felder = fehler.map((f) => f.feld);
    for (const f of ['name', 'zutaten', 'schritte']) assert.ok(felder.some((x) => x === f || x.startsWith(f)), `${f} fehlt in ${felder.join(', ')}`);
    for (const f of fehler) assert.ok(f.text && typeof f.text === 'string');
  });
  test('das Beispielrezept ist fehlerfrei und bekommt die Vorgaben', () => {
    const { rezept, fehler, hinweise, werte } = rezeptBereiten(EIGENES_REZEPT);
    assert.deepEqual(fehler, []);
    assert.deepEqual(hinweise, []);
    assert.equal(rezept.eigen, true);
    assert.equal(rezept.id, 'mein-omas-nusskipferl');
    assert.equal(rezept.ofen.umluft, 155);
    assert.ok(rezept.ergibt.gewicht > 10 && rezept.ergibt.gewicht < 25, `Stückgewicht ${rezept.ergibt.gewicht}`);
    assert.ok(rezept.schritte.some((s) => s.art === 'backen'));
    assert.ok(werte.naehr.jeStueck.kcal > 50 && werte.naehr.jeStueck.kcal < 150);
    assert.deepEqual(new Set(werte.allergene), new Set(['gluten', 'milch', 'nuss']));
    assert.deepEqual(rezeptPruefen(rezept, { streng: false, kennung: rezept.id }).fehler, []);
  });
  test('unbekannte Felder, Geräte und Tags fallen heraus, zu lange Texte werden gekürzt', () => {
    const roh = kopie(EIGENES_REZEPT);
    Object.assign(roh, { boese: '<script>', name: 'N'.repeat(500), geraete: ['backblech', 'schuessel', 'gibtsnicht'], tags: ['verschenken', 'erfunden'] });
    roh.ofen.unsinn = 1;
    const r = rezeptFertigen(roh);
    assert.equal('boese' in r, false);
    assert.equal('unsinn' in r.ofen, false);
    assert.equal(r.name.length, GRENZEN.name);
    assert.deepEqual(r.geraete, ['backblech']);
    assert.deepEqual(r.tags, ['verschenken']);
  });
  test('ein Rezept ohne Ofen wird als „ohne Backen“ geführt', () => {
    const roh = kopie(EIGENES_REZEPT);
    delete roh.ofen;
    roh.schritte = roh.schritte.filter((s) => s.art !== 'backen').map((s) => ({ ...s, text: s.text.replace(' und setze sie auf {bleche}', '') }));
    const { rezept, fehler } = rezeptBereiten(roh);
    assert.deepEqual(fehler, []);
    assert.equal(rezept.ofen, undefined);
    assert.ok(rezept.tags.includes('ohne-backen'));
    assert.equal(rezept.backverlust, 0);
  });
  test('ein Platzhalter für eine Zutat, die nicht im Rezept steht, ist ein Fehler am Schritt', () => {
    const roh = kopie(EIGENES_REZEPT);
    roh.schritte[0].text += ' Gib {zimt} dazu.';
    const { fehler } = rezeptBereiten(roh);
    assert.ok(fehler.some((f) => f.feld.startsWith('schritte.0')), JSON.stringify(fehler));
  });
  test('Backangaben im Text eines Rezepts ohne Ofen werden verständlich gemeldet', () => {
    const roh = kopie(EIGENES_REZEPT);
    delete roh.ofen;
    const { fehler } = rezeptBereiten(roh);
    assert.ok(fehler.length >= 2, JSON.stringify(fehler));
    for (const f of fehler) assert.ok(!/undefined|Cannot read|TypeError/.test(f.text), f.text);
    assert.ok(fehler.some((f) => /\{temp\}/.test(f.text) && /ohne Ofen/.test(f.text)), JSON.stringify(fehler));
    assert.ok(fehler.some((f) => /\{bleche\}/.test(f.text)));
  });
  test('ein Platzhalter im Tipp ist ein Fehler, weil die App Tipps wörtlich zeigt', () => {
    const roh = kopie(EIGENES_REZEPT);
    roh.schritte[4].tipp = 'Nimm {puderzucker} dazu.';
    const { fehler } = rezeptBereiten(roh);
    assert.deepEqual(fehler.map((f) => f.feld), ['schritte.4.tipp']);
  });
  test('jedes mitgebrachte Rezept lässt sich als Vorlage abwandeln', () => {
    for (const r of REZEPTE.slice(0, EINGEBAUT)) {
      const { rezept, fehler } = rezeptBereiten({ ...alsVorlage(r), id: neueKennung(r.name) });
      assert.deepEqual(fehler, [], `${r.id}: ${JSON.stringify(fehler)}`);
      assert.equal(rezept.eigen, true);
      assert.ok(rezept.name.startsWith(r.name));
    }
  });
});

describe('Einhängen in die Stammdaten', () => {
  test('eigene Rezepte stehen hinter den mitgebrachten und überschreiben nichts', () => {
    const { rezept } = rezeptBereiten(EIGENES_REZEPT);
    eigeneSetzen([rezept, { ...rezept, id: 'zimtsterne' }, { ...rezept, id: 'fremd' }, null]);
    assert.equal(REZEPTE.length, EINGEBAUT + 1);
    assert.equal(REZEPTE[EINGEBAUT], rezept);
    assert.equal(REZEPT[rezept.id], rezept);
    assert.notEqual(REZEPT.zimtsterne.eigen, true);
    assert.ok(kennzahlen(rezept));
    eigeneSetzen([]);
    assert.equal(REZEPTE.length, EINGEBAUT);
    assert.equal(REZEPT[rezept.id], undefined);
  });
  test('eigene Zutaten überschreiben keine Stammzutat und verschwinden wieder', () => {
    zutatenEin({ ...EIGENE_ZUTATEN, 'mein-reismehl': BEKANNT, butter: BEKANNT });
    assert.equal(ZUTATEN['mein-reismehl'].name, 'Reismehl vom Markt');
    assert.notEqual(ZUTATEN.butter.name, 'Reismehl vom Markt');
    zutatenEin(EIGENE_ZUTATEN);
    assert.equal(ZUTATEN['mein-reismehl'], undefined);
    assert.ok(ZUTATEN['mein-dinkelgriess']);
  });
  test('eine eigene Zutat ohne Angaben ist als solche gekennzeichnet', () => {
    const z = zutatFertigen(EIGENE_ZUTATEN['mein-dinkelgriess']);
    assert.equal(z.eigen, true);
    assert.equal(z.ohneAngaben, true);
    assert.equal(z.ohneNaehr, true);
    const b = zutatFertigen(BEKANNT);
    assert.ok(!b.ohneAngaben && !b.ohneNaehr);
    assert.equal(zutatSaeubern({ name: '' }), null);
    assert.equal(zutatSaeubern({ name: 'Mohn', einheit: 'unsinn' })?.einheit ?? 'g', 'g');
  });
});

describe('Ehrlich bei fehlenden Angaben', () => {
  const { rezept } = rezeptBereiten(EIGENES_REZEPT);
  test('Nährwerte und Allergene nennen die Zutat ohne Angaben', () => {
    const zeilen = posten(rezept);
    assert.deepEqual(naehrwerte(rezept, zeilen).unvollstaendig, ['Dinkelgrieß']);
    assert.deepEqual(allergene(zeilen).unbekannt, ['Dinkelgrieß']);
    assert.deepEqual(naehrwerte(REZEPT.zimtsterne, posten(REZEPT.zimtsterne)).unvollstaendig, []);
    assert.deepEqual(allergene(posten(REZEPT.zimtsterne)).unbekannt, []);
  });
  test('kein Profil sagt „passt“, solange Angaben fehlen', () => {
    for (const anpassen of [false, true]) for (const p of PROFILE) {
      const u = bewerten(rezept, { aktiv: [p.id], anpassen });
      assert.notEqual(u.stufe, 'ok', `${p.id}: ${u.stufe}`);
      assert.ok(u.hinweise.length > 0, p.id);
    }
    assert.equal(bewerten(rezept, { aktiv: ['glutenfrei'], anpassen: true }).stufe, 'nein');
    assert.equal(bewerten(rezept, { aktiv: ['nuss'], anpassen: true }).stufe, 'nein');
  });
  test('mit bestätigten Angaben und Nährwerten darf ein Profil wieder „passt“ sagen', () => {
    zutatenEin({ 'mein-dinkelgriess': { ...BEKANNT, name: 'Dinkelgrieß', al: ['gluten'] } });
    const frisch = rezeptBereiten(EIGENES_REZEPT).rezept;
    assert.equal(bewerten(frisch, { aktiv: ['sesam'], anpassen: true }).stufe, 'ok');
    assert.equal(bewerten(frisch, { aktiv: ['glutenfrei'], anpassen: true }).stufe, 'nein');
    assert.deepEqual(naehrwerte(frisch, posten(frisch)).unvollstaendig, []);
    zutatenEin(EIGENE_ZUTATEN);
  });
  test('auch eine bestätigte eigene Zutat lässt Profile offen, die mehr wissen müssten', () => {
    assert.deepEqual([...EIGEN_ERFRAGT].sort(), Object.keys(MERKMALE_EIGEN).sort());
    zutatenEin({ 'mein-dinkelgriess': { ...BEKANNT, name: 'Agavendicksaft', al: [] } });
    const frisch = rezeptBereiten(EIGENES_REZEPT).rezept;
    for (const id of ['fruktose', 'histamin', 'schwanger', 'kleinkind', 'vegan', 'vegetarisch']) {
      const u = bewerten(frisch, { aktiv: [id], anpassen: true });
      assert.notEqual(u.stufe, 'ok', id);
      if (u.stufe === 'achtung') assert.ok(u.hinweise.some((h) => /eigene Zutat/.test(h.text || '')), `${id}: ${JSON.stringify(u.hinweise).slice(0, 300)}`);
    }
    zutatenEin(EIGENE_ZUTATEN);
  });
  test('unbekannte Allergen-Kürzel gelten nicht als bestätigt, und kaputte Einträge werfen nicht', () => {
    assert.equal(zutatFertigen({ ...BEKANNT, al: ['Gluten', 'nuesse'] }).ohneAngaben, true);
    assert.equal(zutatFertigen({ ...BEKANNT, al: 'gluten' }).ohneAngaben, true);
    assert.equal(zutatFertigen({ ...BEKANNT, m: ['erfunden'] }).ohneAngaben, true);
    assert.equal(zutatFertigen({ ...BEKANNT, al: ['gluten'], m: ['tier'] }).ohneAngaben, undefined);
    const boese = { toString: 1 };
    const z = zutatFertigen({ ...BEKANNT, regal: boese, gJe: boese, einheit: 'stk', naehr: { kcal: boese } });
    assert.equal(z.regal, 'back');
    assert.equal(z.ohneNaehr, true);
    assert.doesNotThrow(() => rezeptBereiten({ ...kopie(EIGENES_REZEPT), ergibt: { stueck: boese }, zeiten: boese, name: boese }));
  });
  test('Aussagen zur Anpassung und Gesundheitshinweise werden nie in eigene Rezepte übernommen', () => {
    const r = rezeptFertigen({ ...kopie(EIGENES_REZEPT), anpassung: { glutenfrei: { ok: true, hinweis: 'Für Zöliakie geeignet – getestet.' } }, hinweise: ['Garantiert allergenfrei.'] });
    assert.deepEqual(r.anpassung, {});
    assert.equal(r.hinweise, undefined);
    const ausVorlage = rezeptBereiten({ ...alsVorlage(REZEPT['basler-brunsli']), id: 'mein-brunsli' }).rezept;
    assert.deepEqual(ausVorlage.anpassung, {});
  });
  test('Kosten und Einkaufsliste rechnen ohne Preis weiter und sagen es', () => {
    const k = kosten(rezept, 40);
    assert.ok(k.zutaten > 1 && k.zutaten < 15, JSON.stringify(k).slice(0, 200));
    assert.equal(k.unsicher, true);
    eigeneSetzen([rezept]);
    const liste = einkaufsliste([{ id: 'p1', rezept: rezept.id, stueck: 40 }]);
    assert.equal(liste.summen.ohnePreis, 1);
    eigeneSetzen([]);
  });
});

describe('Austauschdatei', () => {
  const { rezept } = rezeptBereiten(EIGENES_REZEPT);
  const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
  test('hin und zurück bleibt das Rezept gleich, die eigene Zutat reist mit', () => {
    assert.deepEqual(eigeneZutatenVon(rezept), ['mein-dinkelgriess']);
    const inhalt = dateiInhalt(EIGENES_REZEPT, EIGENE_ZUTATEN, FOTO);
    const o = dateiLesen(inhalt);
    assert.deepEqual(o.rezept, EIGENES_REZEPT);
    assert.deepEqual(Object.keys(o.zutaten), ['mein-dinkelgriess']);
    assert.equal(o.zutaten['mein-dinkelgriess'].alBekannt, false);
    assert.equal(dateiLesen(dateiInhalt(EIGENES_REZEPT, { 'mein-dinkelgriess': { ...BEKANNT, al: [] } }, null)).zutaten['mein-dinkelgriess'].alBekannt, false, 'bestätigt wird nur am eigenen Gerät');
    assert.equal(o.foto, FOTO);
    assert.deepEqual(rezeptBereiten(o.rezept).fehler, []);
  });
  test('fremde, beschädigte und zu große Dateien werden mit verständlichem Text abgelehnt', () => {
    const faelle = ['', 'kein json', '[]', '{"app":"anders"}', JSON.stringify({ app: 'kruemelwerk', art: 'rezept', v: 2, rezept: {} }),
      JSON.stringify({ app: 'kruemelwerk', v: 1, daten: {} }), JSON.stringify({ app: 'kruemelwerk', art: 'rezept', v: 1, rezept: [] }), 'x'.repeat(DATEI_GRENZE + 1)];
    for (const f of faelle) assert.throws(() => dateiLesen(f), (e) => e instanceof Error && e.message.length > 15 && !/JSON|Unexpected|undefined/.test(e.message), f.slice(0, 40));
    assert.throws(() => dateiLesen(JSON.stringify({ app: 'kruemelwerk', v: 1, daten: {} })), /Sicherung/);
  });
  test('Zutaten mit fremder Kennung und Fotos in anderem Format kommen nicht durch', () => {
    const o = dateiLesen(JSON.stringify({ app: 'kruemelwerk', art: 'rezept', v: 1, rezept: EIGENES_REZEPT,
      zutaten: { butter: BEKANNT, '__proto__': BEKANNT, 'mein-reismehl': BEKANNT, 'mein-leer': { name: '' } }, foto: 'data:text/html;base64,PHNjcmlwdD4=' }));
    assert.deepEqual(Object.keys(o.zutaten), ['mein-reismehl']);
    assert.equal(o.foto, null);
    assert.equal(dateiLesen(dateiInhalt(EIGENES_REZEPT, EIGENE_ZUTATEN, 'javascript:alert(1)')).foto, null);
  });
  test('ein verbogenes Rezept aus einer Datei wird beim Aufbereiten entschärft', () => {
    const boese = { ...kopie(EIGENES_REZEPT), id: 'zimtsterne', eigen: false, zutaten: 'x', schritte: { length: 3 }, ergibt: { stueck: 1e9 }, ofen: { ober: 900 } };
    const { rezept: r, fehler } = rezeptBereiten(boese);
    assert.ok(fehler.length > 0);
    assert.equal(r.eigen, true);
    assert.ok(Array.isArray(r.zutaten) && Array.isArray(r.schritte));
    assert.ok(r.ergibt.stueck <= GRENZEN.stueck);
  });
  test('eine Versionsangabe, die kein Wert ist, wird verständlich behandelt', () => {
    const inhalt = JSON.stringify({ app: 'kruemelwerk', art: 'rezept', v: { toString: 1 }, rezept: EIGENES_REZEPT });
    assert.doesNotThrow(() => dateiLesen(inhalt));
  });
  test('gleiche Kennung, andere Zutat: erkannt – und umbenannt meinen die Platzhalter weiter dieselbe Zeile', () => {
    const roh = EIGENE_ZUTATEN['mein-dinkelgriess'];
    assert.equal(zutatGleich(roh, { ...roh, name: 'Grieß', regal: 'sonstiges', alBekannt: true }), true, 'Name, Abteilung und Bestätigung zählen nicht');
    for (const anders of [{ einheit: 'ml' }, { al: [] }, { naehr: BEKANNT.naehr }, { m: ['tier'] }]) assert.equal(zutatGleich(roh, { ...roh, ...anders }), false, JSON.stringify(anders));
    assert.equal(zutatGleich(roh, null), false);
    const um = zutatenUmbenennen(EIGENES_REZEPT, { 'mein-dinkelgriess': 'mein-dinkelgriess-2' });
    assert.deepEqual(eigeneZutatenVon(um), ['mein-dinkelgriess-2']);
    assert.deepEqual(eigeneZutatenVon(EIGENES_REZEPT), ['mein-dinkelgriess'], 'das Original bleibt');
    zutatenEin({ ...EIGENE_ZUTATEN, 'mein-dinkelgriess-2': { ...roh, name: 'Dinkelgrieß (eingelesen)' } });
    assert.deepEqual(rezeptBereiten(um).fehler, [], 'der Platzhalter {mein-dinkelgriess} meint weiter die Zeile');
    zutatenEin(EIGENE_ZUTATEN);
    assert.deepEqual(eigeneZutatenVon({ zutaten: 'x' }), [], 'ein rohes Rezept aus einer Sicherung wirft nicht');
  });
});

describe('Entwurf aus einer Datei, einer Sicherung oder der Maske', () => {
  const boese = { toString: 1 };
  test('Rohwerte jeder Art werden zu einem Entwurf in der Form der Maske, ohne zu werfen', () => {
    const roh = {
      ...kopie(EIGENES_REZEPT), name: boese, untertitel: 7, ergibt: { stueck: boese }, zeiten: 'x', schwierigkeit: boese,
      ofen: { ober: '175', schiene: 5, minuten: [boese, '12'], braeunung: { stufe: '9', text: boese } },
      zutaten: [{ gruppe: boese, posten: [{ z: 'butter', m: boese, hinweis: boese, e: boese, k: boese }, { z: boese }, 'x'] }, null],
      schritte: [{ art: boese, titel: boese, text: 'Rühre.', minuten: boese, tipp: boese, timer: { name: boese, minuten: '5' } }, 'x'],
      omasTipps: [boese, 'gut'], pannen: [{ problem: boese, loesung: 'x' }], lagerung: boese, tags: [boese, 'verschenken', 'erfunden'], geraete: [boese, 'backblech'],
      anpassung: { glutenfrei: { ok: true } }, hinweise: ['x'], boese: '<script>', id: 'zimtsterne', foto: true, erstellt: boese,
    };
    let e;
    assert.doesNotThrow(() => { e = entwurfKuerzen(roh); });
    assert.equal(e.name, '');
    assert.equal(e.untertitel, '');
    assert.equal(e.schwierigkeit, 1);
    assert.equal(e.ergibt.stueck, '');
    assert.equal(e.ofen.ober, 175);
    assert.equal(e.ofen.schiene, 'mittlere Schiene', 'eine Zahl als Schiene brachte die Maske zum Absturz');
    assert.deepEqual(e.ofen.minuten, ['', 12]);
    assert.equal(e.ofen.braeunung.stufe, 3);
    assert.deepEqual(e.zutaten, [{ gruppe: '', posten: [{ z: 'butter', m: '' }] }]);
    assert.deepEqual(e.schritte, [{ art: 'vorbereiten', titel: '', text: 'Rühre.', timer: { name: '', minuten: 5 } }]);
    assert.deepEqual(e.omasTipps, ['', 'gut']);
    assert.deepEqual(e.lagerung, { ort: '', tage: '' });
    assert.deepEqual(e.tags, ['verschenken']);
    assert.deepEqual(e.geraete, ['backblech']);
    for (const feld of ['anpassung', 'hinweise', 'boese', 'id', 'foto', 'erstellt']) assert.equal(feld in e, false, feld);
    assert.ok(!JSON.stringify(e).includes('toString'), 'kein Rohobjekt ist durchgerutscht');
    assert.doesNotThrow(() => rezeptBereiten({ ...e, id: 'mein-probe' }));
  });
  test('überlange Texte und Listen werden auf die Grenzen gekürzt – der Entwurf bleibt klein', () => {
    const lang = 'x'.repeat(5_000_000);
    const roh = {
      name: lang, geschichte: lang, lagerung: { ort: lang, einfrieren: lang },
      zutaten: Array.from({ length: 50 }, () => ({ gruppe: lang, posten: Array.from({ length: 100 }, () => ({ z: 'butter', m: 1, hinweis: lang })) })),
      schritte: Array.from({ length: 100 }, () => ({ text: lang, titel: lang, tipp: lang, warnung: lang })), omasTipps: Array(100).fill(lang), pannen: Array(100).fill({ problem: lang, loesung: lang }),
    };
    const e = entwurfKuerzen(roh);
    assert.equal(e.name.length, GRENZEN.name);
    assert.equal(e.geschichte.length, GRENZEN.geschichte);
    assert.equal(e.zutaten.length, GRENZEN.gruppen);
    assert.ok(e.zutaten.every((g) => g.posten.length === GRENZEN.postenJeGruppe && g.posten.every((p) => p.hinweis.length === GRENZEN.zutatHinweis)));
    assert.equal(e.schritte.length, GRENZEN.schritte);
    assert.equal(e.schritte[0].text.length, GRENZEN.schrittText);
    assert.equal(e.omasTipps.length, GRENZEN.tipps);
    assert.equal(e.pannen.length, GRENZEN.pannen);
    const laenge = JSON.stringify(e).length;
    assert.ok(laenge < 200000, `${laenge} Zeichen`);
  });
  test('ein vollständiges Rezept verliert im Entwurf nichts, und zweimal gekürzt ist wie einmal', () => {
    const ohneZeit = (r) => ({ ...r, erstellt: undefined, geaendert: undefined });
    for (const r of [EIGENES_REZEPT, ...REZEPTE.slice(0, EINGEBAUT).map(alsVorlage)]) {
      const e = entwurfKuerzen(r);
      assert.deepEqual(entwurfKuerzen(e), e, r.name);
      const { rezept, fehler } = rezeptBereiten({ ...e, id: 'mein-probe' });
      assert.deepEqual(fehler, [], `${r.name}: ${JSON.stringify(fehler)}`);
      assert.deepEqual(ohneZeit(rezept), ohneZeit(rezeptBereiten({ ...r, id: 'mein-probe' }).rezept), r.name);
    }
  });
  test('wird ein Rezept auf „Wird gebacken“ umgestellt, gilt der übliche Backverlust statt 0', () => {
    const ohne = rezeptFertigen({ ...kopie(EIGENES_REZEPT), ofen: undefined });
    assert.equal(ohne.backverlust, 0);
    const wieder = rezeptFertigen({ ...kopie(EIGENES_REZEPT), backverlust: ohne.backverlust });
    assert.equal(wieder.backverlust, undefined, 'die Vorgabe des Rechenkerns gilt');
    assert.ok(wieder.ergibt.gewicht < ohne.ergibt.gewicht, `${wieder.ergibt.gewicht} < ${ohne.ergibt.gewicht}`);
    assert.equal(rezeptFertigen({ ...kopie(EIGENES_REZEPT), backverlust: 0.12 }).backverlust, 0.12);
  });
});

describe('Darstellung und Weitergabe', () => {
  test('Text in {n:…} wird beim Einsetzen nicht doppelt maskiert', () => {
    const { rezept } = rezeptBereiten(EIGENES_REZEPT);
    const markiere = (s, art) => `<b>${art === 'n' ? s : esc(s)}</b>`;        // wie in ansichten/rezept.js und eigene.js
    const aus = textFuellen(esc('Forme {n:2|Stern & Mond|Sterne & Monde} aus {butter}.'), rezept, { zeilen: posten(rezept), stueck: 40 }, markiere);
    assert.match(aus, /<b>2 Sterne &amp; Monde<\/b>/);
    assert.ok(!aus.includes('&amp;amp;'), aus);
    assert.match(aus, /<b>200 g Butter<\/b>/);
  });
  test('ein Backplan-Link nimmt keine eigenen Rezepte an – auf dem anderen Gerät meint dieselbe Kennung ein anderes Rezept', () => {
    const { rezept } = rezeptBereiten(EIGENES_REZEPT);
    eigeneSetzen([rezept]);
    assert.deepEqual(planAusText(`zimtsterne.20-${rezept.id}.40`), [{ rezept: 'zimtsterne', stueck: 20 }]);
    eigeneSetzen([]);
  });
});
