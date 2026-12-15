// Tests für die Ernährungsweisen (Keto, Low Carb, Low Fat, High Protein, Vegetarisch, Vegan, Paleo, Mediterran, Low GI, Vollwert):
// Kennwerte (docs/js/rechnen/ernaehrung.js), Einordnung und Tauschsuche (docs/js/rechnen/eignung.js) und die Daten dahinter.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { kennwerte, zielGrad, profilGrad, istKnapp, konflikte, rufname } from '../../docs/js/rechnen/ernaehrung.js';
import { bewerten, uebersicht, widersprueche, schrittHinweise, ofenAnpassung, ofenZusatz, marken, erlaubt, URSPRUNG } from '../../docs/js/rechnen/eignung.js';
import { tagesablauf } from '../../docs/js/rechnen/backplan.js';
import { PROFILE, PROFIL, GRUPPEN, TAUSCH, KONFLIKTE, RICHTWERTE as RW, QUELLEN } from '../../docs/js/daten/profile.js';
import { ZUTATEN, eigeneZutatenSetzen } from '../../docs/js/daten/zutaten.js';
import { ICON_NAMEN } from '../../docs/js/kern/icons.js';
import { posten, textFuellen, temperaturKuehler } from '../../docs/js/rechnen/mengen.js';
import { naehrwerte } from '../../docs/js/rechnen/naehrwerte.js';
import { zutatFertigen } from '../../docs/js/rechnen/eigene.js';
import { ANPASSUNGEN } from '../../docs/js/rechnen/pruefen.js';
import { REZEPTE, REZEPT } from '../../docs/js/daten/rezepte/index.js';

