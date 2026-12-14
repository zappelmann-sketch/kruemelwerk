// Backplan (#/plan): „Meine Sorten“ (Menge, Bleche, Zeiten, Kosten, Eignung), „Was backe ich wann?“ (Backkalender mit
// Reife, Haltbarkeit, Vortag und Auslastung, Kalenderdatei) und der Tagesablauf eines Backtags als Zeitleiste.
// Gerechnet wird in rechnen/backplan.js; hier entsteht nur die Oberfläche.
import { html, roh, icon, an, $, $$, melden, ansagen, dialog, fragen, entprellen, stil } from '../kern/dom.js';
import { lesen, setzen, aendern, abonnieren, neueId } from '../kern/speicher.js';
import { kuechenEinstellungen } from '../kern/einstellungen.js';
import { REZEPTE, REZEPT } from '../daten/rezepte/index.js';
import { KATEGORIEN, LAENDER } from '../daten/begriffe.js';
import { bildTag, bildFarbe } from '../kern/eigene.js';
import { KETTEN } from '../daten/preise.js';
import { dauer, geld, zahl } from '../rechnen/mengen.js';
import { kosten, STROM } from '../rechnen/kosten.js';
import { bewerten, marken, ofenAnpassung } from '../rechnen/eignung.js';
import { glaetten } from '../rechnen/kennzahlen.js';
import {
  saison, kalender, tagesablauf, alsIcs, vorschlaege, kennwerte, gueltig, tagNr, datumText, datumKurz, nochText, uhrzeit,
  plusTage, wochentag, WOCHENTAGE, WOCHENTAGE_KURZ,
} from '../rechnen/backplan.js';
import { figur } from '../teile/kruemel.js';

// Zahl und Einheit bleiben zusammen: „1 Std. 10 Min.“ bricht höchstens zwischen Stunden und Minuten um.
const fest = (text) => String(text).replace(/(\d) /g, '$1\u00a0');

const MAX = 5000;
const SCHNELL = [20, 50, 100];
const REITER = [
  { id: 'sorten', name: 'Meine Sorten', icon: 'liste' },
  { id: 'kalender', name: 'Backkalender', icon: 'kalender' },
  { id: 'ablauf', name: 'Tagesablauf', icon: 'uhr' },
];
const WT_REIHE = [1, 2, 3, 4, 5, 6, 0];
const ZEITEN = Array.from({ length: 19 }, (_, i) => 60 + i * 30);      // 1 bis 10 Stunden
const ART = {
  arbeit: { name: 'Arbeit', icon: 'haende', lang: 'Arbeit – du bist gefragt' },
  ruhe: { name: 'Ruhe', icon: 'sanduhr', lang: 'Ruhe – Teig kühlt oder trocknet, nichts zu tun' },
  ofen: { name: 'Ofen', icon: 'flamme', lang: 'Ofen – es backt' },
  vorheizen: { name: 'Ofen', icon: 'thermometer', lang: 'Vorheizen oder umstellen' },
};

let reiter = 'sorten';
let ablaufTag = '';

