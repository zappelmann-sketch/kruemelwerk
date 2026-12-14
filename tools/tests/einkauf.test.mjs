// Tests für docs/js/rechnen/einkauf.js und kosten.js – Summen über Rezepte, Kauf-Abbildung, Vorrat, Packungen, Preise, Weitergabe.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  einkaufsliste, vergleich, alsText, qrText, ladenText, zahlLesen, QR_GRENZE, planZuText, planAusText, packungspreis, mengeLesbar, packungText, standText, kaufArtikel, GUETE,
} from '../../docs/js/rechnen/einkauf.js';
import { kosten, stromSchaetzen, STROM } from '../../docs/js/rechnen/kosten.js';
import { posten, bleche, zahl } from '../../docs/js/rechnen/mengen.js';
import { REGALE } from '../../docs/js/daten/zutaten.js';
import { PREISE, KETTEN } from '../../docs/js/daten/preise.js';
import { REZEPT } from '../../docs/js/daten/rezepte/index.js';

// Kleines Testrezept: 10 Stück, mit allen Sonderfällen der Kauf-Abbildung.
const probe = (zutaten, extra = {}) => ({
  id: 'probe', name: 'Probe', ergibt: { stueck: 10, gewicht: 10 }, ofen: { ober: 180, umluft: 160, gas: '2', minuten: [10, 10], proBlech: 10, mehrereBleche: true },
  zutaten: [{ gruppe: '', posten: zutaten }], ...extra,
});
const finde = (liste, id) => liste.artikel.find((a) => a.id === id) || liste.zuHause.find((a) => a.id === id);

describe('einkaufsliste – Zusammenzählen', () => {
  test('summiert dieselbe Zutat über mehrere Rezepte', () => {
    const plan = [{ rezept: 'vanillekipferl', stueck: 60 }, { rezept: 'spitzbuben', stueck: 40 }];
    const soll = plan.flatMap((e) => posten(REZEPT[e.rezept], { stueck: e.stueck })).filter((p) => p.z === 'butter').reduce((s, p) => s + p.menge, 0);
    const butter = finde(einkaufsliste(plan), 'butter');
    assert.ok(Math.abs(butter.gesamt - soll) < 1e-9);
    assert.deepEqual(butter.rezepte.map((r) => r.id).sort(), ['spitzbuben', 'vanillekipferl']);
  });
  test('gleiche Rezepte im Plan werden addiert, Unbekanntes und Unsinniges fällt weg', () => {
    const l = einkaufsliste([{ rezept: 'zimtsterne', stueck: 50 }, { rezept: 'zimtsterne', stueck: 50 }, { rezept: 'gibtsnicht', stueck: 10 }, { rezept: 'vanillekipferl', stueck: -5 }, null]);
    assert.deepEqual(l.fuer, [{ id: 'zimtsterne', name: 'Zimtsterne', stueck: 100 }]);
  });
  test('leerer Plan ergibt eine leere Liste ohne Fehler', () => {
    const l = einkaufsliste([]);
    assert.equal(l.artikel.length, 0);
    assert.equal(l.summen.kasse, 0);
    assert.equal(l.summen.geschaetzt, 0);
  });
});

describe('einkaufsliste – Kauf-Abbildung', () => {
  test('Zitronensaft und -schale kommen aus denselben Zitronen: das Größere zählt, nicht die Summe', () => {
    // 90 ml Saft = 2 Zitronen, 5 g Schale = 1 Zitrone → 2 Zitronen (nicht 3)
    const l = einkaufsliste([{ rezept: probe([{ z: 'zitronensaft', m: 90 }, { z: 'zitronenschale', m: 5 }]), stueck: 10 }]);
    assert.equal(kaufArtikel('zitronensaft'), 'zitrone');
    const z = finde(l, 'zitrone');
    assert.equal(z.gesamt, 2);
    assert.equal(finde(l, 'zitronensaft'), undefined);
    assert.equal(z.teile.length, 2);
  });
  test('Eigelb und Eiweiß aus denselben Eiern, ganze Eier kommen dazu', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'ei', m: 2 }, { z: 'eigelb', m: 2 }, { z: 'eiweiss', m: 3 }]), stueck: 10 }]);
    const ei = finde(l, 'ei');
    assert.equal(ei.gesamt, 5);
    assert.deepEqual(ei.uebrig.map((u) => u.text), ['1 Eigelb']);
  });
  test('Orangensaft und -schale ebenso', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'orangensaft', m: 180 }, { z: 'orangenschale', m: 24 }]), stueck: 10 }]);
    assert.equal(finde(l, 'orange').gesamt, 3);
  });
  test('ein Hauch Zitronensaft braucht trotzdem eine ganze Zitrone', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'zitronensaft', m: 1 }]), stueck: 10 }]);
    assert.equal(finde(l, 'zitrone').gesamt, 1);
    assert.equal(finde(l, 'zitrone').vorhanden, false);
  });
  test('Wasser (ohneKauf) steht nicht auf der Liste', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'wasser', m: 100 }, { z: 'zucker', m: 100 }]), stueck: 10 }]);
    assert.equal(finde(l, 'wasser'), undefined);
    assert.ok(finde(l, 'zucker'));
  });
});