const WEISEN = ['keto', 'lowcarb', 'lowfat', 'highprotein', 'vegetarisch', 'vegan', 'paleo', 'mediterran', 'lowgi', 'vollwert'];
const ZAHLEN = WEISEN.filter((id) => PROFIL[id].ziele);
const NEUE_ARTEN = ['nussmehl', 'vollkorn', 'natursuess', 'olivenoel'];
const p = (aktiv, anpassen = true) => ({ aktiv: [].concat(aktiv), nurPassende: false, anpassen });
const SCHLECHT = /undefined|NaN|null|Infinity|\{z\}|\[object/;
// Aussagen, die Krümelwerk nie trifft: Eignung bei Krankheiten, Heilversprechen, Wertungen wie „gesund“.
const MEDIZIN = /diabetiker|für diabet|bei diabetes geeignet|heil(t|en|sam)\b|gesünder|\bgesund\b|ungesund|schützt vor|beugt .{0,30} vor|senkt (den|das|dein)|therapie|abnehmen|nimmst du ab|macht schlank|empfohlen bei/i;

const mini = (zeilen, anpassung = {}, extra = {}) => ({
  id: `mini-${Math.random().toString(36).slice(2, 8)}`, name: 'Mini', ergibt: { stueck: 10, gewicht: 20 }, ofen: { ober: 170, minuten: [10, 12], proBlech: 20 },
  zutaten: [{ gruppe: 'Teig', posten: zeilen }],
  schritte: [
    { art: 'ruehren', titel: 'Bereitstellen', text: 'Alles bereitstellen.' },
    { art: 'kneten', titel: 'Kneten', text: 'Kneten.', nimm: zeilen.map((z) => z.k || z.z) },
    { art: 'backen', titel: 'Backen', text: 'Backen.', backen: true },
  ],
  anpassung, ...extra,
});
const ja = (hinweis = '') => ({ ok: true, hinweis });
const alleJa = Object.fromEntries(['glutenfrei', 'milchfrei', 'zuckerarm', 'eifrei', ...NEUE_ARTEN].map((a) => [a, ja()]));
const werte = (rezept, tausch = null) => { const z = posten(rezept, { tausch }); const n = naehrwerte(rezept, z, rezept.ergibt.stueck); return { z, n, k: kennwerte(z, n) }; };
const hinweis = (u, id) => u.hinweise.find((h) => h.profil === id);

after(() => eigeneZutatenSetzen({}));

describe('Ernährungsweisen: Daten', () => {
  test('die Gruppe „Ernährungsweisen“ enthält genau die zehn geforderten, in der Reihenfolge des Auftrags', () => {
    assert.equal(GRUPPEN.find((g) => g.id === 'ernaehrung').name, 'Ernährungsweisen');
    assert.deepEqual(PROFILE.filter((x) => x.gruppe === 'ernaehrung').map((x) => x.id), WEISEN);
    assert.equal(PROFIL.alkoholfrei.gruppe, 'lebenslage');
  });
  test('jede Ernährungsweise hat Kurzbeschreibung, Kriterium, Quelle und Symbol', () => {
    for (const id of WEISEN) {
      const x = PROFIL[id];
      assert.equal(x.weise, true, id);
      for (const f of ['text', 'kriterium', 'quelle']) assert.ok(typeof x[f] === 'string' && x[f].length > 30, `${id}: ${f}`);
      assert.ok(x.text.length <= 260, `${id}: Kurzbeschreibung zu lang (${x.text.length})`);
      assert.ok(ICON_NAMEN.includes(x.icon), `${id}: Symbol ${x.icon}`);
      assert.doesNotMatch(`${x.text} ${x.kriterium} ${x.quelle} ${x.frei || ''} ${x.immer || ''} ${x.ohneTausch || ''}`, MEDIZIN, id);
    }
    assert.equal(new Set(WEISEN.map((id) => PROFIL[id].icon)).size, WEISEN.length, 'jede Ernährungsweise hat ein eigenes Symbol');
  });
  test('Zahlen-Kriterien nennen bekannte Kennzahlen und Tauscharten', () => {
    const kennzahlen = ['kh', 'fett', 'eiweiss', 'ges', 'basis', 'gi'];
    assert.deepEqual(ZAHLEN, ['keto', 'lowcarb', 'lowfat', 'highprotein', 'mediterran', 'lowgi']);
    for (const id of ZAHLEN) {
      const x = PROFIL[id];
      assert.ok(Array.isArray(x.zielArten), `${id}: zielArten`);
      for (const art of x.zielArten) assert.ok(TAUSCH[art], `${id}: Tauschart ${art}`);
      for (const z of x.ziele) {
        assert.ok(kennzahlen.includes(z.kennzahl), `${id}: ${z.kennzahl}`);
        assert.ok((z.max != null) !== (z.min != null), `${id}: genau eine Grenze`);
        if (z.fast != null) assert.ok(z.max != null ? z.fast > z.max : z.fast < z.min, `${id}: „fast“ liegt jenseits der Grenze`);
      }
    }
    assert.deepEqual(PROFIL.keto.ziele, [{ kennzahl: 'kh', max: 10 }]);
    assert.deepEqual(PROFIL.lowcarb.ziele, [{ kennzahl: 'kh', max: 26 }]);
    assert.deepEqual(PROFIL.lowfat.ziele, [{ kennzahl: 'fett', max: 30 }]);
    assert.equal(PROFIL.highprotein.ziele[0].min, 20);
    assert.equal(PROFIL.highprotein.ziele[0].fast, 12);
    assert.equal(PROFIL.lowgi.ziele[0].schaetzung, true);
    assert.ok(PROFIL.lowfat.ohneTausch && !PROFIL.lowfat.zielArten.length, 'Low Fat tauscht bewusst nicht');
  });
  test('Einordnung und glykämischer Index der Zutaten sind vollständig und plausibel', () => {
    const bekannt = new Set(['getreide', 'huelse', 'raffiniert', 'auszug', 'verarbeitet', 'basis']);
    for (const [id, zt] of Object.entries(ZUTATEN)) {
      for (const w of zt.w || []) assert.ok(bekannt.has(w), `${id}: Einordnung ${w}`);
      if (zt.gi != null) assert.ok(zt.gi >= 0 && zt.gi <= 100, `${id}: GI ${zt.gi}`);
      // Was nennenswert Kohlenhydrate liefert, braucht einen GI-Wert – sonst bleibt die Schätzung lückenhaft (Gewürze und Schalen ausgenommen).
      if (zt.naehr.kh >= 5 && !['gewuerz'].includes(zt.regal) && !/schale|hefe|natron|hirschhorn|pottasche/i.test(id)) assert.ok(typeof zt.gi === 'number', `${id}: GI fehlt`);
    }
    for (const id of ['weizenmehl-405', 'dinkelvollkornmehl', 'haferflocken']) assert.ok(ZUTATEN[id].w.includes('getreide'), id);
    assert.ok(ZUTATEN['weizenmehl-405'].w.includes('auszug') && !ZUTATEN['dinkelvollkornmehl'].w.includes('auszug'));
    assert.ok(ZUTATEN.zucker.w.includes('raffiniert') && !(ZUTATEN.kokosbluetenzucker.w || []).includes('raffiniert') && !(ZUTATEN.honig.w || []).includes('raffiniert'));
    for (const id of ['mandeln-gemahlen', 'olivenoel', 'dinkelvollkornmehl']) assert.ok(ZUTATEN[id].w.includes('basis'), id);
    assert.ok(!(ZUTATEN.butter.w || []).includes('basis'));
    assert.ok(ZUTATEN.erythrit.gi === 0 && ZUTATEN.zucker.gi > ZUTATEN.kokosbluetenzucker.gi && ZUTATEN['mandeln-gemahlen'].gi < 30);
  });
  test('die neuen Tauscharten sind bekannt, haben einen Namen und stehen in der Liste der Anpassungen', () => {
    for (const art of NEUE_ARTEN) {
      assert.ok(TAUSCH[art] && TAUSCH[art].name.length > 10, art);
      assert.ok(ANPASSUNGEN.includes(art), `${art} fehlt in ANPASSUNGEN`);
      assert.ok(!TAUSCH[art].immer, `${art}: gilt nur mit Freigabe des Rezepts`);
    }
    assert.equal(TAUSCH.nussmehl.regeln['weizenmehl-405'][0].zu, 'mandeln-gemahlen');
    assert.equal(TAUSCH.vollkorn.regeln['weizenmehl-405'][0].zu, 'dinkelvollkornmehl');
    assert.equal(TAUSCH.natursuess.regeln.zucker[0].zu, 'kokosbluetenzucker');
    assert.equal(TAUSCH.olivenoel.regeln.butter[0].zu, 'olivenoel');
    assert.ok(TAUSCH.olivenoel.regeln.butter[0].faktor < 1, 'Öl ist reines Fett: weniger als Butter');
    assert.ok(TAUSCH.milchfrei.regeln.butter.some((r) => r.zu === 'kokosoel'), 'Kokosöl als Butterersatz für Paleo');
  });
  test('jedes Rezept hat für jede neue Tauschart, die es betrifft, ein fachliches Urteil mit Hinweis', () => {
    for (const r of REZEPTE) {
      const zutaten = new Set(r.zutaten.flatMap((g) => g.posten.map((x) => x.z)));
      for (const art of NEUE_ARTEN) {
        const betrifft = Object.keys(TAUSCH[art].regeln).some((z) => zutaten.has(z));
        const urteil = (r.anpassung || {})[art];
        if (!betrifft) { assert.equal(urteil, undefined, `${r.id}: ${art} betrifft keine Zutat`); continue; }
        assert.ok(urteil && typeof urteil.ok === 'boolean', `${r.id}: Urteil zu ${art} fehlt`);
        assert.ok(urteil.hinweis.length >= 40 && urteil.hinweis.length <= 240, `${r.id}.${art}: Hinweis ${urteil.hinweis.length} Zeichen`);
        assert.doesNotMatch(urteil.hinweis, MEDIZIN, `${r.id}.${art}`);
        assert.doesNotMatch(urteil.hinweis, /\d{3} °C/, `${r.id}.${art}: feste Temperatur gilt nur für eine Ofenart`);
      }
    }
  });
  test('Konfliktregeln verweisen auf vorhandene Profile und haben Art und Text', () => {
    assert.ok(KONFLIKTE.length >= 15);
    for (const k of KONFLIKTE) {
      for (const id of [...k.a, ...k.b]) assert.ok(PROFIL[id], `unbekanntes Profil ${id}`);
      assert.ok(['widerspruch', 'spannung', 'doppelt', 'hinweis'].includes(k.art), k.art);
      assert.ok(k.text.length > 40);
      assert.doesNotMatch(k.text, MEDIZIN);
    }
  });
  test('die Quellenliste nennt die Grundlagen der neuen Kriterien', () => {
    const alle = QUELLEN.join(' ');
    for (const wort of ['Feinman', '1924/2006', 'ISO 26642', 'Willett', 'Cordain', 'Koerber', 'ISO 23662', 'Zöliakie']) assert.ok(alle.includes(wort), wort);
  });
});

describe('Ernährungsweisen: Kennwerte', () => {
  test('Energieanteile stimmen mit der Handrechnung überein', () => {
    const r = mini([{ z: 'butter', m: 100 }, { z: 'zucker', m: 100 }, { z: 'weizenmehl-405', m: 100 }]);
    const { k, n } = werte(r);
    const N = (id) => ZUTATEN[id].naehr;
    const summe = (f) => N('butter')[f] + N('zucker')[f] + N('weizenmehl-405')[f];
    const kcal = summe('kcal');
    assert.ok(Math.abs(k.kcal - kcal) < 1e-6);
    assert.ok(Math.abs(k.kh - (summe('kh') * 4 / kcal) * 100) < 1e-6);
    assert.ok(Math.abs(k.fett - (summe('fett') * 9 / kcal) * 100) < 1e-6);
    assert.ok(Math.abs(k.eiweiss - (summe('eiweiss') * 4 / kcal) * 100) < 1e-6);
    assert.ok(Math.abs(k.ges - (summe('ges') / summe('fett')) * 100) < 1e-6);
    assert.equal(k.basis, 0, 'Butter, Zucker und helles Mehl sind keine Basiszutaten');
    assert.ok(Math.abs(k.khStueck - summe('kh') / 10) < 1e-6);
    assert.ok(Math.abs(k.fett100 - n.je100.fett) < 1e-9);
    // Der geschätzte GI ist das nach Kohlenhydraten gewichtete Mittel: Zucker 65, Weizenmehl 70; die Spur Kohlenhydrate der Butter hat keinen Wert.
    const gi = (N('zucker').kh * ZUTATEN.zucker.gi + N('weizenmehl-405').kh * ZUTATEN['weizenmehl-405'].gi) / (N('zucker').kh + N('weizenmehl-405').kh);
    assert.ok(Math.abs(k.gi - gi) < 1e-6);
    assert.ok(k.gi > 65 && k.gi < 70);
    assert.ok(k.giOffen >= 0 && k.giOffen < 0.01);
    assert.ok(Math.abs(k.gl - (k.gi * k.khStueck) / 100) < 1e-9);
    assert.equal(k.eigenAnteil, 0);
  });
  test('Basiszutaten zählen nach ihrem Brennwert, „haftet“ wird berücksichtigt', () => {
    const r = mini([{ z: 'mandeln-gemahlen', m: 100 }, { z: 'butter', m: 100 }, { z: 'puderzucker', m: 100, haftet: 0.5 }]);
    const { k } = werte(r);
    const N = (id) => ZUTATEN[id].naehr;
    const kcal = N('mandeln-gemahlen').kcal + N('butter').kcal + N('puderzucker').kcal * 0.5;
    assert.ok(Math.abs(k.basis - (N('mandeln-gemahlen').kcal / kcal) * 100) < 1e-6);
    assert.ok(Math.abs(k.kcal - kcal) < 1e-6);
  });
  test('ein leeres oder brennwertloses Rezept ergibt Nullen statt NaN', () => {
    const { k } = werte(mini([{ z: 'erythrit', m: 50 }]));
    for (const f of ['kh', 'fett', 'eiweiss', 'ges', 'basis', 'gi', 'giOffen', 'gl', 'eigenAnteil']) assert.equal(k[f], 0, f);
  });
  test('zielGrad: erfüllt, fast, verfehlt', () => {
    const max = { kennzahl: 'kh', max: 10 };
    assert.equal(zielGrad(max, { kh: 10 }), 2);
    assert.equal(zielGrad(max, { kh: 10.01 }), 0);
    const min = { kennzahl: 'eiweiss', min: 20, fast: 12 };
    assert.equal(zielGrad(min, { eiweiss: 20 }), 2);
    assert.equal(zielGrad(min, { eiweiss: 19.9 }), 1);
    assert.equal(zielGrad(min, { eiweiss: 12 }), 1);
    assert.equal(zielGrad(min, { eiweiss: 11.9 }), 0);
    const gi = PROFIL.lowgi.ziele[0];
    assert.equal(zielGrad(gi, { gi: 50, khStueck: 5 }), 2);
    assert.equal(zielGrad(gi, { gi: 55, khStueck: 5 }), 1);
    assert.equal(zielGrad(gi, { gi: 60.5, khStueck: 5 }), 0);
    assert.equal(zielGrad(gi, { gi: 90, khStueck: 0.5 }), 2, 'unter 1 g Kohlenhydraten je Stück spielt der GI keine Rolle');
  });
  test('profilGrad nimmt das schlechteste Ziel; Profile ohne Zahlen gelten als erfüllt', () => {
    assert.equal(profilGrad(PROFIL.mediterran, { ges: 20, basis: 50 }), 2);
    assert.equal(profilGrad(PROFIL.mediterran, { ges: 20, basis: 10 }), 0);
    assert.equal(profilGrad(PROFIL.mediterran, { ges: 60, basis: 50 }), 0);
    assert.equal(profilGrad(PROFIL.vegan, {}), 2);
  });
  test('istKnapp: nur erfüllte Ziele nahe an der Grenze', () => {
    const fett = { kennzahl: 'fett', max: 30 };
    assert.equal(istKnapp(fett, { fett: 28 }), true);
    assert.equal(istKnapp(fett, { fett: 26.9 }), false);
    assert.equal(istKnapp(fett, { fett: 30.5 }), false, 'verfehlt ist nicht „knapp erfüllt“');
    assert.equal(istKnapp({ kennzahl: 'basis', min: 33.3 }, { basis: 35 }), true);
    assert.equal(istKnapp(PROFIL.highprotein.ziele[0], { eiweiss: 20.5 }), false, 'Ziele mit Zwischenstufe haben ihren eigenen Grenzbereich');
  });
});

describe('Ernährungsweisen: Einordnung nach Zahlen', () => {
  const muerbe = () => mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }], alleJa);

  test('Low Carb: genommen wird die kleinste Auswahl an Tauschen, die reicht', () => {
    const r = muerbe();
    assert.ok(werte(r).k.kh > 26, 'das Rezept passt ohne Tausch nicht');
    const u = bewerten(r, p('lowcarb'));
    assert.deepEqual(Object.keys(u.vorschlag), ['zucker'], 'der Zucker allein genügt – das Mehl bleibt');
    assert.equal(u.vorschlag.zucker.zu, 'erythrit');
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.ursprung, 'anpassen');
    assert.equal(hinweis(u, 'lowcarb').titel, 'Low Carb – passt mit Anpassung');
    assert.match(hinweis(u, 'lowcarb').text, /Ohne Tausch wären es \d+ % der Energie aus Kohlenhydraten/);
    assert.ok(werte(r, u.vorschlag).k.kh <= 26, 'nach dem Tausch ist das Kriterium erfüllt');
  });
  test('Keto braucht für dasselbe Rezept beide Tausche – Mengen und Nährwerte werden neu berechnet', () => {
    const r = muerbe();
    const u = bewerten(r, p('keto'));
    assert.deepEqual(Object.keys(u.vorschlag).sort(), ['weizenmehl-405', 'zucker']);
    assert.equal(u.vorschlag['weizenmehl-405'].zu, 'mandeln-gemahlen');
    const vorher = werte(r), nachher = werte(r, u.tausch);
    assert.ok(nachher.k.kh <= 10 && vorher.k.kh > 26);
    assert.ok(nachher.n.jeStueck.kh < vorher.n.jeStueck.kh / 5, 'Kohlenhydrate je Stück sinken deutlich');
    assert.ok(nachher.n.jeStueck.eiweiss > vorher.n.jeStueck.eiweiss, 'gemahlene Mandeln bringen Eiweiß');
    const zeile = nachher.z.find((x) => x.original === 'weizenmehl-405');
    assert.equal(zeile.z, 'mandeln-gemahlen');
    assert.equal(zeile.menge, 100);
    assert.deepEqual(zeile.vorher, { z: 'weizenmehl-405', menge: 100, mass: null });
  });
  test('bringt ein weiterer Tausch eine sichere statt einer knappen Einordnung, wird er genommen', () => {
    // Mit Olivenöl allein läge der Anteil der Basiszutaten nur knapp über einem Drittel – mit Vollkornmehl dazu klar darüber.
    const r = mini([{ z: 'butter', m: 100 }, { z: 'weizenmehl-405', m: 250 }, { z: 'honig', m: 100 }, { z: 'ei', m: 1 }], alleJa);
    const nurOel = werte(r, { butter: { zu: 'olivenoel', faktor: 0.85 } }).k;
    assert.ok(nurOel.basis >= 33.3 && nurOel.basis < 33.3 * 1.1, `nur mit Öl: ${nurOel.basis.toFixed(1)} %`);
    const u = bewerten(r, p('mediterran'));
    assert.deepEqual(Object.keys(u.vorschlag).sort(), ['butter', 'weizenmehl-405']);
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.unsicher, false);
  });
  test('passt ein Rezept schon ohne Tausch, bleibt es unverändert („von Haus aus“)', () => {
    const r = mini([{ z: 'mandeln-gemahlen', m: 200 }, { z: 'butter', m: 50 }, { z: 'zucker', m: 20 }], alleJa);
    const u = bewerten(r, p('lowcarb'));
    assert.deepEqual(u.vorschlag, {});
    assert.equal(u.stufe, 'ok');
    assert.equal(u.ursprung, 'geeignet');
    assert.equal(u.unsicher, false);
    assert.equal(hinweis(u, 'lowcarb').titel, 'Low Carb – passt von Haus aus');
    assert.equal(hinweis(u, 'lowcarb').ursprung, 'geeignet');
  });
  test('ein Tausch, der das Kriterium nicht erreicht, unterbleibt – mit Begründung', () => {
    const r = mini([{ z: 'weizenmehl-405', m: 300 }, { z: 'zucker', m: 50 }, { z: 'butter', m: 50 }], { zuckerarm: ja(), nussmehl: { ok: false, hinweis: 'Der Teig braucht das Mehl als Gerüst.' } });
    const u = bewerten(r, p('keto'));
    assert.equal(u.stufe, 'nein');
    assert.equal(u.ursprung, 'nein');
    assert.deepEqual(u.vorschlag, {}, 'kein Tausch ohne Nutzen');
    const text = hinweis(u, 'keto').text;
    assert.match(text, /Grenze für Keto liegt bei 10 %/);
    assert.match(text, /„Mit Mandeln statt Mehl backen“ gelingt hier nicht: Der Teig braucht das Mehl als Gerüst\./);
    assert.match(text, /Auch wenn du Zucker gegen Erythrit tauschst, blieben es \d+ % der Energie aus Kohlenhydraten\./);
    assert.match(u.grund, /^Keto: \d+ % der Energie aus Kohlenhydraten$/);
  });
  test('ohne Freigabe des Rezepts wird nichts getauscht (eigene Rezepte: „nicht erprobt“)', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }]);
    const u = bewerten(r, p('keto'));
    assert.equal(u.stufe, 'nein');
    assert.deepEqual(u.vorschlag, {});
    assert.match(hinweis(u, 'keto').text, /„Mit weniger Zucker backen“ ist für dieses Rezept nicht erprobt\./);
    assert.match(hinweis(u, 'keto').text, /„Mit Mandeln statt Mehl backen“ ist für dieses Rezept nicht erprobt\./);
  });
  test('ist der automatische Tausch aus, stehen die Zahlen des Rezepts da und was der Tausch brächte', () => {
    const u = bewerten(muerbe(), p('lowcarb', false));
    assert.deepEqual(u.tausch, {});
    assert.deepEqual(Object.keys(u.vorschlag), ['zucker']);
    assert.equal(u.ursprung, 'anpassen');
    const text = hinweis(u, 'lowcarb').text;
    assert.match(text, /^Kohlenhydrate liefern (3\d|4\d) % der Energie/);
    assert.match(text, /Tausche Zucker gegen Erythrit – oder schalte im Gesundheitsprofil „Zutaten automatisch tauschen“ ein\./);
    assert.match(text, /Mit dem Tausch wären es 1\d % der Energie aus Kohlenhydraten\./);
  });
  test('Low Fat tauscht nie und sagt, warum', () => {
    const fett = bewerten(muerbe(), p('lowfat'));
    assert.equal(fett.stufe, 'nein');
    assert.deepEqual(fett.vorschlag, {});
    assert.ok(hinweis(fett, 'lowfat').text.includes(PROFIL.lowfat.ohneTausch));
    const mager = bewerten(mini([{ z: 'weizenmehl-405', m: 300 }, { z: 'honig', m: 200 }, { z: 'ei', m: 1 }], alleJa), p('lowfat'));
    assert.equal(mager.stufe, 'ok');
    assert.equal(mager.ursprung, 'geeignet');
    assert.match(hinweis(mager, 'lowfat').text, /Mit [\d,]+ g Fett je 100 g dürfte das Gebäck sogar „fettarm“ heißen/);
  });
  test('High Protein: zwischen 12 und 20 % nur „Proteinquelle“ – als Vorsicht, nicht als „passt“', () => {
    const r = mini([{ z: 'mandeln-gemahlen', m: 200 }, { z: 'eiweiss', m: 3 }, { z: 'zucker', m: 60 }]);
    const { k } = werte(r);
    assert.ok(k.eiweiss >= 12 && k.eiweiss < 20, `Testrezept liegt bei ${k.eiweiss.toFixed(1)} %`);
    const u = bewerten(r, p('highprotein'));
    assert.equal(u.stufe, 'achtung');
    assert.equal(u.ursprung, 'geeignet');
    assert.equal(hinweis(u, 'highprotein').titel, 'High Protein – nur Proteinquelle');
    assert.match(hinweis(u, 'highprotein').text, /Proteinquelle \(ab 12 %\); ein hoher Proteingehalt beginnt bei 20 %/);
  });
  test('Mediterran: Olivenöl statt Butter in umgerechneter Menge, Vollkorn statt hellem Mehl', () => {
    const r = mini([{ z: 'butter', m: 100 }, { z: 'weizenmehl-405', m: 400 }, { z: 'honig', m: 100 }, { z: 'ei', m: 1 }], alleJa);
    const u = bewerten(r, p('mediterran'));
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.vorschlag.butter.zu, 'olivenoel');
    assert.equal(u.vorschlag['weizenmehl-405'].zu, 'dinkelvollkornmehl');
    const oel = posten(r, { tausch: u.tausch }).find((x) => x.original === 'butter');
    assert.equal(oel.menge, 85, '100 g Butter → 85 ml Öl');
    assert.ok(Math.abs(oel.gramm - 85 * 0.92) < 1e-9);
    const { k } = werte(r, u.tausch);
    assert.ok(k.ges <= 33.3 && k.basis >= 33.3);
    assert.ok(hinweis(u, 'mediterran').text.endsWith(PROFIL.mediterran.immer));
    // Nussgebäck mit wenig Butter passt von Haus aus
    const nuss = bewerten(mini([{ z: 'mandeln-gemahlen', m: 250 }, { z: 'eiweiss', m: 3 }, { z: 'puderzucker', m: 150 }]), p('mediterran'));
    assert.equal(nuss.stufe, 'ok');
    assert.equal(nuss.ursprung, 'geeignet');
  });
  test('Low GI: immer als Schätzung gekennzeichnet, der Grenzbereich gilt als unsicher', () => {
    const band = mini([{ z: 'honig', m: 100 }, { z: 'mandeln-gemahlen', m: 200 }]);
    const gi = werte(band).k.gi;
    assert.ok(gi > 50 && gi <= 60, `Testrezept liegt bei ${gi.toFixed(1)}`);
    const u = bewerten(band, p('lowgi'));
    assert.equal(u.stufe, 'achtung');
    assert.equal(u.unsicher, true);
    const h = hinweis(u, 'lowgi');
    assert.equal(h.titel, 'Low GI – nicht sicher einzuordnen');
    assert.equal(h.unsicher, true);
    assert.match(h.text, /Geschätzter glykämischer Index: etwa \d+; glykämische Last je Stück etwa [\d,]+\./);
    assert.ok(h.text.endsWith(PROFIL.lowgi.immer), 'der Schätz-Hinweis steht immer dabei');
    const hoch = bewerten(mini([{ z: 'weizenmehl-405', m: 200 }, { z: 'zucker', m: 100 }, { z: 'butter', m: 100 }]), p('lowgi'));
    assert.equal(hoch.stufe, 'nein');
    const niedrig = bewerten(mini([{ z: 'mandeln-gemahlen', m: 200 }, { z: 'zartbitterschokolade', m: 100 }, { z: 'eiweiss', m: 2 }]), p('lowgi'));
    assert.equal(niedrig.stufe, 'ok');
    assert.equal(niedrig.unsicher, false);
    const kaum = bewerten(mini([{ z: 'mandeln-gemahlen', m: 100 }, { z: 'erythrit', m: 50 }, { z: 'eiweiss', m: 2 }]), p('lowgi'));
    assert.match(hinweis(kaum, 'lowgi').text, /weniger als 1 g verwertbare Kohlenhydrate – der glykämische Index spielt dann praktisch keine Rolle/);
  });
  test('knapp an der Grenze: „passt“, aber als unsicher gekennzeichnet', () => {
    // Buttermenge so wählen, dass der Fettanteil zwischen 27,5 und 29,5 % liegt
    let r = null;
    for (let butter = 5; butter < 120 && !r; butter += 1) {
      const versuch = mini([{ z: 'weizenmehl-405', m: 200 }, { z: 'honig', m: 150 }, { z: 'butter', m: butter }]);
      const f = werte(versuch).k.fett;
      if (f > 27.5 && f < 29.5) r = versuch;
    }
    assert.ok(r, 'Testrezept gefunden');
    const u = bewerten(r, p('lowfat'));
    assert.equal(u.stufe, 'achtung');
    assert.equal(u.ursprung, 'geeignet');
    assert.equal(u.unsicher, true);
    assert.equal(hinweis(u, 'lowfat').titel, 'Low Fat – passt von Haus aus, aber unsicher');
    assert.match(hinweis(u, 'lowfat').text, /knapp an der Grenze/);
  });
  test('fehlen Nährwerte einer eigenen Zutat, sagt Krümelwerk weder „passt“ noch „passt nicht“', () => {
    eigeneZutatenSetzen({
      'mein-pulver': zutatFertigen({ name: 'Proteinpulver vom Markt', einheit: 'g', al: [], alBekannt: true, m: [] }),
      'mein-mehl': zutatFertigen({ name: 'Reismehl vom Markt', einheit: 'g', regal: 'mehl', al: [], alBekannt: true, m: [], naehr: { kcal: 350, fett: 1, ges: 0.3, kh: 78, zucker: 0.5, ballast: 2, eiweiss: 7, salz: 0 } }),
    });
    assert.equal(ZUTATEN['mein-pulver'].ohneNaehr, true);
    const r = mini([{ z: 'mein-pulver', m: 200 }, { z: 'butter', m: 100 }]);
    for (const id of ZAHLEN) {
      const u = bewerten(r, p(id));
      assert.equal(u.stufe, 'achtung', id);
      assert.equal(u.unsicher, true, id);
      assert.match(hinweis(u, id).titel, /nicht einzuordnen$/, id);
      assert.match(hinweis(u, id).text, /keine Nährwerte hinterlegt/, id);
    }
    // Mit Nährwerten, aber ohne GI-Wert und ohne Einordnung: Zahlen aus den Nährwerten gelten, GI und Herkunft bleiben unsicher.
    const mitMehl = mini([{ z: 'mein-mehl', m: 100 }, { z: 'mandeln-gemahlen', m: 300 }, { z: 'eiweiss', m: 2 }]);
    const gi = bewerten(mitMehl, p('lowgi'));
    assert.equal(gi.unsicher, true);
    assert.notEqual(gi.stufe, 'ok');
    assert.match(hinweis(gi, 'lowgi').text, /liegt kein Wert für den glykämischen Index vor/);
    assert.match(hinweis(gi, 'lowgi').text, /eigenen Zutaten kann Krümelwerk hier nicht einordnen/);
    const lc = bewerten(mini([{ z: 'mein-mehl', m: 20 }, { z: 'mandeln-gemahlen', m: 300 }, { z: 'butter', m: 100 }]), p('lowcarb'));
    assert.equal(lc.stufe, 'ok', 'Low Carb rechnet nur mit Nährwerten – die sind da');
    // Paleo und Vollwert fragen nach Dingen, die eine eigene Zutat nicht angibt: nie „passt“.
    for (const id of ['paleo', 'vollwert']) {
      const u = bewerten(mini([{ z: 'mein-mehl', m: 100 }, { z: 'honig', m: 50 }]), p(id));
      assert.notEqual(u.stufe, 'ok', id);
      assert.equal(u.unsicher, true, id);
    }
    eigeneZutatenSetzen({});
  });
});

