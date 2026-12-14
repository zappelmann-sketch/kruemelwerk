// Märkte in der Nähe: Standort per Knopf oder Ortssuche (Photon), Supermärkte aus OpenStreetMap – zuerst über Overpass,
// bei Ausfall über die Ersatzsuche (Photon für die Märkte, Nominatim für die Öffnungszeiten) –,
// eine selbst gezeichnete Umgebungskarte ohne Kartenkacheln, Öffnungszeiten und der Richtpreis des Einkaufs je Kette.
// Nach draußen geht nur etwas mit Zustimmung (kern/extern.js); der Beispielmodus kommt ganz ohne Netz aus.
import { html, icon, an, $, $$, melden, ansagen, fragen, stil, bewegungErlaubt } from '../kern/dom.js';
import { lesen, setzen, abonnieren } from '../kern/speicher.js';
import { einwilligen, erlaubt, holen } from '../kern/extern.js';
import { KETTEN } from '../daten/preise.js';
import { geld } from '../rechnen/mengen.js';
import {
  entfernungText, fussweg, runden, projizieren, entzerren, ringe, oeffnungStatus, oeffnungDeutsch,
  overpassAbfrage, overpassFehler, maerkteAusOverpass, photonAuswerten, osmLink, routeLink,
  photonMaerkteUrl, elementeAusPhoton, nominatimUrl, mitNominatim, ERSATZ_GRENZE, googleRouteLink, googleSuchLink, osmSuchLink,
} from '../rechnen/geo.js';

const UMKREISE = [1000, 2000, 5000];
// Auswahl bleibt erhalten, solange die App offen ist
const wahl = { radius: 2000, sortierung: 'entfernung', nurOffen: false, nurDiscounter: false };
let beispiel = false;
const zwischenspeicher = new Map();      // „lat,lon,radius“ → { zeit, maerkte, quelle } – spart Anfragen beim Hin- und Herwechseln
const HOECHSTENS = 40;                   // so viele Märkte zeigt die Liste höchstens – die nächsten

// ───────── Märkte holen: zwei unabhängige Wege ─────────
const OVERPASS = 'https://overpass-api.de/api/interpreter';
const OVERPASS_GRENZE = 600;
let overpassPause = 0;                   // bis zu diesem Zeitpunkt wird Overpass nach einem Fehlschlag übersprungen (spart Wartezeit)

const VORSPRUNG = 2500;                  // so lange darf Overpass allein antworten, bevor die Ersatzsuche daneben losläuft

/** Weg 1 – Overpass: eine Anfrage, alles drin (Lage, Anschrift, Öffnungszeiten). */
async function overpassHolen(ort, radius) {
  const antwort = await holen('karte', `${OVERPASS}?data=${encodeURIComponent(overpassAbfrage(ort, radius, OVERPASS_GRENZE))}`, { zeit: 7000 });
  // Abbruch mit HTTP 200 („remark: runtime error …“) ist keine leere Gegend, sondern ein Fehlschlag
  if (overpassFehler(antwort)) throw new Error('Overpass hat die Abfrage abgebrochen');
  return { antwort, quelle: { art: 'overpass', zeiten: true, gekappt: antwort.elements.length >= OVERPASS_GRENZE } };
}

/** Weg 2 – Ersatzsuche: Photon liefert die nächsten Märkte, Nominatim trägt Öffnungszeiten nach (fehlen sie, bleibt die Liste trotzdem). */
async function ersatzHolen(ort, radius) {
  const roh = await holen('karte', photonMaerkteUrl(ort, radius), { zeit: 8000 });
  if (!roh || !Array.isArray(roh.features)) throw new Error('Photon antwortet ohne Liste');
  let elemente = elementeAusPhoton(roh), zeiten = true;
  const url = nominatimUrl(elemente);
  if (url) {
    // Nominatim verlangt eine Herkunftsangabe – deshalb hier (und nur hier) die Adresse der App als Referrer
    try { elemente = mitNominatim(elemente, await holen('karte', url, { zeit: 8000, referrerPolicy: 'origin' })); }
    catch (e) { if (e && e.ohneZustimmung) throw e; zeiten = false; }
  }
  return { antwort: { elements: elemente }, quelle: { art: 'ersatz', zeiten, gekappt: roh.features.length >= ERSATZ_GRENZE } };
}

/**
 * Holt die Märkte auf zwei unabhängigen Wegen. Die kostenlose Overpass-API ist oft voll oder langsam; deshalb bekommt sie
 * nur einen Vorsprung. Scheitert sie vorher oder ist der Vorsprung um, läuft die Ersatzsuche daneben los – wer zuerst ein
 * Ergebnis hat, gewinnt. Einen Fehler gibt es erst, wenn beide Wege gescheitert sind.
 * → { antwort: { elements }, quelle: { art: 'overpass' | 'ersatz', zeiten, gekappt } }
 */
function maerkteHolen(ort, radius) {
  if (Date.now() < overpassPause) return ersatzHolen(ort, radius);
  return new Promise((ja, nein) => {
    let entschieden = false, ersatzLaeuft = false, overpassAus = false, ersatzFehler = null;
    const gewinnt = (ergebnis) => { if (entschieden) return; entschieden = true; clearTimeout(uhr); ja(ergebnis); };
    const scheitert = (fehler) => { if (entschieden) return; entschieden = true; clearTimeout(uhr); nein(fehler); };
    const ersatzStarten = () => {
      if (entschieden || ersatzLaeuft) return;
      ersatzLaeuft = true;
      ersatzHolen(ort, radius).then(gewinnt, (e) => { ersatzFehler = e || new Error('Ersatzsuche gescheitert'); if (overpassAus) scheitert(ersatzFehler); });
    };
    const uhr = setTimeout(ersatzStarten, VORSPRUNG);
    overpassHolen(ort, radius).then(gewinnt, (e) => {
      if (e && e.ohneZustimmung) { scheitert(e); return; }
      overpassAus = true;
      overpassPause = Date.now() + 3 * 60000;
      if (ersatzFehler) scheitert(ersatzFehler); else ersatzStarten();
    });
  });
}