const klemmen = (n) => Math.min(MAX, Math.max(1, Math.round(Number(n) || 0)));
const schrittweite = (n) => (n < 100 ? 5 : n < 500 ? 10 : 50);
const pad = (n) => String(n).padStart(2, '0');
const heuteText = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const domId = (s) => String(s).replace(/[^a-z0-9-]/gi, '_');
const SEL = roh(' selected');
const AN = roh(' checked');
const AUS = roh(' disabled');
const bleche = (n) => (n === 1 ? '1 Blech' : `${zahl(n)} Bleche`);
const stueckText = (n) => `${zahl(n)} Stück`;
// Nur echte Rezepte – REZEPT ist ein gewöhnliches Objekt, REZEPT['constructor'] gäbe es sonst auch.
const istRezept = (id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(REZEPT, id);

/** Alles, was die Ansicht aus dem Zustand braucht – der Kalender nur, wenn er gebraucht wird. */
function lage(mitKalender) {
  const e = kuechenEinstellungen();
  const roh_ = Array.isArray(lesen('plan')) ? lesen('plan') : [];
  const plan = roh_.filter((p) => p && istRezept(p.rezept));
  const pl = { ziel: '', tage: [6, 0], minuten: 240, start: '09:00', termine: {}, ...(lesen('planung') || {}) };
  const heute = heuteText();
  const s = saison(heute);
  const ziel = gueltig(pl.ziel) ? pl.ziel : s.heiligabend;
  // Sorten, deren Zutaten fürs Gesundheitsprofil getauscht sind und darum kühler backen: { <Rezept>: Grad } – wie im Rezept und im Backmodus
  const profil = lesen('profil');
  const kuehler = {};
  if (profil && (profil.aktiv || []).length) {
    for (const p of plan) {
      const r = REZEPT[p.rezept];
      if (!r.ofen || r.id in kuehler) continue;
      const o = ofenAnpassung(r, bewerten(r, profil).tausch, e);
      kuehler[r.id] = (o && o.grad) || 0;
    }
  }
  const opt = { ofen: e.ofen, gleichzeitig: e.blecheGleichzeitig, kuehler };
  const k = mitKalender ? kalender(plan, { heute, ziel: pl.ziel, tage: pl.tage, minuten: pl.minuten, termine: pl.termine || {}, start: pl.start, ...opt }) : null;
  return { e, plan, fremd: roh_.filter((p) => p && !istRezept(p.rezept)), pl, heute, s, ziel, opt, k };
}

function kostenVon(r, stueck, e) {
  return kosten(r, stueck, { profil: lesen('profil'), markt: lesen('liste.markt') || 'aldi', eigenePreise: lesen('preise') || {}, strompreis: e.strompreis, ofen: e.ofen, gleichzeitig: e.blecheGleichzeitig });
}

/** Summen über den ganzen Plan; dieselbe Sorte zweimal zählt als ein Teig und ein Backgang. */
function summen(L) {
  const gruppen = new Map();
  for (const p of L.plan) {
    const g = gruppen.get(p.rezept) || { r: REZEPT[p.rezept], stueck: 0 };
    g.stueck = Math.min(MAX, g.stueck + klemmen(p.stueck));
    gruppen.set(p.rezept, g);
  }
  const s = { stueck: 0, sorten: gruppen.size, bleche: 0, arbeit: 0, zutaten: 0, strom: 0, gas: false, unsicher: false };
  for (const p of L.plan) s.stueck += klemmen(p.stueck);
  for (const g of gruppen.values()) {
    const kw = kennwerte(g.r, g.stueck, L.opt);
    const ko = kostenVon(g.r, g.stueck, L.e);
    s.bleche += kw.bleche; s.arbeit += kw.arbeit; s.zutaten += ko.zutaten;
    if (ko.strom.gas) s.gas = true; else s.strom += ko.strom.euro || 0;
    s.unsicher ||= ko.unsicher;
  }
  return s;
}

const aufzaehlung = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}`);

// ───────── Teil 1: Meine Sorten ─────────

function eignungMarke(r) {
  const profil = lesen('profil');
  if (!profil || !(profil.aktiv || []).length) return '';
  const u = bewerten(r, profil);
  return html`${marken(u).map((m, i) => html`<span class="marke marke--${m.marke}"${i ? '' : html` title="${u.grund || 'Passt zu deinem Gesundheitsprofil'}"`}>${icon(m.icon)}<span class="nur-vorlesen">${i ? '' : 'Gesundheitsprofil: '}${m.vor}</span>${m.name}</span>`)}`;
}
function fuerMarke(p) {
  if (!p.fuer && !p.bis) return '';
  return html`<span class="marke marke--gold">${icon('familie')} ${p.fuer ? `für ${p.fuer}` : 'Bestellung'}${gueltig(p.bis) ? ` bis ${datumText(p.bis)}` : ''}</span>`;
}

function sorteHtml(p, L) {
  const r = REZEPT[p.rezept];
  const stueck = klemmen(p.stueck);
  const kw = kennwerte(r, stueck, L.opt);
  const ko = kostenVon(r, stueck, L.e);
  const d = domId(p.id);
  return html`<li class="bp-sorte" aria-labelledby="bp-s-${d}">
    <div class="bp-sorte-bild bildflaeche"${bildFarbe(r.id)}>${icon('plaetzchen')}${bildTag(r.id)}</div>
    <div class="bp-sorte-kopf">
      <h3 class="bp-sorte-titel" id="bp-s-${d}"><a class="tippbar" href="#/rezept/${r.id}?stueck=${stueck}" data-fokus="link-${p.id}">${r.name}</a></h3>
      <p class="bp-marken">${fuerMarke(p)}${eignungMarke(r)}<span class="marke">${KATEGORIEN[r.kategorie]?.name || ''}</span></p>
    </div>
    <div class="bp-menge" role="group" aria-label="Stückzahl ${r.name}">
      <div class="zaehler">
        <button type="button" data-schritt="-1" data-id="${p.id}" data-fokus="minus-${p.id}" aria-label="Weniger ${r.name}"${stueck <= 1 ? AUS : ''}>${icon('minus')}</button>
        <input type="number" inputmode="numeric" min="1" max="${MAX}" step="1" value="${stueck}" id="bp-m-${d}" data-menge-feld="${p.id}" data-fokus="feld-${p.id}" aria-label="Stück ${r.name}" aria-describedby="bp-mh-${d}">
        <button type="button" data-schritt="1" data-id="${p.id}" data-fokus="plus-${p.id}" aria-label="Mehr ${r.name}"${stueck >= MAX ? AUS : ''}>${icon('plus')}</button>
      </div>
      <span class="bp-menge-wort" aria-hidden="true">Stück</span>
      <span class="nur-vorlesen" id="bp-mh-${d}">1 bis ${zahl(MAX)} Stück</span>
      <span class="bp-schnell">${SCHNELL.map((n) => html`<button type="button" class="chip" data-setze="${n}" data-id="${p.id}" data-fokus="chip-${p.id}-${n}" aria-pressed="${n === stueck}" aria-label="${n} Stück ${r.name}">${n}</button>`)}</span>
    </div>
    <dl class="bp-fakten">
      <div><dt>${icon('blech')} Bleche</dt><dd>${r.ofen ? html`${bleche(kw.bleche)}<small>${kw.durchgaenge === 1 ? 'in 1 Durchgang' : `in ${zahl(kw.durchgaenge)} Durchgängen`}</small>` : 'ohne Ofen'}</dd></div>
      <div><dt>${icon('haende')} Arbeit</dt><dd>${fest(dauer(kw.arbeit))}<small>ungefähr</small></dd></div>
      <div><dt>${icon('sanduhr')} Ruhen</dt><dd>${kw.ruhe ? fest(dauer(kw.ruhe)) : '–'}${kw.vortag ? html`<small>Teig ${kw.vortag === 1 ? 'am Vortag' : `${kw.vortag} Tage vorher`}</small>` : ''}</dd></div>
      <div><dt>${icon('flamme')} Backen</dt><dd>${kw.ofen ? fest(dauer(kw.ofen)) : 'entfällt'}<small>${kw.ofen ? 'im Ofen' : 'ohne Backen'}</small></dd></div>
      <div><dt>${icon('euro')} Kosten</dt><dd>≈ ${fest(geld(ko.gesamt))}<small>${ko.unsicher ? 'grob geschätzt' : 'Richtpreise'}</small></dd></div>
    </dl>
    <div class="bp-sorte-fuss"><button type="button" class="knopf knopf--leise knopf--gefahr" data-weg="${p.id}" data-fokus="weg-${p.id}">${icon('muell')} Entfernen<span class="nur-vorlesen">: ${r.name}</span></button></div>
  </li>`;
}

function summeHtml(L) {
  const s = summen(L);
  const kette = KETTEN[lesen('liste.markt')]?.name || KETTEN.aldi.name;
  return html`<aside class="bp-summe karte karte--polster" aria-labelledby="bp-summe-t">
    <h2 id="bp-summe-t" class="bp-summe-titel">Zusammen</h2>
    <dl class="bp-summen">
      <div><dt>Stück gesamt</dt><dd>${zahl(s.stueck)}</dd></div>
      <div><dt>Sorten</dt><dd>${zahl(s.sorten)}</dd></div>
      <div><dt>Bleche</dt><dd>${zahl(s.bleche)}</dd></div>
      <div><dt>Reine Arbeitszeit</dt><dd>${fest(dauer(s.arbeit))}</dd></div>
      <div><dt>Zutaten (Richtpreis)</dt><dd>≈ ${geld(s.zutaten)}</dd></div>
      <div><dt>Strom (geschätzt)</dt><dd>${s.gas ? 'Gas' : `≈ ${geld(s.strom)}`}</dd></div>
    </dl>
    <p class="klein leise bp-summe-hilfe">Zutaten anteilig zu Richtpreisen bei ${kette}${s.unsicher ? ', manche davon geschätzt' : ''} – keine Tagespreise. Strom aus Backzeit und Vorheizen mit ${zahl(L.e.strompreis, 2)} € je kWh${s.gas ? '; beim Gasherd nicht gerechnet' : ''}.</p>
    <div class="bp-summe-knoepfe">
      <a class="knopf knopf--haupt" href="#/einkauf" data-fokus="einkauf">${icon('korb')} Zur Einkaufsliste</a>
      <button type="button" class="knopf" data-reiter-wechsel="kalender" data-fokus="zum-kalender">${icon('kalender')} Was backe ich wann?</button>
      <button type="button" class="knopf knopf--leise knopf--gefahr" data-tun="leeren" data-fokus="leeren">${icon('muell')} Plan leeren</button>
    </div>
  </aside>`;
}

function leerHtml() {
  return html`<div class="bp-leer" data-stimmung="ruhig">
    <div class="bp-leer-figur">${figur()}</div>
    <h2 class="bp-leer-titel">Dein Backplan ist noch leer</h2>
    <p>Leg fest, welche Sorten du backen willst. Ich rechne dir Bleche, Zeiten und Kosten aus und sage dir, was du wann backst.</p>
    <h3 class="bp-leer-frage">Wie wär’s mit …</h3>
    <ul class="bp-vorschlaege" role="list">${vorschlaege().map((v) => html`<li>
      <button type="button" class="bp-vorschlag" data-vorschlag="${v.id}" data-fokus="vorschlag-${v.id}">${icon(v.icon)}<span>
        <b>${v.titel}</b><small>${v.text}</small><small class="bp-vorschlag-namen">${v.eintraege.map((e) => REZEPT[e.rezept].name).join(', ')}</small></span></button></li>`)}</ul>
    <div class="reihe bp-leer-knoepfe"><button type="button" class="knopf knopf--haupt" data-tun="hinzufuegen" data-fokus="hinzufuegen">${icon('plus')} Sorte hinzufügen</button><a class="knopf" href="#/">${icon('plaetzchen')} Rezepte ansehen</a></div>
  </div>`;
}

function sortenHtml(L) {
  if (!L.plan.length && !L.fremd.length) return leerHtml();
  return html`<div class="bp-spalten">
    <section class="bp-sorten" aria-labelledby="bp-sorten-t">
      <div class="abschnitt-kopf bp-abschnitt-kopf"><h2 id="bp-sorten-t">Meine Sorten</h2>
        <button type="button" class="knopf" data-tun="hinzufuegen" data-fokus="hinzufuegen">${icon('plus')} Sorte hinzufügen</button></div>
      <ul class="bp-liste" role="list">${L.plan.map((p) => sorteHtml(p, L))}</ul>
      ${L.fremd.length ? html`<div class="hinweis hinweis--achtung bp-fremd">${icon('warnung')}<div><p>${L.fremd.length === 1 ? 'Ein Eintrag gehört' : `${L.fremd.length} Einträge gehören`} zu einem Rezept, das es nicht mehr gibt.</p>
        <button type="button" class="knopf" data-tun="fremd-weg">Aufräumen</button></div></div>` : ''}
    </section>
    ${L.plan.length ? summeHtml(L) : ''}
  </div>`;
}

// ───────── Teil 2: Backkalender ─────────

function formHtml() {
  return html`<form class="bp-einstellen karte karte--polster" id="bp-form" novalidate aria-labelledby="bp-form-t">
    <h2 id="bp-form-t" class="bp-klein-titel">So planst du</h2>
    <div class="feld">
      <label for="bp-ziel">Alles fertig bis</label>
      <input class="eingabe" type="date" id="bp-ziel" data-fokus="ziel" aria-describedby="bp-ziel-h">
      <p class="feld-hilfe" id="bp-ziel-h">Sorten mit eigenem Termin (Bestellungen) richten sich nach ihrem Termin.</p>
    </div>
    <div class="chips bp-zielwahl" role="group" aria-label="Zieldatum schnell wählen" id="bp-zielwahl"></div>
    <fieldset class="bp-wochentage-feld">
      <legend>Backtage</legend>
      <div class="bp-wochentage">${WT_REIHE.map((n) => html`<label class="bp-wt"><input type="checkbox" value="${n}" data-wochentag="${n}" data-fokus="wt-${n}"><span aria-hidden="true">${WOCHENTAGE[n].slice(0, 2)}</span><span class="nur-vorlesen">${WOCHENTAGE[n]}</span></label>`)}</div>
    </fieldset>
    <div class="bp-zwei">
      <div class="feld"><label for="bp-zeit">Zeit je Backtag</label><select class="auswahl" id="bp-zeit" data-fokus="zeit"></select></div>
      <div class="feld"><label for="bp-beginn">Beginn</label><input class="eingabe" type="time" step="300" id="bp-beginn" data-fokus="beginn"></div>
    </div>
  </form>`;
}

/** Formularwerte nachziehen, ohne die Felder neu zu bauen (sonst springt der Cursor beim Tippen). */
function formAbgleichen(L) {
  const f = document.getElementById('bp-form');
  if (!f) return;
  const ziel = $('#bp-ziel', f);
  if (document.activeElement !== ziel) ziel.value = L.ziel;
  ziel.min = L.heute;
  const wahl = [['advent1', '1. Advent'], ['nikolaus', 'Nikolaus'], ['heiligabend', 'Heiligabend']].filter(([k]) => tagNr(L.s[k]) >= tagNr(L.heute));
  $('#bp-zielwahl', f).innerHTML = html`${wahl.map(([k, n]) => html`<button type="button" class="chip" data-ziel="${k === 'heiligabend' ? '' : L.s[k]}" data-fokus="zielwahl-${k}" aria-pressed="${L.ziel === L.s[k]}">${n} <span class="leise">${datumKurz(L.s[k])}</span></button>`)}`;
  const tage = new Set((L.pl.tage || []).map(Number));
  for (const i of $$('[data-wochentag]', f)) i.checked = tage.has(Number(i.value));
  const zeit = $('#bp-zeit', f);
  const werte = [...new Set([...ZEITEN, Number(L.pl.minuten) || 240])].sort((a, b) => a - b);
  zeit.innerHTML = html`${werte.map((m) => html`<option value="${m}"${m === (Number(L.pl.minuten) || 240) ? SEL : ''}>${dauer(m)}</option>`)}`;
  const beginn = $('#bp-beginn', f);
  if (document.activeElement !== beginn) beginn.value = L.pl.start || '09:00';
}

function lastHtml(t, limit) {
  const voll = t.eintraege.length && t.minuten > limit;
  const pct = Math.min(100, Math.round((t.minuten / limit) * 100));
  return html`<div class="bp-last${voll ? ' ist-voll' : ''}">
    <div class="bp-last-balken" aria-hidden="true"><i style="--wert:${pct}%"></i></div>
    <p class="bp-last-text">${icon(voll ? 'warnung' : 'uhr')}<span><span class="nur-vorlesen">Auslastung: </span><b>${dauer(t.minuten)}</b> von ${dauer(limit)}${voll ? ` – ${dauer(t.minuten - limit)} zu viel` : ''}</span></p>
  </div>`;
}

function verlegenHtml(e, t, k) {
  const r = REZEPT[e.rezept];
  const tage = [...new Set([...k.backtage, t.datum])].sort();
  const i = tage.indexOf(t.datum);
  const frueher = k.backtage.filter((x) => x < t.datum).pop();
  const spaeter = k.backtage.find((x) => x > t.datum);
  return html`<div class="bp-verlegen nicht-drucken" role="group" aria-label="${r.name} auf einen anderen Tag legen">
    <button type="button" class="knopf knopf--rund knopf--leise" data-verschieben="${frueher || ''}" data-id="${e.id}" data-fokus="frueher-${e.id}" aria-label="${r.name} einen Backtag früher${frueher ? `: ${datumText(frueher)}` : ''}"${frueher ? '' : AUS}>${icon('links')}</button>
    <select class="auswahl" data-verlegen="${e.id}" data-fokus="verlegen-${e.id}" aria-label="Backtag für ${r.name}">
      <option value=""${e.fest ? '' : SEL}>${e.fest ? 'Automatisch planen' : `Automatisch (${datumKurz(t.datum)})`}</option>
      ${tage.map((x, j) => html`<option value="${x}"${e.fest && j === i ? SEL : ''}>${datumText(x)}</option>`)}
    </select>
    <button type="button" class="knopf knopf--rund knopf--leise" data-verschieben="${spaeter || ''}" data-id="${e.id}" data-fokus="spaeter-${e.id}" aria-label="${r.name} einen Backtag später${spaeter ? `: ${datumText(spaeter)}` : ''}"${spaeter ? '' : AUS}>${icon('rechts')}</button>
  </div>`;
}

function tagHtml(t, L) {
  const k = L.k;
  const titelId = `bp-tag-${t.datum}`;
  const nurAnsetzen = !t.eintraege.length;
  return html`<li class="bp-tag karte${nurAnsetzen ? ' bp-tag--ansetzen' : ''}" aria-labelledby="${titelId}">
    <div class="bp-tag-kopf">
      <h3 id="${titelId}">${datumText(t.datum)} <span class="bp-tag-noch">– ${nochText(t.datum, L.heute)}</span></h3>
      ${nurAnsetzen ? html`<p class="bp-tag-art">${icon('sanduhr')} Nur Teig ansetzen</p>` : lastHtml(t, k.limit)}
    </div>
    ${t.ansetzen.length ? html`<div class="hinweis bp-ansetzen">${icon('sanduhr')}<div><p><strong>Teig ansetzen:</strong></p><ul class="bp-ansetzen-liste">${t.ansetzen.map((a) => html`<li><a href="#/rezept/${a.rezept}?stueck=${a.stueck}">${REZEPT[a.rezept].name}</a> für ${datumText(a.fuer)} <span class="leise">(etwa ${dauer(a.minuten)})</span></li>`)}</ul></div></div>` : ''}
    ${t.eintraege.length ? html`<ul class="bp-tag-sorten" role="list">${t.eintraege.map((e) => {
      const r = REZEPT[e.rezept];
      return html`<li class="bp-tag-sorte">
        <div class="bp-tag-sorte-text">
          <p class="bp-tag-sorte-name"><a href="#/rezept/${r.id}?stueck=${e.stueck}"><b>${zahl(e.stueck)} ${r.name}</b></a> ${fuerMarke(e)}${e.fest ? html` <span class="marke marke--info">${icon('pin')} von dir gelegt</span>` : ''}</p>
          <p class="bp-grund">${e.grund}</p>
          ${e.vortag ? html`<p class="bp-vortag">${icon('sanduhr')} Teig am ${datumText(e.vortag)} ansetzen</p>` : ''}
          ${e.warnungen.map((w) => html`<p class="bp-warnung">${icon('warnung')}<span>${w}</span></p>`)}
        </div>
        ${verlegenHtml(e, t, k)}
      </li>`;
    })}</ul>` : ''}
    ${t.warnungen.map((w) => html`<p class="bp-warnung bp-warnung--tag">${icon('warnung')}<span>${w}</span></p>`)}
    ${nurAnsetzen ? '' : html`<div class="bp-tag-fuss nicht-drucken"><button type="button" class="knopf" data-ablauf="${t.datum}" data-fokus="ablauf-${t.datum}">${icon('uhr')} Tagesablauf<span class="nur-vorlesen"> für ${datumText(t.datum)}</span></button></div>`}
  </li>`;
}

/** Nicht eingeplant: Grund nennen und einen Tag von Hand anbieten – auch einen, der kein Backtag ist. */
function ungeplantHtml(u, L) {
  const r = REZEPT[u.rezept];
  const frist = gueltig(u.bis) ? u.bis : L.k.ziel;
  const tage = [];
  for (let d = L.heute; d <= frist && tage.length < 31; d = plusTage(d, 1)) tage.push(d);
  const id = `bp-u-${domId(u.id)}`;
  return html`<li><p><b>${r?.name || u.rezept}</b>${u.stueck ? ` (${stueckText(u.stueck)})` : ''} ${fuerMarke(u)}<br>${u.grund}</p>
    ${r && tage.length ? html`<div class="feld bp-ungeplant-wahl nicht-drucken"><label for="${id}">Selbst einen Tag wählen</label>
      <select class="auswahl" id="${id}" data-verlegen="${u.id}" data-fokus="verlegen-${u.id}"><option value="">Noch offen</option>${tage.map((d) => html`<option value="${d}">${datumText(d)}${L.k.backtage.includes(d) ? '' : ' (kein Backtag)'}</option>`)}</select></div>` : ''}
  </li>`;
}

function kalenderHtml(L) {
  const k = L.k;
  if (!L.plan.length) {
    return html`<div class="bp-hinweis-leer">${icon('kalender')}<div><h2 class="bp-klein-titel" id="bp-kal-t">Was backe ich wann?</h2>
      <p>Sobald Sorten im Backplan stehen, verteile ich sie hier auf deine Backtage – Lebkuchen früh, Empfindliches spät.</p>
      <button type="button" class="knopf knopf--haupt" data-reiter-wechsel="sorten" data-fokus="zu-sorten">${icon('plus')} Sorten auswählen</button></div></div>`;
  }
  const backTage = k.tage.filter((t) => t.eintraege.length);
  const geplant = backTage.reduce((s, t) => s + t.eintraege.length, 0);
  const voll = backTage.filter((t) => t.minuten > k.limit).length;
  const termine = Object.keys(L.pl.termine || {}).filter((id) => L.plan.some((p) => p.id === id));
  return html`<div class="abschnitt-kopf bp-abschnitt-kopf"><h2 id="bp-kal-t">Was backe ich wann?</h2>
      <div class="reihe reihe--eng nicht-drucken">
        <button type="button" class="knopf" data-tun="ics" data-fokus="ics"${k.tage.length ? '' : AUS}>${icon('kalender')} Backtage in den Kalender</button>
        ${termine.length ? html`<button type="button" class="knopf knopf--leise" data-tun="termine-weg" data-fokus="termine-weg">${icon('verlauf')} Eigene Termine zurücksetzen</button>` : ''}
      </div></div>
    <p class="bp-status">${geplant ? html`${geplant === 1 ? 'Eine Sorte' : `${zahl(geplant)} Sorten`} auf ${backTage.length === 1 ? 'einen Backtag' : `${backTage.length} Backtage`} verteilt – alles fertig bis <b>${datumText(k.ziel, { lang: true })}</b> (${nochText(k.ziel, L.heute)}).` : 'Noch ist nichts eingeplant.'}${voll ? html` <span class="bp-status-voll">${icon('warnung')} ${voll === 1 ? 'Ein Tag ist' : `${voll} Tage sind`} zu voll.</span>` : ''}</p>
    ${k.warnungen.length ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div>${k.warnungen.map((w) => html`<p>${w}</p>`)}</div></div>` : ''}
    ${k.tage.length ? html`<ol class="bp-tage" role="list">${k.tage.map((t) => tagHtml(t, L))}</ol>` : ''}
    ${k.ungeplant.length ? html`<section class="hinweis hinweis--nein bp-ungeplant" aria-labelledby="bp-ungeplant-t">${icon('kreuz')}<div>
      <h3 id="bp-ungeplant-t" class="bp-klein-titel">Nicht eingeplant</h3>
      <ul class="bp-ungeplant-liste">${k.ungeplant.map((u) => ungeplantHtml(u, L))}</ul></div></section>` : ''}
    <p class="klein leise bp-fussnote">Reifezeit und Haltbarkeit stammen aus den Rezepten. Die Zeit je Tag ist eine Schätzung für eine Person und einen Ofen – genauer zeigt es der Tagesablauf.</p>`;
}

