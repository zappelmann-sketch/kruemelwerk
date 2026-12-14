// Läuft den Rechenkern für ALLE Rezepte und mehrere Stückzahlen durch (Absturz-, Plausibilitäts- und Proportionstests).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { posten, bleche, textFuellen, mengeTeile } from '../../docs/js/rechnen/mengen.js';
import { naehrwerte } from '../../docs/js/rechnen/naehrwerte.js';
import { bewerten } from '../../docs/js/rechnen/eignung.js';
import { ZUTATEN } from '../../docs/js/daten/zutaten.js';
import { REZEPTE } from '../../docs/js/daten/rezepte/index.js';

const STUECKE = (r) => [1, 7, 20, r.ergibt.stueck, 250, 5000];
const EINSTELLUNGEN = [
  {},
  { ofen: 'umluft', blecheGleichzeitig: 3, grad: 'C' },
  { ofen: 'gas', grad: 'F', loeffel: false },
];
const SCHLECHT = /[{}]|undefined|NaN|null|Infinity/;
const TAUSCH_PROFILE = [['ei'], ['laktose'], ['glutenfrei'], ['vegan'], ['nuss'], ['milcheiweiss'], ['diabetes'], ['alkoholfrei'], ['glutenfrei', 'laktose'], ['vegan', 'glutenfrei'], ['ei', 'milcheiweiss', 'glutenfrei']];

test('es gibt Rezepte, jedes mit eindeutiger Kennung', () => {
  assert.ok(REZEPTE.length >= 30);
  assert.equal(new Set(REZEPTE.map((r) => r.id)).size, REZEPTE.length);
});

