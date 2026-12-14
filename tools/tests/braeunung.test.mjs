// Tests für docs/js/rechnen/braeunung.js – Farbräume, Bräunungsmaß, Bildausschnitt, Trend, Auslöser und Störungen.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  STUFEN, srgbZuLab, labZuSrgb, hexZuRgb, linear, gamma, stufeAusLab, farbeFuerStufe, einordnen, mittelwert,
  messungAusFarbe, bedingungen, glaetten, trend, restzeit, schwelleFuer, Waechter, vergleich,
} from '../../docs/js/rechnen/braeunung.js';

const nahe = (ist, soll, tol, text) => assert.ok(Math.abs(ist - soll) <= tol, `${text || ''} erwartet ${soll} ± ${tol}, ist ${ist}`);

// Ofenlicht: warm, etwas dunkler – wie eine Kamera hinter der Scheibe es sieht
const OFENLICHT = [0.85, 0.74, 0.5];
const tönen = (rgb, k = OFENLICHT, hell = 1) => rgb.map((c, i) => gamma(linear(c) * k[i] * hell));
const ROHER_TEIG = [239, 226, 200];
/** Messung einer Plätzchenfarbe bei Stufe s unter Ofenlicht (Stufe 1 = roher Teig). */
const bei = (s, hell = 1) => messungAusFarbe(tönen(s <= 1 ? ROHER_TEIG : farbeFuerStufe(s), OFENLICHT, hell));

/** Lässt den Wächter über eine Zeitreihe laufen: stufe(tMs) liefert die wahre Stufe, stoer(tMs) einen Helligkeitsfaktor. */
function lauf(w, { minuten = 14, takt = 250, stufe, stoer = () => 1 }) {
  const aus = [];
  w.start(0, bei(stufe(0)));
  for (let t = takt; t <= minuten * 60000; t += takt) aus.push({ t, wahr: stufe(t), ...w.schritt(t, bei(stufe(t), stoer(t))) });
  return aus;
}
const gleichmaessig = (proMinute = 0.25) => (t) => Math.min(5, 1 + (t / 60000) * proMinute);

describe('Farbräume', () => {
  test('Weiß, Schwarz und Rot ergeben die bekannten Lab-Werte', () => {
    const w = srgbZuLab([255, 255, 255]);
    nahe(w.L, 100, 0.01); nahe(w.a, 0, 0.01); nahe(w.b, 0, 0.01);
    nahe(srgbZuLab([0, 0, 0]).L, 0, 0.01);
    const r = srgbZuLab([255, 0, 0]);
    nahe(r.L, 53.24, 0.05); nahe(r.a, 80.09, 0.05); nahe(r.b, 67.20, 0.05);
  });
  test('Hin- und Rückweg sRGB → Lab → sRGB ist verlustfrei', () => {
    for (const c of [[239, 226, 200], [110, 67, 36], [18, 200, 90], [128, 128, 128]]) assert.deepEqual(labZuSrgb(srgbZuLab(c)), c);
  });
  test('linear und gamma sind Umkehrungen', () => {
    for (const c of [0, 10, 128, 200, 255]) assert.equal(gamma(linear(c)), c);
  });
});

describe('Bräunungsmaß', () => {
  test('jede Referenzfarbe landet auf ihrer Stufe', () => {
    for (const s of STUFEN) nahe(stufeAusLab(srgbZuLab(hexZuRgb(s.hex))).stufe, s.stufe, 0.01, s.name);
  });
  test('Zwischenfarben steigen gleichmäßig und ohne Rücksprung', () => {
    let vorher = 0;
    for (let s = 1; s <= 5; s += 0.25) {
      const ist = stufeAusLab(srgbZuLab(farbeFuerStufe(s))).stufe;
      nahe(ist, s, 0.03);
      assert.ok(ist > vorher);
      vorher = ist;
    }
  });
  test('Helligkeit allein zählt: grau abgedunkelt ist dunkler als hell', () => {
    assert.ok(stufeAusLab(srgbZuLab([150, 140, 130])).stufe > stufeAusLab(srgbZuLab([230, 225, 215])).stufe);
  });
  test('Farben fern von Gebäck haben einen großen Abstand zur Linie', () => {
    assert.ok(stufeAusLab(srgbZuLab([40, 160, 70])).abstand > 30);
    assert.ok(stufeAusLab(srgbZuLab(hexZuRgb('#d8a453'))).abstand < 1);
  });
  test('einordnen rundet auf eine benannte Stufe', () => {
    assert.equal(einordnen(2.6).name, 'Goldgelb');
    assert.equal(einordnen(0.2).stufe, 1);
    assert.equal(einordnen(7).stufe, 5);
  });
  test('vergleich nennt heller, passend oder dunkler', () => {
    assert.equal(vergleich(2.2, 3).text, 'etwas heller als empfohlen');
    assert.equal(vergleich(1.5, 3).text, 'deutlich heller als empfohlen');
    assert.equal(vergleich(3.1, 3).art, 'passt');
    assert.equal(vergleich(4.6, 3).text, 'deutlich dunkler als empfohlen');
  });
});