describe('einkaufsliste – Vorrat und Packungen', () => {
  const plan = [{ rezept: probe([{ z: 'butter', m: 600 }, { z: 'zucker', m: 300 }]), stueck: 10 }];
  test('Packungen werden aufgerundet, der Rest wird ausgewiesen', () => {
    const b = finde(einkaufsliste(plan), 'butter');
    assert.equal(b.packungen, 3);
    assert.equal(b.packMenge, 250);
    assert.equal(b.rest, 150);
    assert.equal(b.restText, '150 g');
  });
  test('knapp über einer Packung (Rundung) kauft keine zweite', () => {
    const b = finde(einkaufsliste([{ rezept: probe([{ z: 'butter', m: 252 }]), stueck: 10 }]), 'butter');
    assert.equal(b.packungen, 1);
    assert.equal(b.rest, 0);
  });
  test('Vorrat senkt den Bedarf', () => {
    const b = finde(einkaufsliste(plan, { vorrat: { butter: 400 } }), 'butter');
    assert.equal(b.bedarf, 200);
    assert.equal(b.packungen, 1);
    assert.equal(b.rest, 50);
  });
  test('reicht der Vorrat, wandert der Artikel nach „Schon zu Hause“', () => {
    const l = einkaufsliste(plan, { vorrat: { zucker: 1000 } });
    assert.ok(l.zuHause.some((a) => a.id === 'zucker'));
    assert.ok(!l.artikel.some((a) => a.id === 'zucker'));
    assert.equal(l.zuHause[0].packungen, 0);
  });
  test('Gruppen folgen der Reihenfolge von REGALE, Abgehaktes sinkt ans Ende', () => {
    const l = einkaufsliste([{ rezept: 'vanillekipferl', stueck: 60 }, { rezept: 'zimtsterne', stueck: 50 }], { abgehakt: { puderzucker: true } });
    const ordnung = Object.keys(REGALE);
    const idx = l.gruppen.map((g) => ordnung.indexOf(g.id));
    assert.deepEqual(idx, [...idx].sort((a, b) => a - b));
    const zucker = l.gruppen.find((g) => g.id === 'zucker').artikel;
    assert.equal(zucker.at(-1).id, 'puderzucker');
    assert.equal(l.summen.abgehakt, 1);
  });
  test('Stück-Zutaten: ganze Stücke, Mengentext mit Einheit', () => {
    assert.equal(mengeLesbar('ei', 2.2), '3 Stück');
    assert.equal(mengeLesbar('butter', 560), '560 g');
    assert.equal(packungText('weizenmehl-405', 1000), '1 kg');
    assert.equal(packungText('milch', 1000), '1 l');
  });
});