// ───────── Teil 3: Tagesablauf ─────────

function diagrammHtml(a) {
  const von = Math.floor(a.start / 60) * 60;
  const bis = Math.max(von + 60, Math.ceil(Math.max(a.ende, a.nachlauf) / 60) * 60);
  const spanne = bis - von;
  const pct = (t) => `${(((t - von) / spanne) * 100).toFixed(2)}%`;
  const breite = (b) => `${(((b.bis - b.von) / spanne) * 100).toFixed(2)}%`;
  const schritt = spanne > 720 ? 180 : spanne > 420 ? 120 : 60;
  const stunden = [];
  for (let t = von; t <= bis; t += schritt) stunden.push(t);
  const zeilen = [];
  for (const b of a.bloecke.filter((x) => x.art === 'ruhe')) {
    let z = zeilen.findIndex((liste) => liste[liste.length - 1].bis <= b.von);
    if (z < 0) { zeilen.push([]); z = zeilen.length - 1; }
    zeilen[z].push(b);
  }
  const blk = (b, z = 0) => html`<span class="bp-blk bp-blk--${b.art}" style="--l:${pct(b.von)};--b:${breite(b)};--z:${z}" title="${uhrzeit(b.von)}–${uhrzeit(b.bis)} ${b.titel}"><span class="bp-blk-text">${b.art === 'vorheizen' ? `${b.temp}°` : b.name}</span></span>`;
  const anzahl = (art) => a.bloecke.filter((b) => b.art === art).length;
  const text = `Balkengrafik des Tagesablaufs von ${uhrzeit(a.start)} bis ${uhrzeit(a.nachlauf)} Uhr in drei Spuren: ${anzahl('arbeit')} Arbeitsschritte, ${anzahl('ruhe')} Ruhezeiten nebenher und ${anzahl('ofen')} Backgänge im Ofen. Jeder Schritt steht mit Uhrzeit in der Liste darunter.`;
  return html`<figure class="bp-diagramm" aria-labelledby="bp-dia-t">
    <h3 class="bp-klein-titel" id="bp-dia-t">Auf einen Blick</h3>
    <div class="bp-dia" role="img" aria-label="${text}" style="--stunden:${spanne / 60}">
      <div class="bp-dia-achse">${stunden.map((t, i) => html`<span${i % 2 ? roh(' class="bp-dia-zwischen"') : ''} style="--l:${pct(t)}">${uhrzeit(t).slice(0, 2)}<span class="bp-dia-uhr"> Uhr</span></span>`)}</div>
      <div class="bp-dia-spur"><span class="bp-dia-name">${icon('haende')} Arbeit</span><div class="bp-dia-bahn">${a.bloecke.filter((b) => b.art === 'arbeit').map((b) => blk(b))}</div></div>
      <div class="bp-dia-spur"><span class="bp-dia-name">${icon('sanduhr')} Ruhe</span><div class="bp-dia-bahn" style="--zeilen:${Math.max(1, zeilen.length)}">${zeilen.map((liste, z) => liste.map((b) => blk(b, z)))}</div></div>
      <div class="bp-dia-spur"><span class="bp-dia-name">${icon('flamme')} Ofen</span><div class="bp-dia-bahn">${a.bloecke.filter((b) => b.art === 'ofen' || b.art === 'vorheizen').map((b) => blk(b))}</div></div>
    </div>
    <figcaption><ul class="bp-legende" role="list">${['arbeit', 'ruhe', 'ofen', 'vorheizen'].map((art) => html`<li><span class="bp-muster bp-blk--${art}" aria-hidden="true"></span>${ART[art].lang}</li>`)}</ul></figcaption>
  </figure>`;
}

