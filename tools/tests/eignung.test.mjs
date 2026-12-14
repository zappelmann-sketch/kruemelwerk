// Tests für die Regel-Engine der Gesundheitsprofile (docs/js/rechnen/eignung.js) und die Profil-Daten (docs/js/daten/profile.js).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { bewerten, uebersicht, cumarin, stueckBisTagesmenge, STUFEN, REIHENFOLGE, erlaubt } from '../../docs/js/rechnen/eignung.js';
import { PROFILE, PROFIL, GRUPPEN, TAUSCH, RICHTWERTE } from '../../docs/js/daten/profile.js';
import { ZUTATEN } from '../../docs/js/daten/zutaten.js';
import { ICON_NAMEN } from '../../docs/js/kern/icons.js';
import { posten } from '../../docs/js/rechnen/mengen.js';
import { allergene, merkmale, naehrwerte } from '../../docs/js/rechnen/naehrwerte.js';
import { REZEPTE, REZEPT } from '../../docs/js/daten/rezepte/index.js';

const p = (aktiv, anpassen = true) => ({ aktiv: [].concat(aktiv), nurPassende: false, anpassen });
const stufe = (id, aktiv, anpassen) => bewerten(REZEPT[id], p(aktiv, anpassen)).stufe;
const RANG = Object.fromEntries(REIHENFOLGE.map((s, i) => [s, i]));
const SCHLECHT = /undefined|NaN|null|Infinity|\{z\}|\[object/;

// Kleines Testrezept, damit die Regeln unabhängig von späteren Rezeptänderungen geprüft werden.
const mini = (zeilen, anpassung = {}, extra = {}) => ({
  id: `mini-${Math.random().toString(36).slice(2, 8)}`, name: 'Mini', ergibt: { stueck: 10, gewicht: 20 }, ofen: { ober: 170 },
  zutaten: [{ gruppe: 'Teig', posten: zeilen }],
  schritte: [{ art: 'kneten', titel: 'Kneten', text: 'Kneten.', nimm: zeilen.map((z) => z.k || z.z) }, { art: 'backen', titel: 'Backen', text: 'Backen.', backen: true }],
  anpassung, ...extra,
});

describe('Profil-Daten', () => {
  test('jedes Profil hat alle Pflichtfelder, eine bekannte Gruppe und ein vorhandenes Symbol', () => {
    const gruppen = new Set(GRUPPEN.map((g) => g.id));
    assert.equal(new Set(PROFILE.map((x) => x.id)).size, PROFILE.length);
    for (const x of PROFILE) {
      for (const f of ['id', 'name', 'kurz', 'gruppe', 'icon', 'text']) assert.ok(typeof x[f] === 'string' && x[f].length, `${x.id}: ${f}`);
      assert.ok(gruppen.has(x.gruppe), `${x.id}: Gruppe ${x.gruppe}`);
      assert.ok(ICON_NAMEN.includes(x.icon), `${x.id}: Symbol ${x.icon}`);
      assert.equal(PROFIL[x.id], x);
      for (const art of x.tausch || []) assert.ok(TAUSCH[art], `${x.id}: Tauschart ${art}`);
    }
    for (const g of GRUPPEN) assert.ok(PROFILE.some((x) => x.gruppe === g.id), `Gruppe ${g.id} ist leer`);
  });
  test('die geforderten Profile sind da', () => {
    for (const id of ['glutenfrei', 'laktose', 'milcheiweiss', 'ei', 'nuss', 'erdnuss', 'soja', 'sesam', 'diabetes', 'fruktose', 'histamin', 'vegan', 'vegetarisch', 'alkoholfrei', 'schwanger', 'kleinkind']) assert.ok(PROFIL[id], id);
  });
  test('Tauschregeln verweisen nur auf vorhandene Zutaten und haben Faktor und Begründung', () => {
    for (const [art, t] of Object.entries(TAUSCH)) {
      for (const [von, liste] of Object.entries(t.regeln)) {
        assert.ok(ZUTATEN[von], `${art}: unbekannte Zutat ${von}`);
        for (const r of liste) {
          assert.ok(ZUTATEN[r.zu], `${art}: ${von} → unbekannte Zutat ${r.zu}`);
          assert.ok(r.faktor > 0 && Number.isFinite(r.faktor), `${art}: ${von} → ${r.zu} ohne Faktor`);
          assert.ok(r.grund && r.grund.length > 10, `${art}: ${von} → ${r.zu} ohne Begründung`);
        }
      }
    }
  });
  test('Allergen-Kürzel der Profile gibt es in den Stammdaten', () => {
    const bekannt = new Set(Object.values(ZUTATEN).flatMap((z) => [...(z.al || []), ...(z.spur || [])]).concat(['erdnuss', 'sesam']));
    for (const x of PROFILE) for (const a of [...(x.allergene || []), ...(x.vorsicht || [])]) assert.ok(bekannt.has(a), `${x.id}: ${a}`);
  });
});

describe('bewerten: Grundregeln', () => {
  test('ohne Profil (oder ohne Rezept) immer „passt“ ohne Tausch und Hinweise', () => {
    for (const r of REZEPTE) assert.deepEqual(bewerten(r, p([])), { stufe: 'ok', ursprung: 'geeignet', unsicher: false, tausch: {}, vorschlag: {}, hinweise: [], grund: '' });
    assert.equal(bewerten(REZEPT.zimtsterne, undefined).stufe, 'ok');
    assert.equal(bewerten(null, p('glutenfrei')).stufe, 'ok');
    assert.equal(bewerten(REZEPT.zimtsterne, p(['gibt-es-nicht'])).stufe, 'ok');
  });
  test('STUFEN behält Namen und Form', () => {
    assert.deepEqual(Object.keys(STUFEN), ['ok', 'tausch', 'achtung', 'nein']);
    for (const s of Object.values(STUFEN)) for (const f of ['name', 'marke', 'icon']) assert.ok(s[f]);
  });
  test('Zwischenspeicher liefert dasselbe Ergebnis, reagiert aber auf anpassen und Profilwechsel', () => {
    const a = bewerten(REZEPT.vanillekipferl, p('glutenfrei'));
    assert.equal(bewerten(REZEPT.vanillekipferl, p('glutenfrei')), a);
    assert.equal(bewerten(REZEPT.vanillekipferl, p(['glutenfrei'])), a);
    const ohne = bewerten(REZEPT.vanillekipferl, p('glutenfrei', false));
    assert.deepEqual(ohne.tausch, {});
    assert.ok(ohne.vorschlag['weizenmehl-405']);
    assert.equal(ohne.stufe, 'tausch');
    assert.match(ohne.hinweise[0].text, /Tausche/);
  });
});

describe('bewerten: jedes Profil an einem passenden und einem unpassenden Rezept', () => {
  const faelle = [
    // [Profil, Rezept mit „passt“ oder „mit Tausch“, Rezept mit „passt nicht“ bzw. „mit Vorsicht“, erwartete Stufe des zweiten]
    ['glutenfrei', 'zimtsterne', 'springerle', 'nein'],
    ['laktose', 'zimtsterne', 'alfajores', 'achtung'],
    ['milcheiweiss', 'zimtsterne', 'florentiner', 'nein'],
    ['ei', 'heidesand', 'zimtsterne', 'nein'],
    ['nuss', 'butterplaetzchen', 'vanillekipferl', 'nein'],
    ['erdnuss', 'vanillekipferl', null, null],
    ['soja', 'vanillekipferl', 'basler-brunsli', 'achtung'],
    ['sesam', 'vanillekipferl', null, null],
    ['diabetes', 'pepparkakor', 'elisenlebkuchen', 'achtung'],
    ['herz', 'cantuccini', 'joulutorttu', 'achtung'],
    ['fruktose', 'vanillekipferl', 'honiglebkuchen', 'achtung'],
    ['histamin', 'vanillekipferl', 'basler-brunsli', 'achtung'],
    ['schwanger', 'vanillekipferl', null, null],
    ['kleinkind', 'vanillekipferl', 'haselnussmakronen', 'achtung'],
    ['vegan', 'pepparkakor', 'honiglebkuchen', 'nein'],
    ['vegetarisch', 'vanillekipferl', 'butterplaetzchen', 'achtung'],
    ['alkoholfrei', 'vanillekipferl', 'amaretti', null],
  ];
  for (const [profil, gut, schlecht, erwartet] of faelle) {
    test(profil, () => {
      assert.ok(['ok', 'tausch'].includes(stufe(gut, profil)), `${gut} sollte zu ${profil} passen, ist ${stufe(gut, profil)}`);
      if (schlecht && erwartet) assert.equal(stufe(schlecht, profil), erwartet, `${schlecht} bei ${profil}`);
    });
  }
  test('Erdnuss und Sesam: „passt nicht“ genau bei den Rezepten, die Erdnüsse bzw. Sesam als Zutat enthalten', () => {
    for (const id of ['erdnuss', 'sesam']) {
      const nein = uebersicht(p(id)).stufen.nein.map((x) => x.rezept.id).sort();
      const mitZutat = REZEPTE.filter((r) => r.zutaten.some((g) => g.posten.some((z) => (ZUTATEN[z.z].al || []).includes(id)))).map((r) => r.id).sort();
      assert.deepEqual(nein, mitZutat, id);
      assert.ok(mitZutat.length > 0, `${id}: mindestens ein Rezept enthält es`);
    }
  });
  test('Schwangerschaft und ohne Alkohol: Alkohol ohne erlaubten Tausch passt nicht, mit Tausch schon', () => {
    const r = mini([{ z: 'weizenmehl-405', m: 100 }, { z: 'rum', m: 10 }]);
    for (const id of ['schwanger', 'alkoholfrei', 'kleinkind']) assert.equal(bewerten(r, p(id)).stufe, 'nein', id);
    const r2 = mini([{ z: 'weizenmehl-405', m: 100 }, { z: 'rum', m: 10 }], { alkoholfrei: { ok: true, hinweis: 'Den Rum durch Orangensaft ersetzen.' } });
    const u = bewerten(r2, p('schwanger'));
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.tausch.rum.zu, 'orangensaft');
    assert.equal(stufe('stollenkonfekt', 'alkoholfrei'), 'tausch');
  });
  test('Alkohol-Tausch folgt dem Hinweis im Rezept (Wasser, Orangensaft, Milch)', () => {
    assert.equal(bewerten(REZEPT['basler-brunsli'], p('alkoholfrei')).tausch.kirschwasser.zu, 'wasser');
    assert.equal(bewerten(REZEPT.kourabiedes, p('alkoholfrei')).tausch.weinbrand.zu, 'orangensaft');
    assert.equal(bewerten(REZEPT.alfajores, p('alkoholfrei')).tausch.weinbrand.zu, 'milch');
    assert.equal(bewerten(REZEPT.alfajores, p(['alkoholfrei', 'laktose'])).tausch.weinbrand.zu, 'orangensaft');
  });
});