// ───────── Beispiel: eine erfundene Stadt, ganz ohne Netz ─────────
const BEISPIEL_ORT = { lat: 50, lon: 10, text: 'Plätzchenhausen, Marktplatz' };
const versatz = (ost, nord) => ({ lat: 50 + nord / 111195, lon: 10 + ost / (111195 * Math.cos((50 * Math.PI) / 180)) });
const B = (id, ost, nord, tags) => ({ type: 'node', id, ...versatz(ost, nord), tags: { shop: 'supermarket', 'addr:city': 'Plätzchenhausen', ...tags } });
const BEISPIEL = [
  B(1, 380, 430, { name: 'Aldi Süd', brand: 'Aldi Süd', 'addr:street': 'Zimtsternweg', 'addr:housenumber': '4', opening_hours: 'Mo-Sa 07:00-21:00; PH off', wheelchair: 'yes' }),
  B(2, 160, -270, { name: 'REWE', brand: 'REWE', 'addr:street': 'Am Lebkuchenmarkt', 'addr:housenumber': '1', opening_hours: 'Mo-Sa 07:00-22:00; Dec 24 07:00-14:00; PH off', wheelchair: 'limited' }),
  B(3, -820, 310, { name: 'Lidl', brand: 'Lidl', 'addr:street': 'Vanilleallee', 'addr:housenumber': '12', opening_hours: 'Mo-Sa 07:00-22:00', wheelchair: 'yes' }),
  B(4, -330, -880, { name: 'EDEKA Krümel', 'addr:street': 'Mandelstraße', 'addr:housenumber': '30', opening_hours: 'Mo-Fr 08:00-20:00; Sa 08:00-18:00; Dec 24 08:00-13:00; PH off', wheelchair: 'yes' }),
  B(5, 620, 1080, { name: 'Sonnenkorn Bio-Markt', organic: 'only', 'addr:street': 'Anisweg', 'addr:housenumber': '9', opening_hours: 'Mo-Fr 09:00-19:00; Sa 09:00-16:00', wheelchair: 'limited' }),
  B(6, 1290, -180, { name: 'Netto Marken-Discount', 'addr:street': 'Kipferlgasse', 'addr:housenumber': '7', opening_hours: 'Mo-Sa 07:00-21:00', wheelchair: 'no' }),
  B(7, -420, 1580, { name: 'Dorfladen Plätzchenhausen', 'addr:street': 'Butterberg', 'addr:housenumber': '21', opening_hours: 'Mo-Fr 07:30-12:30,14:30-18:00; Sa 07:30-12:00' }),
  B(8, -1480, -1120, { name: 'Penny', brand: 'Penny', 'addr:street': 'Spekulatiusring', 'addr:housenumber': '18', opening_hours: 'Mo-Sa 07:00-22:00' }),
  B(9, 2350, 2580, { name: 'Kaufland', brand: 'Kaufland', 'addr:street': 'Honigkuchenplatz', 'addr:housenumber': '2', opening_hours: 'Mo-Sa 07:00-22:00; PH off', wheelchair: 'yes' }),
  B(10, -3150, 1750, { name: 'Norma', brand: 'Norma', 'addr:street': 'Nelkenstraße', 'addr:housenumber': '5', opening_hours: 'Mo-Sa 08:00-20:00 "an den Adventssamstagen bis 22 Uhr"' }),
  B(11, 3900, -2100, { name: 'Aldi Süd', brand: 'Aldi Süd', 'addr:street': 'Gewerbering', 'addr:housenumber': '3', opening_hours: 'Mo-Sa 07:00-21:00', wheelchair: 'yes' }),
];
const beispielAntwort = (radius) => {
  const alle = maerkteAusOverpass({ elements: BEISPIEL }, BEISPIEL_ORT);
  const drin = new Set(alle.filter((m) => m.entfernung <= radius).map((m) => m.id));
  return { elements: BEISPIEL.filter((e) => drin.has(`node-${e.id}`)) };
};

// ───────── Fehlerbilder ─────────
const FEHLER = {
  ohne: { titel: 'Ohne deine Zustimmung bleibt die Karte leer', text: 'Für die Suche fragt die App OpenStreetMap-Dienste. Ohne Zustimmung geht keine Anfrage nach draußen – du kannst dir aber das Beispiel ansehen.', knopf: 'Zustimmen und suchen' },
  dienste: { titel: 'Gerade antwortet kein Kartendienst', text: 'Die App hat nacheinander zwei unabhängige Dienste gefragt (Overpass und Photon), beide haben nicht geantwortet. Das liegt nicht an dir. Versuch es in einer Minute noch einmal – oder such gleich auf einer Karte weiter.', knopf: 'Erneut versuchen' },
  offline: { titel: 'Keine Internetverbindung', text: 'Ohne Netz kann die App keine Märkte suchen. Deine Einkaufsliste funktioniert trotzdem.', knopf: 'Erneut versuchen' },
};
// Dieselben Fehlerbilder für die Ortssuche (Photon) – eigener Wortlaut, denn dort gibt es weder Overpass noch Umkreis.
const ORTSFEHLER = {
  zeit: { titel: 'Die Ortssuche antwortet gerade nicht rechtzeitig', text: 'Versuch es gleich noch einmal.' },
  voll: { titel: 'Die Ortssuche ist gerade überlastet', text: 'Der Dienst bittet um eine kurze Pause (zu viele Anfragen). Warte etwa eine Minute und versuch es dann erneut.' },
  dienst: { titel: 'Die Ortssuche meldet einen Fehler', text: 'Das liegt nicht an dir. Versuch es später noch einmal.' },
  offline: { titel: 'Keine Internetverbindung', text: 'Ohne Netz kann die App keinen Ort suchen. Deine Einkaufsliste funktioniert trotzdem.' },
  netz: { titel: 'Die Ortssuche ist nicht erreichbar', text: 'Vielleicht blockiert ein Werbeblocker oder Firmennetz die Verbindung. Versuch es später noch einmal.' },
  ohne: { titel: 'Ohne deine Zustimmung sucht die App nicht', text: 'Du kannst dir das Beispiel ansehen.' },
};
function fehlerArt(e) {
  if (e && e.ohneZustimmung) return 'ohne';
  if (e && e.name === 'AbortError') return 'zeit';
  if (e && [429, 502, 503, 504].includes(e.status)) return 'voll';
  if (e && e.status) return 'dienst';
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
  return 'netz';
}
// Pfeil nach Norden, den CSS in die Richtung des Markts dreht
const NADEL = html`<svg class="mk-nadel" viewBox="0 0 24 24" focusable="false"><path d="M12 20.5V4M5.5 10.5 12 4l6.5 6.5"/></svg>`;
const ROLLSTUHL = { ja: 'Rollstuhlgerecht', teilweise: 'Teilweise rollstuhlgerecht', nein: 'Nicht rollstuhlgerecht' };
const extern = (inhalt, href, wohin = 'openstreetmap.org') => html`<a class="knopf knopf--leise knopf--klein" href="${href}" target="_blank" rel="noopener noreferrer">${inhalt} ${icon('aussen', 'mk-aussen')}<span class="nur-vorlesen"> (öffnet ${wohin} in einem neuen Tab)</span></a>`;