function zeitleisteHtml(a) {
  return html`<h3 class="bp-klein-titel" id="bp-zl-t">Schritt für Schritt</h3>
  <ol class="bp-zeitleiste" role="list" aria-labelledby="bp-zl-t">
    ${a.bloecke.map((b) => html`<li class="bp-zeile bp-zeile--${b.art}">
      <span class="bp-zeile-zeit"><time>${uhrzeit(b.von)}</time>–<time>${uhrzeit(b.bis)}</time>${b.von >= 1440 ? html` <small>(nächster Tag)</small>` : ''}</span>
      <span class="bp-zeile-art">${icon(ART[b.art].icon)} ${b.art === 'vorheizen' ? 'Ofen' : ART[b.art].name}</span>
      <span class="bp-zeile-was">${b.titel}${b.art === 'ruhe' ? html` <span class="leise">– läuft nebenher</span>` : ''}</span>
      <a class="knopf knopf--leise bp-zeile-link" href="#/rezept/${b.rezept}?stueck=${b.stueck}">${icon('buch')} Rezept öffnen<span class="nur-vorlesen">: ${b.name}</span></a>
    </li>`)}
    <li class="bp-zeile bp-zeile--fertig">
      <span class="bp-zeile-zeit"><time>${uhrzeit(a.ende)}</time></span>
      <span class="bp-zeile-art">${icon('haken')} Fertig</span>
      <span class="bp-zeile-was">${a.ofenzeit ? 'Alles gebacken' : 'Alles erledigt'}${a.nachlauf > a.ende ? ` – danach ruht und trocknet es nur noch, bis etwa ${uhrzeit(a.nachlauf)} Uhr` : ''}.</span>
    </li>
  </ol>`;
}