describe('Tausch: gelingt nur, wenn das Rezept ihn erlaubt, und ist danach wirklich frei', () => {
  test('glutenfrei: Mehl wird nur getauscht, wenn anpassung.glutenfrei.ok', () => {
    const zeilen = [{ z: 'weizenmehl-405', m: 200 }, { z: 'butter', m: 100 }, { z: 'zucker', m: 80 }];
    assert.equal(bewerten(mini(zeilen), p('glutenfrei')).stufe, 'nein');
    assert.equal(bewerten(mini(zeilen, { glutenfrei: { ok: false, hinweis: 'Geht nicht.' } }), p('glutenfrei')).stufe, 'nein');
    const u = bewerten(mini(zeilen, { glutenfrei: { ok: true, hinweis: 'Geht.' } }), p('glutenfrei'));
    assert.equal(u.stufe, 'tausch');
    assert.deepEqual({ zu: u.tausch['weizenmehl-405'].zu, faktor: u.tausch['weizenmehl-405'].faktor, grund: u.tausch['weizenmehl-405'].grund }, { zu: 'glutenfreie-mehlmischung', faktor: 1, grund: 'glutenfrei' });
  });
  test('laktosefreie Butter geht immer, auch ohne Eintrag in anpassung', () => {
    const u = bewerten(mini([{ z: 'weizenmehl-405', m: 200 }, { z: 'butter', m: 100 }]), p('laktose'));
    assert.equal(u.stufe, 'tausch');
    assert.equal(u.tausch.butter.zu, 'laktosefreie-butter');
    assert.ok(erlaubt({}, 'laktosefrei'));
    assert.ok(!erlaubt({}, 'milchfrei'));
  });
  test('Marzipan bleibt Mandel: Mehltausch macht Elisenlebkuchen nicht nussfrei', () => {
    const u = bewerten(REZEPT.elisenlebkuchen, p(['glutenfrei', 'nuss']));
    assert.equal(u.stufe, 'nein');
    const nuss = u.hinweise.find((h) => h.profil === 'nuss');
    assert.equal(nuss.stufe, 'nein');
    assert.match(nuss.text, /Marzipanrohmasse/);
  });
  test('Tausch-Kette glutenfrei + Laktose: Milch wird nicht zu Haferdrink (Gluten), sondern zu Wasser', () => {
    const r = REZEPT.butterplaetzchen;
    const nurLaktose = bewerten(r, p('laktose'));
    assert.equal(nurLaktose.tausch.milch.zu, 'haferdrink');
    const beide = bewerten(r, p(['glutenfrei', 'laktose']));
    assert.equal(beide.stufe, 'tausch');
    assert.equal(beide.tausch['weizenmehl-405'].zu, 'glutenfreie-mehlmischung');
    assert.equal(beide.tausch.butter.zu, 'laktosefreie-butter');
    assert.equal(beide.tausch.milch.zu, 'wasser');
    const zeilen = posten(r, { tausch: beide.tausch });
    assert.ok(!allergene(zeilen).enthalten.some((a) => a.id === 'gluten'));
    assert.ok(naehrwerte(r, zeilen, r.ergibt.stueck).laktose / naehrwerte(r, zeilen, r.ergibt.stueck).stueckgewicht * 100 < RICHTWERTE.laktosefrei);
  });
  test('Milcheiweiß nimmt Margarine statt laktosefreier Butter; Laktose + Milcheiweiß ebenso', () => {
    assert.equal(bewerten(REZEPT.vanillekipferl, p('milcheiweiss')).tausch.butter.zu, 'margarine');
    assert.equal(bewerten(REZEPT.vanillekipferl, p(['laktose', 'milcheiweiss'])).tausch.butter.zu, 'margarine');
    assert.equal(bewerten(REZEPT.vanillekipferl, p('laktose')).tausch.butter.zu, 'laktosefreie-butter');
  });
  test('Ei-Ersatz folgt dem Rezepthinweis und weicht aus, wenn er nicht passt', () => {
    assert.equal(bewerten(REZEPT.honiglebkuchen, p('ei')).tausch.ei.zu, 'wasser');
    assert.equal(bewerten(REZEPT.stollenkonfekt, p('ei')).tausch.ei.zu, 'quark');
    assert.equal(bewerten(REZEPT.butterplaetzchen, p('ei')).tausch.ei.zu, 'milch');
    assert.equal(bewerten(REZEPT.butterplaetzchen, p(['ei', 'milcheiweiss'])).tausch.ei.zu, 'haferdrink');
    assert.equal(bewerten(REZEPT.butterplaetzchen, p(['ei', 'milcheiweiss', 'glutenfrei'])).tausch.ei.zu, 'wasser');
    assert.equal(bewerten(REZEPT.butterplaetzchen, p('ei')).tausch.ei.faktor, 45);
  });
  test('Allergie-Profile: nach dem Tausch ist das Allergen rechnerisch weg (alle Rezepte)', () => {
    const allergie = PROFILE.filter((x) => (x.allergene || []).length && !x.merkmale);
    for (const x of allergie) {
      for (const r of REZEPTE) {
        const u = bewerten(r, p(x.id));
        if (!['ok', 'tausch'].includes(u.stufe)) continue;
        const ent = allergene(posten(r, { tausch: u.tausch })).enthalten.map((a) => a.id);
        for (const a of x.allergene) assert.ok(!ent.includes(a), `${r.id} bei ${x.id}: ${a} steckt noch drin`);
      }
    }
  });
  test('vegan: nach dem Tausch keine tierische Zutat und kein Honig mehr', () => {
    for (const r of REZEPTE) {
      const u = bewerten(r, p('vegan'));
      if (!['ok', 'tausch', 'achtung'].includes(u.stufe)) continue;
      const m = merkmale(posten(r, { tausch: u.tausch }));
      assert.ok(!m.tier && !m.honig, `${r.id}: ${JSON.stringify(m)}`);
    }
  });
  test('Spuren ergeben „mit Vorsicht“ mit Etikett-Hinweis', () => {
    const u = bewerten(mini([{ z: 'glutenfreie-mehlmischung', m: 100 }, { z: 'backpulver', m: 1, e: 'tl' }]), p('glutenfrei'));
    assert.equal(u.stufe, 'achtung');
    assert.match(u.hinweise[0].text, /Glutenfrei-Zeichen/);
  });
  test('Zöliakie: auch glutenfreie Rezepte nennen das Glutenfrei-Zeichen', () => {
    const u = bewerten(REZEPT.zimtsterne, p('glutenfrei'));
    assert.equal(u.stufe, 'ok');
    assert.match(u.hinweise[0].text, /Glutenfrei-Zeichen/);
  });
});

