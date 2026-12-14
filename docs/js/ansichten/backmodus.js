// Backmodus: ein Schritt nach dem anderen, groß und ruhig. Krümel begleitet, Wecker und Vorlesen sind einen Fingertipp
// entfernt – und wer Teig an den Händen hat, sagt einfach „weiter“.
import { html, icon, an, $, melden, ansagen, stil } from '../kern/dom.js';
import { lesen, setzen, aendern, neueId } from '../kern/speicher.js';
import { erlaubt, einwilligen } from '../kern/extern.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { SCHRITTE, GERAETE } from '../daten/begriffe.js';
import { mengeTeile, textFuellen, backzeitText, dauer, zahl } from '../rechnen/mengen.js';
import { ordenStand, neuErreicht } from '../rechnen/orden.js';
import { rechnen, schrittHtml, gewaehlteMenge, stattText, blechWort, anpassungHtml, anpassungText, backTemperatur } from './rezept.js';
import { ofenZusatz } from '../rechnen/eignung.js';
import { figur } from '../teile/kruemel.js';
import { kuerzelAn, tipptText } from '../teile/tasten.js';
import * as wecker from '../teile/wecker.js';
import * as vorlesen from '../teile/vorlesen.js';

// Was Krümel sagt, wenn der Schritt keinen eigenen Tipp hat
const SPRUCH = {
  vorbereiten: 'Erst alles hinstellen, dann anfangen – so bleibt der Teig kühl und du entspannt.',
  kuehlen: 'Zeit für eine Pause. Stell den Wecker, ich passe auf.',
  ruhen: 'Jetzt arbeitet der Teig allein. Stell den Wecker, ich melde mich.',
  trocknen: 'Geduld gehört zum Rezept. Ich sage Bescheid, wenn es weitergeht.',
  backen: 'Bleib in der Nähe: Bei Plätzchen entscheidet die letzte Minute.',
  abkuehlen: 'Finger weg – sie sind noch heiß und brechen leicht.',
  verzieren: 'Jetzt darfst du dich austoben.',
  verpacken: 'Fast geschafft. Jede Sorte bekommt ihre eigene Dose.',
};
const BEFEHLE = [
  [/weiter|nächste|erledigt|fertig/, 'weiter'], [/zurück/, 'zurueck'], [/stop|ruhe|still|aufhören/, 'stopp'],
  [/vorlesen|lies|noch ?mal|wiederhol/, 'vorlesen'], [/wecker|timer|uhr/, 'wecker'],
];
// Solange vorgelesen wird, zählt nur ein Stopp als ganzes Wort – „Lass den Teig ruhen“ aus der eigenen Stimme soll nichts auslösen.
const STOPP_WORT = /(^|[^\p{L}])(stopp?|ruhe|still|aufhören)(?![\p{L}])/u;

/** Hört auf gesprochene Befehle; gibt { stopp } zurück oder null, wenn der Browser das nicht kann. */
function lauschen(beiBefehl, beiEnde) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const sr = new SR();
  let aktiv = true, pannen = 0;   // pannen: Fehler in Folge, ohne dass etwas verstanden wurde
  sr.lang = 'de-DE'; sr.continuous = true; sr.interimResults = false;
  sr.onresult = (e) => {
    pannen = 0;
    const text = e.results[e.results.length - 1][0].transcript.toLowerCase();
    // Während die Vorlesestimme spricht, die eigene Stimme nicht als Befehl verstehen – „stopp“ muss aber gerade dann wirken.
    if (vorlesen.spricht()) { if (STOPP_WORT.test(text)) beiBefehl('stopp'); return; }
    const treffer = BEFEHLE.find(([muster]) => muster.test(text));
    if (treffer) beiBefehl(treffer[1]);
  };
  sr.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') { aktiv = false; beiEnde(e.error); return; }
    // Ohne Netz würde die Erkennung sonst endlos neu starten: nach drei Fehlschlägen in Folge ist Schluss.
    if (e.error === 'network' && ++pannen >= 3) { aktiv = false; beiEnde('network'); }
  };
  sr.onend = () => { if (aktiv) { try { sr.start(); } catch { /* läuft schon */ } } };
  try { sr.start(); } catch { return null; }
  return { stopp() { aktiv = false; try { sr.stop(); } catch { /* war schon aus */ } } };
}