/** Was der Ofen zwischen den Sorten tut – nur behaupten, was die Zeitleiste auch zeigt. */
function ofenSatz(a, temps, folge) {
  const neuVorheizen = `der Ofen darf aus und heizt neu vor (insgesamt ${a.vorheizen}-mal)`;
  if (a.steigend) {
    return a.vorheizen === 1
      ? `Die Sorten kommen nach steigender Temperatur in den Ofen (${temps.join(' → ')} °C): Er bleibt warm und heizt nur einmal richtig vor – das spart Strom.`
      : `Die Sorten kommen nach steigender Temperatur in den Ofen (${temps.join(' → ')} °C). Zwischen manchen Backgängen ist länger Pause – dann ${neuVorheizen}.`;
  }
  if (a.bloecke.some((b) => b.wie === 'runter')) {
    return `Der Ofen muss zwischendurch herunterregeln (${folge.join(' → ')} °C), weil die Teige zu unterschiedlichen Zeiten fertig werden. Lass die Tür dafür kurz offen.`;
  }
  return `Die Sorten brauchen unterschiedliche Temperaturen (${folge.join(' → ')} °C). Dazwischen ist länger Pause – ${neuVorheizen}.`;
}

function ablaufHtml(L) {
  const tage = L.k.tage.filter((t) => t.eintraege.length || t.ansetzen.length);
  if (!tage.length) {
    return html`<div class="bp-hinweis-leer">${icon('uhr')}<div><h2 class="bp-klein-titel" id="bp-ab-t">Tagesablauf</h2>
      <p>${L.plan.length ? 'Sobald im Backkalender ein Backtag feststeht, zeige ich dir hier, was du an diesem Tag wann tust.' : 'Leg zuerst Sorten in den Backplan – dann zeige ich dir, was du an einem Backtag wann tust.'}</p>
      <button type="button" class="knopf knopf--haupt" data-reiter-wechsel="${L.plan.length ? 'kalender' : 'sorten'}" data-fokus="zu-kalender">${L.plan.length ? 'Zum Backkalender' : 'Sorten auswählen'}</button></div></div>`;
  }
  const tag = tage.find((t) => t.datum === ablaufTag) || tage.find((t) => t.eintraege.length) || tage[0];
  ablaufTag = tag.datum;
  const items = [
    ...tag.eintraege.map((e) => ({ id: e.id, rezept: e.rezept, stueck: e.stueck })),
    ...tag.ansetzen.map((x) => ({ id: x.id, rezept: x.rezept, stueck: x.stueck, teil: 'ansetzen' })),
  ];
  const a = tagesablauf(items, { start: L.pl.start, ...L.opt, grad: L.e.grad });
  const kwh = L.e.ofen === 'gas' || !a.ofenzeit ? null : a.vorheizen * STROM.vorheizen + ((L.e.ofen === 'umluft' ? STROM.umluft : STROM.ober) * Math.max(0, a.ofenzeit - a.vorheizen * 15)) / 60;
  const temps = [...new Set(a.temperaturen)];
  const folge = a.temperaturen.filter((t, i) => i === 0 || t !== a.temperaturen[i - 1]);
  const kuehlere = [...new Set(tag.eintraege.filter((x) => L.opt.kuehler[x.rezept]).map((x) => REZEPT[x.rezept].name))];
  return html`<div class="abschnitt-kopf bp-abschnitt-kopf"><h2 id="bp-ab-t">Tagesablauf: ${datumText(tag.datum)}</h2>
      <button type="button" class="knopf nicht-drucken" data-tun="drucken" data-fokus="drucken">${icon('drucken')} Drucken</button></div>
    <div class="bp-ablauf-wahl nicht-drucken">
      <div class="feld"><label for="bp-ab-tag">Backtag</label><select class="auswahl" id="bp-ab-tag" data-fokus="ab-tag">${tage.map((t) => html`<option value="${t.datum}"${t.datum === tag.datum ? SEL : ''}>${WOCHENTAGE_KURZ[wochentag(t.datum)]} ${datumKurz(t.datum)}${t.eintraege.length ? ` – ${t.eintraege.length === 1 ? '1 Sorte' : `${t.eintraege.length} Sorten`}` : ' – Teig ansetzen'}</option>`)}</select></div>
      <div class="feld"><label for="bp-ab-beginn">Beginn</label><input class="eingabe" type="time" step="300" id="bp-ab-beginn" data-fokus="ab-beginn" value="${L.pl.start || '09:00'}"></div>
    </div>
    <p class="hinweis bp-ungefaehr">${icon('info')}<span><strong>Ungefähr:</strong> eine ehrliche Schätzung aus den Zeiten der Rezepte, für eine Person und einen Ofen${L.e.ofen === 'umluft' ? ` mit ${L.e.blecheGleichzeitig} Blechen zugleich, wo das Rezept es erlaubt` : ''}. Teig, Ofen und Küche sind überall ein wenig anders.</span></p>
    <div class="kennzahlen bp-kennzahlen">
      <div class="kennzahl bp-fertig"><b>${uhrzeit(a.ende)} Uhr</b><span>fertig gegen</span></div>
      <div class="kennzahl"><b>${fest(dauer(a.arbeit))}</b><span>reine Arbeitszeit</span></div>
      <div class="kennzahl"><b>${a.ofenzeit ? fest(dauer(a.ofenzeit)) : '–'}</b><span>Ofen läuft</span></div>
      <div class="kennzahl"><b>${!a.ofenzeit ? '–' : kwh == null ? 'Gas' : `≈ ${fest(geld(kwh * (Number(L.e.strompreis) || 0)))}`}</b><span>Strom, geschätzt</span></div>
    </div>
    ${temps.length > 1 ? html`<p class="bp-strom">${icon(a.steigend && a.vorheizen === 1 ? 'blitz' : 'thermometer')} ${ofenSatz(a, temps, folge)}</p>` : ''}
    ${kuehlere.length ? html`<p class="bp-strom">${icon('herzpuls')} Für dein Gesundheitsprofil sind Zutaten getauscht: ${aufzaehlung(kuehlere)} ${kuehlere.length === 1 ? 'backt' : 'backen'} darum kühler als im Rezept – das ist hier eingerechnet.</p>` : ''}
    ${a.ansetzen.length ? html`<p class="bp-strom">${icon('sanduhr')} Heute setzt du ${tag.eintraege.length ? 'außerdem ' : ''}den Teig für ${a.ansetzen.join(', ')} an – er ruht bis zum Backtag.</p>` : ''}
    ${diagrammHtml(a)}
    ${zeitleisteHtml(a)}`;
}

