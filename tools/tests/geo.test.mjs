// Tests für docs/js/rechnen/geo.js – Entfernung, Richtung, Kartenprojektion, Öffnungszeiten, Ketten, Overpass/Photon.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  entfernung, peilung, richtung, entfernungText, fussweg, runden, projizieren, entzerren, ringe,
  ostersonntag, feiertage, istFeiertag, oeffnungLesen, oeffnungStatus, oeffnungDeutsch, uhrText,
  ketteZuordnen, anschrift, overpassAbfrage, maerkteAusOverpass, overpassFehler, photonAuswerten, osmLink, routeLink,
  photonMaerkteUrl, elementeAusPhoton, nominatimUrl, mitNominatim, ERSATZ_GRENZE, googleRouteLink, googleSuchLink, osmSuchLink,
} from '../../docs/js/rechnen/geo.js';

const nah = (a, b, d, text) => assert.ok(Math.abs(a - b) <= d, `${text || ''} ${a} ≉ ${b}`);
// 14.12.2026 ist ein Montag
const am = (tag, h, m = 0, monat = 11) => new Date(2026, monat, tag, h, m);

describe('Entfernung und Richtung', () => {
  test('Berlin – Hamburg rund 255 km, gleicher Punkt 0', () => {
    nah(entfernung({ lat: 52.52, lon: 13.405 }, { lat: 53.5511, lon: 9.9937 }) / 1000, 255.3, 1);
    assert.equal(entfernung({ lat: 50, lon: 10 }, { lat: 50, lon: 10 }), 0);
  });
  test('1/1000 Grad Breite sind rund 111 m', () => nah(entfernung({ lat: 50, lon: 10 }, { lat: 50.001, lon: 10 }), 111.2, 0.5));
  test('Peilung in die vier Haupt-Richtungen', () => {
    const o = { lat: 50, lon: 10 };
    nah(peilung(o, { lat: 50.01, lon: 10 }), 0, 0.01);
    nah(peilung(o, { lat: 50, lon: 10.01 }), 90, 0.1);
    nah(peilung(o, { lat: 49.99, lon: 10 }), 180, 0.01);
    nah(peilung(o, { lat: 50, lon: 9.99 }), 270, 0.1);
  });
  test('Himmelsrichtungen in acht Sektoren', () => {
    assert.equal(richtung(0).kurz, 'N'); assert.equal(richtung(22).kurz, 'N'); assert.equal(richtung(23).kurz, 'NO');
    assert.equal(richtung(135).lage, 'südöstlich'); assert.equal(richtung(338).kurz, 'N'); assert.equal(richtung(-90).kurz, 'W');
  });
  test('Entfernung als Text und Gehzeit', () => {
    assert.equal(entfernungText(3), '10 m'); assert.equal(entfernungText(648), '650 m'); assert.equal(entfernungText(996), '1,0 km');
    assert.equal(entfernungText(1234), '1,2 km'); assert.equal(entfernungText(12345), '12 km');
    assert.equal(fussweg(800), 13); assert.equal(fussweg(10), 1);
  });
  test('Runden auf etwa 100 m', () => { assert.equal(runden(50.123456), 50.123); assert.equal(runden(9.9996), 10); });
});