describe('Ernährungsweisen: Einordnung nach Zutaten', () => {
  const teig = () => mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 250 }, { z: 'zucker', m: 100 }, { z: 'vanillezucker', m: 8 }, { z: 'ei', m: 1 }], alleJa);

  test('Paleo: gemahlene Mandeln, Kokosblütenzucker und Kokosöl (nicht Backmargarine)', () => {
    const u = bewerten(teig(), p('paleo'));
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.ursprung, 'anpassen');
    assert.equal(u.vorschlag['weizenmehl-405'].zu, 'mandeln-gemahlen');
    assert.equal(u.vorschlag.zucker.zu, 'kokosbluetenzucker');
    assert.equal(u.vorschlag.vanillezucker.zu, 'kokosbluetenzucker');
    assert.equal(u.vorschlag.butter.zu, 'kokosoel', 'Backmargarine ist stark verarbeitet');
    assert.equal(u.vorschlag.butter.faktor, 0.82);
    const text = hinweis(u, 'paleo').text;
    assert.match(text, /Kokosöl ist kühl so fest wie Butter/);
    assert.match(text, /fällt auch die Vanille weg/);
    assert.match(text, /Süßes bleibt Zucker: Kokosblütenzucker/);
  });
  test('Paleo ohne Freigabe für Mandeln statt Mehl: passt nicht, mit dem Grund aus dem Rezept', () => {
    const r = mini([{ z: 'butter', m: 100 }, { z: 'weizenmehl-405', m: 250 }], { ...alleJa, nussmehl: { ok: false, hinweis: 'Ohne Mehl hält der Teig nicht.' } });
    const u = bewerten(r, p('paleo'));
    assert.equal(u.stufe, 'nein');
    assert.match(hinweis(u, 'paleo').text, /Getreide oder Stärke daraus: Weizenmehl\./);
    assert.match(hinweis(u, 'paleo').text, /Ein Tausch gelingt hier nicht: Ohne Mehl hält der Teig nicht\./);
  });
  test('Paleo: Erdnüsse sind Hülsenfrüchte, Alkohol gibt nur einen Hinweis', () => {
    assert.equal(bewerten(mini([{ z: 'erdnuesse', m: 100 }, { z: 'honig', m: 50 }]), p('paleo')).stufe, 'nein');
    const rum = bewerten(mini([{ z: 'mandeln-gemahlen', m: 100 }, { z: 'honig', m: 50 }, { z: 'rum', m: 15 }]), p('paleo'));
    assert.equal(rum.stufe, 'achtung');
    assert.match(hinweis(rum, 'paleo').text, /gehört streng genommen nicht zur Paleo-Kost/);
  });
  test('Vollwert: Vollkornmehl und Kokosblütenzucker, Butter und Ei bleiben', () => {
    const u = bewerten(teig(), p('vollwert'));
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.vorschlag['weizenmehl-405'].zu, 'dinkelvollkornmehl');
    assert.equal(u.vorschlag.zucker.zu, 'kokosbluetenzucker');
    assert.ok(!u.vorschlag.butter && !u.vorschlag.ei);
    const pur = bewerten(mini([{ z: 'dinkelvollkornmehl', m: 200 }, { z: 'honig', m: 80 }, { z: 'butter', m: 100 }]), p('vollwert'));
    assert.equal(pur.stufe, 'ok');
    assert.equal(pur.ursprung, 'geeignet');
    assert.equal(hinweis(pur, 'vollwert').titel, 'Vollwert – passt von Haus aus');
    assert.ok(hinweis(pur, 'vollwert').text.startsWith(PROFIL.vollwert.frei));
  });
  test('Vegetarisch und Vegan tragen die neue Kennzeichnung', () => {
    const u = bewerten(teig(), p('vegan'));
    assert.equal(hinweis(u, 'vegan').titel, 'Vegan – passt mit Anpassung');
    assert.equal(u.ursprung, 'anpassen');
    const v = bewerten(teig(), p('vegetarisch'));
    assert.equal(hinweis(v, 'vegetarisch').titel, 'Vegetarisch – passt von Haus aus');
    assert.equal(v.ursprung, 'geeignet');
    eigeneZutatenSetzen({ 'mein-gelatine': zutatFertigen({ name: 'Blattgelatine', einheit: 'g', al: [], alBekannt: true, m: ['gelatine', 'tier'], naehr: { kcal: 340, fett: 0, ges: 0, kh: 0, zucker: 0, ballast: 0, eiweiss: 85, salz: 0 } }) });
    const gelatine = bewerten(mini([{ z: 'mein-gelatine', m: 2 }, { z: 'zucker', m: 50 }]), p('vegetarisch'));
    assert.equal(hinweis(gelatine, 'vegetarisch').titel, 'Vegetarisch – passt nicht');
    assert.equal(gelatine.ursprung, 'nein');
    eigeneZutatenSetzen({});
  });
  test('Profile außerhalb der Ernährungsweisen behalten ihre Titel', () => {
    const u = bewerten(teig(), p('glutenfrei'));
    assert.equal(hinweis(u, 'glutenfrei').titel, 'Glutenfrei – mit Anpassung');
    assert.equal(hinweis(u, 'glutenfrei').ursprung, 'anpassen');
  });
});

