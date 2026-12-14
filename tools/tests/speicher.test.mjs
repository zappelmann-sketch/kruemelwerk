// Der Zustand der App: Sicherungen einspielen, ohne dass beschädigte oder fremde Dateien etwas kaputt machen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { STANDARD, SICHERUNG_GRENZE, lesen, setzen, aendern, abonnieren, exportieren, importieren, allesLoeschen, neueId, sofortSchreiben, speicherGrund } from '../../docs/js/kern/speicher.js';

const sicherung = (daten) => JSON.stringify({ app: 'kruemelwerk', exportiert: '2026-12-14T08:00:00.000Z', daten });

// Node kennt kein localStorage: ein kleiner Ersatz mit einstellbarem Kontingent (wie im Browser, dort rund 5 Mio. Zeichen).
const ablage = new Map();
let kontingent = Infinity;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: {
  getItem: (k) => (ablage.has(k) ? ablage.get(k) : null),
  setItem: (k, v) => { if (String(v).length > kontingent) { const e = new Error('Quota exceeded'); e.name = 'QuotaExceededError'; throw e; } ablage.set(k, String(v)); },
  removeItem: (k) => { ablage.delete(k); },
} });
const imSpeicher = () => JSON.parse(ablage.get('kruemelwerk.v1') || '{}');

test('lesen, setzen und aendern arbeiten über Pfade; Abonnenten erfahren von Änderungen darunter und darüber', () => {
  allesLoeschen();
  const gehoert = [];
  const ab = abonnieren('einstellungen', (wert, pfad) => gehoert.push(pfad));
  setzen('einstellungen.thema', 'dunkel');
  aendern('favoriten', (liste) => [...liste, 'zimtsterne']);
  ab();
  setzen('einstellungen.thema', 'hell');
  assert.equal(lesen('einstellungen.thema'), 'hell');
  assert.deepEqual(lesen('favoriten'), ['zimtsterne']);
  assert.deepEqual(gehoert, ['einstellungen.thema']);
});

test('eine Sicherung kommt vollständig zurück, und neue Felder aus STANDARD sind danach vorhanden', () => {
  allesLoeschen();
  setzen('plan', [{ id: 'p1', rezept: 'zimtsterne', stueck: 60 }]);
  setzen('einstellungen.schriftgroesse', 120);
  const datei = exportieren();
  allesLoeschen();
  assert.deepEqual(lesen('plan'), []);
  importieren(datei);
  assert.deepEqual(lesen('plan'), [{ id: 'p1', rezept: 'zimtsterne', stueck: 60 }]);
  assert.equal(lesen('einstellungen.schriftgroesse'), 120);
  // alte Sicherung ohne spätere Felder
  importieren(sicherung({ v: 1, einstellungen: { thema: 'kontrast' }, favoriten: ['heidesand'] }));
  assert.equal(lesen('einstellungen.thema'), 'kontrast');
  assert.equal(lesen('einstellungen.kuerzel'), STANDARD.einstellungen.kuerzel);
  assert.deepEqual(lesen('einstellungen.extern'), STANDARD.einstellungen.extern);
  assert.deepEqual(lesen('planung'), STANDARD.planung);
  assert.deepEqual(lesen('plan'), []);
});

test('falsche Typen werden durch Standardwerte ersetzt, statt die Ansichten zum Absturz zu bringen', () => {
  importieren(sicherung({
    v: 1,
    einstellungen: { schriftgroesse: 'riesig', ton: 'ja', lautstaerke: null, vorlesen: 'an', extern: [true], strompreis: 0.42 },
    plan: 'alles', favoriten: { 0: 'zimtsterne' }, liste: null, familie: { eingang: 'x', ausgang: null, name: 7 },
    tagebuch: { 0: {} }, wecker: 3, ort: 'Köln', lieferdemo: [1, 2], planung: { tage: 'Sa', termine: [] },
  }));
  const e = lesen('einstellungen');
  assert.equal(e.schriftgroesse, 100);
  assert.equal(e.ton, true);
  assert.equal(e.lautstaerke, 0.8);
  assert.deepEqual(e.vorlesen, STANDARD.einstellungen.vorlesen);
  assert.deepEqual(e.extern, STANDARD.einstellungen.extern);
  assert.equal(e.strompreis, 0.42);
  assert.deepEqual(lesen('plan'), []);
  assert.deepEqual(lesen('favoriten'), []);
  assert.deepEqual(lesen('liste'), STANDARD.liste);
  assert.deepEqual(lesen('familie'), STANDARD.familie);
  assert.deepEqual(lesen('tagebuch'), []);
  assert.deepEqual(lesen('wecker'), []);
  assert.equal(lesen('ort'), null);
  assert.equal(lesen('lieferdemo'), null);
  assert.deepEqual(lesen('planung.tage'), [6, 0]);
  assert.deepEqual(lesen('planung.termine'), {});
});