for (const r of REZEPTE) {
  describe(`Rezept ${r.id}`, () => {
    test('posten: Mengen endlich und größer 0, proportional zur Stückzahl', () => {
      const grund = posten(r);
      for (const s of STUECKE(r)) {
        const z = posten(r, { stueck: s });
        assert.equal(z.length, grund.length);
        z.forEach((p, i) => {
          assert.ok(Number.isFinite(p.menge) && p.menge > 0, `${p.k} bei ${s}: Menge ${p.menge}`);
          assert.ok(Number.isFinite(p.gramm) && p.gramm > 0, `${p.k} bei ${s}: Gramm ${p.gramm}`);
          const erwartet = grund[i].menge * s / r.ergibt.stueck;
          assert.ok(Math.abs(p.menge - erwartet) <= 1e-9 * Math.max(1, erwartet), `${p.k}: ${p.menge} ≠ ${erwartet}`);
          assert.equal(p.k, grund[i].k);
        });
      }
    });

    test('Zeilenschlüssel sind eindeutig', () => {
      const k = posten(r).map((p) => p.k);
      assert.equal(new Set(k).size, k.length, `doppelte Schlüssel: ${k}`);
    });

    test('mengeTeile liefert für jede Zeile lesbaren Text ohne Ausnahme', () => {
      for (const s of STUECKE(r)) for (const p of posten(r, { stueck: s })) for (const loeffel of [true, false]) {
        const t = mengeTeile(p.z, p.menge, { mass: p.mass, loeffel, lang: true, kurz: true });
        assert.ok(t.zahl && t.name, `${p.k} bei ${s}`);
        assert.doesNotMatch(`${t.zahl} ${t.name} ${t.zusatz}`, SCHLECHT, `${p.k} bei ${s}`);
        assert.doesNotMatch(t.zahl, /^0(\s|$)/, `${p.k} bei ${s}: Menge „${t.zahl}“`);
      }
    });

    test('naehrwerte: alle Werte endlich und nicht negativ, kcal je Stück unabhängig von der Stückzahl', () => {
      const ref = naehrwerte(r, posten(r), r.ergibt.stueck).jeStueck.kcal;
      assert.ok(ref > 0);
      for (const s of STUECKE(r)) {
        const n = naehrwerte(r, posten(r, { stueck: s }), s);
        for (const gruppe of [n.gesamt, n.jeStueck, n.je100]) for (const [f, w] of Object.entries(gruppe)) {
          assert.ok(Number.isFinite(w) && w >= 0, `${f} bei ${s}: ${w}`);
        }
        for (const f of ['teiggewicht', 'fertiggewicht', 'stueckgewicht', 'be', 'ke', 'zusatzzucker', 'laktose', 'polyole']) {
          assert.ok(Number.isFinite(n[f]) && n[f] >= 0, `${f} bei ${s}: ${n[f]}`);
        }
        assert.ok(Math.abs(n.jeStueck.kcal - ref) <= 0.005 * ref, `kcal je Stück bei ${s}: ${n.jeStueck.kcal} statt ${ref}`);
        assert.ok(Math.abs(n.be - n.jeStueck.kh / 12) < 1e-9);
      }
    });

    test('bleche: mindestens ein Blech, endlich, nicht fallend mit der Stückzahl', () => {
      if (!r.ofen) return;
      for (const o of [{ ofen: 'ober' }, { ofen: 'umluft', gleichzeitig: 3 }, { ofen: 'gas' }]) {
        let davor = 0;
        for (const s of [...STUECKE(r)].sort((a, b) => a - b)) {
          const b = bleche(r, s, o);
          assert.ok(Number.isInteger(b.bleche) && b.bleche >= 1, `Bleche bei ${s}: ${b.bleche}`);
          assert.ok(b.durchgaenge >= 1 && b.durchgaenge <= b.bleche);
          assert.ok(Number.isFinite(b.minuten) && b.minuten > 0);
          assert.ok(b.bleche >= davor);
          davor = b.bleche;
        }
      }
    });

    test('textFuellen: jeder Schritt gefüllt, keine Klammer, kein „undefined“/„NaN“', () => {
      for (const s of STUECKE(r)) for (const einstellungen of EINSTELLUNGEN) {
        const kontext = { zeilen: posten(r, { stueck: s }), stueck: s, einstellungen };
        for (const schritt of r.schritte) {
          const text = textFuellen(schritt.text, r, kontext);
          assert.doesNotMatch(text, SCHLECHT, `${schritt.titel} bei ${s} (${JSON.stringify(einstellungen)}): ${text}`);
          assert.doesNotMatch(text, /\b0 (g|ml|TL|EL)\b/, `${schritt.titel} bei ${s}: Nullmenge in „${text}“`);
        }
      }
    });

    test('Schritte, Tipps und Warnungen enthalten keine ungefüllten Platzhalter', () => {
      for (const sch of r.schritte) for (const feld of ['titel', 'tipp', 'warnung']) {
        if (sch[feld]) assert.doesNotMatch(sch[feld], /[{}]/, `${sch.titel}: ${feld}`);
      }
    });

    test('nimm verweist auf vorhandene Zeilenschlüssel', () => {
      const k = new Set(posten(r).map((p) => p.k));
      for (const sch of r.schritte) for (const n of sch.nimm || []) assert.ok(k.has(n), `${sch.titel}: nimm „${n}“ fehlt`);
    });

    // Mit Profil-Tausch bleibt jeder Satz wörtlich wie im Rezept; der Tausch steht als Zusatz dahinter und nennt jeden Ersatz.
    test('Tausch im Schritt-Text: Originalsatz plus „Getauscht: Statt … nimmst du …“', () => {
      for (const aktiv of TAUSCH_PROFILE) for (const s of [7, r.ergibt.stueck, 250]) {
        const u = bewerten(r, { aktiv, anpassen: true });
        if (!Object.keys(u.tausch).length) continue;
        const ohne = { zeilen: posten(r, { stueck: s }), stueck: s, einstellungen: {} };
        const mit = { zeilen: posten(r, { stueck: s, tausch: u.tausch }), stueck: s, einstellungen: {} };
        for (const sch of r.schritte) {
          const a = textFuellen(sch.text, r, ohne), b = textFuellen(sch.text, r, mit);
          const wo = `${aktiv.join('+')} · ${s} Stück · ${sch.titel}`;
          assert.ok(b.startsWith(a), `${wo}: Satz verändert\n${a}\n${b}`);
          const keys = [...sch.text.matchAll(/\{([a-z0-9-]+)/g)].map((x) => x[1]);
          const getauscht = mit.zeilen.filter((z) => z.getauscht && keys.includes(z.k));
          if (!getauscht.length) { assert.equal(b, a, wo); continue; }
          const zusatz = b.slice(a.length);
          assert.match(zusatz, /^ Getauscht: Statt .+ nimmst du .+\.$/, wo);
          assert.doesNotMatch(zusatz, SCHLECHT, wo);
          for (const z of getauscht) {
            const name = ZUTATEN[z.z].kurz || (ZUTATEN[z.z].einheit === 'stk' ? ZUTATEN[z.z].stueck : ZUTATEN[z.z].name);
            assert.ok(zusatz.includes(name), `${wo}: Ersatz „${name}“ fehlt in „${zusatz}“`);
          }
        }
      }
    });
  });
}