describe('Ernährungsweisen: Kombinationen', () => {
  const muerbe = () => mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }, { z: 'ei', m: 1 }], alleJa);

  test('glutenfrei + Keto: ein Ersatz für beides – gemahlene Mandeln, mit Hinweis auf Kreuzkontamination', () => {
    const u = bewerten(muerbe(), p(['glutenfrei', 'keto']));
    assert.equal(u.vorschlag['weizenmehl-405'].zu, 'mandeln-gemahlen', 'nicht die stärkereiche glutenfreie Mehlmischung');
    assert.deepEqual([...u.vorschlag['weizenmehl-405'].profile].sort(), ['glutenfrei', 'keto']);
    assert.equal(u.stufe, 'tausch');
    const gf = hinweis(u, 'glutenfrei').text;
    assert.match(gf, /Kreuzkontamination: gemahlene Mandeln – von Natur aus glutenfrei, aber oft dort gemahlen und abgefüllt, wo auch Weizen verarbeitet wird/);
    assert.ok(gf.includes(PROFIL.glutenfrei.immer));
    // Ohne Keto bleibt es bei der Mehlmischung
    assert.equal(bewerten(muerbe(), p('glutenfrei')).vorschlag['weizenmehl-405'].zu, 'glutenfreie-mehlmischung');
  });
  test('Zöliakie: der Hinweis auf Kreuzkontamination steht auch bei Rezepten, die von Haus aus Mandeln enthalten', () => {
    const u = bewerten(mini([{ z: 'mandeln-gemahlen', m: 200 }, { z: 'zucker', m: 100 }, { z: 'eiweiss', m: 2 }]), p('glutenfrei'));
    assert.equal(u.stufe, 'ok');
    assert.match(hinweis(u, 'glutenfrei').text, /Kreuzkontamination: gemahlene Mandeln/);
    for (const r of REZEPTE) {
      const g = bewerten(r, p('glutenfrei'));
      if (g.stufe === 'nein') continue;
      const zeilen = posten(r, { tausch: g.vorschlag });
      if (zeilen.some((x) => ['mandeln-gemahlen', 'haselnuesse-gemahlen'].includes(x.z))) assert.match(hinweis(g, 'glutenfrei').text, /Kreuzkontamination/, r.id);
    }
  });
  test('Nussallergie + Keto: kein Tausch gegen Mandeln – das Rezept passt dann nicht', () => {
    const u = bewerten(muerbe(), p(['nuss', 'keto']));
    assert.ok(!Object.values(u.vorschlag).some((t) => t.zu === 'mandeln-gemahlen'));
    assert.equal(hinweis(u, 'keto').stufe, 'nein');
    assert.match(hinweis(u, 'keto').text, /„Mit Mandeln statt Mehl backen“ verträgt sich nicht mit deinen übrigen Einstellungen\./);
    assert.equal(hinweis(u, 'nuss').stufe, 'ok', 'die Nussallergie selbst ist nicht berührt');
  });
  test('Fruktosemalabsorption + Low Carb: kein Tausch gegen den Zuckeralkohol Erythrit', () => {
    const u = bewerten(muerbe(), p(['fruktose', 'lowcarb']));
    assert.ok(!Object.values(u.vorschlag).some((t) => t.zu === 'erythrit'));
  });
  test('Paleo + Keto: Erythrit ist für Paleo stark verarbeitet – der Zucker wird Kokosblütenzucker', () => {
    const u = bewerten(muerbe(), p(['paleo', 'keto']));
    assert.equal(u.vorschlag.zucker.zu, 'kokosbluetenzucker');
    assert.equal(hinweis(u, 'keto').stufe, 'nein');
    assert.match(hinweis(u, 'keto').text, /„Mit weniger Zucker backen“ verträgt sich nicht mit deinen übrigen Einstellungen\./);
  });
  test('Diabetes + Low GI: der Zuckertausch gehört zum Diabetes-Profil; Low GI gilt dann nicht als „von Haus aus“', () => {
    const r = mini([{ z: 'mandeln-gemahlen', m: 200 }, { z: 'puderzucker', m: 150 }, { z: 'eiweiss', m: 2 }], alleJa);
    const u = bewerten(r, p(['diabetes', 'lowgi']));
    assert.deepEqual(u.vorschlag.puderzucker.profile, ['diabetes']);
    const gi = hinweis(u, 'lowgi');
    assert.equal(gi.ursprung, 'anpassen');
    assert.equal(gi.titel, 'Low GI – passt mit Anpassung');
    assert.match(gi.text, /Das gilt mit den Tauschen deiner übrigen Einstellungen – ohne sie läge der geschätzte glykämische Index bei etwa \d+\./);
    assert.match(hinweis(u, 'diabetes').text, /Diabetesteam/);
  });
  test('alle Ernährungsweisen lassen sich mit Allergie- und Unverträglichkeitsfiltern kombinieren', () => {
    const andere = ['glutenfrei', 'laktose', 'milcheiweiss', 'ei', 'nuss', 'fruktose', 'histamin', 'diabetes', 'herz', 'schwanger', 'kleinkind', 'alkoholfrei'];
    const proben = ['vanillekipferl', 'zimtsterne', 'honiglebkuchen', 'kokosmakronen', 'mandelsplitter', 'haferflockenplaetzchen', 'melomakarona', 'windbaeckerei'];
    for (const w of WEISEN) {
      for (const a of andere) {
        for (const id of proben) {
          const u = bewerten(REZEPT[id], p([w, a]));
          assert.equal(u.hinweise.length, 2, `${id} × ${w}+${a}`);
          for (const h of u.hinweise) { assert.doesNotMatch(h.text + h.titel, SCHLECHT, `${id} × ${w}+${a}`); assert.doesNotMatch(h.text, MEDIZIN, `${id} × ${w}+${a}`); }
          // Kein Ersatz darf ein Allergen einführen, das ein anderes Profil ausschließt.
          for (const zeile of posten(REZEPT[id], { tausch: u.vorschlag })) {
            if (!zeile.getauscht) continue;
            for (const al of PROFIL[a].allergene || []) assert.ok(!(ZUTATEN[zeile.z].al || []).includes(al), `${id} × ${w}+${a}: Ersatz ${zeile.z} enthält ${al}`);
          }
        }
      }
    }
  });
});