test('Die Sicherung enthält keine laufenden Wecker', () => {
  setzen('wecker', [{ id: 'w9', name: 'Backzeit', status: 'laeuft', dauer: 600000, ende: Date.now() + 600000, rest: 600000 }]);
  const datei = JSON.parse(exportieren());
  assert.deepEqual(datei.daten.wecker, []);
  assert.equal(lesen('wecker').length, 1, 'der laufende Wecker selbst bleibt unberührt');
  setzen('wecker', []);
});

test('Listen werden von Einträgen mit falscher Form befreit', () => {
  importieren(sicherung({
    plan: [null, 'zimtsterne', { id: 'p1', rezept: 'zimtsterne', stueck: 60 }, { id: 'p2', rezept: 'heidesand', stueck: 0 }, { id: 'p3', rezept: 5, stueck: 20 },
      { rezept: 'cantuccini', stueck: 20 }, { id: 'p4', rezept: 'cantuccini', stueck: '40' }, { id: 'p5', rezept: 'kokosmakronen', stueck: 30, bestellung: 'b1' }],
    favoriten: ['zimtsterne', 7, null, 'zimtsterne', '', 'heidesand'],
    profil: { aktiv: ['laktose', {}, 'laktose'] },
    tagebuch: [{ id: 't1', rezept: 'zimtsterne', stueck: 60 }, { id: 't2' }, 'gestern', []],
    wecker: [{ id: 'w1', name: 'Test' }, 12, { id: 'w2', name: 'Backzeit', status: 'laeuft', dauer: 600000, ende: 1800000000000, rest: 600000 },
      { id: 'w3', name: 'Kaputt', status: 'laeuft', dauer: 'lang', ende: 1, rest: 1 }, { id: 'w4', name: 'Fremd', status: 'explodiert', dauer: 1, ende: 1, rest: 1 }],
    familie: { eingang: [{ id: 'b1', status: 'neu' }, 'b2', null], ausgang: [[]] },
    liste: { eigene: [{ id: 'e1', text: 'Backpapier' }, 'Mehl'] },
    planung: { tage: [6, 0, 9, 'So', -1, 2.5, 3] },
  }));
  assert.deepEqual(lesen('plan'), [{ id: 'p1', rezept: 'zimtsterne', stueck: 60 }, { id: 'p5', rezept: 'kokosmakronen', stueck: 30, bestellung: 'b1' }]);
  assert.deepEqual(lesen('favoriten'), ['zimtsterne', 'heidesand']);
  assert.deepEqual(lesen('profil.aktiv'), ['laktose']);
  assert.deepEqual(lesen('tagebuch'), [{ id: 't1', rezept: 'zimtsterne', stueck: 60 }]);
  assert.deepEqual(lesen('wecker'), [{ id: 'w2', name: 'Backzeit', status: 'laeuft', dauer: 600000, ende: 1800000000000, rest: 600000 }]);
  assert.deepEqual(lesen('familie.eingang'), [{ id: 'b1', status: 'neu' }]);
  assert.deepEqual(lesen('familie.ausgang'), []);
  assert.deepEqual(lesen('liste.eigene'), [{ id: 'e1', text: 'Backpapier' }]);
  assert.deepEqual(lesen('planung.tage'), [6, 0, 3]);
});