export async function zeigen(ort) {
  await stil('maerkte');
  let standort = beispiel ? BEISPIEL_ORT : lesen('ort');
  let aendern = !standort;                 // Standortwahl offen?
  let maerkte = [], status = 'leer', fehler = null, auswahl = null;
  let quelle = null;                       // woher die Liste kommt: { art, zeiten, gekappt } – null im Beispiel
  let treffer = null;                      // Photon-Treffer: null = noch nicht gesucht
  let preise = null;                       // Map kette → { summe } | { leer: true } | null (ohne Preise)
  let lauf = 0, weg = false;

  ort.innerHTML = html`<div class="huelle abschnitt mk">
    <nav class="kruemelpfad nicht-drucken" aria-label="Brotkrumen"><a href="#/einkauf">${icon('links')} Einkaufsliste</a></nav>
    <header class="mk-kopf">
      <p class="vorzeile">Einkauf</p>
      <h1 tabindex="-1">Märkte in der Nähe</h1>
      <p class="mk-einleitung">Finde Supermärkte rund um dich, sieh auf einen Blick, wer gerade geöffnet hat, und was dein Einkauf dort ungefähr kostet.</p>
    </header>
    <div id="mk-beispiel"></div>
    <section class="karte karte--polster mk-standort" aria-labelledby="mk-standort-titel" id="mk-standort"></section>
    <section class="mk-ergebnis" aria-labelledby="mk-ergebnis-titel" id="mk-ergebnis" hidden>
      <div class="mk-ergebnis-kopf">
        <h2 id="mk-ergebnis-titel" tabindex="-1">Märkte im Umkreis</h2>
        <p class="mk-zahl" id="mk-zahl" role="status"></p>
      </div>
      <div class="mk-steuerung">
        <div class="mk-gruppe" role="group" aria-labelledby="mk-umkreis-name">
          <span class="mk-gruppe-name" id="mk-umkreis-name">Umkreis</span>
          <div class="chips">${UMKREISE.map((r) => html`<button type="button" class="chip" data-radius="${r}" aria-pressed="${String(wahl.radius === r)}">${r / 1000} km</button>`)}</div>
        </div>
        <div class="mk-gruppe" role="group" aria-labelledby="mk-filter-name">
          <span class="mk-gruppe-name" id="mk-filter-name">Nur zeigen</span>
          <div class="chips">
            <button type="button" class="chip" data-filter="nurOffen" aria-pressed="${String(wahl.nurOffen)}">${icon('uhr')} Jetzt geöffnet</button>
            <button type="button" class="chip" data-filter="nurDiscounter" aria-pressed="${String(wahl.nurDiscounter)}">${icon('euro')} Discounter</button>
          </div>
        </div>
        <div class="mk-gruppe">
          <label class="mk-gruppe-name" for="mk-sort">Sortieren</label>
          <select class="auswahl" id="mk-sort">
            <option value="entfernung">nach Entfernung</option>
            <option value="preis">nach Preis des Einkaufs</option>
          </select>
        </div>
      </div>
      <div id="mk-quellhinweis"></div>
      <div id="mk-preishinweis"></div>
      <div class="mk-raster">
        <div class="mk-kartenfeld" id="mk-karte"></div>
        <div id="mk-liste"></div>
      </div>
    </section>
    <p class="klein leise mk-quelle">Kartendaten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap-Mitwirkende<span class="nur-vorlesen"> (externe Seite)</span></a> (ODbL) · Ortssuche: Photon · Öffnungszeiten und Lage ohne Gewähr</p>
  </div>`;

  const $o = (sel) => $(sel, ort);

  // ───────── Standort ─────────
  function zeichneBeispiel() {
    $o('#mk-beispiel').innerHTML = beispiel ? html`<div class="hinweis hinweis--achtung mk-band">${icon('info')}<div>
      <p><strong>Beispiel:</strong> Plätzchenhausen ist eine erfundene Stadt. Märkte, Adressen und Öffnungszeiten sind Musterdaten – es geht keine Anfrage ins Netz.</p>
      <button type="button" class="knopf knopf--klein" data-tun="beispiel-ende">${icon('kreuz')} Beispiel beenden</button></div></div>` : '';
  }

  function zeichneStandort() {
    const el = $o('#mk-standort');
    if (standort && !aendern) {
      el.classList.add('mk-standort--kurz');
      el.innerHTML = html`<div class="mk-ort">
        <span class="mk-ort-symbol" aria-hidden="true">${icon('ort')}</span>
        <div class="mk-ort-text"><h2 id="mk-standort-titel" class="mk-ort-titel">Gesucht wird rund um</h2><p class="mk-ort-name">${standort.text}</p></div>
        <div class="mk-ort-tun">
          ${beispiel ? '' : html`<button type="button" class="knopf knopf--klein" data-tun="aendern">${icon('stift')} Anderer Ort</button>
          <button type="button" class="knopf knopf--klein knopf--leise" data-tun="loeschen">${icon('muell')} Standort löschen</button>`}
        </div></div>`;
      return;
    }
    el.classList.remove('mk-standort--kurz');
    el.innerHTML = html`<h2 id="mk-standort-titel">Wo möchtest du einkaufen?</h2>
      <div class="mk-wege">
        <div class="mk-weg">
          <h3 class="mk-weg-titel">${icon('navi')} Mit deinem Standort</h3>
          <p class="klein leise">Dein Browser fragt gleich um Erlaubnis. Die App rundet den Standort auf etwa 100 Meter und schickt ihn nur für die Suche an OpenStreetMap; gespeichert wird er nur hier im Browser.</p>
          <button type="button" class="knopf knopf--haupt" data-tun="standort">${icon('ziel')} Meinen Standort verwenden</button>
        </div>
        <div class="mk-weg">
          <h3 class="mk-weg-titel">${icon('suche')} Mit Ort oder Adresse</h3>
          <form class="mk-suche" data-suche novalidate>
            <label class="feld-name" for="mk-q">Ort, Postleitzahl oder Adresse</label>
            <div class="mk-suche-zeile">
              <input class="eingabe" id="mk-q" type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="z. B. 10115 oder Marktplatz 1, Musterstadt" aria-describedby="mk-q-meldung">
              <button type="submit" class="knopf">Suchen</button>
            </div>
            <p class="feld-fehler" id="mk-q-meldung" hidden></p>
          </form>
          <div id="mk-treffer"></div>
        </div>
      </div>
      <div class="mk-oder">
        ${standort ? html`<button type="button" class="knopf knopf--leise" data-tun="abbrechen">${icon('links')} Zurück zu „${standort.text}“</button>` : ''}
        <button type="button" class="knopf knopf--leise" data-tun="beispiel">${icon('karte')} Erst mal ein Beispiel ansehen</button>
      </div>
      <div id="mk-ortsmeldung" role="status"></div>`;
    zeichneTreffer();
  }

  function zeichneTreffer(laedt = false) {
    const el = $o('#mk-treffer');
    if (!el) return;
    if (laedt) { el.innerHTML = html`<p class="mk-laedt klein">${icon('sanduhr')} Suche läuft …</p>`; return; }
    if (!treffer) { el.innerHTML = ''; return; }
    el.innerHTML = treffer.length ? html`<p class="klein leise mk-treffer-kopf" id="mk-treffer-kopf">${treffer.length === 1 ? 'Ein Treffer' : `${treffer.length} Treffer`} – wähle den passenden Ort:</p>
      <ul class="mk-treffer" role="list" aria-labelledby="mk-treffer-kopf">${treffer.map((t, i) => html`<li><button type="button" class="mk-treffer-knopf" data-treffer="${i}">${icon('pin')}<span><strong>${t.text}</strong>${t.zusatz ? html`<small>${t.zusatz}</small>` : ''}</span></button></li>`)}</ul>`
      : html`<p class="klein mk-nichts">Dazu habe ich nichts gefunden. Versuch es mit der Postleitzahl oder nur dem Ortsnamen.</p>`;
  }

  function ortsmeldung(inhalt) { const el = $o('#mk-ortsmeldung'); if (el) el.innerHTML = inhalt || ''; }
  const ortsfehler = (titel, text) => ortsmeldung(html`<div class="hinweis hinweis--nein mk-meldung">${icon('warnung')}<div><p><strong>${titel}</strong></p><p>${text}</p></div></div>`);

  function standortSetzen(neu) {
    standort = neu;
    if (!beispiel) setzen('ort', { lat: neu.lat, lon: neu.lon, text: neu.text });
    aendern = false; treffer = null; auswahl = null;
    zeichneStandort();
    maerkteLaden({ fokus: true });
  }

  async function standortHolen(knopf) {
    if (!('geolocation' in navigator) || !window.isSecureContext) {
      ortsfehler('Standort nicht verfügbar', 'Dieser Browser kann deinen Standort hier nicht bestimmen (dafür braucht es eine sichere https-Verbindung). Gib stattdessen Ort oder Postleitzahl ein.');
      return;
    }
    knopf.disabled = true;
    const alt = knopf.innerHTML;
    knopf.innerHTML = html`${icon('sanduhr')} Standort wird bestimmt …`.toString();
    ansagen('Standort wird bestimmt.');
    const frage = (optionen) => new Promise((ja, nein) => navigator.geolocation.getCurrentPosition(ja, nein, optionen));
    let pos = null, grund = null;
    // Erst genau: draußen liefert das Satellitensignal in wenigen Sekunden einen Ort auf wenige Meter. Klappt das nicht
    // (drinnen, Gerät ohne GPS), reicht der grobe Ort aus WLAN und Funkzelle – so geht es am Handy wie am Rechner.
    try { pos = await frage({ enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }); } catch (e) { grund = e; }
    if (!pos && !(grund && grund.code === 1)) {
      try { pos = await frage({ enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60000 }); } catch (e) { grund = e; }
    }
    if (document.contains(knopf)) { knopf.disabled = false; knopf.innerHTML = alt; }
    if (weg) return;
    if (pos && pos.coords && Number.isFinite(pos.coords.latitude) && Number.isFinite(pos.coords.longitude)) {
      const genau = Number(pos.coords.accuracy);
      // drei Nachkommastellen ≈ 100 m – so stimmt „auf etwa 100 m“ auch für das, was im Browser gespeichert wird
      standortSetzen({ lat: runden(pos.coords.latitude, 3), lon: runden(pos.coords.longitude, 3),
        text: genau > 300 ? `Mein Standort (ungenau, auf etwa ${entfernungText(genau)})` : 'Mein Standort (auf etwa 100 m)' });
      return;
    }
    const code = grund && grund.code;
    if (code === 1) ortsfehler('Kein Zugriff auf den Standort', 'Du hast die Standortabfrage abgelehnt oder sie ist in den Browser-Einstellungen gesperrt. Das ist in Ordnung – gib einfach Ort oder Postleitzahl ein.');
    else if (code === 3) ortsfehler('Der Standort kam nicht rechtzeitig', 'Das Gerät hat zu lange gebraucht. Versuch es noch einmal oder gib Ort oder Postleitzahl ein.');
    else ortsfehler('Standort nicht ermittelbar', 'Das Gerät kennt seinen Standort gerade nicht (etwa ohne GPS oder WLAN). Gib Ort oder Postleitzahl ein.');
  }

  async function suchen(text) {
    const feld = $o('#mk-q'), meldung = $o('#mk-q-meldung');
    const q = text.trim();
    feld.removeAttribute('aria-invalid'); meldung.hidden = true;
    if (q.length < 2) { feld.setAttribute('aria-invalid', 'true'); meldung.textContent = 'Bitte gib mindestens zwei Zeichen ein, etwa eine Postleitzahl oder einen Ortsnamen.'; meldung.hidden = false; feld.focus(); return; }
    if (!(await einwilligen('karte'))) { ortsfehler(FEHLER.ohne.titel, 'Ohne Zustimmung sucht die App nicht bei Photon. Du kannst dir das Beispiel ansehen.'); return; }
    ortsmeldung('');
    zeichneTreffer(true);
    try {
      // Leichte Vorliebe für Treffer in Deutschland (fester Mittelpunkt, keine Nutzerdaten)
      const antwort = await holen('karte', `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=de&limit=5&lat=51.2&lon=10.4`, { zeit: 10000 });
      if (weg) return;
      treffer = photonAuswerten(antwort);
      zeichneTreffer();
      ansagen(treffer.length ? `${treffer.length} ${treffer.length === 1 ? 'Ort' : 'Orte'} gefunden.` : 'Kein Ort gefunden.');
    } catch (e) {
      if (weg) return;
      treffer = null; zeichneTreffer();
      const f = ORTSFEHLER[fehlerArt(e)];
      ortsfehler(f.titel, f.text);
    }
  }

  // ───────── Märkte laden ─────────
  async function preiseBerechnen() {
    const plan = lesen('plan') || [];
    if (!plan.length) { preise = { leer: true }; return; }
    try {
      const { vergleich } = await import('../rechnen/einkauf.js');
      const liste = vergleich(plan, { profil: lesen('profil'), vorrat: (lesen('liste') || {}).vorrat || {}, eigenePreise: lesen('preise') || {} });
      preise = new Map((liste || []).filter((e) => e && e.kette && typeof e.summe === 'number' && e.summe > 0).map((e) => [e.kette, e]));
      if (!preise.size) preise = null;
    } catch { preise = null; }       // Modul fehlt oder rechnet nicht: ohne Preis anzeigen
  }

  async function maerkteLaden({ fokus = false } = {}) {
    const nr = ++lauf;
    $o('#mk-ergebnis').hidden = false;
    fehler = null;
    if (beispiel) {
      maerkte = maerkteAusOverpass(beispielAntwort(wahl.radius), BEISPIEL_ORT);
      quelle = null;
      status = 'fertig';
    } else {
      const schluessel = `${runden(standort.lat)},${runden(standort.lon)},${wahl.radius}`;
      const alt = zwischenspeicher.get(schluessel);
      if (alt && Date.now() - alt.zeit < 10 * 60000) { maerkte = alt.maerkte; quelle = alt.quelle; status = 'fertig'; }
      else if (!erlaubt('karte')) { status = 'fehler'; fehler = 'ohne'; }
      else {
        status = 'laedt'; zeichneErgebnis();
        if (fokus) $o('#mk-ergebnis-titel').focus();
        try {
          const erg = await maerkteHolen(standort, wahl.radius);
          if (weg || nr !== lauf) return;
          maerkte = maerkteAusOverpass(erg.antwort, standort, { hoechstens: HOECHSTENS });
          quelle = erg.quelle;
          zwischenspeicher.set(schluessel, { zeit: Date.now(), maerkte, quelle });
          status = 'fertig';
        } catch (e) {
          if (weg || nr !== lauf) return;
          status = 'fehler';
          fehler = e && e.ohneZustimmung ? 'ohne' : typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'dienste';
        }
      }
    }
    if (status === 'fertig') await preiseBerechnen();
    if (weg || nr !== lauf) return;
    if (auswahl && !maerkte.some((m) => m.id === auswahl)) auswahl = null;
    zeichneErgebnis();
    if (fokus) $o('#mk-ergebnis-titel').focus();
    if (status === 'fertig') ansagen($o('#mk-zahl').textContent);
    else if (status === 'fehler') ansagen(FEHLER[fehler].titel, true);
  }

  // ───────── Ergebnis ─────────
  function liste() {
    const jetzt = new Date();
    let l = maerkte.map((m, i) => ({ ...m, nr: i + 1, status: m.oeffnung ? oeffnungStatus(m.oeffnung, jetzt) : null }));
    if (wahl.nurOffen) l = l.filter((m) => m.status && m.status.sicher && m.status.offen);
    if (wahl.nurDiscounter) l = l.filter((m) => m.art === 'Discounter');
    if (wahl.sortierung === 'preis' && preise instanceof Map) l.sort((a, b) => (summe(a) ?? Infinity) - (summe(b) ?? Infinity) || a.entfernung - b.entfernung);
    return l;
  }
  const summe = (m) => (preise instanceof Map && m.kette && preise.get(m.kette) ? preise.get(m.kette).summe : null);

  function oeffnungHtml(m) {
    const s = m.status;
    if (!s) return html`<span class="mk-offen-unbekannt">${m.ohneZeiten ? 'Öffnungszeiten gerade nicht abrufbar' : 'Öffnungszeiten nicht eingetragen'}</span>`;
    if (!s.sicher) return html`<span class="marke">${icon('info')} Öffnungszeiten</span> <span class="mk-original">${oeffnungDeutsch(m.oeffnung).join(' · ')}</span>`;
    const fei = s.feiertag ? html` <span class="klein leise">(Feiertag)</span>` : '';
    if (s.offen && s.bald) {
      const min = Math.max(1, Math.round((s.bis - new Date()) / 60000));
      return html`<span class="marke marke--achtung">${icon('uhr')} Schließt bald</span> <span>${s.text} – noch ${min} Min.</span>${fei}`;
    }
    if (s.offen) return html`<span class="marke marke--ok">${icon('haken')} Geöffnet</span> <span>${s.rund ? 'rund um die Uhr' : s.text.replace('geöffnet ', '')}</span>${fei}`;
    return html`<span class="marke marke--nein">${icon('kreuz')} Geschlossen</span> <span>${s.text.replace('geschlossen · ', '')}</span>${fei}`;
  }
  const statusKurz = (m) => (!m.status ? 'Öffnungszeiten unbekannt' : !m.status.sicher ? 'Öffnungszeiten siehe Liste' : m.status.text);
  const wegText = (m) => `${entfernungText(m.entfernung)} ${m.richtung.lage}`;

  function karteHtml(l) {
    const R = 100;
    const roh = l.map((m) => projizieren(standort, m, wahl.radius, R));
    const pos = entzerren(roh, 23, { grenze: 104 });
    const r = ringe(wahl.radius);
    const aktiv = l.some((m) => m.id === auswahl) ? auswahl : l[0] && l[0].id;
    const ringText = (m) => entfernungText(m).replace(',0 km', ' km');
    // Ringbeschriftung dorthin, wo am wenigsten Punkte liegen
    const winkel = [125, 145, 215, 235, 55, 305, 35, 325].map((w) => {
      const sx = Math.sin((w * Math.PI) / 180), sy = -Math.cos((w * Math.PI) / 180);
      const kosten = r.reduce((k, m) => { const rr = (m / wahl.radius) * R; return k + pos.filter((p) => Math.hypot(p.x - rr * sx, p.y - rr * sy) < 17).length; }, 0);
      return { sx, sy, kosten };
    }).sort((a, b) => a.kosten - b.kosten)[0];
    return html`<figure class="mk-karte">
      <svg class="mk-svg" viewBox="-126 -128 252 252" role="group" aria-labelledby="mk-karte-titel" aria-describedby="mk-karte-hilfe">
        <title id="mk-karte-titel">Umgebungskarte: Märkte rund um ${standort.text}</title>
        <g aria-hidden="true">
          <circle class="mk-k-grund" r="106"></circle>
          <line class="mk-k-achse" x1="0" y1="-106" x2="0" y2="106"></line>
          <line class="mk-k-achse" x1="-106" y1="0" x2="106" y2="0"></line>
          ${r.map((m) => html`<circle class="mk-k-ring" r="${((m / wahl.radius) * R).toFixed(2)}"></circle>`)}
          ${r.map((m) => { const rr = (m / wahl.radius) * R; return html`<text class="mk-k-ringtext" x="${(rr * winkel.sx).toFixed(1)}" y="${(rr * winkel.sy + 2.6).toFixed(1)}">${ringText(m)}</text>`; })}
          <path class="mk-k-nordpfeil" d="M0,-127 L5,-118 L0,-120.5 L-5,-118 Z"></path>
          <text class="mk-k-himmel mk-k-himmel--n" x="0" y="-108.5">N</text>
          <text class="mk-k-himmel" x="116" y="3.5">O</text>
          <text class="mk-k-himmel" x="0" y="121">S</text>
          <text class="mk-k-himmel" x="-116" y="3.5">W</text>
          <circle class="mk-k-ich-hof" r="10"></circle>
          <circle class="mk-k-ich" r="5"></circle>
        </g>
        <g class="mk-k-punkte" role="listbox" aria-label="Märkte auf der Karte, Nummern wie in der Liste" aria-orientation="vertical">
          ${l.map((m, i) => html`<g class="mk-k-markt${m.status && m.status.sicher && m.status.offen ? ' mk-k-offen' : ''}${m.id === auswahl ? ' mk-k-gewaehlt' : ''}" role="option"
              data-markt="${m.id}" tabindex="${m.id === aktiv ? '0' : '-1'}" aria-selected="${String(m.id === auswahl)}"
              aria-label="${m.nr}: ${m.name}, ${wegText(m)}, ${statusKurz(m)}" transform="translate(${pos[i].x.toFixed(1)} ${pos[i].y.toFixed(1)})">
            <circle class="mk-k-treff" r="15"></circle>
            <circle class="mk-k-fokus" r="15"></circle>
            <circle class="mk-k-punkt" r="10.5"></circle>
            <text class="mk-k-nr" y="0.5">${m.nr}</text>
          </g>`)}
        </g>
      </svg>
      <figcaption class="mk-legende">
        <span><svg viewBox="-8 -8 16 16" aria-hidden="true"><circle class="mk-k-ich-hof" r="7.5"></circle><circle class="mk-k-ich" r="4"></circle></svg> Dein Standort</span>
        <span><svg viewBox="-8 -8 16 16" aria-hidden="true"><g class="mk-k-offen"><circle class="mk-k-punkt" r="6.5"></circle></g></svg> jetzt geöffnet</span>
        <span><svg viewBox="-8 -8 16 16" aria-hidden="true"><circle class="mk-k-punkt" r="6.5"></circle></svg> geschlossen oder unklar</span>
        <span class="mk-legende-ringe">Ringe: ${r.map(ringText).join(' · ')} Luftlinie</span>
      </figcaption>
      <p class="nur-vorlesen" id="mk-karte-hilfe">Norden ist oben. Mit den Pfeiltasten wechselst du zwischen den Märkten, mit der Eingabetaste springst du zum Eintrag in der Liste.</p>
    </figure>
    <div class="mk-wahl" id="mk-wahl">${wahlHtml(l)}</div>`;
  }

  function wahlHtml(l = liste()) {
    const m = l.find((x) => x.id === auswahl);
    if (!m) return html`<p class="klein leise mk-wahl-leer">${icon('info')} Tipp auf einen Punkt – oder auf eine Nummer in der Liste –, um den Markt hervorzuheben.</p>`;
    return html`<span class="mk-nr mk-nr--fest" aria-hidden="true">${m.nr}</span>
      <div class="mk-wahl-text"><strong>${m.name}</strong><span class="klein leise">${wegText(m)} · ${statusKurz(m)}</span></div>
      <button type="button" class="knopf knopf--klein" data-springen="${m.id}">${icon('runter')} Zum Eintrag</button>`;
  }

  // Ist das der gewählte Markt? Über die OSM-Kennung (der Name trägt im Beispiel den Zusatz „(Beispiel)“), bei älteren Einträgen über Name und Lage.
  const istMeiner = (laden, m) => !!laden && typeof laden === 'object' && (laden.id
    ? laden.id === m.id && !!laden.beispiel === beispiel
    : laden.name === m.name && Math.abs(laden.lat - m.lat) < 1e-4);

  function marktHtml(m, guenstig, meiner) {
    const s = summe(m);
    const pressed = String(istMeiner(meiner, m));
    const zeilen = m.oeffnung && m.status && m.status.sicher ? oeffnungDeutsch(m.oeffnung) : [];
    return html`<li class="mk-markt${m.id === auswahl ? ' mk-markt--gewaehlt' : ''}" id="mk-m-${m.id}" data-markt-karte="${m.id}">
      <article class="mk-markt-karte" aria-labelledby="mk-mt-${m.id}">
        <div class="mk-markt-kopf">
          <button type="button" class="mk-nr" data-zeigen="${m.id}" aria-pressed="${String(m.id === auswahl)}" aria-label="Markt ${m.nr} auf der Karte hervorheben">${m.nr}</button>
          <div class="mk-markt-titel">
            <h3 id="mk-mt-${m.id}" tabindex="-1">${m.name}</h3>
            <p class="mk-markt-art">${m.kette ? `${KETTEN[m.kette].name} · ${m.art}` : 'anderer Markt'}${m.bio ? ' · Bio' : ''}</p>
          </div>
          <p class="mk-abstand"><span class="mk-pfeil" style="--dreh:${Math.round(m.peilung)}deg" aria-hidden="true">${NADEL}</span><span><b>${entfernungText(m.entfernung)}</b><span>${m.richtung.lage}</span></span></p>
        </div>
        <ul class="mk-fakten" role="list">
          <li>${icon('uhr')}<span>${oeffnungHtml(m)}</span></li>
          ${m.adresse ? html`<li>${icon('ort')}<span>${m.adresse}</span></li>` : ''}
          <li>${icon('navi')}<span>etwa ${fussweg(m.entfernung)} Min. zu Fuß <span class="leise">(geschätzt aus der Luftlinie)</span></span></li>
          ${m.rollstuhl ? html`<li>${icon('zugang')}<span>${ROLLSTUHL[m.rollstuhl]}</span></li>` : ''}
          ${preise instanceof Map ? (s != null
            ? html`<li class="mk-preis">${icon('euro')}<span>Dein Einkauf hier: <b>etwa ${geld(s)}</b> <span class="marke">Richtpreis</span>${guenstig ? html` <span class="marke marke--gold">${icon('stern')} am günstigsten</span>` : ''}</span></li>`
            : html`<li class="leise">${icon('euro')}<span>Für diesen Markt gibt es keinen Richtpreis.</span></li>`) : ''}
        </ul>
        ${zeilen.length > 1 ? html`<details class="klappe mk-zeiten"><summary><span>Alle Öffnungszeiten</span></summary><div class="klappe-inhalt"><ul class="mk-zeiten-liste" role="list">${zeilen.map((z) => html`<li>${z}</li>`)}</ul><p class="klein leise">Laut OpenStreetMap, ohne Gewähr.</p></div></details>` : ''}
        <div class="mk-markt-fuss">
          <button type="button" class="knopf knopf--klein${pressed === 'true' ? '' : ' knopf--haupt'}" data-laden="${m.id}" aria-pressed="${pressed}">${icon(pressed === 'true' ? 'haken' : 'korb')} ${pressed === 'true' ? 'Mein Markt' : 'Hier kaufe ich ein'}</button>
          ${beispiel ? html`<span class="klein leise mk-ohne-link">Links zu OpenStreetMap gibt es bei echten Märkten.</span>`
            : html`${extern(html`${icon('karte')} In OpenStreetMap ansehen`, osmLink(m))}${extern(html`${icon('navi')} Route in OpenStreetMap`, routeLink(standort, m))}${extern(html`${icon('navi')} Route in Google Maps`, googleRouteLink(m), 'google.com')}`}
        </div>
      </article>
    </li>`;
  }

  function zeichneErgebnis() {
    const sektion = $o('#mk-ergebnis');
    if (!standort || aendern && !maerkte.length && status === 'leer') { sektion.hidden = true; return; }
    sektion.hidden = false;
    const titel = $o('#mk-ergebnis-titel'), zahl = $o('#mk-zahl'), karte = $o('#mk-karte'), el = $o('#mk-liste'), hinweis = $o('#mk-preishinweis');
    titel.textContent = `Märkte im Umkreis von ${wahl.radius / 1000} km`;
    const sort = $o('#mk-sort');
    sort.value = wahl.sortierung;
    sort.querySelector('[value="preis"]').disabled = !(preise instanceof Map);
    if (!(preise instanceof Map) && wahl.sortierung === 'preis') { wahl.sortierung = 'entfernung'; sort.value = 'entfernung'; }
    hinweis.innerHTML = '';
    $o('#mk-quellhinweis').innerHTML = '';
    if (status === 'laedt') {
      zahl.textContent = 'Suche läuft …';
      karte.innerHTML = '';
      el.innerHTML = html`<div class="leer mk-laedt-gross">${icon('sanduhr')}<p>Ich frage OpenStreetMap nach Supermärkten im Umkreis von ${wahl.radius / 1000} km …</p></div>`;
      return;
    }
    if (status === 'fehler') {
      const f = FEHLER[fehler];
      zahl.textContent = '';
      karte.innerHTML = '';
      el.innerHTML = html`<div class="hinweis hinweis--${fehler === 'ohne' ? 'achtung' : 'nein'} mk-meldung">${icon('warnung')}<div>
        <p><strong>${f.titel}</strong></p><p>${f.text}</p>
        <div class="reihe reihe--eng"><button type="button" class="knopf knopf--haupt knopf--klein" data-tun="erneut">${icon('verlauf')} ${f.knopf}</button>
        ${fehler === 'dienste' ? html`${extern(html`${icon('karte')} Bei OpenStreetMap suchen`, osmSuchLink(standort))}${extern(html`${icon('karte')} In Google Maps suchen`, googleSuchLink(standort), 'google.com')}` : ''}
        <button type="button" class="knopf knopf--klein knopf--leise" data-tun="beispiel">${icon('karte')} Beispiel ansehen</button></div></div></div>`;
      return;
    }
    const alle = liste();
    const offen = maerkte.filter((m) => { const s = m.oeffnung && oeffnungStatus(m.oeffnung); return s && s.sicher && s.offen; }).length;
    if (!maerkte.length) {
      zahl.textContent = 'Keine Märkte gefunden.';
      karte.innerHTML = '';
      el.innerHTML = html`<div class="leer">${icon('markt')}<h3>Kein Supermarkt im Umkreis von ${wahl.radius / 1000} km</h3>
        <p>Jedenfalls keiner, den OpenStreetMap kennt. ${wahl.radius < 5000 ? 'Vergrößere den Umkreis oder such an einem anderen Ort.' : 'Such an einem anderen Ort.'}</p>
        ${wahl.radius < 5000 ? html`<button type="button" class="knopf knopf--haupt" data-radius="${UMKREISE.find((r) => r > wahl.radius)}">${icon('plus')} Auf ${UMKREISE.find((r) => r > wahl.radius) / 1000} km erweitern</button>` : ''}</div>`;
      return;
    }
    const ohneZeiten = maerkte.filter((m) => m.ohneZeiten).length;
    const anzahl = maerkte.length >= HOECHSTENS ? `Die ${maerkte.length} nächsten Märkte` : maerkte.length === 1 ? 'Ein Markt' : `${maerkte.length} Märkte`;
    zahl.textContent = `${anzahl}${ohneZeiten === maerkte.length ? '' : `, davon ${offen} jetzt geöffnet`}${alle.length < maerkte.length ? ` · ${alle.length} passen zum Filter` : ''}.`;
    if (quelle && quelle.art === 'ersatz') {
      const woher = `Der Kartendienst Overpass war gerade überlastet. Die Liste kommt deshalb aus der Ersatzsuche (Photon${quelle.zeiten ? ', Öffnungszeiten von Nominatim' : ''}) – es sind dieselben OpenStreetMap-Daten.`;
      $o('#mk-quellhinweis').innerHTML = ohneZeiten
        ? html`<div class="hinweis hinweis--achtung mk-quellhinweis">${icon('info')}<div><p>${woher} <strong>${ohneZeiten === maerkte.length ? 'Die Öffnungszeiten ließen sich gerade nicht abrufen.' : `Für ${ohneZeiten === 1 ? 'einen Markt' : `${ohneZeiten} Märkte`} ließen sich die Öffnungszeiten nicht abrufen.`}</strong></p>
          <button type="button" class="knopf knopf--klein" data-tun="erneut">${icon('verlauf')} Noch einmal versuchen</button></div></div>`
        : html`<p class="klein leise mk-preishinweis-leise">${icon('info')} ${woher}</p>`;
    }
    if (preise && preise.leer) hinweis.innerHTML = html`<p class="hinweis mk-preishinweis">${icon('info')}<span>Sobald Rezepte im <a href="#/plan">Backplan</a> stehen, siehst du bei jedem Markt, was dein Einkauf dort ungefähr kostet.</span></p>`;
    else if (preise instanceof Map) hinweis.innerHTML = html`<p class="klein leise mk-preishinweis-leise">${icon('info')} Preise sind Richtpreise für deinen Einkauf laut Backplan (günstigste Eigenmarken, Stand Dezember 2026). Im Laden kann es abweichen.</p>`;
    karte.innerHTML = alle.length ? karteHtml(alle) : '';
    if (!alle.length) {
      el.innerHTML = html`<div class="leer">${icon('filter')}<h3>Kein Markt passt zum Filter</h3><p>${wahl.nurOffen ? (ohneZeiten ? 'Ohne Öffnungszeiten lässt sich nicht sagen, wer gerade geöffnet hat. ' : 'Gerade hat keiner der Märkte geöffnet. ') : ''}Nimm einen Filter heraus, um alle zu sehen.</p>
        <button type="button" class="knopf knopf--haupt" data-tun="filter-weg">Alle Märkte zeigen</button></div>`;
      return;
    }
    const mitPreis = alle.map(summe).filter((x) => x != null);
    const billig = mitPreis.length > 1 ? Math.min(...mitPreis) : null;
    const meiner = (lesen('liste') || {}).laden || null;
    el.innerHTML = html`<ol class="mk-liste" role="list" aria-label="Märkte">${alle.map((m) => marktHtml(m, billig != null && summe(m) === billig, meiner))}</ol>`;
  }

  /** Neu zeichnen und den Fokus auf denselben Knopf zurücksetzen (sonst geht er beim Ersetzen verloren). */
  function mitFokus(fn) {
    const a = document.activeElement;
    const merk = a && ort.contains(a) ? ['data-laden', 'data-zeigen', 'data-markt', 'data-radius', 'data-filter'].find((x) => a.hasAttribute(x)) : null;
    const wert = merk ? a.getAttribute(merk) : null;
    fn();
    if (merk) { const neu = ort.querySelector(`[${merk}="${CSS.escape(wert)}"]`); if (neu) neu.focus({ preventScroll: true }); }
  }

  function auswaehlen(id, { karteZeigen = false } = {}) {
    auswahl = id;
    for (const g of $$('[data-markt]', ort)) {
      const ja = g.dataset.markt === id;
      g.setAttribute('aria-selected', String(ja)); g.setAttribute('tabindex', ja ? '0' : '-1'); g.classList.toggle('mk-k-gewaehlt', ja);
    }
    for (const li of $$('[data-markt-karte]', ort)) li.classList.toggle('mk-markt--gewaehlt', li.dataset.marktKarte === id);
    for (const b of $$('[data-zeigen]', ort)) b.setAttribute('aria-pressed', String(b.dataset.zeigen === id));
    const w = $o('#mk-wahl');
    if (w) w.innerHTML = wahlHtml();
    if (karteZeigen) {
      const k = $o('.mk-karte');
      if (k) {
        const r = k.getBoundingClientRect();
        if (r.bottom < 80 || r.top > window.innerHeight - 80) k.scrollIntoView({ block: 'nearest', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
      }
    }
  }

  function zumEintrag(id) {
    const h = $o(`#mk-mt-${CSS.escape(id)}`);
    if (!h) return;
    h.closest('li').scrollIntoView({ block: 'center', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
    h.focus({ preventScroll: true });
  }

  function hierKaufen(id) {
    const m = maerkte.find((x) => x.id === id);
    if (!m) return;
    const alt = (lesen('liste') || {}).laden;
    if (istMeiner(alt, m)) {
      setzen('liste.laden', null);
      melden(`${m.name} ist nicht mehr dein Markt.`);
      return;
    }
    const laden = { id: m.id, name: m.name, kette: m.kette, adresse: m.adresse, lat: runden(m.lat, 5), lon: runden(m.lon, 5) };
    if (beispiel) { laden.beispiel = true; laden.name = `${m.name} (Beispiel)`; }
    setzen('liste.laden', laden);
    if (m.kette) setzen('liste.markt', m.kette);
    const bisher = KETTEN[lesen('liste.markt')];
    melden(m.kette ? `${m.name} ist jetzt dein Markt – die Einkaufsliste rechnet mit ${KETTEN[m.kette].name}-Preisen.`
      : `${m.name} ist jetzt dein Markt. Dafür gibt es keine Richtpreise; die Liste rechnet weiter mit ${bisher ? bisher.name : 'dem bisherigen Markt'}.`,
    { aktion: { text: 'Zur Einkaufsliste', fn: () => { location.hash = '#/einkauf'; } } });
  }

  function beispielStarten() {
    beispiel = true; standort = BEISPIEL_ORT; aendern = false; treffer = null; auswahl = null;
    zeichneBeispiel(); zeichneStandort();
    maerkteLaden({ fokus: true });
  }
  function beispielBeenden() {
    beispiel = false; lauf++; standort = lesen('ort'); aendern = !standort; maerkte = []; status = 'leer'; auswahl = null;
    zeichneBeispiel(); zeichneStandort(); zeichneErgebnis();
    if (standort) maerkteLaden({ fokus: true }); else $o('#mk-standort-titel').focus();
    ansagen('Beispiel beendet.');
  }

  // ───────── Start ─────────
  zeichneBeispiel();
  zeichneStandort();
  if (standort) {
    if (beispiel || erlaubt('karte')) maerkteLaden();
    else { status = 'fehler'; fehler = 'ohne'; zeichneErgebnis(); }
  }

  const ab = [
    an(ort, 'click', '[data-tun]', async (e, b) => {
      const tun = b.dataset.tun;
      if (tun === 'standort') { if (await einwilligen('karte')) standortHolen(b); else ortsfehler(FEHLER.ohne.titel, 'Ohne Zustimmung fragt die App keine Kartendienste. Du kannst dir das Beispiel ansehen.'); }
      else if (tun === 'beispiel') beispielStarten();
      else if (tun === 'beispiel-ende') beispielBeenden();
      else if (tun === 'aendern') { aendern = true; treffer = null; zeichneStandort(); $o('#mk-q').focus(); }
      else if (tun === 'abbrechen') { aendern = false; zeichneStandort(); $o('#mk-standort-titel').focus(); }
      else if (tun === 'loeschen') {
        if (!(await fragen({ titel: 'Standort löschen?', text: 'Die App vergisst den gespeicherten Ort. Die Märkte verschwinden aus dieser Ansicht; dein gewählter Markt auf der Einkaufsliste bleibt.', ja: 'Löschen', gefahr: true }))) return;
        setzen('ort', null); standort = null; aendern = true; maerkte = []; status = 'leer'; auswahl = null; lauf++;
        zeichneStandort(); zeichneErgebnis(); $o('#mk-standort-titel').focus();
        melden('Standort gelöscht.');
      } else if (tun === 'erneut') {
        if (fehler === 'ohne' && !(await einwilligen('karte'))) return;
        if (!beispiel) { zwischenspeicher.clear(); overpassPause = 0; }     // ausdrücklich gewünscht: auch Overpass noch einmal fragen
        maerkteLaden({ fokus: true });
      } else if (tun === 'filter-weg') {
        wahl.nurOffen = false; wahl.nurDiscounter = false;
        for (const c of $$('[data-filter]', ort)) c.setAttribute('aria-pressed', 'false');
        zeichneErgebnis(); $o('#mk-ergebnis-titel').focus();
      }
    }),
    an(ort, 'submit', '[data-suche]', (e) => { e.preventDefault(); suchen($o('#mk-q').value); }),
    an(ort, 'click', '[data-treffer]', (e, b) => { const t = treffer[Number(b.dataset.treffer)]; if (t) standortSetzen({ lat: runden(t.lat, 4), lon: runden(t.lon, 4), text: t.zusatz ? `${t.text}, ${t.zusatz}` : t.text }); }),
    an(ort, 'click', '[data-radius]', (e, b) => {
      wahl.radius = Number(b.dataset.radius);
      for (const c of $$('.mk-steuerung [data-radius]', ort)) c.setAttribute('aria-pressed', String(Number(c.dataset.radius) === wahl.radius));
      maerkteLaden();
    }),
    an(ort, 'click', '[data-filter]', (e, b) => {
      const f = b.dataset.filter; wahl[f] = !wahl[f]; b.setAttribute('aria-pressed', String(wahl[f]));
      zeichneErgebnis(); ansagen($o('#mk-zahl').textContent);
    }),
    an(ort, 'change', '#mk-sort', (e, s) => { wahl.sortierung = s.value; zeichneErgebnis(); ansagen(s.value === 'preis' ? 'Sortiert nach Preis, günstigster Markt zuerst.' : 'Sortiert nach Entfernung, nächster Markt zuerst.'); }),
    an(ort, 'click', '[data-markt]', (e, g) => { auswaehlen(g.dataset.markt); g.focus({ preventScroll: true }); }),
    an(ort, 'focusin', '[data-markt]', (e, g) => { if (g.dataset.markt !== auswahl) auswaehlen(g.dataset.markt); }),
    an(ort, 'keydown', '[data-markt]', (e, g) => {
      const punkte = $$('[data-markt]', ort), i = punkte.indexOf(g), n = punkte.length;
      let ziel = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') ziel = punkte[(i + 1) % n];
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') ziel = punkte[(i - 1 + n) % n];
      else if (e.key === 'Home') ziel = punkte[0];
      else if (e.key === 'End') ziel = punkte[n - 1];
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); zumEintrag(g.dataset.markt); return; }
      if (ziel) { e.preventDefault(); auswaehlen(ziel.dataset.markt); ziel.focus(); }
    }),
    an(ort, 'click', '[data-zeigen]', (e, b) => { auswaehlen(b.dataset.zeigen, { karteZeigen: true }); ansagen(`Markt ${b.textContent.trim()} auf der Karte hervorgehoben.`); }),
    an(ort, 'click', '[data-springen]', (e, b) => zumEintrag(b.dataset.springen)),
    an(ort, 'click', '[data-markt-karte]', (e, li) => { if (e.target.closest('a, button, summary, details, input, select')) return; auswaehlen(li.dataset.marktKarte); }),
    an(ort, 'click', '[data-laden]', (e, b) => hierKaufen(b.dataset.laden)),
    abonnieren('liste', () => { if (status === 'fertig') mitFokus(zeichneErgebnis); }),
    abonnieren('plan', async () => { if (status !== 'fertig') return; await preiseBerechnen(); if (!weg) mitFokus(zeichneErgebnis); }),
    abonnieren('preise', async () => { if (status !== 'fertig') return; await preiseBerechnen(); if (!weg) mitFokus(zeichneErgebnis); }),
  ];
  return { titel: 'Märkte in der Nähe', aufraeumen: () => { weg = true; ab.forEach((f) => f()); } };
}