describe('Diabetes, Herz, Cumarin, rohes Ei', () => {
  test('Diabetes: keine Eignungsaussage, Zahlen wie in naehrwerte(), Erythrit nur mit Erlaubnis', () => {
    for (const r of REZEPTE) {
      const u = bewerten(r, p('diabetes'));
      const h = u.hinweise[0];
      assert.match(h.text, /BE/);
      assert.doesNotMatch(h.text, /geeignet für|für Diabetiker|diabetikergeeignet/i);
      if (u.tausch.zucker || u.tausch.puderzucker) assert.ok(erlaubt(r, 'zuckerarm'), r.id);
      const n = naehrwerte(r, posten(r, { tausch: u.tausch }), r.ergibt.stueck);
      assert.equal(u.stufe === 'achtung', n.be >= RICHTWERTE.beAchtung, `${r.id}: ${n.be}`);
    }
    const ohne = bewerten(REZEPT.shortbread, p('diabetes', false));
    assert.match(ohne.hinweise[0].text, /Mit Erythrit wären es/);
  });
  test('Diabetes + Fruktose: kein Erythrit, weil Zuckeralkohole bei Fruktose stören', () => {
    assert.ok(bewerten(REZEPT.shortbread, p('diabetes')).tausch.zucker);
    assert.ok(!bewerten(REZEPT.shortbread, p(['diabetes', 'fruktose'])).tausch.zucker);
  });
  test('Herz: Schwelle 2,2 g gesättigte Fettsäuren je Stück', () => {
    for (const r of REZEPTE) {
      const u = bewerten(r, p('herz'));
      const ges = naehrwerte(r, posten(r), r.ergibt.stueck).jeStueck.ges;
      assert.equal(u.stufe === 'achtung', ges >= RICHTWERTE.gesAchtung, r.id);
    }
  });
  test('Cumarin: Handrechnung für Zimtsterne und Rechenhilfe nach Körpergewicht', () => {
    const r = REZEPT.zimtsterne;
    const zimt = posten(r).filter((z) => z.z === 'zimt').reduce((s, z) => s + z.gramm * z.haftet, 0);
    const c = cumarin(r);
    assert.ok(Math.abs(c.mg - (zimt / r.ergibt.stueck) * 3) < 1e-9);
    assert.ok(Math.abs(stueckBisTagesmenge(r, 15) - 1.5 / c.mg) < 1e-9);
    assert.equal(stueckBisTagesmenge(REZEPT.vanillekipferl, 15), Infinity);
    assert.ok(cumarin(REZEPT.honiglebkuchen).geschaetzt);
    assert.equal(stufe('zimtsterne', 'kleinkind'), 'achtung');
    assert.match(bewerten(r, p('schwanger')).hinweise[0].text, /Cumarin/);
  });
  test('rohes Ei, das erst nach dem Backen dazukommt, ergibt „mit Vorsicht“', () => {
    const r = mini([{ z: 'weizenmehl-405', m: 100 }, { z: 'eiweiss', m: 1, k: 'eiweiss-guss' }], {}, {});
    r.schritte = [{ art: 'kneten', titel: 'Kneten', text: 'Kneten.', nimm: ['weizenmehl-405'] }, { art: 'backen', titel: 'Backen', text: 'Backen.', backen: true }, { art: 'verzieren', titel: 'Glasur', text: 'Glasieren.', nimm: ['eiweiss-guss'] }];
    const u = bewerten(r, p('schwanger'));
    assert.equal(u.stufe, 'achtung');
    assert.match(u.hinweise[0].text, /Rohes Ei/);
  });
});

