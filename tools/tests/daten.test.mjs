// Prüft die Stammdaten: Nährwerte der Zutaten und Preise. Je Prüfung ein Test, der alle Verstöße auf einmal meldet.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { ZUTATEN, REGALE, ALLERGENE, MASSE } from '../../docs/js/daten/zutaten.js';
import { PREISE } from '../../docs/js/daten/preise.js';

const FELDER = ['kcal', 'fett', 'ges', 'kh', 'zucker', 'ballast', 'eiweiss', 'salz'];
const eintraege = Object.entries(ZUTATEN);

/** Führt `pruefe(id, eintrag)` für jeden Eintrag aus und meldet alle Verstöße gesammelt. */
function fuerAlle(pruefe, quelle = eintraege) {
  const fehler = [];
  for (const [id, eintrag] of quelle) {
    try { pruefe(id, eintrag); } catch (e) { fehler.push(`${id}: ${e.message.split('\n')[0]}`); }
  }
  assert.deepEqual(fehler, []);
}

// Begründete Ausnahmen beim Energiewert (kcal passt dort nicht zu 9·F + 4·KH + 4·E):
const ENERGIE_AUSNAHME = {
  alkohol: 'Alkohol liefert 7 kcal/g und steht nicht in den Makro-Spalten',
  polyol: 'Zuckeralkohole haben weniger als 4 kcal/g und zählen nicht zu den Kohlenhydraten',
};
const energieFehler = (n) => {
  const rechnung = 9 * n.fett + 4 * n.kh + 4 * n.eiweiss;
  // Ballaststoffe sind in den Kohlenhydraten teils enthalten, teils nicht (≈ 2 kcal/g): großzügiger Spielraum.
  const spielraum = Math.max(40, 0.25 * rechnung) + 2 * n.ballast;
  return Math.abs(n.kcal - rechnung) <= spielraum ? null : `${n.kcal} kcal, gerechnet ${rechnung.toFixed(0)} (±${spielraum.toFixed(0)})`;
};

describe('Zutaten: Nährwerte', () => {
  test('es gibt Zutaten', () => assert.ok(eintraege.length > 80));

  test('alle Nährwertfelder endlich und nicht negativ', () => fuerAlle((id, zt) => {
    for (const f of FELDER) assert.ok(Number.isFinite(zt.naehr[f]) && zt.naehr[f] >= 0, `${f} = ${zt.naehr[f]}`);
  }));

  test('Fett + Kohlenhydrate + Eiweiß höchstens 101 g je 100 g, Teilwerte nicht größer als das Ganze', () => fuerAlle((id, zt) => {
    const n = zt.naehr;
    assert.ok(n.fett + n.kh + n.eiweiss <= 101, `Fett + KH + Eiweiß = ${n.fett + n.kh + n.eiweiss} g`);
    assert.ok(n.ges <= n.fett + 1e-9, 'gesättigte Fettsäuren größer als Fett');
    assert.ok(n.zucker <= n.kh + 1e-9, 'Zucker größer als Kohlenhydrate');
    assert.ok(n.salz <= 100, 'Salz über 100 g');
    assert.ok(n.kcal <= 900, 'kcal über dem Wert von reinem Fett');
  }));

  test('kcal passt grob zu 9·Fett + 4·KH + 4·Eiweiß (Alkohol und Zuckeralkohole ausgenommen)', () => fuerAlle((id, zt) => {
    if (id === 'vanilleschote' || (zt.m || []).some((x) => ENERGIE_AUSNAHME[x])) return;
    const f = energieFehler(zt.naehr);
    assert.ok(!f, f);
  }));

  test('Alkohol-Zutaten: kcal nicht höher als Makros plus höchstens 45 Vol.-% Alkohol', () => fuerAlle((id, zt) => {
    const n = zt.naehr;
    const alkoholKcal = (7 * 0.45 * 0.79 * 100) / (zt.gJe ?? 1); // je 100 g bei höchstens 45 Vol.-%
    assert.ok(n.kcal <= 9 * n.fett + 4 * n.kh + 4 * n.eiweiss + alkoholKcal + 1, `${n.kcal} kcal zu hoch`);
  }, eintraege.filter(([, zt]) => (zt.m || []).includes('alkohol'))));

  test('Vanilleschote: kcal passen zu den Makronährstoffen', () => {
    assert.equal(energieFehler(ZUTATEN.vanilleschote.naehr), null);
  });
});