describe('Karte', () => {
  const mitte = { lat: 50, lon: 10 };
  test('Norden oben, Osten rechts, Maßstab stimmt', () => {
    const n = projizieren(mitte, { lat: 50 + 500 / 111195, lon: 10 }, 1000, 100);
    nah(n.x, 0, 0.01); nah(n.y, -50, 0.2); assert.equal(n.aussen, false);
    const o = projizieren(mitte, { lat: 50, lon: 10 + 250 / (111195 * Math.cos(50 * Math.PI / 180)) }, 1000, 100);
    nah(o.x, 25, 0.1); nah(o.y, 0, 0.01);
  });
  test('Punkte außerhalb landen am Rand', () => {
    const p = projizieren(mitte, { lat: 50.05, lon: 10.05 }, 1000, 100);
    assert.equal(p.aussen, true); nah(Math.hypot(p.x, p.y), 100, 1e-6);
  });
  test('entzerren hält Mindestabstand und Grenze ein', () => {
    const p = entzerren([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }, { x: 98, y: 0 }, { x: 99, y: 1 }], 20, { grenze: 100 });
    for (let i = 0; i < p.length; i++) {
      assert.ok(Math.hypot(p[i].x, p[i].y) <= 100 + 1e-6);
      for (let j = i + 1; j < p.length; j++) assert.ok(Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y) >= 19.5, `${i}/${j}`);
    }
  });
  test('Ringe in runden Schritten', () => {
    assert.deepEqual(ringe(1000), [250, 500, 750, 1000]);
    assert.deepEqual(ringe(2000), [500, 1000, 1500, 2000]);
    assert.deepEqual(ringe(5000), [1000, 2000, 3000, 4000, 5000]);
  });
});

describe('Feiertage', () => {
  test('Ostern und bewegliche Feiertage 2026', () => {
    assert.equal(ostersonntag(2026).toDateString(), new Date(2026, 3, 5).toDateString());
    assert.equal(ostersonntag(2027).toDateString(), new Date(2027, 2, 28).toDateString());
    const f = feiertage(2026);
    for (const k of ['01-01', '04-03', '04-06', '05-01', '05-14', '05-25', '10-03', '12-25', '12-26']) assert.ok(f.has(k), k);
    assert.ok(!f.has('12-24'));
    assert.ok(istFeiertag(new Date(2026, 11, 25))); assert.ok(!istFeiertag(new Date(2026, 11, 14)));
  });
});