describe('Preise', () => {
  test('belegter Kettenpreis vor Richtpreis × Preisniveau', () => {
    assert.equal(packungspreis('butter', 'rewe').preis, PREISE.butter.ketten.rewe);
    assert.equal(packungspreis('butter', 'rewe').quelle, 'kette');
    const g = packungspreis('hartweizengriess', 'rewe');
    assert.equal(g.preis, Math.round(PREISE.hartweizengriess.preis * KETTEN.rewe.faktor * 100) / 100);
    assert.equal(g.quelle, 'niveau');
  });
  test('ein umgerechneter Preis gilt höchstens als plausibel', () => {
    // Butter ist bei Norma nicht belegt → nicht „belegt“ ausweisen, auch wenn der Richtpreis belegt ist
    assert.equal(PREISE.butter.sicher, 3);
    assert.equal(packungspreis('butter', 'norma').guete, 2);
    assert.equal(packungspreis('butter', 'aldi').guete, 3);
  });
  test('eigener Preis hat Vorrang und bringt seine Packungsgröße mit', () => {
    const p = packungspreis('butter', 'aldi', { butter: { preis: 2.5, menge: 500, markt: 'rewe' } });
    assert.deepEqual([p.preis, p.menge, p.guete], [2.5, 500, 'eigen']);
    assert.equal(GUETE[p.guete], 'dein Preis');
    const b = finde(einkaufsliste([{ rezept: probe([{ z: 'butter', m: 600 }]), stueck: 10 }], { eigenePreise: { butter: { preis: 2.5, menge: 500 } } }), 'butter');
    assert.equal(b.packungen, 2);
    assert.equal(b.summe, 5);
  });
  test('ungültige eigene Preise werden übergangen', () => {
    assert.equal(packungspreis('butter', 'aldi', { butter: { preis: 0, menge: 250 } }).guete, 3);
    assert.equal(packungspreis('butter', 'aldi', { butter: { preis: 'abc', menge: 250 } }).quelle, 'kette');
  });
  test('unbekannte Kette fällt auf Aldi zurück', () => {
    assert.equal(einkaufsliste([], { markt: 'gibtsnicht' }).markt, 'aldi');
  });
  test('Kasse zählt ganze Packungen, verbacken nur den Anteil', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'butter', m: 125 }]), stueck: 10 }], { markt: 'aldi' });
    assert.equal(l.summen.kasse, PREISE.butter.ketten.aldi);
    assert.equal(l.summen.verbacken, Math.round(PREISE.butter.ketten.aldi / 2 * 100) / 100);
  });
  test('Anteil geschätzter Preise liegt zwischen 0 und 1', () => {
    const l = einkaufsliste([{ rezept: probe([{ z: 'anis', m: 10 }, { z: 'butter', m: 250 }]), stueck: 10 }]);
    assert.ok(l.summen.geschaetzt > 0 && l.summen.geschaetzt < 1);
  });
});

describe('vergleich (Vertrag mit der Märkte-Ansicht)', () => {
  const plan = [{ rezept: 'zimtsterne', stueck: 100 }, { rezept: 'vanillekipferl', stueck: 60 }];
  test('liefert alle Ketten mit { kette, name, art, summe }, günstigste zuerst', () => {
    const v = vergleich(plan);
    assert.equal(v.length, Object.keys(KETTEN).length);
    for (const e of v) assert.deepEqual(Object.keys(e).sort(), ['art', 'kette', 'name', 'summe']);
    for (let i = 1; i < v.length; i++) assert.ok(v[i - 1].summe <= v[i].summe);
  });
  test('Summe je Kette stimmt mit der Liste für diese Kette überein', () => {
    const v = vergleich(plan, { vorrat: { zucker: 1000 } });
    for (const e of v) assert.equal(e.summe, einkaufsliste(plan, { markt: e.kette, vorrat: { zucker: 1000 } }).summen.kasse);
  });
});

describe('Weitergabe', () => {
  test('alsText enthält Rezepte, Artikel, eigene Posten, Markt und Summe', () => {
    const l = einkaufsliste([{ rezept: 'zimtsterne', stueck: 100 }], { eigene: [{ id: 'e1', text: 'Backpapier', menge: '2 Rollen' }], abgehakt: { 'eigen:e1': true } });
    const t = alsText(l);
    assert.match(t, /^Einkaufsliste – Krümelwerk/);
    assert.match(t, /Für: 100 Zimtsterne/);
    assert.match(t, /\[ \] Mandeln, gemahlen: /);
    assert.match(t, /\[x\] Backpapier: 2 Rollen/);
    assert.match(t, /Richtpreise, Stand Dezember 2026/);
    assert.match(t, /Voraussichtlich an der Kasse: \d+,\d\d\s€/);
  });
  test('standText', () => {
    assert.equal(standText('2026-12'), 'Dezember 2026');
    assert.equal(standText('2027-03'), 'März 2027');
  });
  test('planZuText / planAusText: Hin und zurück, auch mit Bindestrich in der Kennung', () => {
    const plan = [{ rezept: 'zimtsterne', stueck: 100 }, { rezept: 'schoko-crinkles', stueck: 24 }, { rezept: 'vanillekipferl', stueck: 60 }];
    const text = planZuText(plan);
    assert.equal(text, 'zimtsterne.100-schoko-crinkles.24-vanillekipferl.60');
    assert.match(encodeURIComponent(text), /^[a-z0-9.-]+$/);
    assert.deepEqual(planAusText(text), plan);
  });
  test('planAusText verwirft Unbekanntes und Unsinniges', () => {
    assert.deepEqual(planAusText('quatsch.10-zimtsterne.0-vanillekipferl.99999-zimtsterne.abc-zimtsterne.20'), [{ rezept: 'zimtsterne', stueck: 20 }]);
    assert.deepEqual(planAusText(''), []);
    assert.deepEqual(planAusText(null), []);
    assert.deepEqual(planAusText('<script>alert(1)</script>'), []);
    assert.deepEqual(planAusText('ZIMTSTERNE.10'), [{ rezept: 'zimtsterne', stueck: 10 }]);
  });
});