export async function zeigen(ort, { teile }) {
  const r = REZEPT[teile.id];
  if (!r) {
    ort.innerHTML = html`<div class="huelle abschnitt"><div class="leer">${icon('lupe')}<h1 tabindex="-1">Dieses Rezept gibt es nicht</h1><a class="knopf knopf--haupt" href="#/">Zu allen Rezepten</a></div></div>`;
    return { titel: 'Rezept nicht gefunden' };
  }
  await Promise.all([stil('kruemel'), stil('backmodus')]);
  document.body.classList.add('im-backmodus');

  const stueck = gewaehlteMenge(r);
  const d = rechnen(r, stueck);
  const n = r.schritte.length;
  const loeffel = d.e.loeffel !== false;
  const mitKruemel = lesen('einstellungen.kruemel') !== false;     // „Krümel zeigen“ aus → keine Figur, Tipps als schlichter Kasten
  const tippsAn = lesen('einstellungen.tipps') !== false;          // „Backtipps zeigen“ aus → Krümels allgemeine Sprüche entfallen
  const wort = blechWort(d.bleche);                                // „Blech“ oder bei Umluft mit mehreren Blechen „Durchgang“
  const haken = new Set();
  let blech = 1;                                                   // laufender Backdurchgang
  let eingetragen = false;
  let pos = -1;                                             // -1 = Vorbereitung, 0 … n-1 = Schritte, n = geschafft
  const alt = (lesen('backen') || {})[r.id];
  if (alt && alt.stueck === stueck && alt.schritt >= 0 && alt.schritt < n && Date.now() - alt.zeit < 24 * 3600e3) pos = alt.schritt;

  const menge = (p) => mengeTeile(p.z, p.menge, { mass: p.mass, loeffel, halb: p.halb });
  const weckerZu = (s) => {
    if (s.backen && r.ofen) return { name: `${r.name} backen${d.bleche.durchgaenge > 1 ? ` · ${wort} ${blech}` : ''}`, minuten: r.ofen.minuten[0], art: 'backen' };
    return s.timer ? { name: s.timer.name, minuten: s.timer.minuten, art: 'zeit' } : null;
  };
  const laufender = (w) => (w ? wecker.liste().find((x) => x.rezept === r.id && x.name === w.name) : null);

  function vorbereitung() {
    const gruppen = new Map();
    for (const p of d.zeilen) { if (!gruppen.has(p.gruppe)) gruppen.set(p.gruppe, []); gruppen.get(p.gruppe).push(p); }
    const b = d.bleche;
    return html`
      <p class="bm-art">${icon('liste')} Bevor es losgeht</p>
      <h1 tabindex="-1">Alles bereit?</h1>
      <p class="bm-text">Stell alles hin und hake ab, was bereitsteht. Danach führe ich dich in ${n} Schritten zu ${zahl(stueck)} Stück ${r.name}.</p>
      <div class="bm-zwei">
        <section aria-labelledby="bm-zt"><h2 id="bm-zt">Zutaten</h2>
          ${[...gruppen].map(([name, liste]) => html`${gruppen.size > 1 && name ? html`<h3 class="bm-gruppe">${name}</h3>` : ''}
            <ul class="bm-liste" role="list">${liste.map((p) => { const t = menge(p); const klein = [t.zusatz, stattText(p, d.e), p.hinweis].filter(Boolean); return html`<li><label><span class="kasten"><input type="checkbox" data-haken="${p.k}"${haken.has(p.k) ? html` checked` : ''}></span>
              <span><b>${t.zahl}</b> ${t.name}${p.getauscht ? html` <span class="marke marke--info">getauscht</span>` : ''}${klein.length ? html`<small>${klein.join(' · ')}</small>` : ''}</span></label></li>`; })}</ul>`)}
        </section>
        <section aria-labelledby="bm-gr"><h2 id="bm-gr">Geräte</h2>
          <ul class="bm-chips" role="list">${r.geraete.map((g) => html`<li class="marke">${(GERAETE[g] || { name: g }).name}</li>`)}</ul>
          <h2 style="margin-top:var(--s5)">Zeitplan</h2>
          <ul class="bm-zeiten" role="list">
            <li>${icon('haende')} <b>${dauer(r.zeiten.arbeit)}</b> Handarbeit</li>
            ${r.zeiten.ruhe ? html`<li>${icon('sanduhr')} <b>${dauer(r.zeiten.ruhe)}</b> Ruhen und Kühlen</li>` : ''}
            ${r.ofen ? html`<li>${icon('flamme')} <b>${dauer(b.minuten)}</b> im Ofen${b.durchgaenge > 1 ? html` (${zahl(b.bleche)} Bleche in ${zahl(b.durchgaenge)} Durchgängen)` : ''}</li>` : ''}
          </ul>
        </section>
      </div>
      ${kruemelHtml('Fehlt etwas? Dann setz es auf die Einkaufsliste – oder tipp mich an, wenn alles bereitsteht.')}`;
  }

  function kruemelHtml(text, tipp = false) {
    if (!text) return '';
    // Ohne Krümel bleibt der Tipp aus dem Rezept als schlichter Kasten stehen; was nur Krümel sagt, entfällt.
    if (!mitKruemel) return tipp ? html`<div class="merk merk--tipp">${icon('lampe')}<p><strong>Tipp:</strong> ${text}</p></div>` : '';
    return html`<aside class="bm-kruemel" aria-label="${tipp ? 'Krümels Tipp' : 'Krümel sagt'}">
      <button type="button" class="bm-figur" data-tun="weiter" tabindex="-1" aria-hidden="true">${figur()}</button>
      <div class="bm-blase"><p>${tipp ? html`<strong>Krümels Tipp:</strong> ` : ''}${text}</p></div>
    </aside>`;
  }

  function weckerHtml(s) {
    const w = weckerZu(s);
    if (!w) return '';
    const lauf = laufender(w);
    if (lauf) return html`<button type="button" class="bm-lauf" data-tun="wecker-zeigen" data-id="${lauf.id}">${wecker.uhrSvg('')}
      <span><b class="zahl" data-rest>${wecker.restText(lauf.rest)}</b><small>${lauf.name} – antippen für Pause oder Zugabe</small></span></button>`;
    return html`<button type="button" class="knopf knopf--gold knopf--gross bm-weckerknopf" data-tun="wecker">${icon('wecker')} ${s.backen ? 'Backwecker' : 'Wecker'} stellen: ${dauer(w.minuten)}</button>`;
  }

  function schritt(i) {
    const s = r.schritte[i];
    const art = SCHRITTE[s.art] || { name: s.art, icon: 'plaetzchen' };
    const nimm = (s.nimm || []).map((k) => d.zeilen.find((p) => p.k === k)).filter(Boolean);
    const b = d.bleche;
    return html`
      <p class="bm-art">${icon(art.icon)} ${art.name}${s.minuten ? html` · etwa ${dauer(s.minuten)}` : ''}</p>
      <h1 tabindex="-1"><span class="nur-vorlesen">Schritt ${i + 1} von ${n}: </span>${s.titel}</h1>
      <p class="bm-text">${schrittHtml(s.text, r, d.kontext)}</p>
      ${anpassungHtml(d.anpassungen[i])}
      ${s.backen && r.ofen ? html`<div class="bm-ofen">
        <div>${icon('thermometer')}<span><b>${backTemperatur(r, d)}</b><small>${d.ofenNeu ? `${ofenZusatz(d.ofenNeu)} · ` : ''}${r.ofen.schiene || 'mittlere Schiene'}</small></span></div>
        <div>${icon('timer')}<span><b>${backzeitText(r)}</b><small>je Blech</small></span></div>
        ${b.durchgaenge > 1 ? html`<div>${icon('schichten')}<span><b>${wort} ${blech} von ${zahl(b.durchgaenge)}</b>${b.parallel > 1 ? html`<small>je ${zahl(b.parallel)} Bleche zugleich</small>` : ''}<small>${blech < b.durchgaenge ? html`<button type="button" class="bm-link" data-tun="blech">${b.parallel > 1 ? 'Nächste Bleche einschieben' : 'Nächstes Blech einschieben'}</button>` : b.parallel > 1 ? 'der letzte' : 'das letzte'}</small></span></div>` : ''}
      </div>
      ${r.ofen.braeunung && r.ofen.braeunung.text ? html`<p class="bm-fertigwenn">${icon('auge')}<span><strong>Fertig, wenn:</strong> ${r.ofen.braeunung.text}</span></p>` : ''}
      <p class="bm-waechter"><a class="knopf knopf--klein knopf--leise" href="#/ofen/kamera?rezept=${r.id}">${icon('kamera')} Bräunungswächter: Die Kamera schaut mit in den Ofen</a></p>` : ''}
      ${nimm.length ? html`<div class="bm-nimm"><h2>Das brauchst du jetzt</h2>
        <ul class="bm-chips" role="list">${nimm.map((p) => { const t = menge(p); const teilweise = s.text.includes(`{${p.k}*`); return html`<li class="marke">${teilweise ? html`${t.name} <span class="leise">(ein Teil)</span>` : html`<b>${t.zahl}</b> ${t.name}`}</li>`; })}</ul></div>` : ''}
      <div class="bm-wecker">${weckerHtml(s)}</div>
      ${s.warnung ? html`<div class="merk merk--warnung">${icon('warnung')}<p><strong>Achtung:</strong> ${s.warnung}</p></div>` : ''}
      ${kruemelHtml(s.tipp || (tippsAn && SPRUCH[s.art]) || 'Tipp mich an, wenn du so weit bist.', !!s.tipp)}`;
  }

  function geschafft() {
    const l = r.lagerung;
    const haltbar = l.tage >= 14 ? `${Math.round(l.tage / 7)} Wochen` : `${l.tage} Tage`;
    return html`<div class="bm-geschafft">
      <div class="bm-konfetti" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => html`<i style="--i:${i}"></i>`)}</div>
      ${mitKruemel ? html`<div class="bm-gross" data-stimmung="jubelt">${figur()}</div>` : ''}
      <p class="bm-art">${icon('feier')} Geschafft</p>
      <h1 tabindex="-1">${zahl(stueck)} Stück ${r.name} – ${r.ofen ? 'selbst gebacken' : 'selbst gemacht'}</h1>
      <p class="bm-text">Lass sie vollständig auskühlen, bevor sie in die Dose kommen. ${l.ort} So halten sie etwa ${haltbar}${l.reife ? ` und schmecken nach ${l.reife === 1 ? 'einem Tag' : `${l.reife} Tagen`} Ruhe am besten` : ''}.</p>
      <div class="bm-orden" id="bm-orden" hidden></div>
      <div class="reihe" style="justify-content:center">
        <button type="button" class="knopf knopf--haupt knopf--gross" data-tun="tagebuch">${icon('buch')} Ins Backtagebuch eintragen</button>
        <a class="knopf knopf--gross" href="#/rezept/${r.id}">Zurück zum Rezept</a>
        <a class="knopf knopf--gross" href="#/">Noch eine Sorte</a>
      </div></div>`;
  }

  function zeichne({ fokus = true } = {}) {
    const stand = Math.max(0, Math.min(n, pos + (pos < n ? 0 : 1)));
    const wo = pos < 0 ? 'Vorbereitung' : pos >= n ? 'Fertig' : `Schritt ${pos + 1} von ${n}`;
    ort.innerHTML = html`<div class="bm" data-stimmung="ruhig">
      <header class="bm-kopf">
        <a class="knopf knopf--rund knopf--leise" href="#/rezept/${r.id}" aria-label="Backmodus verlassen, zurück zum Rezept">${icon('kreuz')}</a>
        <div class="bm-wo"><p class="bm-rezept"><b>${wo}</b> · ${r.name}, ${zahl(stueck)} Stück</p>
          <div class="bm-balken" role="progressbar" aria-label="Fortschritt im Rezept" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${stand}" aria-valuetext="${wo}"><i style="width:${(stand / n) * 100}%"></i></div></div>
        <div class="bm-werkzeug">
          ${window.SpeechRecognition || window.webkitSpeechRecognition ? html`<button type="button" class="knopf knopf--rund" data-tun="sprache" aria-pressed="${!!ohr}" aria-label="Sprachbefehle: weiter, zurück, vorlesen, Wecker">${icon('mikro')}</button>` : ''}
          <button type="button" class="knopf knopf--rund" data-tun="vorlesen" aria-pressed="false" aria-label="Diesen Schritt vorlesen">${icon('laut')}</button>
        </div>
      </header>
      <div class="bm-buehne">${pos < 0 ? vorbereitung() : pos >= n ? geschafft() : schritt(pos)}</div>
      ${pos >= n ? '' : html`<div class="bm-fuss">
        ${pos < 0 ? html`<a class="knopf knopf--gross" href="#/rezept/${r.id}">Zum Rezept</a>` : html`<button type="button" class="knopf knopf--gross" data-tun="zurueck">${icon('links')} <span>Zurück</span></button>`}
        <button type="button" class="knopf knopf--haupt knopf--gross" data-tun="weiter">${pos < 0 ? 'Los geht’s' : pos === n - 1 ? 'Fertig' : 'Weiter'} ${icon('rechts')}</button>
      </div>`}
    </div>`;
    uhrTakt();
    if (fokus) { const h = $('h1', ort); if (h) h.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }
  }

  function gehe(neu, { ansage = true } = {}) {
    pos = Math.max(-1, Math.min(n, neu));
    vorlesen.stopp();
    if (pos >= 0 && pos < n) setzen('backen', { ...(lesen('backen') || {}), [r.id]: { schritt: pos, stueck, zeit: Date.now() } });
    if (pos >= n) { const b = { ...(lesen('backen') || {}) }; delete b[r.id]; setzen('backen', b); }
    zeichne();
    if (ansage) ansagen(pos < 0 ? 'Vorbereitung' : pos >= n ? 'Geschafft! Alle Schritte sind erledigt.' : `Schritt ${pos + 1} von ${n}: ${r.schritte[pos].titel}`);
    if (lesen('einstellungen.vorlesen').auto && pos < n) vortragen();
  }

  const vortrag = () => {
    if (pos < 0) return ['Alles bereit? Du brauchst:', ...d.zeilen.map((p) => { const t = mengeTeile(p.z, p.menge, { mass: p.mass, loeffel, lang: true }); return `${t.zahl} ${t.name}.`; })];
    if (pos >= n) return [`Geschafft. ${zahl(stueck)} Stück ${r.name} sind fertig.`];
    const s = r.schritte[pos];
    return [`Schritt ${pos + 1} von ${n}: ${s.titel}.`, textFuellen(s.text, r, d.kontext), anpassungText(d.anpassungen[pos]).trim(), s.tipp ? `Tipp: ${s.tipp}` : '', s.warnung ? `Achtung: ${s.warnung}` : ''].filter(Boolean);
  };
  const vortragen = () => vorlesen.umschalten(vortrag(), { knopf: $('[data-tun="vorlesen"]', ort) });

  function weckerStellen() {
    const s = r.schritte[pos];
    const w = s && weckerZu(s);
    if (!w) return melden('In diesem Schritt braucht es keinen Wecker.');
    if (laufender(w)) return melden('Der Wecker für diesen Schritt läuft schon.');
    wecker.stellen({ name: w.name, minuten: w.minuten, rezept: r.id, art: w.art, leise: true });
    ansagen(`Wecker gestellt: ${w.name}, ${dauer(w.minuten)}.`);
    weckerNeu(s);
    uhrTakt();
  }
  // Weckerbereich neu zeichnen; stand der Fokus darin, wandert er auf den neuen Knopf statt ins Leere (an den Seitenanfang).
  function weckerNeu(s) {
    const bereich = $('.bm-wecker', ort);
    if (!bereich) return;
    const hatteFokus = bereich.contains(document.activeElement);
    bereich.innerHTML = weckerHtml(s);
    if (hatteFokus) { const k = $('button', bereich) || $('h1', ort); if (k) k.focus(); }
  }

  // Restzeit im Schritt mitlaufen lassen
  function uhrTakt() {
    const knopf = $('.bm-lauf', ort);
    if (!knopf) return;
    const w = wecker.liste().find((x) => x.id === knopf.dataset.id);
    if (!w) { if (pos >= 0 && pos < n) weckerNeu(r.schritte[pos]); return; }
    $('[data-rest]', knopf).textContent = w.status === 'klingelt' ? 'Zeit ist um' : wecker.restText(w.rest);
    wecker.uhrStellen($('.uhr', knopf), w);
  }
  const takt = setInterval(uhrTakt, 500);

  // Sprachbefehle
  let ohr = null;
  const befehl = (was) => {
    if (was === 'weiter') gehe(pos + 1);
    else if (was === 'zurueck') gehe(pos - 1);
    else if (was === 'stopp') vorlesen.stopp();
    else if (was === 'vorlesen') vortragen();
    else if (was === 'wecker') weckerStellen();
  };
  const ohrAus = (grund) => {
    ohr = null;
    const k = $('[data-tun="sprache"]', ort);
    if (k) k.setAttribute('aria-pressed', 'false');
    melden(grund === 'network' ? 'Die Spracherkennung ist gerade nicht erreichbar – Sprachbefehle sind aus.' : 'Das Mikrofon ist nicht freigegeben – Sprachbefehle bleiben aus.');
  };
  async function spracheSchalten(knopf) {
    if (ohr) { ohr.stopp(); ohr = null; setzen('einstellungen.sprachbefehle', false); if (knopf) knopf.setAttribute('aria-pressed', 'false'); return melden('Sprachbefehle sind aus.'); }
    if (!(await einwilligen('sprache')) || weg) return;
    ohr = lauschen(befehl, ohrAus);
    if (!ohr) return melden('Dieser Browser versteht keine Sprachbefehle.');
    setzen('einstellungen.sprachbefehle', true);
    const k = $('[data-tun="sprache"]', ort);
    if (k) k.setAttribute('aria-pressed', 'true');
    melden('Ich höre zu. Sag „weiter“, „zurück“, „vorlesen“, „Wecker“ oder „stopp“.', { dauer: 7000 });
  }
  if (lesen('einstellungen.sprachbefehle') && erlaubt('sprache')) ohr = lauschen(befehl, ohrAus);

  // Bildschirm wachhalten, solange gebacken wird
  let sperre = null, weg = false;
  const wach = async () => {
    try {
      if (weg || (sperre && !sperre.released)) return;
      if (lesen('einstellungen.wachhalten') && 'wakeLock' in navigator && document.visibilityState === 'visible') {
        const s = await navigator.wakeLock.request('screen');
        // Wurde der Backmodus verlassen, während der Browser die Sperre noch vergab, gleich wieder freigeben.
        if (weg) s.release().catch(() => {}); else sperre = s;
      }
    } catch { /* nicht erlaubt oder Akku-Sparmodus */ }
  };
  wach();

  const taste = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || tipptText(e.target)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); gehe(pos + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); gehe(pos - 1); }
    // Buchstaben-Kürzel nur, wenn sie in den Einstellungen nicht abgeschaltet sind (WCAG 2.1.4); die Pfeiltasten gelten immer.
    else if (!kuerzelAn() || e.repeat) return;
    else if (e.key === 'v' || e.key === 'V') vortragen();
    else if (e.key === 'w' || e.key === 'W') weckerStellen();
  };
  let wischX = null, wischY = null;
  const wischAn = (e) => { const t = e.changedTouches[0]; wischX = t.clientX; wischY = t.clientY; };
  const wischAus = (e) => {
    if (wischX === null || e.target.closest('button, a, input, label')) { wischX = null; return; }
    const t = e.changedTouches[0], dx = t.clientX - wischX, dy = t.clientY - wischY;
    wischX = null;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 45) gehe(pos + (dx < 0 ? 1 : -1));
  };
  document.addEventListener('keydown', taste);
  document.addEventListener('visibilitychange', wach);
  ort.addEventListener('touchstart', wischAn, { passive: true });
  ort.addEventListener('touchend', wischAus, { passive: true });

  const ab = [
    an(ort, 'change', '[data-haken]', (e, feld) => { if (feld.checked) haken.add(feld.dataset.haken); else haken.delete(feld.dataset.haken); }),
    an(ort, 'click', '[data-tun]', (e, b) => {
      const tun = b.dataset.tun;
      if (tun === 'weiter') { wecker.tonFreischalten(); gehe(pos + 1); }
      else if (tun === 'zurueck') gehe(pos - 1);
      else if (tun === 'vorlesen') vortragen();
      else if (tun === 'sprache') spracheSchalten(b);
      else if (tun === 'wecker') weckerStellen();
      else if (tun === 'wecker-zeigen') wecker.weckerFenster(b.dataset.id);
      else if (tun === 'blech') {
        blech = Math.min(d.bleche.durchgaenge, blech + 1);
        zeichne({ fokus: false });
        // Der Knopf ist beim Neuzeichnen verschwunden: Fokus auf den nächsten sinnvollen Schritt, den Backwecker
        const ziel = $('[data-tun="wecker"]', ort) || $('[data-tun="blech"]', ort) || $('h1', ort);
        if (ziel) ziel.focus();
        ansagen(`${wort} ${blech} von ${d.bleche.durchgaenge}`);
      } else if (tun === 'tagebuch') {
        if (eingetragen) return;
        eingetragen = true;
        aendern('tagebuch', (t) => [{ id: neueId('t'), rezept: r.id, stueck, datum: new Date().toISOString(), notiz: '', sterne: 0 }, ...(t || [])]);
        // aria-disabled statt disabled: Der Fokus bleibt auf dem Knopf, statt an den Seitenanfang zu springen.
        b.setAttribute('aria-disabled', 'true');
        b.innerHTML = html`${icon('haken')} Im Backtagebuch eingetragen`;
        const neu = ordenMerken();
        const gratulation = neu.length ? ordenText(neu) : '';
        if (gratulation) {
          const kasten = $('#bm-orden', ort);
          kasten.innerHTML = html`<div class="bm-blase">${icon('orden')}<p>${gratulation}</p><a class="knopf knopf--klein" href="#/tagebuch?zu=orden">Orden ansehen</a></div>`;
          kasten.hidden = false;
        }
        melden(`${r.name} steht im Backtagebuch.${gratulation ? ` ${gratulation}` : ''}`, { aktion: { text: 'Ansehen', fn: () => { location.hash = gratulation ? '#/tagebuch?zu=orden' : '#/tagebuch'; } } });
      }
    }),
  ];

  /**
   * Orden gleich nach dem Eintrag ins Tagebuch: dieselbe Rechnung wie im Backtagebuch (rechnen/orden.js), frisch erreichte
   * bekommen ihr Datum in `orden` – so feiert das Tagebuch sie nicht noch einmal. Rückgabe: die neuen Orden.
   */
  function ordenMerken() {
    try {
      const jetzt = new Date();
      const neu = neuErreicht(ordenStand(lesen(), { heute: jetzt }));
      if (!neu.length) return [];
      const alt = lesen('orden');
      const basis = alt && typeof alt === 'object' && !Array.isArray(alt) ? alt : {};
      setzen('orden', { ...basis, ...Object.fromEntries(neu.map((id) => [id, jetzt.toISOString()])) });
      const stand = ordenStand(lesen(), { heute: jetzt });
      return neu.map((id) => stand.find((o) => o.id === id)).filter(Boolean);
    } catch (e) { console.error(e); return []; }
  }
  function ordenText(neu) {
    const namen = neu.map((o) => `„${o.name}“`);
    if (neu.length === 1) return `Glückwunsch, ein neuer Orden: ${namen[0]}. ${neu[0].text}`;
    if (neu.length <= 3) return `Glückwunsch, ${neu.length} neue Orden: ${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}.`;
    return `Glückwunsch, ${neu.length} neue Orden auf einmal – darunter ${namen[0]} und ${namen[1]}.`;
  }

  zeichne();
  if (pos >= 0) melden(`Weiter bei Schritt ${pos + 1} – dort warst du stehen geblieben.`, { aktion: { text: 'Von vorn', fn: () => gehe(-1) } });

  return {
    titel: `${r.name} ${r.ofen ? 'backen' : 'zubereiten'}`,
    aufraeumen: () => {
      weg = true;
      ab.forEach((f) => f());
      clearInterval(takt);
      document.removeEventListener('keydown', taste);
      document.removeEventListener('visibilitychange', wach);
      ort.removeEventListener('touchstart', wischAn);
      ort.removeEventListener('touchend', wischAus);
      document.body.classList.remove('im-backmodus');
      vorlesen.stopp();
      if (ohr) ohr.stopp();
      if (sperre) sperre.release().catch(() => {});
    },
  };
}