describe('Zutaten: Stammdaten', () => {
  test('Regal, Einheit, Stückgewicht, Stücknamen', () => fuerAlle((id, zt) => {
    assert.ok(zt.name && typeof zt.name === 'string', 'Name fehlt');
    assert.ok(zt.regal in REGALE, `Regal ${zt.regal}`);
    assert.ok(['g', 'ml', 'stk'].includes(zt.einheit), `Einheit ${zt.einheit}`);
    if (zt.einheit !== 'g') assert.ok(zt.gJe > 0, 'gJe fehlt');
    if (zt.einheit === 'stk') for (const f of ['stueck', 'stuecke', 'mehr']) assert.ok(zt[f], `${f} fehlt bei Stück-Zutat`);
  }));

  test('Küchenmaße bekannt und positiv', () => fuerAlle((id, zt) => {
    for (const [m, wert] of Object.entries(zt.mass || {})) {
      assert.ok(m in MASSE, `unbekanntes Maß ${m}`);
      assert.ok(wert > 0, `Maß ${m} = ${wert}`);
    }
  }));

  test('Allergene bekannt, Nussart bei Schalenfrüchten, Laktose im Rahmen', () => fuerAlle((id, zt) => {
    for (const a of [...(zt.al || []), ...(zt.spur || [])]) assert.ok(a in ALLERGENE, `unbekanntes Allergen ${a}`);
    if (zt.al?.includes('nuss')) assert.ok(zt.nuss, 'Nussart fehlt');
    if (zt.lak !== undefined) assert.ok(zt.lak >= 0 && zt.lak <= 100, `lak ${zt.lak}`);
    if (zt.lak > 0) assert.ok(zt.al?.includes('milch'), 'Laktose, aber kein Milch-Allergen');
  }));
});

describe('Preise', () => {
  test('jede kaufbare Zutat hat Preis, kauf-Abbildung oder ohneKauf', () => fuerAlle((id, zt) => {
    if (zt.ohneKauf) return;
    if (zt.kauf) {
      assert.ok(zt.kauf.id in ZUTATEN, `kauf.id ${zt.kauf.id} unbekannt`);
      assert.ok(zt.kauf.pro > 0, 'kauf.pro muss positiv sein');
      assert.ok(PREISE[zt.kauf.id] || ZUTATEN[zt.kauf.id].ohneKauf, `Artikel ${zt.kauf.id} hat keinen Preis`);
      return;
    }
    assert.ok(PREISE[id], 'kein Eintrag in PREISE');
  }));

  test('Preise und Packungsmengen sind positiv, Eintrag gehört zu einer Zutat', () => fuerAlle((id, p) => {
    assert.ok(id in ZUTATEN, 'Preis für unbekannte Zutat');
    assert.ok(Number.isFinite(p.menge) && p.menge > 0, `menge ${p.menge}`);
    assert.ok(Number.isFinite(p.preis) && p.preis > 0, `preis ${p.preis}`);
    assert.ok([1, 2, 3].includes(p.sicher), `sicher ${p.sicher}`);
    if (p.marke !== undefined) assert.ok(p.marke > 0, `marke ${p.marke}`);
    for (const [kette, w] of Object.entries(p.ketten || {})) assert.ok(w > 0, `Kette ${kette}: ${w}`);
  }, Object.entries(PREISE)));
});