describe('Bildausschnitt', () => {
  const bild = (farben) => Uint8ClampedArray.from(farben.flatMap((c) => [...c, 255]));
  test('eine einfarbige Fläche ergibt genau diese Farbe', () => {
    const m = mittelwert(bild(Array(100).fill([216, 164, 83])));
    assert.deepEqual(m.rgb, [216, 164, 83]);
    assert.equal(m.gueltig, 1);
  });
  test('Spiegelpunkte und schwarze Punkte zählen nicht mit', () => {
    const m = mittelwert(bild([...Array(70).fill([216, 164, 83]), ...Array(20).fill([255, 255, 255]), ...Array(10).fill([5, 5, 5])]));
    assert.deepEqual(m.rgb, [216, 164, 83]);
    nahe(m.anteilHell, 0.2, 1e-9); nahe(m.anteilDunkel, 0.1, 1e-9); nahe(m.gueltig, 0.7, 1e-9);
  });
  test('mit anteil zählt nur der dunklere Teil – helles Backpapier stört nicht', () => {
    const papier = Array(40).fill([242, 233, 216]), plaetzchen = Array(60).fill([216, 164, 83]);
    const alle = mittelwert(bild([...papier, ...plaetzchen]));
    const dunkler = mittelwert(bild([...papier, ...plaetzchen]), { anteil: 0.6 });
    assert.deepEqual(dunkler.rgb, [216, 164, 83]);
    assert.ok(stufeAusLab(alle.lab).stufe < 2.8);
  });
  test('Bedingungen: überbelichtet, zu dunkel, Spiegelung, zu wenig Bild', () => {
    assert.deepEqual(bedingungen(mittelwert(bild(Array(50).fill([255, 255, 255])))), ['ueberbelichtet']);
    assert.deepEqual(bedingungen(mittelwert(bild(Array(50).fill([3, 3, 3])))), ['zu-dunkel']);
    assert.deepEqual(bedingungen(mittelwert(bild([...Array(80).fill([216, 164, 83]), ...Array(20).fill([255, 255, 250])]))), ['spiegelung']);
    assert.deepEqual(bedingungen(mittelwert(bild([...Array(10).fill([216, 164, 83]), ...Array(35).fill([255, 255, 255]), ...Array(55).fill([2, 2, 2])]))), ['spiegelung', 'zu-wenig']);
    assert.deepEqual(bedingungen(mittelwert(bild(Array(50).fill([216, 164, 83])))), []);
  });
});

describe('Glätten und Trend', () => {
  test('glaetten nähert sich an und beginnt beim ersten Wert', () => {
    assert.equal(glaetten(null, 3), 3);
    assert.equal(glaetten(2, 3, 0.5), 2.5);
  });
  test('gleichmäßiger Anstieg ergibt die richtige Steigung und Restzeit', () => {
    const reihe = Array.from({ length: 120 }, (_, i) => ({ t: i * 1000, stufe: 1 + (i / 60) * 0.5 }));
    nahe(trend(reihe).proMinute, 0.5, 1e-6);
    nahe(restzeit(2, 3, 0.5), 2, 1e-9);
    assert.equal(restzeit(3.2, 3, 0.5), 0);
    assert.equal(restzeit(2, 3, 0), null);
  });
  test('zu wenige Punkte ergeben keinen Trend', () => {
    assert.equal(trend([{ t: 0, stufe: 1 }, { t: 1000, stufe: 2 }]).proMinute, 0);
  });
  test('Schwelle: bei Ziel 1 meldet der Wächter, sobald Farbe kommt', () => {
    assert.equal(schwelleFuer(3, 'ruhig'), 3);
    nahe(schwelleFuer(3, 'normal'), 2.85, 1e-9);
    assert.ok(schwelleFuer(1) > 1.3 && schwelleFuer(1) < 1.6);
  });
});

