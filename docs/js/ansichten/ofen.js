// Ofen & Wecker: alle Wecker auf einen Blick, neue stellen (auch passend zum Backplan), Weckton und Ofen einstellen.
// Dazu ein vernetzter Backofen als ehrlich gekennzeichnete Demo und der Weg zum Bräunungswächter.
import { html, roh, icon, an, $, melden, ansagen, fragen, stil } from '../kern/dom.js';
import { lesen, setzen, abonnieren } from '../kern/speicher.js';
import { REZEPT, REZEPTE } from '../daten/rezepte/index.js';
import { temperatur, backzeitText, dauer, zahl } from '../rechnen/mengen.js';
import { bewerten, ofenAnpassung, ofenZusatz } from '../rechnen/eignung.js';
import { farbeFuerStufe, rgbZuHex } from '../rechnen/braeunung.js';
import * as wecker from '../teile/wecker.js';

const SCHNELL = [3, 5, 8, 10, 12, 15, 30, 60];
const OFENART = { ober: 'Ober-/Unterhitze', umluft: 'Umluft', gas: 'Gasherd' };
const CHECKED = roh(' checked');
const AUS = roh(' disabled');
const ZEITRAFFER = 60;                 // Demo-Ofen: 1 Sekunde im Bild = 1 Minute im Ofen

const fahrenheit = (c) => Math.round((c * 9 / 5 + 32) / 5) * 5;
const grad = (c, g = lesen('einstellungen.grad')) => (g === 'F' ? `${fahrenheit(c)} °F` : `${Math.round(c)} °C`);
/** Gasherd-Stufe als Richtwert (deutsche Skala, wie in den Rezepten: 150 °C ≈ 1, 170 °C ≈ 2, 190 °C ≈ 3). */
function gasStufe(c) {
  const s = Math.max(1, Math.min(8, Math.round((1 + (c - 150) / 20) * 2) / 2));
  return Number.isInteger(s) ? String(s) : `${Math.floor(s)}–${Math.ceil(s)}`;
}
const zahlLesen = (w) => { const s = String(w ?? '').trim().replace(/\s/g, '').replace(',', '.'); return s === '' ? NaN : Number(s); };
/** Rezept zu einer Kennung – nur eigene Einträge („toString“ aus einer Sicherung ist kein Rezept). */
const rezeptVon = (id) => (typeof id === 'string' && Object.hasOwn(REZEPT, id) ? REZEPT[id] : null);
const artText = (w) => (w.art === 'kamera' ? 'Bräunungswächter' : w.art === 'backen' ? 'Backwecker' : 'Wecker');

// ───────── Zeichnungen ─────────
function herdSvg() {
  const kekse = [[92, 0], [134, 2], [176, 0], [218, 2], [113, 1], [155, 3], [197, 1]];
  return html`<svg class="of-herd" viewBox="0 0 320 300" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="of-licht-v" cx="50%" cy="18%" r="75%"><stop offset="0" stop-color="#ffe2a6" stop-opacity=".95"/><stop offset=".55" stop-color="#e9a457" stop-opacity=".45"/><stop offset="1" stop-color="#b8662b" stop-opacity="0"/></radialGradient>
      <radialGradient id="of-glut-v" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#ff7a2e" stop-opacity=".55"/><stop offset="1" stop-color="#ff7a2e" stop-opacity="0"/></radialGradient>
      <linearGradient id="of-glas-v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b120c"/><stop offset="1" stop-color="#0b0705"/></linearGradient>
    </defs>
    <ellipse class="of-h-boden" cx="160" cy="288" rx="138" ry="8"/>
    <rect class="of-h-gehaeuse" x="16" y="12" width="288" height="270" rx="20"/>
    <rect class="of-h-leiste" x="28" y="22" width="264" height="50" rx="12"/>
    <g class="of-h-knopf of-h-knopf--l"><circle cx="58" cy="47" r="15"/><line x1="58" y1="47" x2="58" y2="35"/></g>
    <g class="of-h-knopf of-h-knopf--r"><circle cx="262" cy="47" r="15"/><line x1="262" y1="47" x2="262" y2="35"/></g>
    <rect class="of-h-display" x="98" y="30" width="124" height="34" rx="7"/>
    <g class="of-h-modus">
      <g class="of-h-m of-h-m--ober"><line x1="108" y1="38" x2="124" y2="38"/><line x1="108" y1="56" x2="124" y2="56"/><rect x="108" y="38" width="16" height="18" rx="2" class="of-h-m-rahmen"/></g>
      <g class="of-h-m of-h-m--umluft"><circle cx="116" cy="47" r="8"/><path d="M116 47q-1-7 5-6M116 47q7 0 5 6M116 47q-6 4-9-2"/></g>
      <g class="of-h-m of-h-m--gas"><path d="M116 38c5 5 7 8 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 0 3 1 4 3 4-1-3-1-6 0-9z"/></g>
    </g>
    <text class="of-h-temp" x="176" y="53" text-anchor="middle">–</text>
    <circle class="of-h-heizpunkt" cx="211" cy="38" r="3"/>
    <g class="of-h-innen">
      <rect class="of-h-raum" x="40" y="84" width="240" height="180" rx="9"/>
      <rect class="of-h-glut" x="40" y="84" width="240" height="180" rx="9" fill="url(#of-glut-v)"/>
      <path class="of-h-heiz" d="M74 128h172M74 232h172"/>
      <g class="of-h-luefter"><circle cx="160" cy="150" r="24"/><path d="M160 150q-4-16 10-15M160 150q16-2 14 12M160 150q-2 16-15 11M160 150q-15 3-13-11"/></g>
      <path class="of-h-gitter" d="M48 206h224M48 160h224"/>
      <g class="of-h-blech"><path class="of-h-blech-platte" d="M66 196h188l10 12h-208z"/>
        ${kekse.map(([x, r], i) => html`<ellipse class="of-h-keks" cx="${x}" cy="${i > 3 ? 197 : 203}" rx="${17 - r * 0.4}" ry="5.5"/>`)}</g>
      <rect class="of-h-licht" x="40" y="84" width="240" height="180" rx="9" fill="url(#of-licht-v)"/>
    </g>
    <g class="of-h-tuer">
      <path class="of-h-tuerblatt" fill-rule="evenodd" d="M48 84h224a14 14 0 0 1 14 14v154a14 14 0 0 1-14 14h-224a14 14 0 0 1-14-14v-154a14 14 0 0 1 14-14z M70 118h180a9 9 0 0 1 9 9v104a9 9 0 0 1-9 9h-180a9 9 0 0 1-9-9v-104a9 9 0 0 1 9-9z"/>
      <rect class="of-h-glas" x="61" y="118" width="198" height="122" rx="9" fill="url(#of-glas-v)"/>
      <path class="of-h-spiegel" d="M84 122h30l-38 114h-14z"/>
      <rect class="of-h-griff" x="76" y="95" width="168" height="10" rx="5"/>
    </g>
  </svg>`;
}