describe('Ernährungsweisen: alle Rezepte', () => {
  test('jedes Rezept wird für jede Ernährungsweise eingeordnet – mit sauberem Text und ohne medizinische Aussagen', () => {
    for (const r of REZEPTE) {
      for (const id of WEISEN) {
        for (const anpassen of [true, false]) {
          const u = bewerten(r, p(id, anpassen));
          const h = hinweis(u, id);
          assert.ok(h && h.text.length > 20 && h.titel.startsWith(PROFIL[id].kurz), `${r.id} × ${id}`);
          assert.doesNotMatch(h.text + h.titel + u.grund, SCHLECHT, `${r.id} × ${id}`);
          assert.doesNotMatch(h.text + h.titel, MEDIZIN, `${r.id} × ${id}`);
          assert.ok(URSPRUNG[u.ursprung], `${r.id} × ${id}`);
          assert.equal(typeof u.unsicher, 'boolean');
          assert.equal(u.ursprung === 'nein', u.stufe === 'nein', `${r.id} × ${id}: Ursprung und Stufe`);
          if (u.stufe !== 'nein') assert.equal(u.ursprung === 'anpassen', Object.keys(u.vorschlag).length > 0, `${r.id} × ${id}: „mit Anpassung“ genau dann, wenn getauscht wird`);
          if (!anpassen) assert.deepEqual(u.tausch, {});
          for (const [z, t] of Object.entries(u.vorschlag)) {
            assert.ok(erlaubt(r, t.grund), `${r.id} × ${id}: Tausch ${t.grund} ohne Freigabe`);
            assert.ok(TAUSCH[t.grund].regeln[z].some((x) => x.zu === t.zu), `${r.id} × ${id}: ${z} → ${t.zu} steht in keiner Regel`);
          }
        }
      }
    }
  });
  test('Zahlen-Kriterien: das Urteil stimmt mit der unabhängigen Nachrechnung überein', () => {
    for (const r of REZEPTE) {
      for (const id of ZAHLEN) {
        const x = PROFIL[id];
        const u = bewerten(r, p(id));
        const nach = werte(r, u.vorschlag).k, roh = werte(r).k;
        const grad = profilGrad(x, nach);
        if (u.stufe === 'ok' || u.stufe === 'tausch') assert.equal(grad, 2, `${r.id} × ${id}: „passt“, aber Kriterium nicht erfüllt`);
        if (u.stufe === 'nein') assert.equal(grad, 0, `${r.id} × ${id}: „passt nicht“, aber Kriterium nicht verfehlt`);
        if (u.stufe === 'achtung') assert.ok(grad === 1 || u.unsicher, `${r.id} × ${id}: „mit Vorsicht“ ohne Grund`);
        if (u.ursprung === 'geeignet') assert.ok(profilGrad(x, roh) >= 1, `${r.id} × ${id}: „von Haus aus“, aber das Rezept erfüllt das Kriterium nicht`);
        if (u.ursprung === 'anpassen') assert.ok(profilGrad(x, roh) < grad, `${r.id} × ${id}: Tausch ohne Nutzen`);
        // Kein Tausch zu viel: Ohne einen der vorgeschlagenen Tausche wäre das Ergebnis schlechter – oder nur noch knapp erfüllt.
        const sicher = (k) => profilGrad(x, k) - (x.ziele.some((z) => istKnapp(z, k)) ? 0.5 : 0);
        const arten = [...new Set(Object.values(u.vorschlag).map((t) => t.grund))];
        for (const art of arten.length > 1 ? arten : []) {
          const ohne = Object.fromEntries(Object.entries(u.vorschlag).filter(([, t]) => t.grund !== art));
          assert.ok(sicher(werte(r, ohne).k) < sicher(nach), `${r.id} × ${id}: Tausch „${art}“ ist überflüssig`);
        }
      }
    }
  });
  test('Zutaten-Kriterien: was „passt“, enthält nach dem Tausch keine ausgeschlossene Zutat', () => {
    const verboten = { paleo: ['getreide', 'huelse', 'raffiniert', 'verarbeitet'], vollwert: ['auszug', 'raffiniert', 'verarbeitet'] };
    for (const r of REZEPTE) {
      for (const [id, liste] of Object.entries(verboten)) {
        const u = bewerten(r, p(id));
        if (u.stufe === 'nein') continue;
        for (const zeile of posten(r, { tausch: u.vorschlag })) {
          const zt = ZUTATEN[zeile.z];
          for (const w of liste) assert.ok(!(zt.w || []).includes(w), `${r.id} × ${id}: ${zeile.z} ist ${w}`);
          if (id === 'paleo') assert.ok(!(zt.al || []).includes('milch'), `${r.id} × paleo: ${zeile.z} enthält Milch`);
        }
      }
    }
  });
  test('die Übersicht zählt Herkunft und unsichere Einordnungen', () => {
    for (const id of WEISEN) {
      const u = uebersicht(p(id));
      assert.equal(u.ursprung.geeignet + u.ursprung.anpassen + u.ursprung.nein, REZEPTE.length, id);
      assert.equal(u.ursprung.nein, u.zahlen.nein, id);
      assert.ok(u.unsicher <= u.zahlen.achtung, id);
    }
    assert.equal(uebersicht(p('vegetarisch')).zahlen.nein, 0, 'kein Rezept der Sammlung enthält Gelatine');
    assert.ok(uebersicht(p('lowfat')).ursprung.geeignet >= 5, 'Lebkuchen, Springerle und Baiser sind von Haus aus fettarm');
    assert.equal(uebersicht(p('lowfat')).ursprung.anpassen, 0);
    assert.ok(uebersicht(p('keto')).ursprung.anpassen >= 3);
    assert.ok(uebersicht(p('lowgi')).unsicher >= 5, 'der Grenzbereich der GI-Schätzung ist gekennzeichnet');
    for (const id of ['paleo', 'vollwert', 'mediterran', 'lowcarb']) assert.ok(uebersicht(p(id)).zahlen.nein < REZEPTE.length, `${id}: es bleibt etwas übrig`);
  });
});