describe('Wächter', () => {
  test('roher Teig unter Ofenlicht wird auf Stufe 1 abgeglichen', () => {
    const w = new Waechter({ ziel: 3 });
    const s = w.start(0, bei(1));
    nahe(s.stufe, 1, 0.01);
    assert.equal(s.geeignet, true);
    assert.deepEqual(s.hinweise, []);
  });

  test('gleichmäßige Bräunung: genau ein Alarm, kurz nach Erreichen des Ziels', () => {
    const w = new Waechter({ ziel: 3, empfindlichkeit: 'normal' });
    const aus = lauf(w, { stufe: gleichmaessig(0.25) });
    const alarme = aus.filter((x) => x.neuErreicht);
    assert.equal(alarme.length, 1);
    const a = alarme[0];
    assert.ok(a.wahr >= 2.8 && a.wahr <= 3.15, `Alarm bei wahrer Stufe ${a.wahr}`);
    const vorher = aus.find((x) => x.t === a.t - 60000);
    nahe(vorher.trend.proMinute, 0.25, 0.05, 'Trend');
    assert.ok(vorher.rest > 0.5 && vorher.rest < 2, `Restzeit ${vorher.rest}`);
    assert.ok(aus.every((x) => x.zustand !== 'stoerung'));
  });

  test('ruhige Empfindlichkeit meldet später als frühe', () => {
    const zeit = (e) => lauf(new Waechter({ ziel: 3, empfindlichkeit: e }), { stufe: gleichmaessig(0.25) }).find((x) => x.neuErreicht).t;
    assert.ok(zeit('frueh') < zeit('normal'));
    assert.ok(zeit('normal') < zeit('ruhig'));
  });

  test('Flackern des Ofenlichts löst weder Störung noch Fehlalarm aus', () => {
    const aus = lauf(new Waechter({ ziel: 3 }), { minuten: 6, stufe: gleichmaessig(0.25), stoer: (t) => 1 + 0.03 * Math.sin(t / 97) });
    assert.ok(aus.every((x) => x.zustand === 'misst'));
  });

  test('ein vorbeiziehender Schatten ist kein Alarm', () => {
    // Bei Stufe 2,6 (kurz vor dem Ziel) verdunkelt eine Hand das Bild 1,5 Sekunden lang deutlich
    const schatten = (t) => (t >= 384000 && t < 385500 ? 0.35 : 1);
    const aus = lauf(new Waechter({ ziel: 3 }), { minuten: 6.5, stufe: gleichmaessig(0.25), stoer: schatten });
    assert.equal(aus.filter((x) => x.neuErreicht).length, 0);
    const imSchatten = aus.filter((x) => x.t >= 384000 && x.t < 385500);
    assert.ok(imSchatten.every((x) => x.zustand === 'stoerung' && x.hinweise.includes('sprung')));
    const vorher = aus.find((x) => x.t === 383750), danach = aus.find((x) => x.t === 385500);
    assert.ok(danach.hinweise.includes('schatten'));
    nahe(danach.stufe, vorher.stufe, 0.05, 'Stufe nach dem Schatten');
  });

  test('ein bleibender Belichtungssprung wird abgeglichen, ohne Fehlalarm', () => {
    // Nach 4 Minuten regelt die Kamera die Belichtung um 50 % hoch – und bleibt dabei
    const sprung = (t) => (t >= 240000 ? 1.5 : 1);
    const aus = lauf(new Waechter({ ziel: 3 }), { minuten: 12, stufe: gleichmaessig(0.25), stoer: sprung });
    const erst = aus.find((x) => x.t === 240000);
    assert.equal(erst.zustand, 'stoerung');
    const abgleich = aus.find((x) => x.hinweise.includes('belichtung'));
    assert.ok(abgleich && abgleich.t - 240000 >= 2500 && abgleich.t - 240000 < 5000, 'Abgleich nach kurzer Wartezeit');
    nahe(abgleich.stufe, abgleich.wahr, 0.25, 'Stufe nach dem Abgleich');
    const alarme = aus.filter((x) => x.neuErreicht);
    assert.equal(alarme.length, 1);
    assert.ok(alarme[0].wahr >= 2.75 && alarme[0].wahr <= 3.3, `Alarm bei wahrer Stufe ${alarme[0].wahr}`);
  });

  test('Hysterese: kleine Schwankungen am Ziel lösen keinen zweiten Alarm aus', () => {
    // steigt auf 3,1 und pendelt dann zwischen 2,8 und 3,1
    const pendel = (t) => (t < 480000 ? 1 + (t / 60000) * 0.2625 : 2.95 + 0.15 * Math.sin(t / 8000));
    const aus = lauf(new Waechter({ ziel: 3 }), { minuten: 14, stufe: pendel });
    assert.equal(aus.filter((x) => x.neuErreicht).length, 1);
  });

  test('fällt die Stufe deutlich zurück, ist der Wächter wieder scharf', () => {
    // langsam auf 3,6, dann langsam zurück auf 2,2 (etwa weil das Licht nachlässt) und wieder hinauf
    const hinUndHer = (t) => (t < 420000 ? 1 + (t / 420000) * 2.6 : t < 600000 ? 3.6 - ((t - 420000) / 180000) * 1.4 : Math.min(3.6, 2.2 + ((t - 600000) / 180000) * 1.4));
    const aus = lauf(new Waechter({ ziel: 3 }), { minuten: 13, stufe: hinUndHer });
    assert.equal(aus.filter((x) => x.neuErreicht).length, 2);
  });

  test('dunkler Teig wird als ungeeignet erkannt', () => {
    const w = new Waechter({ ziel: 3 });
    const s = w.start(0, messungAusFarbe([92, 58, 36]));
    assert.equal(s.geeignet, false);
    assert.ok(s.hinweise.includes('dunkler-teig'));
    // heller Teig dagegen nicht
    assert.equal(new Waechter({ ziel: 3 }).start(0, bei(1)).geeignet, true);
  });

  test('Ziel 1 (soll weiß bleiben): Alarm, sobald die Oberfläche Farbe annimmt', () => {
    const aus = lauf(new Waechter({ ziel: 1 }), { minuten: 8, stufe: gleichmaessig(0.15) });
    const a = aus.find((x) => x.neuErreicht);
    assert.ok(a && a.wahr > 1.3 && a.wahr < 1.75, `Alarm bei wahrer Stufe ${a && a.wahr}`);
  });

  test('blockierende Bedingungen unterbrechen die Messung', () => {
    const w = new Waechter({ ziel: 3 });
    w.start(0, bei(1));
    const r = w.schritt(250, messungAusFarbe([255, 255, 255]));
    assert.equal(r.zustand, 'stoerung');
    assert.ok(r.hinweise.includes('ueberbelichtet'));
  });

  test('Start auf einem unbrauchbaren Bild (Licht aus, überbelichtet): kein Abgleich darauf, kein Fehlalarm', () => {
    const bild = (farbe) => mittelwert(Uint8ClampedArray.from(Array(100).fill(farbe).flatMap((c) => [...c, 255])));
    for (const start of [bild([3, 3, 3]), bild([255, 255, 255])]) {
      const w = new Waechter({ ziel: 3 });
      const s = w.start(0, start);
      assert.equal(s.geeignet, false);
      assert.ok(!s.hinweise.includes('dunkler-teig'), 'ein schwarzes Bild ist kein dunkler Teig');
      // Erst nach 2 Sekunden geht das Licht an – roher Teig, danach gleichmäßige Bräunung
      const aus = [];
      for (let t = 250; t <= 9 * 60000; t += 250) aus.push({ t, ...w.schritt(t, t < 2000 ? start : bei(gleichmaessig(0.25)(t - 2000))) });
      assert.ok(aus.filter((x) => x.t < 2000).every((x) => x.zustand === 'stoerung'));
      const nachLicht = aus.find((x) => x.t === 2250);
      nahe(nachLicht.stufe, 1, 0.05, 'Abgleich auf den rohen Teig, sobald das Bild taugt');
      const alarme = aus.filter((x) => x.neuErreicht);
      assert.equal(alarme.length, 1);
      assert.ok(alarme[0].t > 6 * 60000, `Alarm erst bei Stufe ~3, nicht bei ${alarme[0].t} ms`);
      assert.ok(aus.every((x) => Number.isFinite(x.stufe)));
    }
  });

  test('der Verlauf sammelt höchstens einen Punkt je Sekunde', () => {
    const w = new Waechter({ ziel: 3 });
    lauf(w, { minuten: 2, stufe: gleichmaessig(0.25) });
    assert.ok(w.verlauf.length >= 115 && w.verlauf.length <= 122, `Punkte: ${w.verlauf.length}`);
  });
});