describe('Eingaben und fremde Werte', () => {
  test('zahlLesen: deutsch und englisch, Tausenderpunkt wie in den vorbelegten Feldern', () => {
    assert.equal(zahlLesen('1,29'), 1.29);
    assert.equal(zahlLesen('1.29'), 1.29);
    assert.equal(zahlLesen('1.000'), 1000, 'zahl(1000) zeigt „1.000“ an – unverändert abgeschickt muss es 1000 bleiben');
    assert.equal(zahlLesen(zahl(1000, 1)), 1000);
    assert.equal(zahlLesen(zahl(1234.5, 1)), 1234.5);
    assert.equal(zahlLesen('12.000,50'), 12000.5);
    assert.equal(zahlLesen(' 250 '), 250);
    assert.equal(zahlLesen('0,5'), 0.5);
    assert.equal(zahlLesen('2,99 €'), 2.99);
    assert.ok(Number.isNaN(zahlLesen('')));
    assert.ok(Number.isNaN(zahlLesen('abc')));
    assert.ok(Number.isNaN(zahlLesen('1,2,3')));
  });
  test('kaputte eigene Preise (alte oder von Hand geänderte Sicherung) werden übergangen', () => {
    for (const kaputt of [5, 'x', null, { menge: 250 }, { preis: '1,5', menge: 250 }, { preis: 1, menge: Infinity }]) {
      assert.notEqual(packungspreis('butter', 'aldi', { butter: kaputt }).guete, 'eigen', JSON.stringify(kaputt));
    }
    const l = einkaufsliste([{ rezept: 'vanillekipferl', stueck: 60 }], { eigenePreise: 'quatsch', vorrat: [], abgehakt: 'x', eigene: {} });
    assert.ok(l.summen.kasse > 0);
  });
  test('gescannter Preis bringt Produktname und Strichcode mit (gekürzt, geprüft)', () => {
    const p = packungspreis('butter', 'aldi', { butter: { preis: 1.49, menge: 250, markt: 'lidl', ean: '4061458229326', name: 'Deutsche Markenbutter '.repeat(10) } });
    assert.equal(p.ean, '4061458229326');
    assert.ok(p.name.length <= 80 && p.name.startsWith('Deutsche Markenbutter'));
    assert.equal(packungspreis('butter', 'aldi', { butter: { preis: 1.49, menge: 250, ean: '<b>', name: { x: 1 } } }).ean, '');
    const b = finde(einkaufsliste([{ rezept: probe([{ z: 'butter', m: 200 }]), stueck: 10 }], { eigenePreise: { butter: { preis: 1.49, menge: 250, ean: '4061458229326', name: 'Markenbutter' } } }), 'butter');
    assert.equal(b.produkt, 'Markenbutter');
    assert.equal(b.ean, '4061458229326');
  });
});