describe('Ernährungsweisen: angepasste Zubereitung', () => {
  test('Schritt-Hinweise: Anpassung beim ersten Schritt mit der getauschten Zutat, Ofen-Hinweis beim Backen', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }], { ...alleJa, zuckerarm: ja('Erythrit vorher fein mahlen.') });
    const u = bewerten(r, p('keto'));
    const s = schrittHinweise(r, u.tausch);
    assert.deepEqual(Object.keys(s), ['1', '2'], 'nichts beim Bereitstellen, in dem keine Zutat vorkommt');
    assert.ok(s[1].includes('Erythrit vorher fein mahlen.'), 'der Hinweis des Rezepts');
    assert.ok(s[1].includes(TAUSCH.nussmehl.regeln['weizenmehl-405'][0].grund), 'ohne Hinweis des Rezepts die Begründung der Regel');
    assert.ok(s[2].includes(TAUSCH.zuckerarm.ofen) && s[2].includes(TAUSCH.nussmehl.ofen));
    assert.deepEqual(schrittHinweise(r, {}), {});
    assert.deepEqual(schrittHinweise(r, null), {});
  });
  test('sagt der Hinweis des Rezepts schon, wie anders gebacken wird, entfällt der allgemeine Ofen-Hinweis', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja('Backe sie 10 Grad kühler.') });
    const s = schrittHinweise(r, bewerten(r, p('vollwert')).tausch);
    assert.deepEqual(s, { 1: ['Backe sie 10 Grad kühler.'], 2: ['Backe sie 10 Grad kühler.', 'Für deinen Ofen heißt das: 160 °C statt 170 °C Ober-/Unterhitze.'] });
  });
  test('Sätze zum Ofen stehen beim Backschritt noch einmal – was den Teig betrifft, nicht', () => {
    const hinweis = 'Der Teig wird weicher: 30 Minuten länger kühlen. Die Plätzchen bräunen früher, schau ab der achten Minute nach.';
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja(hinweis) });
    const s = schrittHinweise(r, bewerten(r, p('vollwert')).tausch);
    assert.deepEqual(s, { 1: [hinweis], 2: ['Die Plätzchen bräunen früher, schau ab der achten Minute nach.'] });
    // Ein Hinweis nur zum Teig: beim Backen steht nichts (für „ohne Milch“ gibt es auch keinen allgemeinen Ofen-Hinweis)
    const weich = 'Mit Backmargarine wird der Teig weicher: Kühle ihn 30 Minuten länger.';
    const m = mini([{ z: 'butter', m: 200 }, { z: 'mandeln-gemahlen', m: 200 }], { ...alleJa, milchfrei: ja(weich) });
    assert.deepEqual(schrittHinweise(m, bewerten(m, p('milcheiweiss')).tausch), { 1: [weich] });
  });
  test('die abgesenkte Temperatur wird für den Ofen des Nutzers ausgerechnet; bei mehreren Angaben gilt die größte', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }],
      { ...alleJa, nussmehl: ja('Backe sie 15 Grad kühler.'), natursuess: ja('Die Plätzchen werden dunkler, backe sie 10 Grad kühler.') });
    const u = bewerten(r, p('paleo'));
    assert.deepEqual(Object.values(u.tausch).map((t) => t.grund).sort(), ['milchfrei', 'natursuess', 'nussmehl']);
    const ober = schrittHinweise(r, u.tausch)[2];
    assert.ok(ober.includes('Die Anpassungen nennen unterschiedliche Absenkungen: Nimm die größte (15 Grad), nicht die Summe.'));
    assert.equal(ober.at(-1), 'Für deinen Ofen heißt das: 155 °C statt 170 °C Ober-/Unterhitze.');
    assert.equal(schrittHinweise(r, u.tausch, { ofen: 'umluft' })[2].at(-1), 'Für deinen Ofen heißt das: 135 °C statt 150 °C Umluft.');
    assert.equal(schrittHinweise(r, u.tausch, { ofen: 'ober', grad: 'F' })[2].at(-1), 'Für deinen Ofen heißt das: 310 °F statt 340 °F Ober-/Unterhitze.');
    assert.equal(schrittHinweise(r, u.tausch, { ofen: 'gas' })[2].at(-1), 'Am Gasherd heißt das: etwa eine halbe Stufe niedriger.');
    // Die Temperatur des Rezepts für Umluft hat Vorrang vor der Faustregel „20 Grad weniger“
    assert.equal(temperaturKuehler({ ofen: { ober: 180, umluft: 165 } }, { ofen: 'umluft' }, 10), '155 °C Umluft');
    assert.equal(temperaturKuehler({ ofen: { ober: 180 } }, { ofen: 'gas' }, 10), null);
    assert.equal(temperaturKuehler({}, {}, 10), null);
  });
  test('vorgeheizt wird früher: Die niedrigere Temperatur steht schon bei dem Schritt, der den Ofen einstellt', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja('Backe sie 10 Grad kühler.') });
    r.schritte[0].text = 'Heize den Ofen auf {temp} vor.';
    const s = schrittHinweise(r, bewerten(r, p('vollwert')).tausch);
    assert.deepEqual(s[0], ['Mit den getauschten Zutaten backst du kühler: 160 °C statt 170 °C Ober-/Unterhitze.']);
    assert.equal(schrittHinweise(r, bewerten(r, p('vollwert')).tausch, { ofen: 'gas' })[0][0], 'Mit den getauschten Zutaten backst du kühler: Stell den Gasherd etwa eine halbe Stufe niedriger ein.');
    // „etwas kühler“ ohne Zahl: keine erfundene Temperatur, aber der Hinweis kommt rechtzeitig
    const e = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja('Backe sie etwas kühler.') });
    e.schritte[0].text = 'Heize den Ofen auf {temp} vor.';
    assert.deepEqual(schrittHinweise(e, bewerten(e, p('vollwert')).tausch)[0], ['Mit den getauschten Zutaten backst du etwas kühler, als es hier steht.']);
    // Ohne Tausch und ohne Absenkung bleibt der Vorheiz-Schritt, wie er ist
    assert.equal(schrittHinweise(r, {})[0], undefined);
    const z = mini([{ z: 'butter', m: 200 }, { z: 'mandeln-gemahlen', m: 100 }, { z: 'zucker', m: 100 }], alleJa);
    z.schritte[0].text = 'Heize den Ofen auf {temp} vor.';
    assert.equal(schrittHinweise(z, bewerten(z, p('diabetes')).tausch)[0], undefined, 'Erythrit ändert die Temperatur nicht');
  });
  test('ofenAnpassung: eine Auskunft für Rezeptkopf, Backmodus, Backplan und Demo-Ofen', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }],
      { ...alleJa, nussmehl: ja('Backe sie 15 Grad kühler.'), natursuess: ja('Die Plätzchen werden dunkler, backe sie 10 Grad kühler.') });
    const t = bewerten(r, p('paleo')).tausch;
    assert.deepEqual(ofenAnpassung(r, t), { grad: 15, mehrere: true, ungefaehr: false, alt: '170 °C Ober-/Unterhitze', neu: '155 °C Ober-/Unterhitze', kurz: '155 °C statt 170 °C Ober-/Unterhitze' });
    assert.deepEqual(ofenAnpassung(r, t, { ofen: 'umluft' }), { grad: 15, mehrere: true, ungefaehr: false, alt: '150 °C Umluft', neu: '135 °C Umluft', kurz: '135 °C statt 150 °C Umluft' });
    const gas = ofenAnpassung(r, t, { ofen: 'gas' });
    assert.ok(gas.grad === 15 && gas.neu === null && gas.kurz === null);
    assert.equal(ofenZusatz(ofenAnpassung(r, t)), 'für dein Profil, sonst 170 °C');
    assert.equal(ofenZusatz(gas), 'für dein Profil etwa eine halbe Stufe niedriger');
    assert.equal(ofenZusatz(null), '');
    assert.equal(ofenAnpassung(r, {}), null);
    assert.equal(ofenAnpassung(r, null), null);
    const e = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja('Backe sie etwas kühler.') });
    const u = ofenAnpassung(e, bewerten(e, p('vollwert')).tausch);
    assert.ok(u.ungefaehr && u.grad === 0 && u.neu === null);
    assert.equal(ofenZusatz(u), 'für dein Profil etwas kühler');
    // Ohne Ofen gibt es nichts abzusenken
    const kalt = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }], { ...alleJa, vollkorn: ja('Backe sie 10 Grad kühler.') });
    delete kalt.ofen; kalt.schritte.forEach((s) => { delete s.backen; });
    assert.equal(ofenAnpassung(kalt, bewerten(kalt, p('vollwert')).tausch), null);
  });
  test('der Tagesablauf im Backplan heizt für die angepasste Sorte auf die niedrigere Temperatur vor', () => {
    const r = REZEPT.vanillekipferl;
    const o = ofenAnpassung(r, bewerten(r, p('paleo')).tausch);
    assert.equal(o.grad, 15);
    const ohne = tagesablauf([{ rezept: r.id, stueck: 60 }]);
    const mit = tagesablauf([{ rezept: r.id, stueck: 60 }], { kuehler: { [r.id]: o.grad } });
    const vorheizen = (a) => a.bloecke.find((b) => b.art === 'vorheizen');
    assert.equal(vorheizen(ohne).temp, 175);
    assert.equal(vorheizen(mit).temp, 160);
    assert.match(vorheizen(ohne).titel, /175 °C Ober-\/Unterhitze/);
    assert.match(vorheizen(mit).titel, /160 °C Ober-\/Unterhitze/);
    assert.deepEqual(mit.temperaturen, [160]);
    assert.deepEqual(tagesablauf([{ rezept: r.id, stueck: 60 }], { kuehler: { [r.id]: 0 } }).temperaturen, [175]);
    assert.match(vorheizen(tagesablauf([{ rezept: r.id, stueck: 60 }], { ofen: 'umluft', kuehler: { [r.id]: 15 } })).titel, /140 °C Umluft/);
  });
  test('der allgemeine Ofen-Hinweis für gemahlene Mandeln wird ebenfalls umgerechnet', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'weizenmehl-405', m: 100 }, { z: 'zucker', m: 100 }], alleJa);
    const s = schrittHinweise(r, bewerten(r, p('keto')).tausch);
    assert.ok(s[2].includes(TAUSCH.nussmehl.ofen));
    assert.equal(s[2].at(-1), 'Für deinen Ofen heißt das: 160 °C statt 170 °C Ober-/Unterhitze.');
  });
  test('ein anderer Ersatz als im Hinweis des Rezepts bekommt die Begründung der Tauschregel', () => {
    const r = mini([{ z: 'butter', m: 200 }, { z: 'mandeln-gemahlen', m: 200 }, { z: 'honig', m: 50 }], { ...alleJa, milchfrei: ja('Mit Backmargarine gelingt es gut.') });
    const u = bewerten(r, p('paleo'));
    assert.equal(u.vorschlag.butter.zu, 'kokosoel');
    const s = schrittHinweise(r, u.tausch);
    assert.ok(s[1][0].startsWith('Kokosöl ist kühl so fest wie Butter'));
    assert.ok(!JSON.stringify(s).includes('Backmargarine'));
  });
  test('in den Arbeitsschritten stehen Original und Ersatz mit umgerechneter Menge', () => {
    const r = mini([{ z: 'butter', m: 100 }, { z: 'weizenmehl-405', m: 400 }, { z: 'honig', m: 100 }, { z: 'ei', m: 1 }], alleJa);
    r.schritte[1].text = 'Verknete {butter} mit {weizenmehl-405}.';
    const u = bewerten(r, p('mediterran'));
    const zeilen = posten(r, { tausch: u.tausch });
    const text = textFuellen(r.schritte[1].text, r, { zeilen, stueck: 10 });
    assert.equal(text, 'Verknete 100 g Butter mit 400 g Mehl. Getauscht: Statt 100 g Butter nimmst du 85 ml Olivenöl, statt 400 g Mehl 400 g Dinkelvollkornmehl.');
  });
  test('für echte Rezepte gibt es zu jedem Tausch einen Hinweis an einem Schritt', () => {
    for (const r of REZEPTE) {
      for (const id of ['keto', 'paleo', 'mediterran', 'vollwert', 'vegan']) {
        const u = bewerten(r, p(id));
        const s = schrittHinweise(r, u.vorschlag);
        const arten = new Set(Object.values(u.vorschlag).map((t) => t.grund));
        if (!arten.size) { assert.deepEqual(s, {}, `${r.id} × ${id}`); continue; }
        const texte = Object.values(s).flat();
        assert.ok(texte.length >= arten.size, `${r.id} × ${id}: zu wenige Hinweise`);
        for (const i of Object.keys(s)) assert.ok(r.schritte[Number(i)], `${r.id} × ${id}: Schritt ${i} gibt es nicht`);
        for (const t of texte) { assert.doesNotMatch(t, SCHLECHT); assert.doesNotMatch(t, MEDIZIN, `${r.id} × ${id}`); }
      }
    }
  });
  test('für echte Rezepte: kein Satz doppelt in einem Schritt, die Temperatur wird nur beim Backschritt und nur einmal umgerechnet', () => {
    const RECHNUNG = /^Für deinen Ofen heißt das: (\d+) °C statt (\d+) °C (?:Ober-\/Unterhitze|Umluft)\.$/;
    let umgerechnet = 0;
    for (const r of REZEPTE) {
      const backen = r.schritte.findIndex((s) => s.backen);
      for (const id of ['keto', 'paleo', 'mediterran', 'vollwert', 'vegan', 'ei', 'milcheiweiss', 'glutenfrei', 'diabetes']) {
        for (const ofen of ['ober', 'umluft']) {
          const s = schrittHinweise(r, bewerten(r, p(id)).vorschlag, { ofen });
          for (const [i, texte] of Object.entries(s)) {
            const wo = `${r.id} × ${id}, Schritt ${i}`;
            assert.equal(new Set(texte).size, texte.length, `${wo}: Satz doppelt`);
            const rechnung = texte.filter((t) => t.startsWith('Für deinen Ofen') || t.startsWith('Am Gasherd'));
            assert.ok(rechnung.length <= (Number(i) === backen ? 1 : 0), `${wo}: ${rechnung.join(' | ')}`);
            for (const t of rechnung) {
              const m = t.match(RECHNUNG);
              assert.ok(m, `${wo}: ${t}`);
              // nie mehr als die größte genannte Absenkung (in den Rezepten höchstens 15 Grad), nie unter eine sinnlose Temperatur
              assert.ok(Number(m[2]) - Number(m[1]) >= 5 && Number(m[2]) - Number(m[1]) <= 15 && Number(m[1]) >= 100, `${wo}: ${t}`);
              assert.equal(texte.at(-1), t, `${wo}: die Rechnung steht am Schluss`);
              umgerechnet++;
            }
          }
          // Wo beim Backen umgerechnet wird, steht dieselbe Temperatur schon bei dem Schritt, der den Ofen vorheizt
          const rechnung = (s[backen] || []).find((t) => t.startsWith('Für deinen Ofen heißt das: '));
          if (rechnung) {
            const satz = `Mit den getauschten Zutaten backst du kühler: ${rechnung.slice('Für deinen Ofen heißt das: '.length)}`;
            const vorher = Object.entries(s).filter(([i, texte]) => Number(i) < backen && texte.includes(satz));
            assert.equal(vorher.length, 1, `${r.id} × ${id}: Vorheiz-Hinweis fehlt (${satz})`);
            assert.match(r.schritte[Number(vorher[0][0])].text, /\{temp\}/, `${r.id} × ${id}`);
          }
        }
      }
    }
    assert.ok(umgerechnet >= 20, `nur ${umgerechnet} Umrechnungen`);
  });
  test('ein Satz zum Brauch („… backen sie ohnehin ohne Ei“) wird beim Backen nicht wiederholt, „Nimm sie heraus, sobald …“ schon', () => {
    const beimBacken = (id, profil) => { const r = REZEPT[id]; return schrittHinweise(r, bewerten(r, p(profil)).vorschlag)[r.schritte.findIndex((s) => s.backen)] || []; };
    const k = REZEPT.kourabiedes;
    assert.ok(Object.values(schrittHinweise(k, bewerten(k, p('ei')).vorschlag)).flat().some((t) => t.includes('Familien')), 'beim Teig steht der Satz');
    assert.ok(!beimBacken('kourabiedes', 'ei').some((t) => t.includes('Familien')));
    assert.ok(beimBacken('serinakaker', 'paleo').includes('Nimm sie heraus, sobald die Ränder fest sind.'));
    assert.ok(beimBacken('pepparkakor', 'paleo').some((t) => t.includes('verbrennen früher')));
    // Kühlzeiten für den Teig gehören nicht an den Ofen
    assert.ok(!beimBacken('butterplaetzchen', 'milcheiweiss').some((t) => t.includes('länger kühlen')));
  });
});