describe('Öffnungszeiten', () => {
  const S = (text, wann) => oeffnungStatus(text, wann);
  test('einfaches Muster: geöffnet', () => {
    const s = S('Mo-Sa 07:00-21:00', am(14, 10));
    assert.equal(s.sicher, true); assert.equal(s.offen, true); assert.equal(s.text, 'geöffnet bis 21 Uhr'); assert.equal(s.bald, false);
  });
  test('schließt bald', () => assert.equal(S('Mo-Sa 07:00-21:00', am(14, 20, 30)).bald, true));
  test('geschlossen: öffnet morgen bzw. am Montag', () => {
    assert.equal(S('Mo-Sa 07:00-21:00', am(14, 22)).text, 'geschlossen · öffnet morgen um 7 Uhr');
    assert.equal(S('Mo-Sa 07:00-21:00', am(19, 21, 30)).text, 'geschlossen · öffnet am Montag um 7 Uhr');
    assert.equal(S('Mo-Sa 07:00-21:00', am(15, 5)).text, 'geschlossen · öffnet heute um 7 Uhr');
  });
  test('Mittagspause und halbe Stunden', () => {
    const t = 'Mo-Fr 08:00-12:30,14:30-18:00; Sa 08:00-12:00';
    assert.equal(S(t, am(14, 13)).text, 'geschlossen · öffnet heute um 14:30 Uhr');
    assert.equal(S(t, am(14, 11)).text, 'geöffnet bis 12:30 Uhr');
    assert.equal(S(t, am(19, 13)).text, 'geschlossen · öffnet am Montag um 8 Uhr');
  });
  test('über Mitternacht', () => {
    const s = S('Mo-Su 18:00-02:00', am(15, 1));
    assert.equal(s.offen, true); assert.equal(s.text, 'geöffnet bis 2 Uhr');
    assert.equal(S('Mo-Su 18:00-02:00', am(14, 23)).text, 'geöffnet bis morgen 2 Uhr');
  });
  test('Zusatzregel mit Komma und Überschreiben mit Semikolon', () => {
    assert.equal(S('Mo-Fr 08:00-20:00, Sa 08:00-16:00', am(19, 15)).text, 'geöffnet bis 16 Uhr');
    assert.equal(S('Mo-Sa 08:00-20:00; Sa 09:00-14:00', am(19, 8, 30)).text, 'geschlossen · öffnet heute um 9 Uhr');
    assert.equal(S('Mo,We,Fr 09:00-12:00', am(15, 10)).text, 'geschlossen · öffnet morgen um 9 Uhr');
  });
  test('Feiertage: PH off und Weihnachten ohne Angabe', () => {
    // 25. und 26.12.2026 sind Freitag und Samstag – nächste Öffnung am Montag, 28.12.
    const s = S('Mo-Sa 07:00-21:00; PH off', am(25, 10));
    assert.equal(s.offen, false); assert.equal(s.text, 'geschlossen · öffnet am Montag um 7 Uhr');
    const t = S('Mo-Sa 07:00-21:00', am(25, 10));
    assert.equal(t.offen, false); assert.equal(t.feiertag, true);
  });
  test('einzelne Daten: Heiligabend kürzer', () => {
    const t = 'Mo-Sa 07:00-21:00; Dec 24 07:00-14:00; Dec 25,26 off';
    assert.equal(S(t, am(24, 12)).text, 'geöffnet bis 14 Uhr');
    assert.equal(S(t, am(24, 15)).text, 'geschlossen · öffnet am Montag um 7 Uhr');
  });
  test('rund um die Uhr', () => {
    assert.equal(S('24/7', am(14, 3)).text, 'rund um die Uhr geöffnet');
    assert.equal(S('Mo-Su 00:00-24:00', am(14, 3)).rund, true);
  });
  test('Unverstandenes wird nicht geraten', () => {
    for (const t of ['Mo-Fr 08:00-18:00 "nach Vereinbarung"', 'sunrise-sunset', 'Mo-Fr 08:00+', 'Öffnungszeiten siehe Aushang', '', null, 'Mo-Fr 25:00-26:00', 'week 1-53 Mo 08:00-12:00', 'Mo-Fr 08:00-18:00 || "auf Anfrage"']) {
      const s = S(t, am(14, 10));
      assert.equal(s.sicher, false, String(t));
    }
    assert.equal(oeffnungLesen('Mo-Sa 07:00-21:00').woche[6].length, 0);
  });
  test('deutsche Schreibweise für die Anzeige', () => {
    assert.deepEqual(oeffnungDeutsch('Mo-Sa 07:00-21:00; Su,PH off; Dec 24 07:00-14:00'), ['Mo–Sa 07:00–21:00', 'So,Feiertag geschlossen', '24. Dez. 07:00–14:00']);
    assert.equal(uhrText(am(14, 7)), '7 Uhr'); assert.equal(uhrText(am(14, 21, 30)), '21:30 Uhr');
  });
});