describe('Liste mitnehmen: Markt und QR-Code', () => {
  const plan = [{ rezept: 'zimtsterne', stueck: 100 }];
  test('ladenText: gewählter Markt als eine Zeile, Unsinn ergibt nichts', () => {
    assert.equal(ladenText({ name: 'Aldi Süd', kette: 'aldi', adresse: 'Zimtsternweg 4, 12345 Plätzchenhausen' }), 'Aldi Süd, Zimtsternweg 4, 12345 Plätzchenhausen');
    assert.equal(ladenText({ name: 'Dorfladen' }), 'Dorfladen');
    for (const x of [null, 'kaputt', 5, {}, { name: 7 }]) assert.equal(ladenText(x), '');
  });
  test('alsText nennt den gewählten Markt und gescannte Produkte', () => {
    const l = einkaufsliste(plan, { eigenePreise: { 'mandeln-gemahlen': { preis: 1.99, menge: 200, ean: '4316268465748', name: 'Mandeln gemahlen, blanchiert' } } });
    const t = alsText(l, { laden: { name: 'Aldi Süd', adresse: 'Zimtsternweg 4' } });
    assert.match(t, /^Mein Markt: Aldi Süd, Zimtsternweg 4$/m);
    assert.match(t, /^Preise: Aldi \(Richtpreise, Stand/m);
    assert.match(t, /Mandeln, gemahlen: .* – Mandeln gemahlen, blanchiert$/m);
    assert.doesNotMatch(alsText(l), /Mein Markt/);
  });
  test('qrText: kurze Liste vollständig ohne Preise', () => {
    const q = qrText(einkaufsliste(plan, { eigene: [{ id: 'e1', text: 'Backpapier', menge: '1 Rolle' }] }), { laden: { name: 'Lidl' } });
    assert.equal(q.passt, true);
    assert.equal(q.knapp, false);
    assert.ok(q.bytes <= QR_GRENZE);
    assert.equal(q.bytes, new TextEncoder().encode(q.text).length);
    assert.doesNotMatch(q.text, /€/);
    assert.match(q.text, /Mein Markt: Lidl/);
    assert.match(q.text, /Backpapier: 1 Rolle/);
  });
  test('qrText: lange Liste wird knapp, sonst ehrlich „passt nicht“', () => {
    const viel = Object.keys(REZEPT).slice(0, 14).map((rezept) => ({ rezept, stueck: 50 }));
    const l = einkaufsliste(viel);
    const voll = new TextEncoder().encode(alsText(l, { mitPreisen: false })).length;
    const q = qrText(l, { grenze: voll - 1 });
    assert.equal(q.knapp, true);
    assert.ok(q.bytes < voll);
    assert.match(q.text, /^- /m);
    const zuLang = qrText(l, { grenze: 50 });
    assert.equal(zuLang.passt, false);
    // Abgehaktes fehlt in der knappen Form
    const erster = l.artikel[0].id;
    const ohne = qrText(einkaufsliste(viel, { abgehakt: { [erster]: true } }), { grenze: voll - 1 });
    assert.ok(!ohne.text.includes(`- ${l.artikel[0].name}:`));
  });
});

describe('kosten', () => {
  const r = REZEPT.vanillekipferl;
  test('mehr als die Höchstmenge: Zutaten, Strom und Preis je Stück passen zur selben Stückzahl', () => {
    const a = kosten(r, 5000), b = kosten(r, 6000);
    assert.equal(b.zutaten, a.zutaten);
    assert.ok(Math.abs(b.jeStueck - a.jeStueck) < 1e-9, `${b.jeStueck} ≠ ${a.jeStueck}`);
    assert.equal(b.strom.minuten, a.strom.minuten);
  });
  test('Strom: Vorheizen plus Backzeit, Umluft sparsamer, Gas ohne Stromkosten', () => {
    const b = bleche(r, 60, { ofen: 'ober' });
    const ober = stromSchaetzen(r, 60, { ofen: 'ober', strompreis: 0.4 });
    assert.ok(Math.abs(ober.kwh - (STROM.vorheizen + STROM.ober * b.minuten / 60)) < 1e-9);
    assert.ok(Math.abs(ober.euro - ober.kwh * 0.4) < 1e-9);
    const um = stromSchaetzen(r, 60, { ofen: 'umluft', gleichzeitig: 2 });
    assert.ok(um.kwh < ober.kwh);
    const gas = stromSchaetzen(r, 60, { ofen: 'gas' });
    assert.equal(gas.kwh, null);
    assert.equal(gas.gas, true);
  });
  test('ohne Backofen kein Strom', () => {
    assert.deepEqual(stromSchaetzen(probe([{ z: 'zucker', m: 10 }], { ofen: null }), 10), { kwh: 0, euro: 0, minuten: 0, ohneOfen: true });
  });
  test('Zutaten anteilig ≤ Kasse, gesamt = Zutaten + Strom, je Stück = gesamt / Stück', () => {
    const k = kosten(r, 60, { markt: 'aldi', strompreis: 0.36 });
    assert.ok(k.zutaten > 0 && k.zutaten <= k.kasse);
    assert.ok(Math.abs(k.gesamt - (k.zutaten + k.strom.euro)) < 1e-9);
    assert.ok(Math.abs(k.jeStueck - k.gesamt / 60) < 1e-9);
    assert.equal(typeof k.unsicher, 'boolean');
  });
  test('bei Gas zählt kein Strom in die Summe', () => {
    const k = kosten(r, 60, { ofen: 'gas' });
    assert.equal(k.strom.euro, null);
    assert.equal(k.gesamt, k.zutaten);
  });
  test('mehr Stück kosten mehr, je Stück aber ähnlich', () => {
    const a = kosten(r, 60), b = kosten(r, 240);
    assert.ok(b.zutaten > a.zutaten * 3.5);
    assert.ok(Math.abs(b.jeStueck - a.jeStueck) / a.jeStueck < 0.25);
  });
});