test('Schlüssel, die den Prototyp verändern könnten, werden nicht übernommen', () => {
  importieren('{"app":"kruemelwerk","daten":{"__proto__":{"verseucht":true},"constructor":{"x":1},"mengen":{"__proto__":{"y":2},"zimtsterne":80},"eigenes":"bleibt"}}');
  assert.equal({}.verseucht, undefined);
  assert.equal(Object.hasOwn(lesen(''), '__proto__'), false);
  assert.equal(Object.hasOwn(lesen(''), 'constructor'), false);
  assert.equal(lesen('eigenes'), 'bleibt');
  assert.equal(lesen('mengen').zimtsterne, 80);
});

test('fremde, beschädigte, zu große und zu neue Dateien werden mit verständlichem Text abgelehnt – der Stand bleibt', () => {
  allesLoeschen();
  setzen('favoriten', ['zimtsterne']);
  assert.throws(() => importieren('kein json {'), /beschädigt oder keine Krümelwerk-Sicherung/);
  assert.throws(() => importieren('[1,2,3]'), /keine Krümelwerk-Sicherung/);
  assert.throws(() => importieren('{"app":"anderes","daten":{}}'), /keine Krümelwerk-Sicherung/);
  assert.throws(() => importieren('{"app":"kruemelwerk","daten":[]}'), /keine Krümelwerk-Sicherung/);
  assert.throws(() => importieren(sicherung({ v: 2 })), /neueren Version/);
  assert.throws(() => importieren(' '.repeat(SICHERUNG_GRENZE + 1)), /zu groß/);
  assert.throws(() => importieren(null), /zu groß/);
  assert.deepEqual(lesen('favoriten'), ['zimtsterne']);
});

test('sofortSchreiben sagt ehrlich, ob der Browser den Stand angenommen hat', () => {
  allesLoeschen();
  setzen('favoriten', ['zimtsterne']);
  assert.equal(sofortSchreiben(), true);
  assert.deepEqual(imSpeicher().favoriten, ['zimtsterne']);
  kontingent = 50;
  setzen('favoriten', ['zimtsterne', 'heidesand']);
  assert.equal(sofortSchreiben(), false);
  assert.match(speicherGrund(), /Speicher dieses Browsers ist voll/);
  assert.deepEqual(imSpeicher().favoriten, ['zimtsterne'], 'im Browser steht noch der alte Stand');
  kontingent = Infinity;
  assert.equal(sofortSchreiben(), true);
  assert.deepEqual(imSpeicher().favoriten, ['zimtsterne', 'heidesand']);
});

test('eine Sicherung, die nicht in den Speicher passt, ändert nichts – auch nicht im Arbeitsspeicher', () => {
  allesLoeschen();
  setzen('favoriten', ['zimtsterne']);
  sofortSchreiben();
  const gross = sicherung({ v: 1, favoriten: ['heidesand'], tagebuch: [{ id: 't1', rezept: 'zimtsterne', notiz: 'x'.repeat(5000) }] });
  kontingent = 2000;
  const gehoert = [];
  const ab = abonnieren('', (w, pfad) => gehoert.push(pfad));
  assert.throws(() => importieren(gross), /zu groß für den Speicher dieses Browsers/);
  ab();
  kontingent = Infinity;
  assert.deepEqual(lesen('favoriten'), ['zimtsterne']);
  assert.deepEqual(lesen('tagebuch'), []);
  assert.deepEqual(gehoert, [], 'niemand hat einen Stand gesehen, der nicht gilt');
  importieren(gross);
  assert.deepEqual(imSpeicher().favoriten, ['heidesand'], 'passt es, steht es sofort im Browser');
});

test('eine Versionsangabe, die kein Wert ist, bringt das Einspielen nicht zum Absturz', () => {
  assert.doesNotThrow(() => importieren('{"app":"kruemelwerk","daten":{"v":{"toString":1},"favoriten":["zimtsterne"]}}'));
  assert.deepEqual(lesen('favoriten'), ['zimtsterne']);
});

test('neueId liefert eindeutige Kennungen mit dem gewünschten Anfang', () => {
  const ids = new Set(Array.from({ length: 500 }, () => neueId('p')));
  assert.equal(ids.size, 500);
  assert.ok([...ids].every((id) => /^p[a-z0-9]+$/.test(id)));
});