describe('Ernährungsweisen: Marken für Karten und Rezeptkopf', () => {
  const urteil = (stufe, ursprung, hinweise = []) => ({ stufe, ursprung, unsicher: hinweise.some((h) => h.unsicher), hinweise });
  const namen = (u) => marken(u).map((m) => m.name);
  test('passt, mit Anpassung und passt nicht bekommen genau eine Marke', () => {
    assert.deepEqual(namen(urteil('ok', 'geeignet')), ['passt']);
    assert.deepEqual(namen(urteil('tausch', 'anpassen')), ['mit Anpassung']);
    assert.deepEqual(namen(urteil('nein', 'nein', [{ stufe: 'nein', unsicher: true }])), ['passt nicht']);
  });
  test('„mit Vorsicht“ sagt dazu, ob getauscht wird und ob die Einordnung unsicher ist', () => {
    assert.deepEqual(namen(urteil('achtung', 'geeignet', [{ stufe: 'achtung', unsicher: false }])), ['mit Vorsicht']);
    assert.deepEqual(namen(urteil('achtung', 'anpassen', [{ stufe: 'achtung', unsicher: false }])), ['mit Vorsicht', 'mit Anpassung']);
    assert.deepEqual(namen(urteil('achtung', 'geeignet', [{ stufe: 'achtung', unsicher: true }])), ['unsicher'], 'nur unsicher: die Marke heißt gleich so');
    assert.deepEqual(namen(urteil('achtung', 'anpassen', [{ stufe: 'achtung', unsicher: true }, { stufe: 'tausch', unsicher: false }])), ['unsicher', 'mit Anpassung']);
    assert.deepEqual(namen(urteil('achtung', 'geeignet', [{ stufe: 'achtung', unsicher: true }, { stufe: 'achtung', unsicher: false }])), ['mit Vorsicht', 'unsicher']);
  });
  test('jede Marke hat Farbe, Symbol und Text – „unsicher“ bekommt für Screenreader das Wort „Einordnung“ davor', () => {
    for (const r of REZEPTE) {
      for (const id of ['lowgi', 'mediterran', 'vegan', 'glutenfrei']) {
        const u = bewerten(r, p(id));
        const m = marken(u);
        assert.ok(m.length >= 1 && m.length <= 3, `${r.id} × ${id}`);
        for (const x of m) {
          assert.ok(['ok', 'info', 'achtung', 'nein'].includes(x.marke) && ICON_NAMEN.includes(x.icon) && x.name, `${r.id} × ${id}`);
          assert.equal(x.vor, x.name === 'unsicher' ? 'Einordnung ' : '');
        }
        // Die Marken widersprechen dem Urteil nie: „unsicher“ nur bei unsicherem Urteil, „mit Anpassung“ nur mit Tausch
        assert.equal(m.some((x) => x.name === 'unsicher'), u.stufe === 'achtung' && u.unsicher, `${r.id} × ${id}`);
        if (m.some((x) => x.name === 'mit Anpassung')) assert.equal(u.ursprung, 'anpassen', `${r.id} × ${id}`);
        if (u.ursprung === 'anpassen') assert.ok(m.some((x) => x.name === 'mit Anpassung'), `${r.id} × ${id}`);
      }
    }
  });
});