describe('Märkte', () => {
  test('Ketten aus brand, name oder operator', () => {
    assert.equal(ketteZuordnen({ brand: 'ALDI SÜD', name: 'Aldi' }), 'aldi');
    assert.equal(ketteZuordnen({ name: 'Netto Marken-Discount' }), 'netto');
    assert.equal(ketteZuordnen({ name: 'E center Musterstadt' }), 'edeka');
    assert.equal(ketteZuordnen({ name: 'EDEKA Müller' }), 'edeka');
    assert.equal(ketteZuordnen({ name: 'REWE City' }), 'rewe');
    assert.equal(ketteZuordnen({ name: 'Kaufland' }), 'kaufland');
    assert.equal(ketteZuordnen({ name: 'Mein Markt', operator: 'Penny Markt GmbH' }), 'penny');
    assert.equal(ketteZuordnen({ name: 'Bioladen Sonnenblume' }), null);
    assert.equal(ketteZuordnen({ name: 'Renetto' }), null);
    assert.equal(ketteZuordnen({}), null);
  });
  test('Anschrift aus addr-Tags', () => {
    assert.equal(anschrift({ 'addr:street': 'Hauptstraße', 'addr:housenumber': '5', 'addr:postcode': '12345', 'addr:city': 'Musterstadt' }), 'Hauptstraße 5, 12345 Musterstadt');
    assert.equal(anschrift({ 'addr:city': 'Musterstadt' }), 'Musterstadt');
    assert.equal(anschrift({}), null);
  });
  test('Overpass-Abfrage rundet den Standort', () => {
    const q = overpassAbfrage({ lat: 50.123456, lon: 10.456789 }, 2000);
    assert.ok(q.includes('around:2000,50.123,10.457')); assert.ok(q.includes('"shop"="supermarket"')); assert.ok(q.includes('out tags center'));
    assert.ok(!q.includes('50.1234'));
  });
  test('Overpass-Abfrage holt genug Elemente: Overpass sortiert nach Kennung, nicht nach Entfernung', () => {
    const grenze = Number(/out tags center (\d+);$/.exec(overpassAbfrage({ lat: 50, lon: 10 }, 5000))[1]);
    assert.ok(grenze >= 500, `Grenze ${grenze} ist zu knapp für eine Großstadt im 5-km-Umkreis`);
    assert.ok(overpassAbfrage({ lat: 50, lon: 10 }, 1000, 77).endsWith('out tags center 77;'));
  });

  // ───────── Ersatzweg: Photon liefert die Märkte, Nominatim die Öffnungszeiten ─────────
  const photonAntwort = { features: [
    { geometry: { coordinates: [10.001, 50.001] }, properties: { osm_type: 'N', osm_id: 11, osm_key: 'shop', osm_value: 'supermarket', name: 'REWE City', street: 'Marktplatz', housenumber: '4', postcode: '12345', city: 'Musterstadt' } },
    { geometry: { coordinates: [10.004, 50.002] }, properties: { osm_type: 'W', osm_id: '22', osm_key: 'shop', osm_value: 'supermarket', name: 'Lidl' } },
    { geometry: { coordinates: [10.002, 50.0] }, properties: { osm_type: 'N', osm_id: 33, osm_key: 'shop', osm_value: 'bakery', name: 'Bäckerei' } },            // falsche Art
    { geometry: { coordinates: [200, 50] }, properties: { osm_type: 'N', osm_id: 44, osm_key: 'shop', osm_value: 'supermarket', name: 'falsche Länge' } },
    { geometry: { coordinates: [10, 50] }, properties: { osm_type: 'X', osm_id: 55, osm_key: 'shop', osm_value: 'supermarket', name: 'falscher Typ' } },
    { geometry: { coordinates: [10, 50] }, properties: { osm_type: 'N', osm_id: '6a', osm_key: 'shop', osm_value: 'supermarket', name: 'falsche Kennung' } },
    null, 7,
  ] };
  test('Ersatzsuche: Adresse rundet den Standort, rechnet den Umkreis in Kilometer und verlangt Supermärkte', () => {
    const u = new URL(photonMaerkteUrl({ lat: 50.123456, lon: 10.456789 }, 2000));
    assert.equal(u.origin + u.pathname, 'https://photon.komoot.io/reverse');
    assert.equal(u.searchParams.get('lat'), '50.123'); assert.equal(u.searchParams.get('lon'), '10.457');
    assert.equal(u.searchParams.get('radius'), '2'); assert.equal(u.searchParams.get('osm_tag'), 'shop:supermarket');
    assert.equal(u.searchParams.get('limit'), String(ERSATZ_GRENZE));
    assert.equal(new URL(photonMaerkteUrl({ lat: 50, lon: 10 }, 1000)).searchParams.get('radius'), '1');
    assert.equal(new URL(photonMaerkteUrl({ lat: 50, lon: 10 }, 5000)).searchParams.get('radius'), '5');
  });
  test('Ersatzsuche: Photon-Treffer werden zu Elementen in der Form von Overpass, Fremdes fällt weg', () => {
    const e = elementeAusPhoton(photonAntwort);
    assert.deepEqual(e.map((x) => `${x.type}-${x.id}`), ['node-11', 'way-22']);
    assert.deepEqual(e[0].tags, { shop: 'supermarket', name: 'REWE City', 'addr:street': 'Marktplatz', 'addr:housenumber': '4', 'addr:postcode': '12345', 'addr:city': 'Musterstadt' });
    assert.equal(e[0].lat, 50.001); assert.equal(e[0].lon, 10.001);
    assert.ok(e.every((x) => x.ohneZeiten === true), 'Photon kennt keine Öffnungszeiten');
    assert.deepEqual(elementeAusPhoton(null), []); assert.deepEqual(elementeAusPhoton({ features: 'abc' }), []);
  });
  test('Ersatzsuche: ohne Nominatim heißt es „nicht abrufbar“ statt „nicht eingetragen“', () => {
    const m = maerkteAusOverpass({ elements: elementeAusPhoton(photonAntwort) }, { lat: 50, lon: 10 });
    assert.equal(m.length, 2);
    assert.equal(m[0].name, 'REWE City'); assert.equal(m[0].kette, 'rewe'); assert.equal(m[0].adresse, 'Marktplatz 4, 12345 Musterstadt');
    assert.ok(m.every((x) => x.ohneZeiten === true && x.oeffnung === null));
    assert.ok(m[0].entfernung < m[1].entfernung);
    // die gewohnte Overpass-Antwort trägt den Vermerk nicht
    assert.equal(maerkteAusOverpass({ elements: [{ type: 'node', id: 1, lat: 50.001, lon: 10, tags: { name: 'Aldi' } }] }, { lat: 50, lon: 10 })[0].ohneZeiten, false);
  });
  test('Ersatzsuche: Nominatim-Adresse nennt die Kennungen, höchstens 50, und verträgt Unsinn', () => {
    const e = elementeAusPhoton(photonAntwort);
    assert.equal(nominatimUrl(e), 'https://nominatim.openstreetmap.org/lookup?format=json&extratags=1&addressdetails=0&osm_ids=N11,W22');
    assert.equal(nominatimUrl([]), null); assert.equal(nominatimUrl(null), null);
    assert.equal(nominatimUrl([{ type: 'node', id: '1; DROP' }, { type: 'bogus', id: 2 }, null]), null);
    const viele = Array.from({ length: 80 }, (_, i) => ({ type: 'node', id: i + 1 }));
    assert.equal(new URL(nominatimUrl(viele)).searchParams.get('osm_ids').split(',').length, ERSATZ_GRENZE);
  });
  test('Ersatzsuche: Nominatim trägt Öffnungszeiten nach – nur für Märkte, die es kennt', () => {
    const e = elementeAusPhoton(photonAntwort);
    const voll = mitNominatim(e, [
      { osm_type: 'node', osm_id: 11, extratags: { opening_hours: 'Mo-Sa 07:00-22:00', wheelchair: 'yes', website: 'https://example.org', organic: 'only' } },
      { osm_type: 'relation', osm_id: 22, extratags: { opening_hours: 'Mo-Su 00:00-24:00' } },       // gleiche Nummer, anderer Typ
      { osm_type: 'bogus', osm_id: 22 }, null, 'x',
    ]);
    assert.equal(voll[0].tags.opening_hours, 'Mo-Sa 07:00-22:00'); assert.equal(voll[0].tags.wheelchair, 'yes');
    assert.equal(voll[0].tags.website, undefined, 'nur bekannte Felder übernehmen');
    assert.equal(voll[0].ohneZeiten, false);
    assert.equal(voll[1].ohneZeiten, true, 'der Weg 22 ist Nominatim unbekannt');
    assert.equal(e[0].ohneZeiten, true, 'die übergebene Liste bleibt unverändert'); assert.equal(e[0].tags.opening_hours, undefined);
    const m = maerkteAusOverpass({ elements: voll }, { lat: 50, lon: 10 });
    assert.equal(m[0].oeffnung, 'Mo-Sa 07:00-22:00'); assert.equal(m[0].rollstuhl, 'ja'); assert.equal(m[0].bio, true); assert.equal(m[0].ohneZeiten, false);
    assert.equal(m[1].ohneZeiten, true);
    // Nominatim kennt den Markt, aber dort stehen keine Öffnungszeiten: Dann fehlen sie wirklich
    const leer = mitNominatim(e, [{ osm_type: 'way', osm_id: '22', extratags: null }]);
    assert.equal(leer[1].ohneZeiten, false); assert.equal(leer[1].tags.opening_hours, undefined);
    assert.deepEqual(mitNominatim(e, { fehler: 1 }), e);
  });
  test('Links nach draußen: Google Maps bekommt nur das Ziel bzw. den gerundeten Suchort', () => {
    assert.equal(googleRouteLink({ lat: 50.12345, lon: 10.54321 }), 'https://www.google.com/maps/dir/?api=1&destination=50.12345%2C10.54321');
    assert.equal(googleSuchLink({ lat: 50.123456, lon: 10.456789 }), 'https://www.google.com/maps/search/Supermarkt/@50.123,10.457,14z');
    assert.equal(osmSuchLink({ lat: 50.123456, lon: 10.456789 }), 'https://www.openstreetmap.org/search?query=Supermarkt#map=15/50.123/10.457');
  });
  test('Overpass-Antwort: sortiert, mit Mittelpunkt, Doppelungen zusammengefasst', () => {
    const ort = { lat: 50, lon: 10 };
    const m = maerkteAusOverpass({ elements: [
      { type: 'way', id: 7, center: { lat: 50.01, lon: 10 }, tags: { shop: 'supermarket', name: 'Lidl', brand: 'Lidl', opening_hours: 'Mo-Sa 07:00-22:00', wheelchair: 'yes', 'addr:street': 'Weg', 'addr:housenumber': '1' } },
      { type: 'node', id: 8, lat: 50.0002, lon: 10.0004, tags: { shop: 'supermarket', name: 'Dorfladen' } },
      { type: 'node', id: 9, lat: 50.0101, lon: 10.0001, tags: { shop: 'supermarket', name: 'Lidl' } },
      { type: 'node', id: 10, tags: { name: 'ohne Lage' } },
    ] }, ort);
    assert.equal(m.length, 2);
    assert.equal(m[0].name, 'Dorfladen'); assert.equal(m[0].kette, null); assert.equal(m[0].art, 'anderer Markt');
    assert.equal(m[1].kette, 'lidl'); assert.equal(m[1].art, 'Discounter'); assert.equal(m[1].rollstuhl, 'ja');
    assert.equal(m[1].adresse, 'Weg 1'); assert.equal(m[1].oeffnung, 'Mo-Sa 07:00-22:00'); assert.equal(m[1].richtung.kurz, 'N');
    assert.equal(m[1].osm.typ, 'way');
    nah(m[1].entfernung, 1112, 2);
    assert.deepEqual(maerkteAusOverpass(null, ort), []);
  });
  test('Photon-Treffer', () => {
    const t = photonAuswerten({ features: [
      { geometry: { coordinates: [10.1, 50.2] }, properties: { name: 'Musterstadt', postcode: '12345', state: 'Bayern', country: 'Deutschland', type: 'city' } },
      { geometry: { coordinates: [10.2, 50.3] }, properties: { street: 'Hauptstraße', housenumber: '5', postcode: '12345', city: 'Musterstadt', country: 'Deutschland' } },
      { geometry: { coordinates: [16.37, 48.2] }, properties: { name: 'Wien', country: 'Österreich' } },
      { geometry: { coordinates: [10.1, 50.2] }, properties: { name: 'Musterstadt', postcode: '12345', state: 'Bayern', country: 'Deutschland', type: 'city' } },
      { geometry: {}, properties: { name: 'kaputt' } },
    ] });
    assert.equal(t.length, 3);
    assert.deepEqual(t[0], { lat: 50.2, lon: 10.1, text: 'Musterstadt', zusatz: '12345' });
    assert.equal(t[1].text, 'Hauptstraße 5'); assert.equal(t[1].zusatz, '12345 Musterstadt');
    assert.equal(t[2].zusatz, 'Österreich');
    assert.deepEqual(photonAuswerten(undefined), []);
  });
  test('Kartenprojektion über die Datumsgrenze: der kürzere Weg zählt', () => {
    // 179,995° Ost → −179,995° (also 179,995° West) sind gut 1 km nach Osten, nicht 358° nach Westen
    const p = projizieren({ lat: -17, lon: 179.995 }, { lat: -17, lon: -179.995 }, 2000);
    assert.equal(p.aussen, false);
    nah(p.x, (entfernung({ lat: -17, lon: 179.995 }, { lat: -17, lon: -179.995 }) / 2000) * 100, 0.5);
    nah(p.y, 0, 1e-9);
    const w = projizieren({ lat: 0, lon: -179.999 }, { lat: 0, lon: 179.999 }, 1000);
    assert.ok(w.x < 0 && !w.aussen, 'von −179,999° aus liegt 179,999° im Westen');
  });
  test('Overpass: kaputte Einträge fallen weg, Texte werden gekürzt', () => {
    const ort = { lat: 50, lon: 10 };
    const m = maerkteAusOverpass({ elements: [
      null, 'quatsch', 42,
      { type: 'node', id: 1, lat: 1000, lon: 10, tags: { name: 'außerhalb der Erde' } },
      { type: 'node', id: 2, lat: 50.001, lon: 'zehn', tags: { name: 'Text statt Zahl' } },
      { type: 'node', id: { x: 1 }, lat: 50.001, lon: 10, tags: { name: 'kaputte Kennung' } },
      { type: '<script>', id: 3, lat: 50.002, lon: 10, tags: { name: 'x'.repeat(5000), opening_hours: { kaputt: true }, 'addr:street': ['a'] } },
    ] }, ort);
    assert.equal(m.length, 1);
    assert.equal(m[0].osm.typ, 'node');
    assert.equal(m[0].id, 'node-3');
    assert.ok(m[0].name.length <= 80);
    assert.equal(m[0].oeffnung, null);
    assert.equal(m[0].adresse, null);
  });
  test('Overpass meldet einen Abbruch mit HTTP 200 – das ist ein Fehler, keine leere Gegend', () => {
    assert.equal(overpassFehler({ version: 0.6, elements: [], remark: 'runtime error: Query timed out in "query" at line 1 after 21 seconds.' }), true);
    assert.equal(overpassFehler({ elements: [], remark: 'runtime error: Query run out of memory using about 2048 MB of RAM.' }), true);
    assert.equal(overpassFehler(null), true);
    assert.equal(overpassFehler({ fehler: 'keine Liste' }), true);
    assert.equal(overpassFehler({ version: 0.6, elements: [] }), false);
    assert.equal(overpassFehler({ elements: [{ type: 'node', id: 1, lat: 50, lon: 10 }] }), false);
  });
  test('Photon: kaputte Treffer fallen weg, keine Ausnahme', () => {
    assert.deepEqual(photonAuswerten({ features: { a: 1 } }), []);
    assert.deepEqual(photonAuswerten({ features: 'abc' }), []);
    const t = photonAuswerten({ features: [null, 7, { geometry: { coordinates: [200, 50] }, properties: { name: 'falsche Länge' } },
      { geometry: { coordinates: [10, 50] }, properties: { name: 'y'.repeat(500), city: { x: 1 } } }] });
    assert.equal(t.length, 1);
    assert.ok(t[0].text.length <= 60);
    assert.equal(t[0].zusatz, '');
  });
  test('Links zu OpenStreetMap', () => {
    const m = { osm: { typ: 'way', id: 7 }, lat: 50.01, lon: 10 };
    assert.equal(osmLink(m), 'https://www.openstreetmap.org/way/7');
    assert.ok(routeLink({ lat: 50.00049, lon: 9.99951 }, m).includes('route=50%2C10%3B50.01%2C10'));
  });
});