function kurveSvg() {
  return html`<svg class="of-kurve" viewBox="0 0 320 150" role="img" aria-labelledby="of-kurve-text" focusable="false">
    <g class="of-k-achsen">
      <line x1="40" y1="12" x2="40" y2="122"/><line x1="40" y1="122" x2="312" y2="122"/>
      ${[0, 100, 200].map((c) => html`<line class="of-k-netz" x1="40" x2="312" y1="${122 - c * 0.44}" y2="${122 - c * 0.44}"/><text x="34" y="${126 - c * 0.44}" text-anchor="end">${c}°</text>`)}
      <text x="40" y="142" text-anchor="middle">0</text><text class="of-k-ende" x="312" y="142" text-anchor="end">12 Min.</text>
    </g>
    <line class="of-k-soll" x1="40" x2="312" y1="-10" y2="-10"/>
    <polyline class="of-k-linie" points=""/>
    <circle class="of-k-punkt" cx="-10" cy="-10" r="4"/>
  </svg>`;
}

export async function zeigen(ort) {
  await Promise.all([stil('wecker'), stil('ofen')]);
  const e = () => lesen('einstellungen');
  const mitOfen = REZEPTE.filter((r) => r.ofen);

  // ───────── Demo-Ofen: Zustand ─────────
  const demo = { zustand: 'aus', temp: 20, soll: 0, rezept: null, modus: 'ober', tuer: false, licht: false, heizt: false, t: 0, verlauf: [{ t: 0, temp: 20 }], weckerId: null, heissBei: null };
  let simUhr = null, gesendetUhr = null, weg = false;

  function planRezepte() {
    const ids = [...new Set((lesen('plan') || []).map((p) => p.rezept))];
    return ids.map(rezeptVon).filter(Boolean);
  }
  function startRezept() {
    const p = planRezepte().find((r) => r.ofen);
    return (p || REZEPT.vanillekipferl || mitOfen[0]).id;
  }
  demo.rezept = startRezept();

  // ───────── Gerüst ─────────
  ort.innerHTML = html`<div class="huelle of">
    <header class="of-kopf">
      <p class="vorzeile">Ofen &amp; Wecker</p>
      <h1 tabindex="-1">Wecker und Ofen</h1>
      <p class="of-einleitung">Alle Wecker an einem Ort, passende Back- und Kühlzeiten aus deinem Backplan, Weckton und Ofen nach deinem Geschmack – und ein Bräunungswächter, der für dich ins Ofenfenster schaut.</p>
      <nav class="of-sprung" aria-label="Auf dieser Seite">
        ${[['of-wecker-t', 'wecker', 'Wecker'], ['of-neu-t', 'plus', 'Neuer Wecker'], ['of-waechter-t', 'kamera', 'Bräunungswächter'], ['of-signal-t', 'glocke', 'Weckton'], ['of-mein-t', 'ofen', 'Mein Ofen'], ['of-demo-t', 'wlan', 'Demo-Ofen']]
          .map(([ziel, ic, text]) => html`<button type="button" class="chip" data-springe="${ziel}">${icon(ic)} ${text}</button>`)}
      </nav>
    </header>

    <div class="of-raster">
      <div class="of-haupt">
        <section class="of-block" aria-labelledby="of-wecker-t">
          <div class="of-block-kopf">
            <h2 id="of-wecker-t" tabindex="-1">Laufende Wecker <span class="of-anzahl" data-anzahl></span></h2>
            <button type="button" class="knopf knopf--klein knopf--gefahr" data-tun="alle-aus" hidden>${icon('stumm')} Alle aus</button>
          </div>
          <div data-liste></div>
        </section>

        <section class="of-block karte karte--polster" aria-labelledby="of-neu-t">
          <h2 id="of-neu-t" tabindex="-1">Neuen Wecker stellen</h2>
          <form class="of-form" data-form="neu" novalidate>
            <div class="feld"><label for="of-name">Name <span class="leise klein">(frei wählbar)</span></label>
              <input id="of-name" class="eingabe" maxlength="60" autocomplete="off" placeholder="z. B. Teig kühlen"></div>
            <div role="group" aria-labelledby="of-schnell-t" class="of-schnell-gruppe">
              <p class="feld-name" id="of-schnell-t">Schnellwahl <span class="leise klein">– startet sofort</span></p>
              <div class="chips">${SCHNELL.map((m) => html`<button type="button" class="chip of-schnell" data-schnell="${m}">${icon('wecker')} ${m} Min.</button>`)}</div>
            </div>
            <fieldset class="of-dauer">
              <legend class="feld-name">Eigene Dauer</legend>
              <div class="of-dauer-felder">
                <div class="feld"><label for="of-min">Minuten</label><input id="of-min" class="eingabe zahl" type="number" inputmode="numeric" min="0" max="600" step="1" value="10" aria-describedby="of-fehler"></div>
                <div class="feld"><label for="of-sek">Sekunden</label><input id="of-sek" class="eingabe zahl" type="number" inputmode="numeric" min="0" max="59" step="1" value="0" aria-describedby="of-fehler"></div>
                <button type="submit" class="knopf knopf--haupt of-stellen">${icon('wecker')} Wecker stellen</button>
              </div>
              <p class="feld-fehler" id="of-fehler" role="alert" hidden></p>
            </fieldset>
          </form>
          <h3 class="of-unter">Aus deinem Backplan</h3>
          <div data-vorschlaege></div>
        </section>
      </div>

      <div class="of-seite">
        <section class="of-block karte karte--polster of-waechter" aria-labelledby="of-waechter-t">
          <div class="of-waechter-kopf">${icon('kamera', 'icon--riesig')}<h2 id="of-waechter-t" tabindex="-1">Bräunungswächter</h2></div>
          <p>Die Kamera deines Handys, Tablets oder Laptops schaut durchs Ofenfenster und meldet sich, wenn die Plätzchen die Farbe aus dem Rezept haben.</p>
          <p class="of-privat">${icon('schloss')}<span>Kein Bild verlässt dein Gerät, nichts wird gespeichert.</span></p>
          <a class="knopf knopf--haupt knopf--block" href="#/ofen/kamera" data-waechter-link>${icon('auge')} Bräunungswächter öffnen</a>
          <p class="klein leise of-waechter-fuss">Ohne Kamera? Der Probelauf zeigt alles an einer gezeichneten Ofenszene.</p>
        </section>

        <section class="of-block karte karte--polster" aria-labelledby="of-signal-t">
          <h2 id="of-signal-t" tabindex="-1">Weckton und Signal</h2>
          <div data-signal></div>
        </section>
      </div>
    </div>

    <section class="of-block karte karte--polster of-mein" aria-labelledby="of-mein-t">
      <h2 id="of-mein-t" tabindex="-1">Mein Ofen</h2>
      <p class="leise of-mein-text">Danach richten sich Temperaturen, Backzeiten und die Zahl der Bleche in allen Rezepten.</p>
      <div class="of-mein-raster">
        <div class="stapel" data-mein></div>
        <div class="of-umrechnen" data-umrechnen></div>
      </div>
    </section>

    <section class="of-block of-demo" aria-labelledby="of-demo-t">
      <div class="of-block-kopf">
        <h2 id="of-demo-t" tabindex="-1">Vernetzter Backofen</h2>
        <span class="marke marke--achtung">${icon('info')} Demo</span>
      </div>
      <div class="hinweis hinweis--achtung of-demo-schild">${icon('warnung')}<p><strong>Nur eine Vorführung:</strong> Krümelwerk steuert keinen echten Ofen. Der gezeichnete Ofen zeigt, wie eine Fernbedienung aussehen könnte – Temperatur und Vorheizen sind gespielt (im Zeitraffer). Echt ist nur der Backwecker, den „Blech ist drin“ stellt.</p></div>
      <div class="of-demo-raster karte">
        <figure class="of-herd-bild" data-herd>
          <span class="of-demo-band" aria-hidden="true">Demo</span>
          ${herdSvg()}
          <figcaption class="nur-vorlesen" data-herd-text></figcaption>
        </figure>
        <div class="of-demo-steuer">
          <div class="feld"><label for="of-rezept">Rezept</label>
            <select id="of-rezept" class="auswahl" data-demo-rezept></select></div>
          <p class="of-demo-soll" data-demo-soll></p>
          <ol class="of-schritte" role="list" data-demo-schritte></ol>
          <p class="of-demo-temp zahl" aria-hidden="true" data-demo-temp></p>
          <p class="of-demo-status" role="status" data-demo-status></p>
          <figure class="of-kurve-huelle">
            ${kurveSvg()}
            <figcaption class="klein leise" id="of-kurve-text" data-kurve-text>Temperaturverlauf: noch keine Werte.</figcaption>
          </figure>
          <div class="of-demo-knoepfe" data-demo-knoepfe></div>
        </div>
      </div>
      <div class="of-fakten">
        <details class="klappe">
          <summary>Was vernetzte Öfen heute können</summary>
          <div class="klappe-inhalt">
            <ul class="of-liste">
              <li><strong>Fernbedienung über die App des Herstellers:</strong> Betriebsart und Temperatur wählen, Vorheizen starten, Restzeit sehen. Eine verbreitete Plattform meldet eigens, wenn das Vorheizen fertig ist.</li>
              <li><strong>Kamera im Garraum:</strong> Einzelne Oberklasse-Modelle zeigen ein Bild aus dem Ofen in der App – manche als Livebild, andere nur ein Foto pro Minute.</li>
              <li><strong>Bräunung erkennen:</strong> Ein Hersteller gibt an, dass sein Ofen den Bräunungsgrad in fünf Stufen erkennt und den Backvorgang dann beendet. Andere werben mit der Erkennung gängiger Gerichte.</li>
              <li><strong>Tür:</strong> Bei einer der Plattformen erfährt die App nur indirekt, dass die Tür offen ist – das laufende Programm pausiert.</li>
            </ul>
            <p class="klein leise">Stand Dezember 2026, nach Angaben der Hersteller und ihrer Entwickler-Dokumentationen; nicht unabhängig geprüft.</p>
          </div>
        </details>
        <details class="klappe">
          <summary>Warum Krümelwerk keinen echten Ofen ansteuert</summary>
          <div class="klappe-inhalt">
            <ul class="of-liste">
              <li><strong>Kein direkter Weg:</strong> Vernetzte Öfen lassen sich nicht aus dem Browser im Heimnetz ansprechen. Jeder Hersteller geht über seine eigene Cloud – mit Konto beim Hersteller, einer dort registrierten App und deiner Anmeldung, die den Zugriff erlaubt.</li>
              <li><strong>Krümelwerk hat keinen Server und keine Konten.</strong> Technisch ließe sich mindestens eine Plattform zwar aus dem Browser erreichen, aber dann lägen Zugangsschlüssel für deinen Ofen in der App, und Daten gingen an Dritte. Das passt nicht zu einer App, die alles bei dir lässt.</li>
              <li><strong>Kamerabilder sind verschlossen:</strong> Wo ein Ofen-Kamerabild über eine Schnittstelle überhaupt abrufbar ist, gibt es nur frühere Einzelbilder – und nur mit einer zusätzlichen Partnervereinbarung.</li>
              <li><strong>Andere Plattformen</strong> sind inzwischen kostenpflichtig oder beschreiben die Ofensteuerung nicht öffentlich.</li>
            </ul>
            <p>Deshalb schaut der <a href="#/ofen/kamera">Bräunungswächter</a> mit der Kamera deines eigenen Geräts – und rechnet alles dort.</p>
          </div>
        </details>
      </div>
    </section>
  </div>`;

  // ───────── Wecker ─────────
  let signatur = null;
  function weckerKarte(w) {
    const r = rezeptVon(w.rezept);
    const status = w.status === 'klingelt' ? ['nein', 'glocke', 'Zeit ist um'] : w.status === 'pause' ? ['achtung', 'pause', 'Angehalten'] : ['ok', 'start', 'Läuft'];
    return html`<li class="of-wecker karte" data-wid="${w.id}" data-status="${w.status}">
      <div class="of-w-uhr">${wecker.uhrSvg()}</div>
      <div class="of-w-text">
        <h3 class="of-w-name">${w.name}</h3>
        <p class="of-w-rest zahl" aria-hidden="true" data-rest></p>
        <p class="of-w-info"><span class="marke marke--${status[0]}">${icon(status[1])} ${status[2]}</span>
          <span class="nur-vorlesen" data-worte></span>
          <span class="leise">${artText(w)}${r ? html` · <a href="#/rezept/${r.id}">${r.name}</a>` : ''}</span></p>
      </div>
      <div class="of-w-knoepfe">
        ${w.status === 'klingelt'
          ? html`<button type="button" class="knopf knopf--haupt knopf--klein" data-tun="weg" data-id="${w.id}">${icon('stumm')} Ausschalten</button>`
          : html`<button type="button" class="knopf knopf--klein" data-tun="pause" data-id="${w.id}">${icon(w.status === 'pause' ? 'start' : 'pause')} ${w.status === 'pause' ? 'Weiter' : 'Pause'}</button>`}
        <button type="button" class="knopf knopf--klein" data-tun="plus" data-id="${w.id}" aria-label="Eine Minute mehr für ${w.name}">+ 1 Min.</button>
        ${w.status === 'klingelt' ? '' : html`<button type="button" class="knopf knopf--klein knopf--rund knopf--gefahr" data-tun="loeschen" data-id="${w.id}" aria-label="Wecker ${w.name} löschen">${icon('muell')}</button>`}
      </div>
    </li>`;
  }
  function listeZeichnen(l) {
    const ziel = $('[data-liste]', ort);
    const fokus = document.activeElement && ziel.contains(document.activeElement) ? { tun: document.activeElement.dataset.tun, id: document.activeElement.dataset.id } : null;
    ziel.innerHTML = l.length
      ? html`<ul class="of-wecker-liste" role="list">${l.map(weckerKarte)}</ul>`
      : html`<div class="leer of-leer">${wecker.uhrSvg('of-uhr-ruhe')}<h3>Gerade läuft kein Wecker</h3><p>Stell unten einen Wecker – oder starte im Rezept den Backwecker. Alle Wecker laufen weiter, auch wenn du die Seite wechselst.</p></div>`;
    if (!l.length) wecker.uhrStellen($('.uhr', ziel), null);
    $('[data-anzahl]', ort).textContent = l.length ? `(${l.length})` : '';
    $('[data-tun="alle-aus"]', ort).hidden = l.length < 2;
    if (fokus) {
      const neu = (fokus.id && ziel.querySelector(`[data-id="${fokus.id}"][data-tun="${fokus.tun}"]`)) || (fokus.id && ziel.querySelector(`[data-id="${fokus.id}"]`));
      if (neu) neu.focus(); else $('#of-wecker-t', ort).focus();
    }
  }
  let worteZeit = 0;
  function weckerTakt() {
    const l = wecker.liste();
    const sig = l.map((w) => `${w.id}:${w.status}:${w.name}`).join('|');
    if (sig !== signatur) { signatur = sig; listeZeichnen(l); vorschlaegeZeichnen(); }
    const worteNeu = Date.now() - worteZeit > 5000;
    if (worteNeu) worteZeit = Date.now();
    for (const w of l) {
      const el = ort.querySelector(`[data-wid="${w.id}"]`);
      if (!el) continue;
      const rest = w.status === 'klingelt' ? '0:00' : wecker.restText(w.rest);
      const z = $('[data-rest]', el);
      if (z.textContent !== rest) z.textContent = rest;
      wecker.uhrStellen($('.uhr', el), w);
      if (worteNeu || !$('[data-worte]', el).textContent) $('[data-worte]', el).textContent = w.status === 'klingelt' ? '' : `, ${wecker.restWorte(w.rest)}`;
    }
    demoWeckerPruefen(l);
  }

  // Vorschläge aus dem Backplan
  function vorschlaegeZeichnen() {
    const ziel = $('[data-vorschlaege]', ort);
    if (!ziel) return;
    const rz = planRezepte();
    if (!rz.length) {
      ziel.innerHTML = html`<p class="leise of-v-leer">${icon('plan')}<span>Leg Rezepte in den <a href="#/plan">Backplan</a> – dann stehen hier ihre Back-, Kühl- und Ruhezeiten als Wecker bereit.</span></p>`;
      return;
    }
    const laeuft = wecker.liste();
    // Ein Chip, dessen Wecker schon läuft, bleibt fokussierbar (aria-disabled statt disabled) – so verliert niemand nach dem Tippen den Fokus
    const ak = document.activeElement;
    const fokus = ak && ziel.contains(ak) && ak.dataset.vorschlag ? { r: ak.dataset.vorschlag, n: ak.dataset.name } : null;
    ziel.innerHTML = html`<ul class="of-vorschlaege" role="list">${rz.map((r) => {
      const posten = [
        ...(r.ofen ? [{ name: `${r.name} backen`, minuten: r.ofen.minuten[0], art: 'backen', text: `Backzeit · ${backzeitText(r)}`, ic: 'flamme' }] : []),
        ...r.schritte.filter((s) => s.timer).map((s) => ({ name: s.timer.name, minuten: s.timer.minuten, art: 'zeit', text: `${s.timer.name} · ${dauer(s.timer.minuten)}`, ic: 'sanduhr' })),
      ];
      return html`<li><p class="of-v-rezept"><a class="tippbar" href="#/rezept/${r.id}">${r.name}</a></p>
        <div class="of-v-knoepfe">${posten.map((p) => {
          const an_ = laeuft.some((w) => w.rezept === r.id && w.name === p.name);
          return html`<button type="button" class="chip of-v" data-vorschlag="${r.id}" data-name="${p.name}" data-minuten="${p.minuten}" data-art="${p.art}"${an_ ? roh(' aria-disabled="true"') : ''}>${icon(an_ ? 'haken' : p.ic)} ${p.text}${an_ ? html`<span class="nur-vorlesen"> (läuft schon)</span>` : ''}</button>`;
        })}</div></li>`;
    })}</ul>`;
    if (fokus) [...ziel.querySelectorAll('[data-vorschlag]')].find((b) => b.dataset.vorschlag === fokus.r && b.dataset.name === fokus.n)?.focus();
  }

  function weckerStellen({ name, minuten, rezept = null, art = 'zeit' }) {
    const id = wecker.stellen({ name, minuten, rezept, art, leise: true });
    if (!id) return;
    melden(`Wecker „${name}“ läuft: ${wecker.restText(minuten * 60000)}.`);
    weckerTakt();
  }

  // ───────── Weckton und Signal ─────────
  function signalZeichnen() {
    const x = e();
    $('[data-signal]', ort).innerHTML = html`
      <fieldset class="of-toene"><legend class="feld-name">Weckton</legend>
        ${Object.entries(wecker.WECKTOENE).map(([id, t]) => html`<div class="of-ton">
          <label class="kasten"><input type="radio" name="of-ton" value="${id}" data-einst="weckton"${x.weckton === id ? CHECKED : ''}><span>${t.name}</span></label>
          <button type="button" class="knopf knopf--klein knopf--leise" data-tun="probe" data-ton="${id}" aria-label="${t.name} probehören">${icon('laut')} Probe</button>
        </div>`)}
      </fieldset>
      <div class="feld of-laut">
        <label for="of-laut">Lautstärke <output class="zahl" for="of-laut" data-laut-zahl>${Math.round((x.lautstaerke ?? 0.8) * 100)} %</output></label>
        <input id="of-laut" class="regler" type="range" min="0" max="100" step="5" value="${Math.round((x.lautstaerke ?? 0.8) * 100)}" aria-valuetext="${Math.round((x.lautstaerke ?? 0.8) * 100)} Prozent" data-einst="lautstaerke">
      </div>
      <div class="of-schalter">
        <label class="schalter"><span class="schalter-text"><span>Ton</span><small>Wecker klingeln hörbar</small></span><input type="checkbox" role="switch" data-einst="ton"${x.ton ? CHECKED : ''}></label>
        <label class="schalter"><span class="schalter-text"><span>Vibration</span><small>auf Handys, die das können</small></span><input type="checkbox" role="switch" data-einst="haptik"${x.haptik ? CHECKED : ''}></label>
        <label class="schalter"><span class="schalter-text"><span>Ticken</span><small>leises Ticken, solange ein Wecker läuft</small></span><input type="checkbox" role="switch" data-einst="ticken"${x.ticken ? CHECKED : ''}></label>
      </div>`;
  }

  // ───────── Mein Ofen ─────────
  function meinZeichnen() {
    const x = e();
    const umluft = x.ofen === 'umluft';
    $('[data-mein]', ort).innerHTML = html`
      <fieldset class="of-wahl"><legend class="feld-name">Ofenart</legend>
        <div class="of-wahl-reihe">${Object.entries(OFENART).map(([id, name]) => html`<label class="kasten of-wahl-feld"><input type="radio" name="of-ofen" value="${id}" data-einst="ofen"${x.ofen === id ? CHECKED : ''}><span>${name}</span></label>`)}</div>
      </fieldset>
      <fieldset class="of-wahl"><legend class="feld-name">Temperatur in</legend>
        <div class="of-wahl-reihe">${[['C', 'Grad Celsius (°C)'], ['F', 'Grad Fahrenheit (°F)']].map(([id, name]) => html`<label class="kasten of-wahl-feld"><input type="radio" name="of-grad" value="${id}" data-einst="grad"${x.grad === id ? CHECKED : ''}><span>${name}</span></label>`)}</div>
      </fieldset>
      <div class="feld">
        <span class="feld-name" id="of-bleche-t">Bleche gleichzeitig bei Umluft</span>
        <div class="reihe">
          <div class="zaehler" role="group" aria-labelledby="of-bleche-t">
            <button type="button" data-bleche="-1" aria-label="Ein Blech weniger"${!umluft || x.blecheGleichzeitig <= 1 ? AUS : ''}>${icon('minus')}</button>
            <input type="number" inputmode="numeric" min="1" max="4" value="${x.blecheGleichzeitig}" aria-labelledby="of-bleche-t" data-einst="blecheGleichzeitig"${!umluft ? AUS : ''}>
            <button type="button" data-bleche="1" aria-label="Ein Blech mehr"${!umluft || x.blecheGleichzeitig >= 4 ? AUS : ''}>${icon('plus')}</button>
          </div>
          <span class="klein leise">${umluft ? 'nur bei Sorten, die das vertragen' : 'gilt nur, wenn du Umluft wählst'}</span>
        </div>
      </div>
      <div class="feld">
        <label for="of-strom">Strompreis in Euro je kWh</label>
        <input id="of-strom" class="eingabe of-strom zahl" inputmode="decimal" value="${zahl(x.strompreis, 2)}" data-einst="strompreis" aria-describedby="of-strom-hilfe">
        <p class="feld-hilfe" id="of-strom-hilfe">Für die Stromkosten beim Backen. Steht auf deiner Stromrechnung.</p>
      </div>
      <p class="of-beispiel">${icon('thermometer')}<span>So steht es dann im Rezept: <b>Vanillekipferl bei ${temperatur(REZEPT.vanillekipferl || mitOfen[0], { ofen: x.ofen, grad: x.grad })}</b></span></p>`;
  }
  let umrC = 175;
  function umrechnenZeichnen() {
    $('[data-umrechnen]', ort).innerHTML = html`
      <h3 class="of-unter">Umrechnen</h3>
      <div class="feld">
        <label for="of-umr">Ober-/Unterhitze: <output class="zahl" for="of-umr" data-umr-zahl>${umrC} °C</output></label>
        <input id="of-umr" class="regler" type="range" min="120" max="250" step="5" value="${umrC}" aria-valuetext="${umrC} Grad Celsius" data-umr>
      </div>
      <dl class="of-umr-werte" data-umr-werte></dl>
      <p class="klein leise">Richtwerte: Umluft braucht etwa 20 °C weniger. Gasherde unterscheiden sich – im Zweifel gilt die Anleitung deines Herds.</p>`;
    umrechnenWerte();
  }
  function umrechnenWerte() {
    const ziel = $('[data-umr-werte]', ort);
    if (!ziel) return;
    $('[data-umr-zahl]', ort).textContent = `${umrC} °C`;
    $('[data-umr]', ort)?.setAttribute('aria-valuetext', `${umrC} Grad Celsius`);
    ziel.innerHTML = html`
      <div><dt>${icon('ofen')} Ober-/Unterhitze</dt><dd class="zahl">${umrC} °C</dd></div>
      <div><dt>${icon('luefter')} Umluft</dt><dd class="zahl">${umrC - 20} °C</dd></div>
      <div><dt>${icon('flamme')} Gasherd</dt><dd class="zahl">Stufe ${gasStufe(umrC)}</dd></div>
      <div><dt>${icon('thermometer')} Fahrenheit</dt><dd class="zahl">${fahrenheit(umrC)} °F <small>(Umluft ${fahrenheit(umrC - 20)} °F)</small></dd></div>`;
  }

  // ───────── Demo-Ofen ─────────
  // Sind fürs Gesundheitsprofil Zutaten getauscht, backt das Rezept kühler – der Demo-Ofen bekommt dieselbe Temperatur wie Rezept und Backmodus
  const angepasst = (r, ofenart) => { const p = lesen('profil'); return p && (p.aktiv || []).length ? ofenAnpassung(r, bewerten(r, p).tausch, { ofen: ofenart, grad: e().grad }) : null; };
  const tempText = (r, ofenart) => { const o = angepasst(r, ofenart); return (o && o.neu) || temperatur(r, { ofen: ofenart, grad: e().grad }); };
  const sollTemp = (r) => (e().ofen === 'umluft' ? (r.ofen.umluft ?? r.ofen.ober - 20) : r.ofen.ober) - ((angepasst(r, e().ofen) || {}).grad || 0);
  function demoAuswahlZeichnen() {
    const plan = planRezepte().filter((r) => r.ofen);
    const rest = mitOfen.filter((r) => !plan.includes(r));
    const opt = (r) => html`<option value="${r.id}"${r.id === demo.rezept ? roh(' selected') : ''}>${r.name}</option>`;
    $('[data-demo-rezept]', ort).innerHTML = html`${plan.length ? html`<optgroup label="Aus deinem Backplan">${plan.map(opt)}</optgroup>` : ''}<optgroup label="${plan.length ? 'Weitere Rezepte' : 'Alle Rezepte'}">${rest.map(opt)}</optgroup>`;
  }
  const SCHRITTE = [['gesendet', 'senden', 'Programm gesendet'], ['heizt', 'flamme', 'Vorheizen'], ['heiss', 'thermometer', 'Ofen ist heiß'], ['backt', 'blech', 'Blech im Ofen']];
  function demoZeichnen() {
    const r = REZEPT[demo.rezept];
    const x = e();
    const aktiv = demo.zustand !== 'aus';
    $('[data-demo-soll]', ort).innerHTML = html`${icon('senden')}<span>Geht an den Ofen: <b>${tempText(r, aktiv ? demo.modus : x.ofen)}</b>${angepasst(r, aktiv ? demo.modus : x.ofen) ? ` (${ofenZusatz(angepasst(r, aktiv ? demo.modus : x.ofen))})` : ''}, ${r.ofen.schiene || 'mittlere Schiene'}, Backzeit ${backzeitText(r)}</span>`;
    const stufe = SCHRITTE.findIndex(([z]) => z === demo.zustand);
    $('[data-demo-schritte]', ort).innerHTML = html`${SCHRITTE.map(([z, ic, text], i) => html`<li class="of-schritt${i < stufe ? ' of-schritt--fertig' : ''}"${i === stufe ? roh(' aria-current="step"') : ''}>${icon(i < stufe ? 'haken' : ic)}<span>${text}${i < stufe ? html`<span class="nur-vorlesen"> – erledigt</span>` : ''}</span></li>`)}`;
    const heiss = demo.zustand === 'heiss' || demo.zustand === 'backt';
    // Gesperrte Knöpfe bleiben fokussierbar (aria-disabled): Wer gerade „An den Ofen senden“ gedrückt hat, behält den Fokus,
    // auch wenn der Knopf beim nächsten Zustand zu „Blech ist drin“ wird.
    const knoepfe = $('[data-demo-knoepfe]', ort);
    const ak = document.activeElement;
    const fokus = ak && knoepfe.contains(ak) ? ak.dataset.tun || 'kamera-link' : null;
    const gesperrt = (ja) => (ja ? roh(' aria-disabled="true"') : '');
    knoepfe.innerHTML = html`
      ${demo.zustand === 'aus' || demo.zustand === 'gesendet'
        ? html`<button type="button" class="knopf knopf--haupt" data-tun="senden"${gesperrt(demo.zustand === 'gesendet')}>${icon('senden')} An den Ofen senden</button>`
        : html`<button type="button" class="knopf knopf--haupt" data-tun="blech"${gesperrt(demo.zustand !== 'heiss')}>${icon('blech')} Blech ist drin</button>`}
      <button type="button" class="knopf" data-tun="tuer" aria-pressed="${demo.tuer}">${icon('tuer')} Tür ${demo.tuer ? 'schließen' : 'öffnen'}</button>
      <button type="button" class="knopf" data-tun="licht" aria-pressed="${demo.licht}">${icon('lampe')} Licht</button>
      <button type="button" class="knopf knopf--gefahr" data-tun="ofen-aus"${gesperrt(!aktiv)}>${icon('stopp')} Ausschalten</button>
      ${heiss ? html`<a class="knopf knopf--leise" href="#/ofen/kamera?rezept=${r.id}" data-tun="kamera-link">${icon('kamera')} Bräunung mit der Kamera beobachten</a>` : ''}`;
    if (fokus) (knoepfe.querySelector(`[data-tun="${fokus}"]`) || knoepfe.querySelector('[data-tun]')).focus();
    $('[data-demo-rezept]', ort).disabled = aktiv;
    herdStellen();
    demoText();
    tempZeigen();
  }
  function herdStellen() {
    const svg = $('.of-herd', ort);
    if (!svg) return;
    const r = REZEPT[demo.rezept];
    const aktiv = demo.zustand !== 'aus';
    svg.dataset.zustand = demo.zustand;
    svg.dataset.modus = aktiv ? demo.modus : 'keiner';
    svg.dataset.tuer = demo.tuer ? 'auf' : 'zu';
    svg.dataset.licht = demo.licht || (aktiv && demo.tuer) ? 'an' : 'aus';
    svg.dataset.heizt = demo.heizt ? 'ja' : 'nein';
    svg.dataset.blech = demo.zustand === 'backt' ? 'ja' : 'nein';
    const temp = $('.of-h-temp', svg);
    const t = aktiv || demo.temp > 30 ? `${e().grad === 'F' ? fahrenheit(demo.temp) : Math.round(demo.temp)}°` : '–';
    if (temp.textContent !== t) temp.textContent = t;
    const anteil = Math.max(0, Math.min(1, (demo.temp - 20) / 230));
    svg.style.setProperty('--of-glut', String(demo.heizt ? 0.35 + anteil * 0.65 : anteil * 0.5));
    svg.style.setProperty('--of-knopf-l', `${{ keiner: 0, ober: 60, umluft: 120, gas: 180 }[svg.dataset.modus] || 0}deg`);
    svg.style.setProperty('--of-knopf-r', `${aktiv ? Math.round((demo.soll - 50) * 1.2) : 0}deg`);
    // Plätzchen bräunen im Takt des echten Backweckers
    if (demo.zustand === 'backt' && r) {
      const w = wecker.liste().find((x) => x.id === demo.weckerId);
      const fortschritt = w ? 1 - (w.rest / w.dauer) : 1;
      const ziel = r.ofen.braeunung ? r.ofen.braeunung.stufe : 3;
      svg.style.setProperty('--of-keks', rgbZuHex(farbeFuerStufe(1 + (ziel - 1) * fortschritt)));
    } else svg.style.setProperty('--of-keks', rgbZuHex(farbeFuerStufe(1)));
  }
  function demoText() {
    const r = REZEPT[demo.rezept];
    const zustand = { aus: 'aus', gesendet: 'empfängt das Programm', heizt: 'heizt vor', heiss: 'ist heiß', backt: 'backt' }[demo.zustand];
    $('[data-herd-text]', ort).textContent = `Gezeichneter Demo-Ofen: ${zustand}, ${grad(demo.temp)}${demo.zustand !== 'aus' ? ` von ${grad(demo.soll)}, ${OFENART[demo.modus]}` : ''}. Tür ${demo.tuer ? 'offen' : 'zu'}, Licht ${demo.licht ? 'an' : 'aus'}${demo.zustand === 'backt' ? `, ${r.name} auf dem Blech` : ''}.`;
    const p = demo.verlauf;
    const ende = p[p.length - 1];
    const min = Math.round(ende.t / 60);
    $('[data-kurve-text]', ort).textContent = p.length < 2
      ? 'Temperaturverlauf: noch keine Werte. Zeitraffer: Eine Sekunde zeigt eine Minute im Ofen.'
      : `Temperaturverlauf im Zeitraffer: von ${grad(p[0].temp)} auf ${grad(ende.temp)} in ${min === 1 ? '1 Minute' : `${min} Minuten`}${demo.heissBei != null ? `; heiß nach ${Math.round(demo.heissBei / 60)} Minuten` : ''}${demo.soll ? `. Ziel: ${grad(demo.soll)}` : ''}.`;
  }
  function kurveStellen() {
    const svg = $('.of-kurve', ort);
    if (!svg) return;
    const p = demo.verlauf;
    const maxMin = Math.max(12, Math.ceil(p[p.length - 1].t / 60 / 4) * 4);
    const x = (t) => 40 + (t / 60 / maxMin) * 272;
    const y = (c) => 122 - Math.max(0, Math.min(250, c)) * 0.44;
    $('.of-k-linie', svg).setAttribute('points', p.map((q) => `${x(q.t).toFixed(1)},${y(q.temp).toFixed(1)}`).join(' '));
    const l = p[p.length - 1];
    const punkt = $('.of-k-punkt', svg);
    punkt.setAttribute('cx', x(l.t).toFixed(1)); punkt.setAttribute('cy', y(l.temp).toFixed(1));
    const soll = $('.of-k-soll', svg);
    const sy = demo.soll ? y(demo.soll) : -10;
    soll.setAttribute('y1', sy); soll.setAttribute('y2', sy);
    $('.of-k-ende', svg).textContent = `${maxMin} Min.`;
  }
  function status(text, { laut = false } = {}) {
    const el = $('[data-demo-status]', ort);
    if (el) el.textContent = text;
    if (laut) ansagen(text);
  }

  function simSchritt() {
    const dt = (100 / 1000) * ZEITRAFFER;        // Sekunden im Ofen je Takt
    const aktiv = demo.zustand === 'heizt' || demo.zustand === 'heiss' || demo.zustand === 'backt';
    if (aktiv) {
      if (demo.temp < demo.soll - 3) demo.heizt = true;
      else if (demo.temp > demo.soll + 2) demo.heizt = false;
    } else demo.heizt = false;
    const tau = demo.modus === 'umluft' ? 450 : 600;
    if (demo.heizt) demo.temp += (300 - demo.temp) * (1 - Math.exp(-dt / tau));
    demo.temp += (20 - demo.temp) * (1 - Math.exp(-dt / (demo.tuer ? 140 : 1800)));
    demo.t += dt;
    const letzter = demo.verlauf[demo.verlauf.length - 1];
    if (demo.t - letzter.t >= 8) demo.verlauf.push({ t: demo.t, temp: demo.temp });
    if (demo.verlauf.length > 600) demo.verlauf.splice(1, 1);
    if (demo.zustand === 'heizt' && demo.temp >= demo.soll - 1) heissMelden();
    if (demo.zustand === 'aus' && demo.temp < 25) { clearInterval(simUhr); simUhr = null; }
    herdStellen();
    kurveStellen();
    if (Math.round(demo.t) % 60 === 0) demoText();
    tempZeigen();
  }
  function tempZeigen() {
    const el = $('[data-demo-temp]', ort);
    if (!el) return;
    const t = demo.zustand === 'aus' && demo.temp < 25 ? '' : `${grad(demo.temp)}${demo.zustand !== 'aus' ? ` von ${grad(demo.soll)}` : ' – kühlt ab'}`;
    if (el.textContent !== t) el.textContent = t;
  }
  function simLaufen() { if (!simUhr) simUhr = setInterval(simSchritt, 100); }

  async function heissMelden() {
    demo.zustand = 'heiss';
    demo.heissBei = demo.t;
    demoZeichnen();
    const r = REZEPT[demo.rezept];
    status(`Der Demo-Ofen ist heiß: ${grad(demo.soll)} ${OFENART[demo.modus]}. Jetzt kann das Blech mit ${r.name} hinein.`, { laut: true });
    try {
      const k = await import('../teile/kruemel.js');
      if (!weg) k.sagen(`Der Ofen ist heiß. Jetzt kann das Blech mit ${r.name} hinein.`, { stimmung: 'jubelt', leise: true });
    } catch { /* Krümel ist gerade nicht da – die Ansage reicht */ }
  }
  function demoWeckerPruefen(l) {
    if (demo.zustand !== 'backt' || !demo.weckerId) return;
    const w = l.find((x) => x.id === demo.weckerId);
    if (!w) { demo.weckerId = null; status('Der Backwecker ist aus. Ofen ausschalten oder das nächste Blech hineinschieben.'); demo.zustand = 'heiss'; demoZeichnen(); }
  }

  function senden() {
    const r = REZEPT[demo.rezept];
    if (!r || !r.ofen) return;
    Object.assign(demo, { zustand: 'gesendet', modus: e().ofen, soll: sollTemp(r), t: 0, verlauf: [{ t: 0, temp: demo.temp }], heissBei: null, licht: true });
    demoZeichnen();
    status(`Gesendet: ${tempText(r, demo.modus)} für ${r.name}. Der Demo-Ofen bestätigt …`, { laut: true });
    kurveStellen();
    gesendetUhr = setTimeout(() => {
      demo.zustand = 'heizt';
      demoZeichnen();
      status(`Heizt vor auf ${grad(demo.soll)}.`, { laut: true });
      simLaufen();
    }, 1200);
  }
  function blechRein() {
    const r = REZEPT[demo.rezept];
    const id = wecker.stellen({ name: `${r.name} backen`, minuten: r.ofen.minuten[0], rezept: r.id, art: 'backen', leise: true });
    if (!id) return;
    demo.weckerId = id;
    demo.zustand = 'backt';
    if (demo.tuer) demo.tuer = false;
    demoZeichnen();
    status(`Blech ist drin. Der Backwecker ist echt und klingelt in ${dauer(r.ofen.minuten[0])} – sieh dann nach den Plätzchen.`, { laut: true });
    weckerTakt();
  }
  function ofenAus() {
    clearTimeout(gesendetUhr);
    demo.zustand = 'aus';
    demo.heizt = false;
    demo.weckerId = null;
    demoZeichnen();
    status('Der Demo-Ofen ist aus und kühlt ab. Ein laufender Backwecker läuft weiter.', { laut: true });
    simLaufen();
  }

  // ───────── Zeichnen und Ereignisse ─────────
  listeZeichnen(wecker.liste());
  signatur = wecker.liste().map((w) => `${w.id}:${w.status}:${w.name}`).join('|');
  vorschlaegeZeichnen();
  signalZeichnen();
  meinZeichnen();
  umrechnenZeichnen();
  demoAuswahlZeichnen();
  demoZeichnen();
  kurveStellen();
  status('Der Demo-Ofen ist aus. Wähle ein Rezept und sende es an den Ofen.');
  weckerTakt();

  const einstellung = (feld) => {
    const k = feld.dataset.einst;
    let wert;
    if (feld.type === 'checkbox') wert = feld.checked;
    else if (k === 'lautstaerke') wert = Number(feld.value) / 100;
    else if (k === 'blecheGleichzeitig') wert = Math.max(1, Math.min(4, Math.round(Number(feld.value) || 1)));
    else if (k === 'strompreis') {
      const n = zahlLesen(feld.value);
      const ok = Number.isFinite(n) && n >= 0.01 && n <= 2;      // dieselben Grenzen wie in den Einstellungen
      feld.setAttribute('aria-invalid', String(!ok));
      $('#of-strom-hilfe', ort).textContent = ok ? 'Für die Stromkosten beim Backen. Steht auf deiner Stromrechnung.' : 'Bitte einen Preis zwischen 0,01 und 2 Euro eingeben, z. B. 0,36.';
      if (!ok) return;
      wert = Math.round(n * 1000) / 1000;
    } else wert = feld.value;
    setzen(`einstellungen.${k}`, wert);
    if (k === 'ofen' || k === 'grad' || k === 'blecheGleichzeitig') {
      const fokus = { k, v: feld.value };
      meinZeichnen();
      const neu = ort.querySelector(`[data-einst="${fokus.k}"]${feld.type === 'radio' ? `[value="${fokus.v}"]` : ''}`);
      if (neu) neu.focus();
      if (k === 'ofen') ansagen(`Ofenart: ${OFENART[wert]}`);
      if (demo.zustand === 'aus') demoZeichnen();
    }
  };

  const ab = [
    wecker.beiAenderung(weckerTakt),
    abonnieren('plan', () => { vorschlaegeZeichnen(); if (demo.zustand === 'aus') { demoAuswahlZeichnen(); } }),
    an(ort, 'click', '[data-springe]', (ev, b) => {
      const h = document.getElementById(b.dataset.springe);
      if (h) { h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); }
    }),
    an(ort, 'click', '[data-schnell]', (ev, b) => {
      const m = Number(b.dataset.schnell);
      const name = $('#of-name', ort).value.trim() || `Wecker ${m} Min.`;
      weckerStellen({ name, minuten: m });
      $('#of-name', ort).value = '';
    }),
    an(ort, 'submit', '[data-form="neu"]', (ev) => {
      ev.preventDefault();
      const minF = $('#of-min', ort), sekF = $('#of-sek', ort), fehler = $('#of-fehler', ort);
      const m = zahlLesen(minF.value), s = zahlLesen(sekF.value || '0');
      const gesamt = (Number.isFinite(m) ? m : NaN) * 60 + (Number.isFinite(s) ? s : NaN);
      const ok = Number.isFinite(gesamt) && m >= 0 && s >= 0 && s < 60 && gesamt >= 1 && gesamt <= 600 * 60;
      minF.setAttribute('aria-invalid', String(!ok)); sekF.setAttribute('aria-invalid', String(!ok));
      fehler.hidden = ok;
      if (!ok) { fehler.textContent = 'Bitte eine Dauer zwischen 1 Sekunde und 600 Minuten eingeben (Sekunden 0 bis 59).'; minF.focus(); return; }
      const name = $('#of-name', ort).value.trim() || `Wecker ${wecker.restText(gesamt * 1000)}`;
      weckerStellen({ name, minuten: gesamt / 60 });
      $('#of-name', ort).value = '';
    }),
    an(ort, 'click', '[data-vorschlag]', (ev, b) => {
      if (b.getAttribute('aria-disabled') === 'true') { ansagen(`${b.dataset.name}: Dieser Wecker läuft schon.`); return; }
      weckerStellen({ name: b.dataset.name, minuten: Number(b.dataset.minuten), rezept: b.dataset.vorschlag, art: b.dataset.art });
    }),
    an(ort, 'click', '[data-tun]', async (ev, b) => {
      if (b.getAttribute('aria-disabled') === 'true') return;
      const tun = b.dataset.tun, id = b.dataset.id;
      const w = id ? wecker.liste().find((x) => x.id === id) : null;
      if (tun === 'pause' && w) { if (w.status === 'pause') wecker.fortsetzen(id); else wecker.pausieren(id); ansagen(`${w.name}: ${w.status === 'pause' ? 'läuft weiter' : 'angehalten'}`); weckerTakt(); }
      else if (tun === 'plus' && w) { wecker.verlaengern(id, 1); ansagen(`${w.name}: eine Minute mehr`); weckerTakt(); }
      else if (tun === 'weg' && w) { wecker.loeschen(id); ansagen(`${w.name} ist aus.`); }
      else if (tun === 'loeschen' && w) {
        if (await fragen({ titel: 'Wecker löschen?', text: `„${w.name}“ wird gelöscht – die Restzeit von ${wecker.restText(w.rest)} geht verloren.`, ja: 'Löschen', gefahr: true })) { wecker.loeschen(id); ansagen(`${w.name} gelöscht.`); }
      } else if (tun === 'alle-aus') {
        const l = wecker.liste();
        if (await fragen({ titel: 'Alle Wecker aus?', text: `Alle ${l.length} Wecker werden ausgeschaltet und gelöscht.`, ja: 'Alle aus', gefahr: true })) { wecker.alleAus(); wecker.liste().forEach((x) => wecker.loeschen(x.id)); ansagen('Alle Wecker sind aus.'); }
      } else if (tun === 'probe') wecker.tonProbe(b.dataset.ton);
      else if (tun === 'senden') { wecker.tonFreischalten(); senden(); }
      else if (tun === 'blech') blechRein();
      else if (tun === 'tuer') {
        demo.tuer = !demo.tuer; demoZeichnen(); simLaufen();
        status(demo.tuer ? (demo.zustand === 'aus' ? 'Ofentür offen.' : 'Ofentür offen – Wärme entweicht, die Temperatur sinkt.') : 'Ofentür geschlossen.', { laut: true });
        $('[data-tun="tuer"]', ort).focus();
      } else if (tun === 'licht') { demo.licht = !demo.licht; demoZeichnen(); status(demo.licht ? 'Ofenlicht an.' : 'Ofenlicht aus.', { laut: true }); $('[data-tun="licht"]', ort).focus(); }
      else if (tun === 'ofen-aus') { ofenAus(); $('[data-tun="senden"]', ort)?.focus(); }
    }),
    an(ort, 'click', '[data-bleche]', (ev, b) => {
      const neu = Math.max(1, Math.min(4, (e().blecheGleichzeitig || 2) + Number(b.dataset.bleche)));
      setzen('einstellungen.blecheGleichzeitig', neu);
      const richtung = b.dataset.bleche;
      meinZeichnen();
      const k = ort.querySelector(`[data-bleche="${richtung}"]`);
      (k && !k.disabled ? k : ort.querySelector('[data-einst="blecheGleichzeitig"]')).focus();
      ansagen(`${neu} ${neu === 1 ? 'Blech' : 'Bleche'} gleichzeitig`);
    }),
    an(ort, 'change', '[data-einst]', (ev, feld) => einstellung(feld)),
    an(ort, 'input', '[data-einst="lautstaerke"]', (ev, feld) => { $('[data-laut-zahl]', ort).textContent = `${feld.value} %`; feld.setAttribute('aria-valuetext', `${feld.value} Prozent`); }),
    an(ort, 'input', '[data-umr]', (ev, feld) => { umrC = Number(feld.value); umrechnenWerte(); }),
    an(ort, 'change', '[data-demo-rezept]', (ev, feld) => { demo.rezept = feld.value; demoZeichnen(); }),
  ];

  return {
    titel: 'Ofen & Wecker',
    aufraeumen: () => {
      weg = true;
      ab.forEach((f) => f());
      clearInterval(simUhr);
      clearTimeout(gesendetUhr);
    },
  };
}