describe('Ernährungsweisen: Rufnamen', () => {
  test('jedes Profil hat einen kurzen Namen für Knöpfe und Sätze – Diabetes heißt nicht „Kohlenhydrate“', () => {
    assert.equal(rufname('diabetes'), 'Diabetes');
    assert.equal(rufname('keto'), 'Keto');
    for (const x of PROFILE) { assert.ok(rufname(x.id) && rufname(x.id).length <= 24, x.id); assert.doesNotMatch(rufname(x.id), SCHLECHT); }
  });
});

describe('Ernährungsweisen: Widersprüche', () => {
  test('keine oder eine verträgliche Auswahl ergibt keine Meldung', () => {
    assert.deepEqual(konflikte([]), []);
    assert.deepEqual(konflikte(['keto']), []);
    assert.deepEqual(konflikte(['vegan', 'glutenfrei']), []);
    assert.deepEqual(konflikte(['gibt-es-nicht', 'keto']), []);
    assert.deepEqual(widersprueche(p([])), []);
    assert.deepEqual(widersprueche(p(['vegetarisch'])), []);
  });
  test('Keto + Low Fat: nach Regel eine Spannung – in der Sammlung erfüllen es nur sehr eiweißreiche Sorten', () => {
    const k = konflikte(['keto', 'lowfat']);
    assert.equal(k.length, 1);
    assert.equal(k[0].art, 'spannung');
    assert.equal(k[0].titel, 'Verträgt sich schlecht: Keto und Low Fat');
    assert.deepEqual(k[0].profile, ['keto', 'lowfat']);
    assert.match(k[0].text, /nur ganz wenige, sehr eiweißreiche Sorten/);
    const w = widersprueche(p(['keto', 'lowfat']));
    assert.deepEqual(w.map((x) => x.art), ['spannung'], 'kein „leer“: Es gibt Rezepte, die beides erfüllen');
    const u = uebersicht(p(['keto', 'lowfat']));
    const bleibt = [...u.stufen.ok, ...u.stufen.tausch, ...u.stufen.achtung].map((x) => x.rezept);
    assert.ok(bleibt.length >= 1 && bleibt.length <= 5, `wenige Ausnahmen, gefunden: ${bleibt.length}`);
    assert.equal(u.zahlen.nein, REZEPTE.length - bleibt.length);
    // Der Regeltext behauptet: Das gelingt nur über Eiweiß. Also muss jedes dieser Rezepte auch High Protein erfüllen.
    for (const r of bleibt) assert.notEqual(bewerten(r, p(['keto', 'lowfat', 'highprotein'])).stufe, 'nein', r.id);
  });
  test('Low Carb + Low Fat: ebenfalls nur über Eiweiß – keine Regel behauptet mehr, als die Sammlung hält', () => {
    assert.equal(konflikte(['lowcarb', 'lowfat'])[0].art, 'spannung');
    const u = uebersicht(p(['lowcarb', 'lowfat']));
    const bleibt = [...u.stufen.ok, ...u.stufen.tausch, ...u.stufen.achtung].map((x) => x.rezept);
    assert.ok(bleibt.length >= 1 && bleibt.length <= 8, `wenige Sorten, gefunden: ${bleibt.length}`);
    for (const r of bleibt) assert.notEqual(bewerten(r, p(['lowcarb', 'lowfat', 'highprotein'])).stufe, 'nein', r.id);
    // Wo eine Regel „Widerspruch“ sagt, darf kein Rezept passen; wo Rezepte passen, darf sie es nicht sagen.
    for (const regel of KONFLIKTE) {
      if (regel.art !== 'widerspruch') continue;
      for (const x of regel.a) for (const y of regel.b) assert.equal(uebersicht(p([x, y])).zahlen.nein, REZEPTE.length, `${x} × ${y}`);
    }
  });
  test('Low Fat + Paleo: kein Rezept übrig – die Probe an der Sammlung meldet es vor der Regel', () => {
    const w = widersprueche(p(['lowfat', 'paleo']));
    assert.equal(w[0].art, 'leer');
    assert.match(w[0].text, /Schon Low Fat mit Paleo lässt kein Rezept übrig/);
    assert.equal(w[1].art, 'spannung');
    assert.equal(uebersicht(p(['lowfat', 'paleo'])).zahlen.nein, REZEPTE.length);
  });
  test('doppelte Schalter, Spannungen und Hinweise werden unterschieden – das Schwerste zuerst', () => {
    assert.equal(konflikte(['vegan', 'vegetarisch'])[0].art, 'doppelt');
    assert.equal(konflikte(['keto', 'lowcarb'])[0].art, 'doppelt');
    assert.equal(konflikte(['paleo', 'vollwert'])[0].art, 'spannung');
    assert.equal(konflikte(['nuss', 'keto'])[0].art, 'spannung');
    const viele = konflikte(['keto', 'lowcarb', 'lowfat', 'glutenfrei']);
    assert.deepEqual(viele.map((x) => x.art), ['spannung', 'spannung', 'hinweis', 'doppelt']);
    assert.equal(viele[2].titel, 'Zu beachten: Glutenfrei mit Keto und Low Carb');
  });
  test('Zöliakie und Diabetes bekommen einen Hinweis, kein Urteil', () => {
    const gf = konflikte(['glutenfrei', 'paleo'])[0];
    assert.equal(gf.art, 'hinweis');
    assert.match(gf.text, /Zöliakie: Gemahlene Mandeln und andere Ersatzmehle werden oft dort gemahlen und abgefüllt, wo auch Weizen verarbeitet wird/);
    const d = konflikte(['diabetes', 'lowgi'])[0];
    assert.equal(d.art, 'hinweis');
    assert.equal(d.titel, 'Zu beachten: Diabetes und Low GI');
    assert.match(d.text, /Zahlen, kein Urteil/);
    assert.match(d.text, /Diabetesteam/);
  });
  test('bleibt bei einer Auswahl ohne Regel kein Rezept übrig, wird das trotzdem gemeldet', () => {
    const alle = widersprueche(p(WEISEN));
    assert.equal(alle[0].art, 'leer');
    assert.equal(alle[0].titel, 'Zu dieser Auswahl passt kein Rezept');
    assert.ok(alle.length > 5);
    for (const x of alle) { assert.ok(x.titel && x.text && Array.isArray(x.profile)); assert.doesNotMatch(x.titel + x.text, SCHLECHT); }
  });
});