describe('Robustheit und Übersicht', () => {
  const kombis = [...PROFILE.map((x) => [x.id]), PROFILE.map((x) => x.id)];
  test('kein Rezept wirft – jedes Profil einzeln und alle zusammen, mit und ohne Tausch', () => {
    for (const anpassen of [true, false]) {
      for (const aktiv of kombis) {
        for (const r of REZEPTE) {
          const u = bewerten(r, p(aktiv, anpassen));
          assert.ok(STUFEN[u.stufe], `${r.id}: Stufe ${u.stufe}`);
          assert.equal(u.hinweise.length, aktiv.length);
          let schlimmste = 'ok';
          for (const h of u.hinweise) {
            assert.ok(STUFEN[h.stufe], `${r.id}/${h.profil}: ${h.stufe}`);
            assert.ok(h.titel && h.text, `${r.id}/${h.profil}: leerer Hinweis`);
            assert.doesNotMatch(h.titel + h.text + h.kurz, SCHLECHT, `${r.id}/${h.profil}`);
            if (RANG[h.stufe] > RANG[schlimmste]) schlimmste = h.stufe;
          }
          assert.equal(u.stufe, schlimmste, `${r.id}: Gesamtstufe`);
          if (u.stufe !== 'ok') assert.ok(u.grund, `${r.id}: Hauptgrund fehlt`);
          for (const [von, t] of Object.entries(u.vorschlag)) {
            assert.ok(ZUTATEN[von] && ZUTATEN[t.zu], `${r.id}: ${von} → ${t.zu}`);
            assert.ok(TAUSCH[t.grund], `${r.id}: Art ${t.grund}`);
          }
          if (!anpassen) assert.deepEqual(u.tausch, {});
          posten(r, { tausch: u.tausch });     // muss sich rechnen lassen
        }
      }
    }
  });
  test('alle Profile zusammen: das Strengste gewinnt', () => {
    const ue = uebersicht(p(PROFILE.map((x) => x.id)));
    assert.equal(ue.gesamt, REZEPTE.length);
    assert.ok(ue.zahlen.nein > 0);
  });
  test('uebersicht zählt jede Stufe und verteilt alle Rezepte', () => {
    const ue = uebersicht(p('glutenfrei'));
    assert.equal(REIHENFOLGE.reduce((s, k) => s + ue.zahlen[k], 0), REZEPTE.length);
    for (const k of REIHENFOLGE) for (const e of ue.stufen[k]) { assert.equal(e.urteil.stufe, k); assert.equal(typeof e.grund, 'string'); }
    assert.ok(ue.stufen.nein.some((e) => e.rezept.id === 'springerle'));
    assert.deepEqual(uebersicht(p([])).zahlen, { ok: REZEPTE.length, tausch: 0, achtung: 0, nein: 0 });
  });
  test('schnell genug für die Startseite (36 Rezepte, alle Profile, mit Zwischenspeicher)', () => {
    const profil = p(['glutenfrei', 'laktose', 'diabetes', 'kleinkind']);
    uebersicht(profil);
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) uebersicht(profil);
    assert.ok(performance.now() - t0 < 50, 'zu langsam');
  });
});