// ───────── Dialog: Sorte hinzufügen ─────────

function hinzufuegenDialog(zurueck) {
  const d = dialog({
    beiSchliessen: zurueck,
    titel: 'Sorte hinzufügen',
    inhalt: html`<div class="suche bp-suche">${icon('lupe')}<input class="eingabe" type="search" id="bp-such" autocomplete="off" placeholder="Name, Land oder Zutat" aria-label="Rezepte durchsuchen" aria-describedby="bp-such-h"></div>
      <p class="klein leise bp-such-hilfe" id="bp-such-h">Jede Sorte kommt mit der zuletzt gewählten Stückzahl in den Plan – ändern kannst du sie danach.</p>
      <ul class="bp-wahl" role="list" id="bp-wahl"></ul>`,
    fuss: html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>`,
  });
  const liste = $('#bp-wahl', d.el);
  const zeigen_ = (suche) => {
    const s = glaetten(suche.trim());
    const plan = lesen('plan') || [];
    const treffer = REZEPTE.filter((r) => !s || glaetten([r.name, r.untertitel, LAENDER[r.land]?.name, KATEGORIEN[r.kategorie]?.name, ...(r.tags || [])].join(' ')).includes(s));
    liste.innerHTML = treffer.length ? html`${treffer.map((r) => {
      const n = plan.filter((p) => p.rezept === r.id).length;
      return html`<li><button type="button" class="bp-wahl-knopf" data-neu="${r.id}">
        <span class="bp-wahl-text"><b>${r.name}</b><small>${KATEGORIEN[r.kategorie]?.name} · ${LAENDER[r.land]?.name} · ${stueckText(klemmen((lesen('mengen') || {})[r.id] || r.ergibt.stueck))}</small></span>
        <span class="bp-wahl-status" data-status>${n ? html`<span class="marke marke--ok">${icon('haken')} im Plan${n > 1 ? ` (${n}×)` : ''}</span>` : ''}</span>
        ${icon('plus', 'bp-wahl-plus')}</button></li>`;
    })}` : html`<li class="leise bp-wahl-leer">Kein Rezept passt zu „${suche}“.</li>`;
    return treffer.length;
  };
  zeigen_('');
  const melde = entprellen((n) => ansagen(n ? `${n} ${n === 1 ? 'Rezept' : 'Rezepte'} gefunden.` : 'Kein Rezept gefunden.'), 400);
  $('#bp-such', d.el).addEventListener('input', (e) => melde(zeigen_(e.target.value)));
  d.el.addEventListener('click', (e) => {
    const b = e.target instanceof Element ? e.target.closest('[data-neu]') : null;
    if (!b) return;
    const r = REZEPT[b.dataset.neu];
    const stueck = klemmen((lesen('mengen') || {})[r.id] || r.ergibt.stueck);
    aendern('plan', (plan) => [...(plan || []), { id: neueId('p'), rezept: r.id, stueck }]);
    const n = (lesen('plan') || []).filter((p) => p.rezept === r.id).length;
    $('[data-status]', b).innerHTML = html`<span class="marke marke--ok">${icon('haken')} im Plan${n > 1 ? ` (${n}×)` : ''}</span>`;
    ansagen(`${r.name}, ${stueckText(stueck)}, steht im Backplan.`);
  });
}

// ───────── Ansicht ─────────

export async function zeigen(ort, { frage = {} }) {
  await Promise.all([stil('plan'), stil('kruemel')]);
  if (REITER.some((x) => x.id === frage.teil)) reiter = frage.teil;
  if (gueltig(frage.tag)) ablaufTag = frage.tag;

  ort.innerHTML = html`<div class="huelle bp" id="bp">
    <header class="bp-kopf">
      <p class="vorzeile">Backplan</p>
      <h1 tabindex="-1">Was backe ich wann?</h1>
      <p class="bp-unter" id="bp-unter"></p>
    </header>
    <div class="reiter bp-reiter nicht-drucken" role="tablist" aria-label="Teile des Backplans">
      ${REITER.map((x) => html`<button type="button" role="tab" id="bp-t-${x.id}" aria-controls="bp-p-${x.id}" data-reiter="${x.id}" aria-selected="${reiter === x.id}" tabindex="${reiter === x.id ? '0' : '-1'}">${icon(x.icon)}<span>${x.name}</span>${x.id === 'sorten' ? html`<span class="bp-anzahl" id="bp-anzahl"></span>` : ''}</button>`)}
    </div>
    <div class="bp-panel" id="bp-p-sorten" role="tabpanel" aria-labelledby="bp-t-sorten" tabindex="0"${reiter === 'sorten' ? '' : roh(' hidden')}></div>
    <div class="bp-panel" id="bp-p-kalender" role="tabpanel" aria-labelledby="bp-t-kalender" tabindex="0"${reiter === 'kalender' ? '' : roh(' hidden')}>
      <div class="bp-kal">${formHtml()}<div class="bp-kal-aus" id="bp-kal-aus"></div></div>
    </div>
    <div class="bp-panel" id="bp-p-ablauf" role="tabpanel" aria-labelledby="bp-t-ablauf" tabindex="0"${reiter === 'ablauf' ? '' : roh(' hidden')}></div>
  </div>`;

  let L = null;
  const finde = (schluessel) => $$('[data-fokus]', ort).find((x) => x.dataset.fokus === schluessel);
  const fokussieren = (schluessel) => { const el = finde(schluessel); if (el) el.focus(); return !!el; };

  // Eingabefelder melden ihre Änderung beim Verlassen. Neu gezeichnet wird erst, wenn der Fokus angekommen (Tab) bzw. der
  // Klick zu Ende ist – sonst ersetzt das Neuzeichnen das Ziel, und Fokus oder Klick gehen verloren. Ein Klick in der
  // Ansicht speichert eine noch ausstehende Eingabe vorher, ohne das angeklickte Element zu ersetzen.
  let ausstehend = null, zeigerUnten = false, still = false;
  const nachholen = () => { const fn = ausstehend; ausstehend = null; if (fn) fn(); };
  const vorKlick = () => {
    if (!ausstehend) return;
    still = true;
    try { nachholen(); } finally { still = false; }
    setTimeout(() => { if (ort.isConnected && $('#bp', ort)) zeichnen(); }, 0);
  };
  const spaeter = (fn) => {
    ausstehend = fn;
    if (!zeigerUnten) { setTimeout(nachholen, 0); return; }
    const los = () => { window.removeEventListener('pointerup', los); window.removeEventListener('pointercancel', los); setTimeout(nachholen, 0); };
    window.addEventListener('pointerup', los); window.addEventListener('pointercancel', los);
  };
  const zeiger = (e) => { zeigerUnten = e.type === 'pointerdown'; };

  function zeichnen() {
    const aktiv = document.activeElement;
    const fokus = aktiv && ort.contains(aktiv) ? aktiv.dataset.fokus : null;
    L = lage(reiter !== 'sorten');
    const stueck = L.plan.reduce((s, p) => s + klemmen(p.stueck), 0);
    $('#bp-unter', ort).innerHTML = L.plan.length
      ? html`${L.plan.length === 1 ? '1 Sorte' : `${zahl(new Set(L.plan.map((p) => p.rezept)).size)} Sorten`} · ${stueckText(stueck)} · alles fertig bis ${datumText(L.ziel, { lang: true })} <span class="leise">(${nochText(L.ziel, L.heute)})</span>`
      : 'Noch steht keine Sorte im Plan.';
    $('#bp-anzahl', ort).textContent = L.plan.length ? String(L.plan.length) : '';
    if (reiter === 'sorten') $('#bp-p-sorten', ort).innerHTML = sortenHtml(L);
    else if (reiter === 'kalender') { formAbgleichen(L); $('#bp-kal-aus', ort).innerHTML = kalenderHtml(L); }
    else $('#bp-p-ablauf', ort).innerHTML = ablaufHtml(L);
    if (fokus && !(aktiv && ort.contains(aktiv) && aktiv.isConnected)) {
      let el = finde(fokus);
      // Ist der Knopf jetzt gesperrt (Minus bei 1 Stück, „früher“ am ersten Backtag), bleibt der Fokus beim Feld daneben.
      if (el && el.disabled) el = el.closest('.zaehler, .bp-verlegen')?.querySelector('input, select') || null;
      if (el) el.focus({ preventScroll: true });
    }
  }

  function reiterWechseln(id, { fokus = 'tab' } = {}) {
    reiter = id;
    for (const t of $$('[role="tab"]', ort)) { const ja = t.dataset.reiter === id; t.setAttribute('aria-selected', String(ja)); t.tabIndex = ja ? 0 : -1; }
    for (const p of $$('[role="tabpanel"]', ort)) p.hidden = p.id !== `bp-p-${id}`;
    history.replaceState(null, '', `#/plan${id === 'sorten' ? '' : `?teil=${id}`}`);
    zeichnen();
    if (fokus === 'tab') $(`#bp-t-${id}`, ort).focus();
    else if (fokus === 'kopf') { const h = $(`#bp-p-${id} h2`, ort); if (h) { h.tabIndex = -1; h.focus(); } }
  }

  // ── Plan ändern ──
  const eintrag = (id) => (lesen('plan') || []).find((p) => p.id === id);
  function mengeSetzen(id, n) {
    const p = eintrag(id);
    if (!p) return;
    const neu = klemmen(n);
    aendern('plan', (plan) => plan.map((x) => (x.id === id ? { ...x, stueck: neu } : x)));
    const s = summen(lage(false));
    ansagen(`${REZEPT[p.rezept]?.name}: ${stueckText(neu)}. Zusammen ${stueckText(s.stueck)}, Zutaten etwa ${geld(s.zutaten)}.`);
  }
  function entfernen(id) {
    const plan = lesen('plan') || [];
    const i = plan.findIndex((p) => p.id === id);
    if (i < 0) return;
    const alt = plan[i];
    const termin = (lesen('planung.termine') || {})[id];
    const nachbar = plan[i + 1]?.id || plan[i - 1]?.id;
    setzen('plan', plan.filter((p) => p.id !== id));
    if (termin) aendern('planung.termine', (t) => { const x = { ...(t || {}) }; delete x[id]; return x; });
    if (!(nachbar && fokussieren(`weg-${nachbar}`))) fokussieren('hinzufuegen');
    const name = REZEPT[alt.rezept]?.name || 'Die Sorte';
    melden(`${name} ist aus dem Backplan genommen.`, { aktion: { text: 'Rückgängig', fn: () => {
      aendern('plan', (p) => { const x = [...(p || [])]; x.splice(Math.min(i, x.length), 0, alt); return x; });
      if (termin) aendern('planung.termine', (t) => ({ ...(t || {}), [id]: termin }));
      ansagen(`${name} ist wieder im Backplan.`);
      fokussieren(`weg-${id}`);
    } } });
  }
  async function leeren() {
    const ok = await fragen({ titel: 'Backplan leeren?', text: 'Alle Sorten verschwinden aus dem Plan, dazu deine eigenen Termine im Backkalender. Die Einkaufsliste rechnet sich dann neu.', ja: 'Plan leeren', gefahr: true });
    if (!ok) return;
    const plan = lesen('plan') || [], termine = lesen('planung.termine') || {};
    setzen('plan', []);
    setzen('planung.termine', {});
    fokussieren('vorschlag-teller');
    melden('Der Backplan ist leer.', { aktion: { text: 'Rückgängig', fn: () => { setzen('plan', plan); setzen('planung.termine', termine); ansagen('Backplan wiederhergestellt.'); } } });
  }
  function vorschlagNehmen(id) {
    const v = vorschlaege().find((x) => x.id === id);
    if (!v) return;
    setzen('plan', v.eintraege.map((e) => ({ id: neueId('p'), rezept: e.rezept, stueck: e.stueck })));
    $('#bp-sorten-t', ort)?.setAttribute('tabindex', '-1');
    $('#bp-sorten-t', ort)?.focus();
    melden(`„${v.titel}“ steht im Backplan: ${v.eintraege.map((e) => REZEPT[e.rezept].name).join(', ')}.`, { aktion: { text: 'Rückgängig', fn: () => { setzen('plan', []); ansagen('Vorschlag zurückgenommen.'); } } });
  }
  function terminSetzen(id, datum_) {
    const p = eintrag(id);
    if (!p) return;
    aendern('planung.termine', (t) => { const x = { ...(t || {}) }; if (datum_) x[id] = datum_; else delete x[id]; return x; });
    ansagen(datum_ ? `${REZEPT[p.rezept].name} liegt jetzt auf ${datumText(datum_, { lang: true })}.` : `${REZEPT[p.rezept].name} wird wieder automatisch eingeplant.`);
  }
  function icsSpeichern() {
    if (!L || !L.k || !L.k.tage.length) return;
    const text = alsIcs(L.k, { name: 'Krümelwerk – Backtage', stempel: new Date() });
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'kruemelwerk-backtage.ics'; a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    melden('Die Kalenderdatei ist gespeichert. Öffne sie, um die Backtage in deinen Kalender zu übernehmen.');
  }
  const planungAnsage = () => {
    const k = lage(true).k;
    const tage = k.tage.filter((t) => t.eintraege.length).length;
    ansagen(`Backkalender neu berechnet: ${tage === 1 ? 'ein Backtag' : `${tage} Backtage`}${k.ungeplant.length ? `, ${k.ungeplant.length} nicht eingeplant` : ''}.`);
  };

  document.addEventListener('pointerdown', zeiger, true);
  document.addEventListener('pointerup', zeiger, true);
  document.addEventListener('pointercancel', zeiger, true);
  ort.addEventListener('click', vorKlick, true);
  const beiAenderung = () => { if (!still) zeichnen(); };
  const ab = [
    () => {
      document.removeEventListener('pointerdown', zeiger, true);
      document.removeEventListener('pointerup', zeiger, true);
      document.removeEventListener('pointercancel', zeiger, true);
      ort.removeEventListener('click', vorKlick, true);
    },
    an(ort, 'click', '[role="tab"]', (e, t) => reiterWechseln(t.dataset.reiter)),
    an(ort, 'keydown', '[role="tab"]', (e, t) => {
      const ids = REITER.map((x) => x.id);
      const i = ids.indexOf(t.dataset.reiter);
      const ziel = { ArrowRight: (i + 1) % ids.length, ArrowLeft: (i + ids.length - 1) % ids.length, Home: 0, End: ids.length - 1 }[e.key];
      if (ziel == null) return;
      e.preventDefault();
      reiterWechseln(ids[ziel]);
    }),
    an(ort, 'click', '[data-reiter-wechsel]', (e, b) => reiterWechseln(b.dataset.reiterWechsel, { fokus: 'kopf' })),
    an(ort, 'click', '[data-schritt]', (e, b) => {
      const p = eintrag(b.dataset.id);
      if (!p) return;
      const n = klemmen(p.stueck);
      const hoch = b.dataset.schritt === '1';
      const w = schrittweite(n + (hoch ? 0 : -1));
      mengeSetzen(p.id, hoch ? Math.floor(n / w) * w + w : Math.ceil(n / w) * w - w);
    }),
    an(ort, 'click', '[data-setze]', (e, b) => mengeSetzen(b.dataset.id, b.dataset.setze)),
    an(ort, 'change', '[data-menge-feld]', (e, i) => {
      const p = eintrag(i.dataset.mengeFeld);
      if (!p) return;
      const n = Number(String(i.value).replace(',', '.'));
      if (!Number.isFinite(n) || n < 1) { i.value = String(klemmen(p.stueck)); ansagen(`Bitte eine Zahl von 1 bis ${zahl(MAX)}. Es bleibt bei ${stueckText(klemmen(p.stueck))}.`); return; }
      if (n > MAX) melden(`Mehr als ${zahl(MAX)} Stück plant Krümelwerk nicht – es sind jetzt ${zahl(MAX)}.`);
      spaeter(() => mengeSetzen(p.id, n));
    }),
    an(ort, 'keydown', '[data-menge-feld]', (e, i) => { if (e.key === 'Enter') { e.preventDefault(); i.dispatchEvent(new Event('change', { bubbles: true })); } }),
    an(ort, 'click', '[data-weg]', (e, b) => entfernen(b.dataset.weg)),
    an(ort, 'click', '[data-vorschlag]', (e, b) => vorschlagNehmen(b.dataset.vorschlag)),
    an(ort, 'click', '[data-tun]', (e, b) => {
      const was = b.dataset.tun;
      if (was === 'hinzufuegen') hinzufuegenDialog(() => { if (!ort.contains(document.activeElement)) fokussieren('hinzufuegen'); });
      else if (was === 'leeren') leeren();
      else if (was === 'ics') icsSpeichern();
      else if (was === 'drucken') window.print();
      else if (was === 'fremd-weg') { setzen('plan', (lesen('plan') || []).filter((p) => p && istRezept(p.rezept))); fokussieren('hinzufuegen'); ansagen('Aufgeräumt.'); }
      else if (was === 'termine-weg') {
        const alt = lesen('planung.termine') || {};
        setzen('planung.termine', {});
        fokussieren('ics');
        melden('Alle Sorten werden wieder automatisch eingeplant.', { aktion: { text: 'Rückgängig', fn: () => setzen('planung.termine', alt) } });
      }
    }),
    // Backkalender: Eingaben
    an(ort, 'change', '#bp-ziel', (e, i) => {
      const v = i.value;
      const j = Number(v.slice(0, 4));
      if (!gueltig(v) || j < Number(L.heute.slice(0, 4)) || j > Number(L.heute.slice(0, 4)) + 2) return;   // halb getippt – noch warten
      spaeter(() => { setzen('planung.ziel', v === L.s.heiligabend ? '' : v); planungAnsage(); });
    }),
    an(ort, 'click', '[data-ziel]', (e, b) => { setzen('planung.ziel', b.dataset.ziel); planungAnsage(); }),
    an(ort, 'change', '[data-wochentag]', () => {
      setzen('planung.tage', $$('[data-wochentag]', ort).filter((i) => i.checked).map((i) => Number(i.value)));
      planungAnsage();
    }),
    an(ort, 'change', '#bp-zeit', (e, s) => { setzen('planung.minuten', Number(s.value) || 240); planungAnsage(); }),
    an(ort, 'change', '#bp-beginn, #bp-ab-beginn', (e, i) => {
      if (!/^\d{2}:\d{2}$/.test(i.value)) return;
      const v = i.value, imAblauf = i.id === 'bp-ab-beginn';
      spaeter(() => { setzen('planung.start', v); if (imAblauf && L?.k) ansagen(`Beginn ${v} Uhr.`); });
    }),
    // Backkalender: Sorten verlegen
    an(ort, 'change', '[data-verlegen]', (e, s) => terminSetzen(s.dataset.verlegen, s.value)),
    an(ort, 'click', '[data-verschieben]', (e, b) => { if (b.dataset.verschieben) terminSetzen(b.dataset.id, b.dataset.verschieben); }),
    an(ort, 'click', '[data-ablauf]', (e, b) => { ablaufTag = b.dataset.ablauf; reiterWechseln('ablauf', { fokus: 'kopf' }); }),
    // Tagesablauf
    an(ort, 'change', '#bp-ab-tag', (e, s) => {
      ablaufTag = s.value;
      zeichnen();
      const fertig = $('.bp-fertig b', ort)?.textContent || '';
      ansagen(`Tagesablauf für ${datumText(s.value, { lang: true })}: fertig gegen ${fertig}.`);
    }),
    abonnieren('plan', beiAenderung), abonnieren('planung', beiAenderung), abonnieren('einstellungen', beiAenderung),
    abonnieren('profil', beiAenderung), abonnieren('preise', beiAenderung), abonnieren('liste.markt', beiAenderung),
  ];
  zeichnen();
  // Erst abmelden, dann eine noch ausstehende Eingabe speichern (ohne neu zu zeichnen) – sie soll beim Wegklicken nicht verloren gehen.
  return { titel: 'Backplan', aufraeumen: () => { ab.forEach((f) => f()); nachholen(); } };
}
