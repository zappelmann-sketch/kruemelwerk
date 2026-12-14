// Familie: Plätzchen-Bestellservice ohne Server. Wer backt, öffnet eine Theke und verschickt den Einladungslink;
// wer bestellt, schickt die Bestellung als Link zurück; die Antwort reist ebenfalls als Link. Nichts davon liegt auf
// einem Server – alles steckt im Link und landet im Browser derer, die ihn öffnen.
// Teile: #/familie (Übersicht) · /theke · /bestellen?t= · /eingang?b= · /ausgang · /antwort?a=
import { html, icon, an, $, $$, melden, ansagen, dialog, fragen, entprellen, stil } from '../kern/dom.js';
import { lesen, setzen, abonnieren, neueId } from '../kern/speicher.js';
import { gehe } from '../kern/router.js';
import { REZEPTE, REZEPT, EINGEBAUT } from '../daten/rezepte/index.js';
import { KATEGORIEN, LAENDER } from '../daten/begriffe.js';
import { bildTag, bildFarbe } from '../kern/eigene.js';
import { kennzahlen, glaetten } from '../rechnen/kennzahlen.js';
import { zahl } from '../rechnen/mengen.js';
import { qrSvg } from '../teile/qr.js';
import { sagen } from '../teile/kruemel.js';
import * as F from '../rechnen/familie.js';

// Übergabe aus drei Blickwinkeln: wer die Theke einrichtet, wer bestellt, wer die Bestellung bekommt
const UE = {
  abholen: { icon: 'haus', theke: 'Abholen bei mir', bestellen: 'Ich hole sie ab', eingang: 'Wird abgeholt', kurz: 'Abholen' },
  bringen: { icon: 'geschenk', theke: 'Ich bringe sie vorbei', bestellen: 'Bitte vorbeibringen', eingang: 'Vorbeibringen', kurz: 'Vorbeibringen' },
  versand: { icon: 'paket', theke: 'Versand per Post', bestellen: 'Bitte schicken', eingang: 'Versand per Post', kurz: 'Versand' },
};
const ST = {
  neu: { icon: 'glocke', marke: 'info' },
  angenommen: { icon: 'haken', marke: 'ok' },
  inarbeit: { icon: 'ofen', marke: 'gold' },
  fertig: { icon: 'plaetzchen', marke: 'ok' },
  uebergeben: { icon: 'daumen', marke: '' },
  abgelehnt: { icon: 'kreuz', marke: 'nein' },
};
const TERMIN_LABEL = { abholen: 'Abholbereit ab', bringen: 'Ich bringe sie am', versand: 'Ich schicke sie am' };
const KURZ_ALLERGEN = { gluten: 'Gluten', ei: 'Ei', milch: 'Milch', erdnuss: 'Erdnüsse', soja: 'Soja', sesam: 'Sesam', sulfit: 'Sulfite', lupine: 'Lupinen', sellerie: 'Sellerie', senf: 'Senf', fisch: 'Fisch', krebs: 'Krebstiere', weich: 'Weichtiere' };
const ERKANNT = { theke: 'eine Einladung zu einer Theke', bestellung: 'eine Bestellung für deinen Eingang', antwort: 'eine Antwort auf deine Bestellung' };
const EINFUEGEN_HILFE = 'Einladung, Bestellung oder Antwort – Krümelwerk erkennt, was es ist.';
const BEISPIEL_ID = 'beispiel-jonas';

// ───────── Zustand ─────────

/** familie aus dem Speicher, mit sicheren Standardwerten (alte Stände, kaputte Einträge). */
function fam() {
  const f = lesen('familie') || {};
  const liste = (x) => (Array.isArray(x) ? x.filter((b) => b && typeof b === 'object' && b.id && Array.isArray(b.posten)) : []);
  const t = f.theke && typeof f.theke === 'object' && Array.isArray(f.theke.sorten) ? f.theke : null;
  return { name: typeof f.name === 'string' ? f.name : '', theke: t, eingang: liste(f.eingang), ausgang: liste(f.ausgang) };
}
let eigen = 0;           // eigene Schreibvorgänge lösen kein Neuzeichnen über das Abo aus
function schreiben(pfad, wert) { eigen++; try { setzen(pfad, wert); } finally { eigen--; } }
const listeAendern = (wo, id, fn) => schreiben(`familie.${wo}`, fam()[wo].map((b) => (b.id === id ? fn({ ...b }) : b)));
const ohneLeere = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// ───────── Kleine Helfer ─────────

const basis = () => `${location.origin}${location.pathname}`;
const name = (id) => (REZEPT[id] ? REZEPT[id].name : id);
const sprache = (id) => { const r = REZEPT[id]; const l = r && LAENDER[r.land]; return l && l.sprache !== 'de' ? html` lang="${l.sprache}"` : ''; };
const stueckText = (n) => `${zahl(n)} Stück`;
const sortenText = (n) => (n === 1 ? '1 Sorte' : `${zahl(n)} Sorten`);
const zeitText = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };
const nachZeit = (a, b) => String(b.erstellt || '').localeCompare(String(a.erstellt || ''));

function allergenText(r) {
  const a = kennzahlen(r).allergene.enthalten;
  if (!a.length) return 'Ohne die 14 Hauptallergene';
  return `Enthält ${a.map((x) => (x.id === 'nuss' ? (x.arten && x.arten.length ? x.arten.join(', ') : 'Schalenfrüchte') : KURZ_ALLERGEN[x.id] || x.name)).join(', ')}`;
}

const bild = (id, klasse) => html`<span class="${klasse} bildflaeche"${bildFarbe(id)}>${icon('plaetzchen')}${bildTag(id)}</span>`;

function statusMarke(s, blick = 'eingang') {
  const x = ST[s] || ST.neu;
  const gesendet = blick === 'ausgang' && s === 'neu';
  return html`<span class="marke${x.marke ? ` marke--${x.marke}` : ''} fa-status"><span class="nur-vorlesen">Stand: </span>${icon(gesendet ? 'senden' : x.icon)} ${gesendet ? 'Gesendet, noch keine Antwort' : (F.STATUS[s] || F.STATUS.neu).name}</span>`;
}

const postenHtml = (posten) => html`<ul class="fa-posten" role="list">${posten.map((p) => html`<li><b class="zahl">${zahl(p.stueck)}</b> <span${sprache(p.rezept)}>${name(p.rezept)}</span></li>`)}</ul>`;

function datenHtml(b) {
  const u = UE[b.uebergabe] || UE.abholen;
  return html`<dl class="fa-daten">
    <div><dt>${icon(u.icon)} Übergabe</dt><dd>${u.eingang}</dd></div>
    ${b.adresse ? html`<div><dt>${icon('ort')} Adresse</dt><dd>${b.adresse.strasse}<br>${b.adresse.plz} ${b.adresse.ort}</dd></div>` : ''}
    ${b.termin ? html`<div><dt>${icon('kalender')} Wunschtermin</dt><dd>${F.datumText(b.termin)}</dd></div>` : ''}
    ${b.hinweis ? html`<div><dt>${icon('notiz')} Hinweis</dt><dd>${b.hinweis}</dd></div>` : ''}
    ${b.dank ? html`<div><dt>${icon('herz')} Als Dankeschön</dt><dd>${b.dank}</dd></div>` : ''}
  </dl>`;
}

/** Fokus nach dem Neuzeichnen setzen (Überschriften bekommen tabindex="-1"). */
function fokus(ziel) {
  requestAnimationFrame(() => {
    const el = typeof ziel === 'string' ? document.querySelector(ziel) : ziel;
    if (!el) return;
    if (!el.matches('a[href], button, input, select, textarea, [tabindex]')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'nearest' });
  });
}

/** Fehler an die Felder schreiben: p#fe-<schlüssel> zeigt den Text, Felder mit data-feld="<schlüssel> …" werden markiert. */
function fehlerZeigen(wurzel, fehler) {
  for (const p of $$('.feld-fehler[id^="fe-"]', wurzel)) { p.hidden = true; p.textContent = ''; }
  for (const el of $$('[aria-invalid]', wurzel)) el.removeAttribute('aria-invalid');
  const schluessel = Object.keys(fehler);
  const rest = [];
  for (const k of schluessel) {
    const p = wurzel.querySelector(`#fe-${k}`);
    if (p) { p.hidden = false; p.textContent = fehler[k]; } else rest.push(fehler[k]);
    for (const el of $$('[data-feld]', wurzel)) {
      if (el.dataset.feld.split(' ')[0] === k && el.type !== 'checkbox' && el.type !== 'radio') el.setAttribute('aria-invalid', 'true');
    }
  }
  const allgemein = wurzel.querySelector('#fe-formular');
  if (allgemein) {
    allgemein.hidden = !schluessel.length;
    allgemein.textContent = rest.length ? rest.join(' ') : schluessel.length === 1 ? 'Eine Angabe fehlt noch oder stimmt nicht – sie ist oben markiert.' : `${schluessel.length} Angaben fehlen noch oder stimmen nicht – sie sind oben markiert.`;
  }
  const erstes = $$('[data-feld]', wurzel).find((el) => el.dataset.feld.split(' ').some((k) => fehler[k]) && !el.closest('[hidden]'));
  if (erstes) { erstes.scrollIntoView({ block: 'center' }); erstes.focus({ preventScroll: true }); }
  return schluessel.length;
}

/** Beim Korrigieren verschwindet die Fehlermeldung des Feldes (und die Sammelmeldung, wenn keine mehr übrig ist). */
function fehlerWeg(el) {
  const wurzel = el.closest('form') || document;
  for (const k of (el.dataset.feld || '').split(' ')) {
    const p = k && wurzel.querySelector(`#fe-${k}`);
    if (p && !p.hidden) { p.hidden = true; p.textContent = ''; }
  }
  el.removeAttribute('aria-invalid');
  const allgemein = wurzel.querySelector('#fe-formular');
  if (allgemein && !allgemein.hidden && !$$('.feld-fehler[id^="fe-"]:not([hidden]):not(#fe-formular)', wurzel).length) allgemein.hidden = true;
}

function zeichenZaehler(feld) {
  const p = document.getElementById(`${feld.id}-zahl`);
  if (p) p.textContent = `${F.laenge(feld.value)} von ${feld.maxLength} Zeichen`;
}

// Krümel meldet sich erst, wenn er da ist – beim Öffnen eines Links wird er gerade erst eingerichtet.
let kruemelZeit = null;
function kruemelSagen(text, optionen) {
  clearTimeout(kruemelZeit);
  let versuche = 0;
  const los = () => {
    if (document.querySelector('.kr') || versuche++ > 16) { kruemelZeit = null; sagen(text, optionen); } else kruemelZeit = setTimeout(los, 250);
  };
  kruemelZeit = setTimeout(los, 300);
}

// ───────── Weitergeben: QR-Code, Teilen, Kopieren ─────────

const bloecke = new Map();
let blockNr = 0;

function teilenHtml({ link, nachricht, titel, qrTitel, qrText }) {
  const id = `fa-tb-${++blockNr}`;
  bloecke.set(id, { link, nachricht, titel });
  const qr = qrSvg(link, { klasse: 'fa-qr-bild', titel: qrTitel });
  return html`<div class="fa-teilen" data-block="${id}">
    ${String(qr) ? html`<figure class="fa-qr">${qr}<figcaption class="klein leise">${qrText}</figcaption></figure>`
      : html`<div class="hinweis">${icon('info')}<div><p>Für einen QR-Code ist dieser Link zu lang – schick ihn einfach als Nachricht.</p></div></div>`}
    <div class="fa-teilen-tun">
      <div class="feld"><label for="${id}-link">Link</label><input class="eingabe fa-link" id="${id}-link" readonly value="${link}" data-markieren aria-describedby="${id}-laenge"><p class="feld-hilfe" id="${id}-laenge">Der Link ist ${zahl(link.length)} Zeichen lang.</p></div>
      <div class="fa-knoepfe">
        <button type="button" class="knopf knopf--haupt" data-teilen="${id}">${icon('teilen')} Teilen</button>
        <button type="button" class="knopf" data-kopieren="link" data-block-id="${id}">${icon('kopieren')} Link kopieren</button>
        <button type="button" class="knopf" data-kopieren="nachricht" data-block-id="${id}">${icon('sprechblase')} Nachricht kopieren</button>
      </div>
      <details class="klappe fa-nachricht"><summary><span>Fertige Nachricht ansehen</span></summary><div class="klappe-inhalt"><p class="fa-nachricht-text">${nachricht}</p></div></details>
    </div>
  </div>`;
}

async function kopieren(inhalt, gemeldet) {
  try {
    if (!navigator.clipboard) throw new Error('keine Zwischenablage');
    await navigator.clipboard.writeText(inhalt);
    melden(gemeldet);
  } catch {
    const d = dialog({
      titel: 'Zum Kopieren markieren',
      inhalt: html`<p>Das automatische Kopieren hat dieser Browser verweigert. Der Text ist markiert – kopiere ihn von Hand (lange drücken oder Strg+C).</p><label class="nur-vorlesen" for="fa-kopie">Text zum Kopieren</label><textarea class="textfeld fa-kopie" id="fa-kopie" readonly rows="8">${inhalt}</textarea>`,
      fuss: html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>`,
    });
    const feld = $('textarea', d.el); feld.focus(); feld.select();
  }
}
async function teilen({ titel, nachricht }) {
  const daten = { title: titel, text: nachricht };
  if (navigator.share && (!navigator.canShare || navigator.canShare(daten))) {
    try { await navigator.share(daten); } catch (e) { if (e && e.name !== 'AbortError') kopieren(nachricht, 'Teilen hat nicht geklappt – die Nachricht ist stattdessen kopiert.'); }
  } else kopieren(nachricht, 'Teilen kann dieser Browser nicht – die Nachricht ist stattdessen kopiert. Füge sie in deinen Messenger oder deine Mail ein.');
}
function teilenAnbinden(wurzel) {
  return [
    an(wurzel, 'click', '[data-teilen]', (e, b) => { const x = bloecke.get(b.dataset.teilen); if (x) teilen(x); }),
    an(wurzel, 'click', '[data-kopieren]', (e, b) => {
      const x = bloecke.get(b.dataset.blockId);
      if (!x) return;
      if (b.dataset.kopieren === 'link') kopieren(x.link, 'Link kopiert.');
      else kopieren(x.nachricht, 'Nachricht kopiert – füge sie in deinen Messenger oder deine Mail ein.');
    }),
    an(wurzel, 'focusin', '[data-markieren]', (e, i) => i.select()),
  ];
}

// ───────── Bausteine der Seiten ─────────

function unterNav(aktiv) {
  const neu = fam().eingang.filter((b) => b.status === 'neu').length;
  const punkte = [['', 'Übersicht', 'familie'], ['theke', 'Meine Theke', 'markt'], ['eingang', 'Eingang', 'brief'], ['ausgang', 'Ausgang', 'senden']];
  return html`<nav class="fa-nav nicht-drucken" aria-label="Familien-Theke"><ul role="list">${punkte.map(([t, n, ic]) => html`<li><a href="#/familie${t ? `/${t}` : ''}"${aktiv === t ? html` aria-current="page"` : ''}>${icon(ic)}<span>${n}</span>${t === 'eingang' && neu ? html`<b class="fa-nav-zahl"><span class="nur-vorlesen">, </span>${neu}<span class="nur-vorlesen"> neu</span></b>` : ''}</a></li>`)}</ul></nav>`;
}

const kopf = (vorzeile, titel, text) => html`<header class="fa-kopf"><p class="vorzeile">${vorzeile}</p><h1 tabindex="-1">${titel}</h1>${text ? html`<p class="fa-einleitung">${text}</p>` : ''}</header>`;

function einfuegenHtml(id, { label = 'Link oder Code einfügen', knopf = 'Öffnen' } = {}) {
  return html`<form class="fa-einfuegen" data-einfuegen novalidate>
    <div class="feld">
      <label for="${id}">${label}</label>
      <textarea class="textfeld fa-code" id="${id}" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…/#/familie/…" aria-describedby="${id}-hilfe ${id}-fehler"></textarea>
      <p class="feld-hilfe" id="${id}-hilfe">${EINFUEGEN_HILFE}</p>
      <p class="feld-fehler" id="${id}-fehler" hidden></p>
    </div>
    <button type="submit" class="knopf">${icon('link')} ${knopf}</button>
  </form>`;
}
function einfuegenAbschicken(e, form) {
  e.preventDefault();
  const feld = $('textarea', form), fehler = $('.feld-fehler', form);
  const t = F.linkLesen(feld.value);
  if (!t) {
    fehler.hidden = false;
    fehler.textContent = feld.value.trim() ? 'Darin steckt kein Krümelwerk-Link. Kopiere den ganzen Link aus der Nachricht – er enthält „#/familie/“.' : 'Füge zuerst einen Link oder Code ein.';
    feld.setAttribute('aria-invalid', 'true');
    feld.focus();
    return;
  }
  gehe(F.LINK_PFAD[t.art] + t.code);
}
function einfuegenPruefen(e, feld) {
  const form = feld.closest('form');
  if (!form) return;
  const t = F.linkLesen(feld.value);
  feld.removeAttribute('aria-invalid');
  $('.feld-fehler', form).hidden = true;
  $('.feld-hilfe', form).textContent = t ? `Erkannt: ${ERKANNT[t.art]}. Tippe auf „Öffnen“.` : EINFUEGEN_HILFE;
}

function fehlerSeite(ort, { aktiv = null, vorzeile = 'Familie', titel, text, einfuegen = true }) {
  ort.innerHTML = html`<div class="huelle fa">
    ${unterNav(aktiv)}
    <div class="fa-fehlerseite">
      <div class="leer">${icon('warnung')}<p class="vorzeile">${vorzeile}</p><h1 tabindex="-1">${titel}</h1><p>${text}</p></div>
      ${einfuegen ? html`<section class="karte karte--polster fa-schmal" aria-labelledby="fa-fs-t"><h2 id="fa-fs-t" class="fa-h3">Link noch einmal einfügen</h2>
        <p class="klein leise">Messenger brechen lange Links manchmal um oder kürzen sie. Kopiere den ganzen Link aus der Nachricht und füge ihn hier ein.</p>${einfuegenHtml('fa-fs-code')}</section>` : ''}
      <p class="fa-mitte"><a class="knopf" href="#/familie">${icon('links')} Zur Übersicht</a></p>
    </div>
  </div>`;
}

// ───────── Beispiele zum Ausprobieren ─────────

function beispielTheke() {
  return {
    id: 'beispiel', name: 'Omas Backstube', von: 'Oma Lotte',
    sorten: [{ rezept: 'vanillekipferl', max: 200 }, { rezept: 'zimtsterne', max: 100 }, { rezept: 'elisenlebkuchen' }, { rezept: 'spritzgebaeck' }, { rezept: 'kokosmakronen', max: 80 }].filter((s) => REZEPT[s.rezept]),
    uebergabe: ['abholen', 'bringen', 'versand'],
    schluss: F.tagePlus(F.heuteText(), 7),
    gruss: 'Ich backe wieder für euch. Sucht euch aus, worauf ihr Lust habt – ich freue mich auf eure Bestellungen.',
  };
}
function beispielBestellung() {
  const t = fam().theke;
  const sorten = (t && t.sorten.length ? t.sorten : beispielTheke().sorten).slice(0, 3);
  const mengen = [40, 30, 20];
  const ueb = t ? (t.uebergabe.includes('bringen') ? 'bringen' : t.uebergabe[0]) : 'bringen';
  const jetzt = new Date().toISOString();
  return ohneLeere({
    id: BEISPIEL_ID, theke: t ? t.id : 'beispiel', von: 'Jonas',
    posten: sorten.map((s, i) => ({ rezept: s.rezept, stueck: Math.min(mengen[i], s.max || 2000) })),
    uebergabe: ueb, adresse: ueb === 'abholen' ? undefined : { strasse: 'Musterweg 1', plz: '12345', ort: 'Musterstadt' },
    termin: F.tagePlus(F.heuteText(), 5), hinweis: 'Eine Sorte bitte extra verpacken – die ist ein Geschenk.', dank: 'Ein Glas Honig vom Imker nebenan',
    erstellt: jetzt, empfangen: jetzt, status: 'neu', beispiel: true,
  });
}

// ───────── Übersicht ─────────

function uebersicht(ort, frage, ab, neuZeichnen) {
  const beispielCode = F.thekeKodieren(beispielTheke());
  function zeichnen() {
    const f = fam();
    const neu = f.eingang.filter((b) => b.status === 'neu').length;
    const beantwortet = f.ausgang.filter((b) => b.antwort).length;
    const t = f.theke;
    const hatBeispiel = f.eingang.some((b) => b.id === BEISPIEL_ID);
    ort.innerHTML = html`<div class="huelle fa">
      ${unterNav('')}
      ${kopf('Familie & Freunde', 'Plätzchen bestellen in der Familie', 'Wer backt, öffnet eine Theke und schickt den Link herum. Die anderen suchen sich ihre Lieblingssorten aus – und die Bestellung kommt als Link zurück.')}

      <ol class="fa-schritte" role="list">
        <li><span class="fa-schritt-nr" aria-hidden="true">1</span>${icon('markt')}<div><b><span class="nur-vorlesen">Schritt 1: </span>Theke öffnen</b><span>Sorten, Übergabe und Bestellschluss festlegen.</span></div></li>
        <li><span class="fa-schritt-nr" aria-hidden="true">2</span>${icon('senden')}<div><b><span class="nur-vorlesen">Schritt 2: </span>Link schicken</b><span>Per Messenger, Mail oder QR-Code an die Familie.</span></div></li>
        <li><span class="fa-schritt-nr" aria-hidden="true">3</span>${icon('brief')}<div><b><span class="nur-vorlesen">Schritt 3: </span>Bestellung kommt zurück</b><span>Als Link – ein Tipp darauf, und sie liegt in deinem Eingang.</span></div></li>
      </ol>

      <div class="fa-einstiege">
        <section class="karte karte--polster fa-einstieg" aria-labelledby="fa-e-backen">
          <h2 id="fa-e-backen">${icon('ofen')} Ich backe</h2>
          <p>${t ? html`Deine Theke <b>„${t.name}“</b> bietet ${sortenText(t.sorten.length)} an${t.schluss ? html` – Bestellschluss ${F.datumText(t.schluss)}` : ''}.` : 'Öffne deine Theke und lade die Familie zum Bestellen ein. Du entscheidest, was es gibt und wie viel.'}</p>
          <a class="knopf knopf--haupt knopf--gross knopf--block" href="#/familie/theke">${icon('markt')} ${t ? 'Meine Theke' : 'Theke öffnen'}</a>
          <a class="fa-zaehler" href="#/familie/eingang">${icon('brief')}<span>Eingang</span><span class="fa-zaehler-zahl"><b>${neu}</b> neu · <b>${f.eingang.length}</b> gesamt</span></a>
        </section>
        <section class="karte karte--polster fa-einstieg" aria-labelledby="fa-e-bestellen">
          <h2 id="fa-e-bestellen">${icon('korb')} Ich möchte bestellen</h2>
          <p>Dafür brauchst du eine Einladung: den Link zur Theke von der Person, die backt. Tippe ihn in deiner Nachricht an – oder füge ihn hier ein.</p>
          ${einfuegenHtml('fa-ue-code')}
          <a class="fa-zaehler" href="#/familie/ausgang">${icon('senden')}<span>Ausgang</span><span class="fa-zaehler-zahl"><b>${f.ausgang.length}</b> ${f.ausgang.length === 1 ? 'Bestellung' : 'Bestellungen'} · <b>${beantwortet}</b> beantwortet</span></a>
        </section>
      </div>

      <section class="fa-ehrlich" aria-labelledby="fa-ehrlich-t">
        <h2 id="fa-ehrlich-t">So geht es ohne Server</h2>
        <ul class="fa-fakten" role="list">
          <li>${icon('schloss')}<p><strong>Alles steckt im Link.</strong> Deine Bestellung geht nur an die Menschen, denen du ihn schickst – Krümelwerk speichert nichts davon auf einem Server.</p></li>
          <li>${icon('euro')}<p><strong>Nichts wird bezahlt oder verschickt.</strong> Krümelwerk überbringt nur die Nachricht. Plätzchen und Dankeschön tauscht ihr selbst aus.</p></li>
          <li>${icon('handy')}<p><strong>Im richtigen Browser öffnen.</strong> Öffne Links in dem Browser, in dem du Krümelwerk benutzt – sonst fehlen dort deine Theke und deine Bestellungen. Öffnet sich ein anderer, kopiere den Link und füge ihn oben ein.</p></li>
        </ul>
      </section>

      <section class="karte karte--tief karte--polster fa-probe" aria-labelledby="fa-probe-t">
        <h2 id="fa-probe-t">${icon('funkeln')} Zum Ausprobieren – ohne zweites Gerät</h2>
        <p>Sieh dir an, wie eine Theke für die Familie aussieht, und bestell probehalber. Oder leg eine Beispiel-Bestellung von Jonas in deinen Eingang. Beides ist deutlich als Beispiel markiert und lässt sich wieder entfernen.</p>
        <div class="fa-knoepfe">
          <a class="knopf" href="#/familie/bestellen?t=${beispielCode}">${icon('auge')} Beispiel-Theke ansehen</a>
          ${hatBeispiel ? html`<button type="button" class="knopf knopf--gefahr" data-tun="beispiel-weg">${icon('muell')} Beispiel-Bestellung entfernen</button>`
            : html`<button type="button" class="knopf" data-tun="beispiel">${icon('brief')} Beispiel-Bestellung in den Eingang legen</button>`}
        </div>
      </section>
    </div>`;
  }
  neuZeichnen.fn = () => { zeichnen(); fokus(ort.querySelector('[data-tun^="beispiel"]')); };
  ab.push(abonnieren('familie', () => { if (!eigen) zeichnen(); }));
  zeichnen();
  return { titel: 'Familie' };
}

// ───────── Theke (wer backt) ─────────

function thekeSeite(ort, frage, ab) {
  const filter = { text: '', kat: '', nurGewaehlt: false };

  function ergebnisHtml(t) {
    const code = F.thekeKodieren(t);
    const link = F.linkBauen('theke', code, basis());
    const vorbei = t.schluss && t.schluss < F.heuteText();
    return html`<section class="karte karte--polster karte--gold fa-ergebnis" aria-labelledby="fa-erg-t">
      <p class="vorzeile">Deine Einladung</p>
      <h2 id="fa-erg-t" tabindex="-1">„${t.name}“ ${vorbei ? 'hat geschlossen' : 'ist offen'}</h2>
      <p class="fa-eckdaten">${sortenText(t.sorten.length)} · ${t.uebergabe.map((u) => UE[u].kurz).join(', ')}${t.schluss ? html` · Bestellschluss ${F.datumText(t.schluss)}` : ' · ohne Bestellschluss'}</p>
      ${vorbei ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div><p><strong>Der Bestellschluss ist vorbei.</strong> Über den Link kann niemand mehr bestellen. Setz unten ein neues Datum, um die Theke wieder zu öffnen.</p></div></div>` : ''}
      ${teilenHtml({ link, nachricht: F.nachrichtTheke(t, link), titel: `${t.name} – Plätzchen bestellen`, qrTitel: `QR-Code mit der Einladung zu „${t.name}“`, qrText: 'Zum Abscannen mit der Handykamera' })}
      <p class="klein leise">Wer den Link öffnet, sieht deine Theke und kann bestellen. Ein verschickter Link behält den Stand, mit dem du ihn verschickt hast – nach größeren Änderungen schick am besten den neuen hinterher.</p>
      <div class="fa-knoepfe">
        <a class="knopf" href="#/familie/bestellen?t=${code}">${icon('auge')} So sieht die Familie deine Theke</a>
        <button type="button" class="knopf" data-tun="aendern">${icon('stift')} Theke ändern</button>
        <button type="button" class="knopf knopf--gefahr" data-tun="schliessen">${icon('muell')} Theke schließen</button>
      </div>
    </section>`;
  }

  function sorteHtml(r, gewaehlt, max, merk) {
    const id = r.id;
    return html`<li class="fa-sorte${gewaehlt ? ' fa-gewaehlt' : ''}" data-zeile="${id}" data-kat="${r.kategorie}" data-such="${glaetten(`${kennzahlen(r).suchtext} ${KATEGORIEN[r.kategorie].lang}`)}">
      <label class="fa-sorte-wahl" for="fa-s-${id}">
        <span class="kasten"><input type="checkbox" id="fa-s-${id}" data-sorte="${id}" data-feld="sorten"${gewaehlt ? html` checked` : ''}></span>
        ${bild(id, 'fa-sorte-bild')}
        <span class="fa-sorte-text"><span class="fa-sorte-name"${sprache(id)}>${r.name}</span><small>${KATEGORIEN[r.kategorie].name}</small>${merk ? html`<span class="marke marke--gold fa-merk">${icon(merk === 'plan' ? 'plan' : 'herz')} ${merk === 'plan' ? 'Im Backplan' : 'Lieblingsrezept'}</span>` : ''}</span>
      </label>
      <div class="fa-max"${gewaehlt ? '' : html` hidden`}>
        <label for="fa-m-${id}">Höchstens<span class="nur-vorlesen"> (Stück ${r.name})</span></label>
        <input class="eingabe fa-max-feld" id="fa-m-${id}" type="number" inputmode="numeric" min="1" max="2000" step="10" value="${max || ''}" placeholder="beliebig" data-max="${id}" data-feld="max-${id}" aria-describedby="fe-max-${id}">
        <span aria-hidden="true">Stück</span>
        <p class="feld-fehler" id="fe-max-${id}" hidden></p>
      </div>
    </li>`;
  }

  function formHtml(t) {
    const f = fam();
    const gewaehlt = new Map((t ? t.sorten : []).map((s) => [s.rezept, s.max]));
    const favoriten = new Set(lesen('favoriten') || []);
    const imPlanRezepte = new Set((lesen('plan') || []).map((p) => p && p.rezept));
    const merk = (r) => (imPlanRezepte.has(r.id) ? 'plan' : favoriten.has(r.id) ? 'fav' : '');
    // Eigene Rezepte kennt nur dieses Gerät – wer den Einladungslink öffnet, könnte sie nicht sehen. In die Theke kommen deshalb
    // nur die mitgebrachten Sorten.
    const mitgebracht = REZEPTE.slice(0, EINGEBAUT);
    const hatEigene = REZEPTE.length > EINGEBAUT;
    const liste = [...mitgebracht.filter((r) => merk(r)), ...mitgebracht.filter((r) => !merk(r))];
    const kategorien = Object.entries(KATEGORIEN).filter(([id]) => mitgebracht.some((r) => r.kategorie === id));
    const ueb = t ? t.uebergabe : ['abholen'];
    const heute = F.heuteText();
    return html`<form class="fa-form" id="fa-theke-form" novalidate aria-labelledby="fa-form-t">
      <div class="fa-form-kopf"><h2 id="fa-form-t" tabindex="-1">${t ? 'Theke ändern' : 'Theke einrichten'}</h2>
        ${t ? '' : html`<p class="leise">Vier kurze Schritte, dann bekommst du den Einladungslink für die Familie.</p>`}</div>

      <section class="karte karte--polster fa-block" aria-labelledby="fa-t1">
        <h3 id="fa-t1">Deine Theke</h3>
        <div class="fa-felder">
          <div class="feld"><label for="fa-t-name">Name der Theke</label>
            <input class="eingabe" id="fa-t-name" data-feld="name" type="text" maxlength="40" autocomplete="off" placeholder="Omas Backstube" value="${t ? t.name : ''}" aria-required="true" aria-describedby="fe-name">
            <p class="feld-fehler" id="fe-name" hidden></p></div>
          <div class="feld"><label for="fa-t-von">Dein Name</label>
            <input class="eingabe" id="fa-t-von" data-feld="von" type="text" maxlength="40" autocomplete="nickname" placeholder="Oma Lotte" value="${t ? t.von : f.name}" aria-required="true" aria-describedby="fa-t-von-hilfe fe-von">
            <p class="feld-hilfe" id="fa-t-von-hilfe">So unterschreibst du Einladung und Antworten.</p>
            <p class="feld-fehler" id="fe-von" hidden></p></div>
        </div>
      </section>

      <fieldset class="karte karte--polster fa-block fa-sorten" aria-describedby="fa-t-zahl fe-sorten">
        <legend class="fa-legende"><h3>Sorten</h3></legend>
        <p class="leise fa-legende-text">Was bietest du an? Deine Lieblingsrezepte und was schon im Backplan steht, stehen oben. Mit einer Höchstmenge kann niemand mehr bestellen, als du backen magst.</p>
        ${hatEigene ? html`<p class="leise fa-legende-text">${icon('info')} Deine eigenen Rezepte stehen hier nicht: Sie liegen nur auf diesem Gerät, die Familie könnte sie über den Link nicht sehen. Verschicken kannst du sie einzeln unter <a href="#/eigene">Meine Rezepte</a>.</p>` : ''}
        <div class="fa-filter" role="search">
          <div class="suche">${icon('suche')}<label class="nur-vorlesen" for="fa-t-suche">Sorten durchsuchen</label>
            <input class="eingabe" id="fa-t-suche" type="search" autocomplete="off" spellcheck="false" placeholder="Sorte oder Zutat" value="${filter.text}"></div>
          <div class="feld"><label class="nur-vorlesen" for="fa-t-kat">Gebäckart</label>
            <select class="auswahl" id="fa-t-kat"><option value="">Alle Gebäckarten</option>${kategorien.map(([id, k]) => html`<option value="${id}"${filter.kat === id ? html` selected` : ''}>${k.name}</option>`)}</select></div>
          <button type="button" class="chip" data-tun="nur-gewaehlt" aria-pressed="${filter.nurGewaehlt}">Nur ausgewählte</button>
        </div>
        <p class="fa-zahl" id="fa-t-zahl" role="status"></p>
        <p class="feld-fehler" id="fe-sorten" hidden></p>
        <ul class="fa-sortenliste" role="list">${liste.map((r) => sorteHtml(r, gewaehlt.has(r.id), gewaehlt.get(r.id), merk(r)))}</ul>
        <p class="fa-nichts leise" id="fa-t-nichts" hidden>Keine Sorte passt zu deiner Suche.</p>
      </fieldset>

      <fieldset class="karte karte--polster fa-block" aria-describedby="fe-uebergabe">
        <legend class="fa-legende"><h3>Übergabe</h3></legend>
        <p class="leise fa-legende-text">Wie kommen die Plätzchen zur Familie? Mehreres ist möglich – wer bestellt, sucht sich eines aus.</p>
        <div class="fa-wahl">${Object.keys(UE).map((u) => html`<label class="kasten fa-wahl-feld"><input type="checkbox" value="${u}" data-feld="uebergabe"${ueb.includes(u) ? html` checked` : ''}><span>${icon(UE[u].icon)} ${UE[u].theke}</span></label>`)}</div>
        <p class="feld-fehler" id="fe-uebergabe" hidden></p>
      </fieldset>

      <section class="karte karte--polster fa-block" aria-labelledby="fa-t4">
        <h3 id="fa-t4">Bestellschluss und Gruß</h3>
        <div class="fa-felder">
          <div class="feld"><label for="fa-t-schluss">Bestellschluss <span class="fa-optional">(freiwillig)</span></label>
            <input class="eingabe" id="fa-t-schluss" data-feld="schluss" type="date" min="${heute}" value="${t && t.schluss ? t.schluss : ''}" aria-describedby="fa-t-schluss-hilfe fe-schluss">
            <p class="feld-hilfe" id="fa-t-schluss-hilfe">Bis einschließlich zu diesem Tag kann man bestellen.</p>
            <p class="feld-fehler" id="fe-schluss" hidden></p></div>
          <div class="feld"><label for="fa-t-gruss">Kurzer Gruß <span class="fa-optional">(freiwillig)</span></label>
            <textarea class="textfeld" id="fa-t-gruss" data-feld="gruss" data-zaehle maxlength="200" rows="3" placeholder="Ich backe wieder für euch – sucht euch aus, worauf ihr Lust habt." aria-describedby="fa-t-gruss-zahl fe-gruss">${t && t.gruss ? t.gruss : ''}</textarea>
            <p class="feld-hilfe" id="fa-t-gruss-zahl">${F.laenge(t && t.gruss ? t.gruss : '')} von 200 Zeichen</p>
            <p class="feld-fehler" id="fe-gruss" hidden></p></div>
        </div>
      </section>

      <div class="fa-absenden">
        <p class="feld-fehler" id="fe-formular" hidden></p>
        <button type="submit" class="knopf knopf--haupt knopf--gross">${icon('link')} ${t ? 'Änderungen speichern' : 'Einladungslink erstellen'}</button>
      </div>
    </form>`;
  }

  function zahlZeigen() {
    const n = $$('[data-sorte]', ort).filter((i) => i.checked).length;
    const p = $('#fa-t-zahl', ort);
    if (p) p.textContent = n ? `${sortenText(n)} ausgewählt` : 'Noch keine Sorte ausgewählt';
  }
  function filtern(ansage = false) {
    const worte = glaetten(filter.text).split(/\s+/).filter(Boolean);
    let sichtbar = 0;
    for (const z of $$('.fa-sorte', ort)) {
      const passt = (!filter.kat || z.dataset.kat === filter.kat) && (!filter.nurGewaehlt || $('[data-sorte]', z).checked) && worte.every((w) => z.dataset.such.includes(w));
      z.hidden = !passt;
      if (passt) sichtbar++;
    }
    const nichts = $('#fa-t-nichts', ort);
    if (nichts) nichts.hidden = sichtbar > 0;
    if (ansage) ansagen(sichtbar ? `${sortenText(sichtbar)} sichtbar.` : 'Keine Sorte passt.');
  }
  function zeichnen(ziel) {
    const t = fam().theke;
    ort.innerHTML = html`<div class="huelle fa">
      ${unterNav('theke')}
      ${kopf('Ich backe', 'Meine Theke', t ? '' : 'Lege fest, was du anbietest. Daraus wird ein Einladungslink, den du an die Familie schickst – per Messenger, Mail oder als QR-Code.')}
      ${t ? ergebnisHtml(t) : ''}
      ${formHtml(t)}
    </div>`;
    zahlZeigen();
    filtern();
    if (ziel) fokus(ziel);
  }

  function speichern(form) {
    const sorten = $$('[data-sorte]', form).filter((i) => i.checked).map((i) => {
      const id = i.dataset.sorte;
      const m = $(`#fa-m-${id}`, form).value.trim();
      return m === '' ? { rezept: id } : { rezept: id, max: Number(m) };
    });
    const roh = {
      name: F.saeubern($('#fa-t-name', form).value), von: F.saeubern($('#fa-t-von', form).value), sorten,
      uebergabe: $$('[data-feld="uebergabe"]', form).filter((i) => i.checked).map((i) => i.value),
      schluss: $('#fa-t-schluss', form).value || undefined, gruss: F.saeubern($('#fa-t-gruss', form).value) || undefined,
    };
    // Eine fehlerhafte Sorte kann hinter einem Filter verborgen sein – dann den Filter lösen.
    const fehler = F.thekePruefen(roh);
    if (Object.keys(fehler).length) {
      if (Object.keys(fehler).some((k) => k.startsWith('max-')) || fehler.sorten) { Object.assign(filter, { text: '', kat: '', nurGewaehlt: false }); $('#fa-t-suche', form).value = ''; $('#fa-t-kat', form).value = ''; $('[data-tun="nur-gewaehlt"]', form).setAttribute('aria-pressed', 'false'); filtern(); }
      fehlerZeigen(form, fehler);
      return;
    }
    const alt = fam().theke;
    const theke = ohneLeere({ id: alt ? alt.id : neueId('t'), name: roh.name, von: roh.von, sorten: roh.sorten, uebergabe: roh.uebergabe, schluss: roh.schluss, gruss: roh.gruss });
    schreiben('familie.theke', theke);
    if (!fam().name) schreiben('familie.name', theke.von);
    zeichnen('#fa-erg-t');
    ansagen(alt ? 'Deine Theke ist gespeichert. Der neue Einladungslink ist fertig.' : 'Deine Theke ist offen. Der Einladungslink ist fertig.');
  }

  ab.push(
    an(ort, 'change', '[data-sorte]', (e, i) => {
      const zeile = i.closest('.fa-sorte');
      $('.fa-max', zeile).hidden = !i.checked;
      zeile.classList.toggle('fa-gewaehlt', i.checked);
      zahlZeigen();
      if (filter.nurGewaehlt) filtern();
    }),
    an(ort, 'input', '#fa-t-suche', entprellen((e, i) => { filter.text = i.value; filtern(true); }, 200)),
    an(ort, 'change', '#fa-t-kat', (e, s) => { filter.kat = s.value; filtern(true); }),
    an(ort, 'click', '[data-tun="nur-gewaehlt"]', (e, b) => { filter.nurGewaehlt = !filter.nurGewaehlt; b.setAttribute('aria-pressed', String(filter.nurGewaehlt)); filtern(true); }),
    an(ort, 'input', '[data-zaehle]', (e, i) => zeichenZaehler(i)),
    an(ort, 'submit', '#fa-theke-form', (e, form) => { e.preventDefault(); speichern(form); }),
    an(ort, 'click', '[data-tun="aendern"]', () => { const h = $('#fa-form-t', ort); h.scrollIntoView({ block: 'start' }); h.focus({ preventScroll: true }); }),
    an(ort, 'click', '[data-tun="schliessen"]', async () => {
      const ja = await fragen({ titel: 'Theke schließen?', text: 'Deine Einstellungen für die Theke werden gelöscht. Verschickte Einladungslinks lassen sich nicht zurückholen – wer einen hat, kann weiter bestellen. Eingang und Ausgang bleiben, wie sie sind.', ja: 'Theke schließen', gefahr: true });
      if (!ja) return;
      schreiben('familie.theke', null);
      zeichnen('#fa-form-t');
      melden('Die Theke ist geschlossen.');
    }),
  );
  zeichnen();
  return { titel: 'Meine Theke' };
}

// ───────── Bestellen (wer bestellt) ─────────

function bestellSeite(ort, frage, ab) {
  if (!frage.t) {
    fehlerSeite(ort, { titel: 'Hier fehlt die Einladung', text: 'Zum Bestellen brauchst du den Link zur Theke von der Person, die backt. Öffne ihn aus deiner Nachricht oder füge ihn hier ein.' });
    return { titel: 'Bestellen' };
  }
  const erg = F.thekeLesen(frage.t);
  if (!erg.ok) {
    fehlerSeite(ort, { titel: 'Diese Einladung lässt sich nicht öffnen', text: erg.fehler });
    return { titel: 'Einladung fehlerhaft' };
  }
  const t = erg.theke;
  const heute = F.heuteText();
  const eigene = !!(fam().theke && fam().theke.id === t.id);
  const beispiel = t.id === 'beispiel';
  let aktuelleId = null;

  const kopfHtml = html`<header class="fa-kopf fa-theke-kopf">
    <p class="vorzeile">Einladung von ${t.von}</p>
    <h1 tabindex="-1">${t.name}</h1>
    <ul class="fa-marken" role="list">
      ${t.schluss ? html`<li class="marke marke--gold">${icon('kalender')} Bestellschluss ${F.datumText(t.schluss, heute)}</li>` : ''}
      ${t.uebergabe.map((u) => html`<li class="marke">${icon(UE[u].icon)} ${UE[u].kurz}</li>`)}
    </ul>
    ${t.gruss ? html`<div class="zettel fa-gruss"><p class="zettel-kopf">${icon('notiz')} Gruß von ${t.von}</p><p>${t.gruss}</p></div>` : ''}
    ${beispiel ? html`<div class="hinweis">${icon('funkeln')}<div><p><strong>Das ist eine Beispiel-Theke.</strong> Oma Lotte gibt es nicht – probier einfach alles aus. Am Ende kannst du die Bestellung selbst im Eingang öffnen und so beide Seiten sehen.</p></div></div>`
      : eigene ? html`<div class="hinweis">${icon('info')}<div><p><strong>Das ist deine eigene Theke</strong> – so sieht sie für die Familie aus. Du kannst probehalber bestellen.</p></div></div>` : ''}
    ${erg.entfallen ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div><p>${erg.entfallen === 1 ? 'Eine Sorte' : `${erg.entfallen} Sorten`} aus der Einladung kennt diese Version von Krümelwerk nicht – sie fehlen hier. Lade die Seite neu, dann sind sie vielleicht dabei.</p></div></div>` : ''}
  </header>`;

  if (t.schluss && t.schluss < heute) {
    ort.innerHTML = html`<div class="huelle fa">${unterNav(null)}${kopfHtml}
      <div class="hinweis hinweis--achtung fa-schmal">${icon('sanduhr')}<div><p><strong>Bestellschluss war ${F.datumText(t.schluss, heute)}.</strong> Über diesen Link nimmt ${t.von} keine Bestellungen mehr an. Frag am besten direkt nach – vielleicht ist noch etwas übrig.</p></div></div>
      <p class="fa-mitte"><a class="knopf" href="#/familie">${icon('links')} Zur Übersicht</a></p></div>`;
    return { titel: `Bestellschluss – ${t.name}` };
  }

  const f = fam();
  const letzteAdresse = (f.ausgang.find((b) => b.adresse) || {}).adresse || {};
  const angebotHtml = (s) => {
    const r = REZEPT[s.rezept], id = r.id, max = s.max || 2000;
    return html`<li class="karte fa-angebot" data-angebot="${id}">
      ${bild(id, 'fa-angebot-bild')}
      <div class="fa-angebot-text">
        <h3 class="fa-angebot-name"${sprache(id)}>${r.name}</h3>
        <p class="fa-angebot-unter">${r.untertitel}</p>
        <p class="fa-allergene klein" id="fa-al-${id}">${icon('schild')} ${allergenText(r)}</p>
      </div>
      <div class="fa-angebot-menge">
        <label class="fa-menge-name" for="fa-st-${id}">Stück<span class="nur-vorlesen"> ${r.name}</span></label>
        <div class="zaehler">
          <button type="button" data-schritt="-10" data-fuer="${id}" aria-label="10 weniger ${r.name}">${icon('minus')}</button>
          <input id="fa-st-${id}" data-stueck="${id}" data-feld="stueck-${id} posten" type="number" inputmode="numeric" min="0" max="${max}" step="10" value="0" aria-describedby="fa-mx-${id} fe-stueck-${id} fa-al-${id}">
          <button type="button" data-schritt="10" data-fuer="${id}" aria-label="10 mehr ${r.name}">${icon('plus')}</button>
        </div>
        <span class="klein leise" id="fa-mx-${id}">${s.max ? `höchstens ${stueckText(s.max)}` : 'in Zehnerschritten'}</span>
        <p class="feld-fehler" id="fe-stueck-${id}" hidden></p>
      </div>
    </li>`;
  };
  const einzig = t.uebergabe.length === 1 ? t.uebergabe[0] : '';

  ort.innerHTML = html`<div class="huelle fa">
    ${unterNav(null)}
    ${kopfHtml}
    <form id="fa-b-form" class="fa-form" novalidate aria-label="Bestellung bei ${t.name}">
      <fieldset class="fa-block fa-angebote" aria-describedby="fe-posten">
        <legend class="fa-legende"><h2>Was darf es sein?</h2></legend>
        <p class="leise fa-legende-text">Wähle die Stückzahl mit Plus und Minus oder tippe sie ein. Die Allergene gelten für das Grundrezept – frag nach, wenn es darauf ankommt.</p>
        <p class="feld-fehler" id="fe-posten" hidden></p>
        <ul class="fa-angebotsliste" role="list">${t.sorten.map(angebotHtml)}</ul>
        <p class="fa-auswahl" id="fa-b-summe">Noch nichts ausgewählt.</p>
      </fieldset>

      <section class="karte karte--polster fa-block" aria-labelledby="fa-b2">
        <h2 id="fa-b2">Über dich und die Übergabe</h2>
        <div class="feld fa-feld-schmal"><label for="fa-b-von">Dein Name</label>
          <input class="eingabe" id="fa-b-von" data-feld="von" type="text" maxlength="40" autocomplete="given-name" value="${f.name}" aria-required="true" aria-describedby="fa-b-von-hilfe fe-von">
          <p class="feld-hilfe" id="fa-b-von-hilfe">So weiß ${t.von}, von wem die Bestellung kommt.</p>
          <p class="feld-fehler" id="fe-von" hidden></p></div>

        <fieldset class="fa-gruppe" aria-describedby="fe-uebergabe">
          <legend class="feld-name">Wie kommen die Plätzchen zu dir?</legend>
          <div class="fa-wahl">${t.uebergabe.map((u) => html`<label class="kasten fa-wahl-feld"><input type="radio" name="fa-uebergabe" value="${u}" data-feld="uebergabe"${einzig === u ? html` checked` : ''}><span>${icon(UE[u].icon)} ${UE[u].bestellen}</span></label>`)}</div>
          <p class="feld-fehler" id="fe-uebergabe" hidden></p>
        </fieldset>

        <fieldset class="fa-gruppe fa-adresse" id="fa-b-adresse"${einzig === 'bringen' || einzig === 'versand' ? '' : html` hidden`}>
          <legend class="feld-name">Wohin sollen sie kommen?</legend>
          <div class="feld"><label for="fa-b-strasse">Straße und Hausnummer</label>
            <input class="eingabe" id="fa-b-strasse" name="strasse" data-feld="strasse" type="text" maxlength="60" autocomplete="address-line1" value="${letzteAdresse.strasse || ''}" aria-required="true" aria-describedby="fe-strasse">
            <p class="feld-fehler" id="fe-strasse" hidden></p></div>
          <div class="fa-plz-ort">
            <div class="feld"><label for="fa-b-plz">PLZ</label>
              <input class="eingabe" id="fa-b-plz" name="plz" data-feld="plz" type="text" inputmode="numeric" maxlength="5" autocomplete="postal-code" value="${letzteAdresse.plz || ''}" aria-required="true" aria-describedby="fe-plz">
              <p class="feld-fehler" id="fe-plz" hidden></p></div>
            <div class="feld"><label for="fa-b-ort">Ort</label>
              <input class="eingabe" id="fa-b-ort" name="ort" data-feld="ort" type="text" maxlength="60" autocomplete="address-level2" value="${letzteAdresse.ort || ''}" aria-required="true" aria-describedby="fe-ort">
              <p class="feld-fehler" id="fe-ort" hidden></p></div>
          </div>
          <p class="feld-hilfe">Die Adresse steht nur im Bestell-Link, den du selbst an ${t.von} schickst.</p>
        </fieldset>

        <div class="fa-felder">
          <div class="feld"><label for="fa-b-termin">Wunschtermin <span class="fa-optional">(freiwillig)</span></label>
            <input class="eingabe" id="fa-b-termin" data-feld="termin" type="date" min="${heute}" aria-describedby="fa-b-termin-hilfe fe-termin">
            <p class="feld-hilfe" id="fa-b-termin-hilfe">Bis wann brauchst du die Plätzchen?</p>
            <p class="feld-fehler" id="fe-termin" hidden></p></div>
          <div class="feld"><label for="fa-b-dank">Als Dankeschön bringe ich mit … <span class="fa-optional">(freiwillig)</span></label>
            <input class="eingabe" id="fa-b-dank" data-feld="dank" type="text" maxlength="200" autocomplete="off" placeholder="zum Beispiel ein Glas Honig" aria-describedby="fe-dank">
            <p class="feld-fehler" id="fe-dank" hidden></p></div>
        </div>
        <div class="feld"><label for="fa-b-hinweis">Hinweis <span class="fa-optional">(freiwillig)</span></label>
          <textarea class="textfeld" id="fa-b-hinweis" data-feld="hinweis" data-zaehle maxlength="200" rows="3" placeholder="zum Beispiel: bitte ohne Nüsse" aria-describedby="fa-b-hinweis-zahl fe-hinweis"></textarea>
          <p class="feld-hilfe" id="fa-b-hinweis-zahl">0 von 200 Zeichen</p>
          <p class="feld-fehler" id="fe-hinweis" hidden></p></div>
      </section>

      <div class="fa-absenden">
        <p class="klein leise">Es wird nichts bezahlt und nichts verschickt: Krümelwerk macht aus deiner Bestellung einen Link, den du selbst an ${t.von} schickst.</p>
        <p class="feld-fehler" id="fe-formular" hidden></p>
        <button type="submit" class="knopf knopf--haupt knopf--gross">${icon('senden')} Bestellung fertigstellen</button>
      </div>
    </form>
    <div id="fa-b-ergebnis"></div>
  </div>`;

  const form = $('#fa-b-form', ort), ergebnis = $('#fa-b-ergebnis', ort);
  const auswahl = () => t.sorten.map((s) => ({ rezept: s.rezept, stueck: Number($(`#fa-st-${s.rezept}`, form).value || 0) })).filter((p) => p.stueck !== 0);
  const summeText = () => {
    const p = auswahl().filter((x) => x.stueck > 0);
    const n = p.reduce((a, x) => a + x.stueck, 0);
    return p.length ? `Deine Auswahl: ${stueckText(n)} in ${sortenText(p.length)}.` : 'Noch nichts ausgewählt.';
  };
  const summeZeigen = () => { $('#fa-b-summe', form).textContent = summeText(); };
  const zeileZeigen = (id) => { const i = $(`#fa-st-${id}`, form); i.closest('.fa-angebot').classList.toggle('fa-gewaehlt', Number(i.value) > 0); };
  const ansagenSpaeter = entprellen((text) => ansagen(text), 450);
  const adresseZeigen = () => {
    const u = ($$('[name="fa-uebergabe"]', form).find((r) => r.checked) || {}).value;
    $('#fa-b-adresse', form).hidden = !(u === 'bringen' || u === 'versand');
  };

  function ergebnisZeigen(b) {
    const code = F.bestellungKodieren(b);
    const link = F.linkBauen('bestellung', code, basis());
    const n = b.posten.reduce((a, p) => a + p.stueck, 0);
    form.hidden = true;
    ergebnis.innerHTML = html`<section class="karte karte--polster karte--gold fa-ergebnis" aria-labelledby="fa-b-erg-t">
      <p class="vorzeile">Deine Bestellung ist fertig</p>
      <h2 id="fa-b-erg-t" tabindex="-1">Jetzt nur noch an ${t.von} schicken</h2>
      <p>Erst wenn ${t.von} den Link öffnet, kommt die Bestellung an. In deinem <a href="#/familie/ausgang">Ausgang</a> ist sie schon gespeichert.</p>
      <div class="fa-zwei">
        <div>
          <div class="tabelle-huelle"><table class="tabelle">
            <caption class="nur-vorlesen">Deine Bestellung bei ${t.name}</caption>
            <thead><tr><th scope="col">Sorte</th><th scope="col" class="r">Stück</th></tr></thead>
            <tbody>${b.posten.map((p) => html`<tr><th scope="row"${sprache(p.rezept)}>${name(p.rezept)}</th><td class="r">${zahl(p.stueck)}</td></tr>`)}</tbody>
            <tfoot><tr><th scope="row">Insgesamt</th><td class="r">${zahl(n)}</td></tr></tfoot>
          </table></div>
          ${datenHtml(b)}
        </div>
        ${teilenHtml({ link, nachricht: F.nachrichtBestellung(b, link, t), titel: `Plätzchen-Bestellung für ${t.name}`, qrTitel: `QR-Code mit deiner Bestellung für ${t.von}`, qrText: `${t.von} kann ihn auch direkt von deinem Bildschirm abscannen.` })}
      </div>
      <div class="fa-knoepfe">
        ${eigene || beispiel ? html`<a class="knopf knopf--haupt" href="#/familie/eingang?b=${code}">${icon('brief')} ${beispiel ? 'Als Oma Lotte im Eingang öffnen' : 'Selbst im Eingang öffnen'}</a>` : ''}
        <button type="button" class="knopf" data-tun="bestellung-aendern">${icon('stift')} Bestellung ändern</button>
        <button type="button" class="knopf" data-tun="noch-eine">${icon('plus')} Noch eine Bestellung</button>
        <a class="knopf" href="#/familie/ausgang">${icon('senden')} Zum Ausgang</a>
      </div>
    </section>`;
    fokus('#fa-b-erg-t');
    ansagen('Die Bestellung ist fertig. Schick jetzt den Link ab.');
  }

  function abschicken() {
    const u = ($$('[name="fa-uebergabe"]', form).find((r) => r.checked) || {}).value;
    const mitAdresse = u === 'bringen' || u === 'versand';
    const b = ohneLeere({
      von: F.saeubern($('#fa-b-von', form).value), posten: auswahl(), uebergabe: u,
      adresse: mitAdresse ? { strasse: F.saeubern($('#fa-b-strasse', form).value), plz: F.saeubern($('#fa-b-plz', form).value), ort: F.saeubern($('#fa-b-ort', form).value) } : undefined,
      termin: $('#fa-b-termin', form).value || undefined, hinweis: F.saeubern($('#fa-b-hinweis', form).value), dank: F.saeubern($('#fa-b-dank', form).value),
    });
    const fehler = F.bestellungPruefen(b, t);
    if (Object.keys(fehler).length) { fehlerZeigen(form, fehler); return; }
    const id = aktuelleId || neueId('b');
    const best = ohneLeere({ id, theke: t.id, ...b, erstellt: new Date().toISOString(), status: 'neu' });
    if (!F.bestellungKodieren(best)) { melden('Die Bestellung ließ sich nicht in einen Link verwandeln. Bitte versuch es noch einmal.'); return; }
    const eintrag = { ...best, thekeName: t.name, bei: t.von, ...(beispiel ? { beispiel: true } : {}) };
    schreiben('familie.ausgang', [eintrag, ...fam().ausgang.filter((x) => x.id !== id)]);
    if (!fam().name) schreiben('familie.name', best.von);
    aktuelleId = id;
    ergebnisZeigen(best);
  }

  ab.push(
    an(ort, 'click', '[data-schritt]', (e, knopf) => {
      const id = knopf.dataset.fuer, i = $(`#fa-st-${id}`, form), max = Number(i.max) || 2000;
      const alt = Math.max(0, Math.round(Number(i.value) || 0)), schritt = Number(knopf.dataset.schritt);
      let n = Math.max(0, schritt > 0 ? Math.floor(alt / 10) * 10 + 10 : Math.ceil(alt / 10) * 10 - 10);
      const gekappt = n > max;
      if (gekappt) n = max;
      i.value = String(n);
      fehlerWeg(i); zeileZeigen(id); summeZeigen();
      ansagenSpaeter(gekappt ? `${name(id)}: höchstens ${stueckText(max)}.` : `${name(id)}: ${stueckText(n)}. ${summeText()}`);
    }),
    an(ort, 'input', '[data-stueck]', (e, i) => { zeileZeigen(i.dataset.stueck); summeZeigen(); }),
    an(ort, 'change', '[name="fa-uebergabe"]', adresseZeigen),
    an(ort, 'input', '[data-zaehle]', (e, i) => zeichenZaehler(i)),
    an(ort, 'submit', '#fa-b-form', (e) => { e.preventDefault(); abschicken(); }),
    an(ort, 'click', '[data-tun="bestellung-aendern"]', () => { ergebnis.innerHTML = ''; form.hidden = false; fokus($('legend h2', form)); ansagen('Du kannst deine Bestellung ändern. Danach bekommst du einen neuen Link.'); }),
    an(ort, 'click', '[data-tun="noch-eine"]', () => {
      aktuelleId = null;
      for (const i of $$('[data-stueck]', form)) { i.value = '0'; zeileZeigen(i.dataset.stueck); }
      $('#fa-b-hinweis', form).value = ''; $('#fa-b-dank', form).value = ''; zeichenZaehler($('#fa-b-hinweis', form));
      summeZeigen(); ergebnis.innerHTML = ''; form.hidden = false;
      fokus($('legend h2', form));
    }),
  );
  return { titel: `Bestellen bei ${t.name}` };
}

// ───────── Eingang (wer backt) ─────────

function eingangSeite(ort, frage, ab) {
  let meldung = null;
  if (frage.b) {
    const erg = F.bestellungLesen(frage.b);
    if (!erg.ok) meldung = { art: 'nein', titel: 'Diese Bestellung lässt sich nicht öffnen', text: erg.fehler, einfuegen: true };
    else {
      const b = erg.bestellung;
      const fehlen = erg.entfallen ? ` ${erg.entfallen === 1 ? 'Eine Sorte' : `${erg.entfallen} Sorten`} kennt diese Version von Krümelwerk nicht – sie fehlen.` : '';
      const n = b.posten.reduce((a, p) => a + p.stueck, 0);
      const t = fam().theke;
      // Wer den Link antippt, landet oft in einem anderen Browser (etwa dem eingebauten des Messengers) – dort fehlt die Theke.
      const woanders = b.theke === 'beispiel' || (t && t.id === b.theke) ? ''
        : t ? ' Sie ging an eine andere Theke als die, die in diesem Browser offen ist.'
          : ' In diesem Browser ist keine Theke eingerichtet. Hast du deine Theke in einem anderen Browser oder auf einem anderen Gerät geöffnet? Dann kopiere den Link aus der Nachricht und füge ihn dort unter „Bestell-Link einfügen“ ein.';
      const x = F.eingangUebernehmen(fam().eingang, b);
      if (x.art === 'gleich') {
        meldung = { art: 'info', titel: `Die Bestellung von ${b.von} ist schon da`, text: 'Sie war bereits in deinem Eingang und wurde nicht noch einmal angelegt.', id: b.id };
      } else if (x.art === 'aelter') {
        meldung = { art: 'info', titel: `Das ist ein älterer Stand der Bestellung von ${b.von}`, text: 'In deinem Eingang steht schon eine neuere Fassung. Sie bleibt, wie sie ist.', id: b.id };
      } else if (x.art === 'geaendert') {
        schreiben('familie.eingang', x.liste);
        let plan = '';
        if (F.imPlan(lesen('plan'), b.id)) { schreiben('plan', F.planAnpassen(lesen('plan'), x.eintrag, { id: neueId })); plan = ' Die Einträge im Backplan sind angepasst.'; }
        meldung = { art: 'ok', titel: `${b.von} hat die Bestellung geändert`, text: `Jetzt ${stueckText(n)} in ${sortenText(b.posten.length)}. Der neue Stand ersetzt den alten und ist wieder „Neu“ – schick ${b.von} am besten eine neue Antwort.${plan}${fehlen}${woanders}`, id: b.id };
        kruemelSagen(`${b.von} hat die Bestellung geändert.`, { stimmung: 'ruhig' });
      } else {
        schreiben('familie.eingang', x.liste);
        meldung = { art: 'ok', titel: `Neue Bestellung von ${b.von}`, text: `${stueckText(n)} in ${sortenText(b.posten.length)} – sie steht jetzt unten in deinem Eingang.${fehlen}${woanders}`, id: b.id };
        kruemelSagen(`Neue Bestellung von ${b.von}!`, { stimmung: 'jubelt' });
      }
      history.replaceState(null, '', '#/familie/eingang');
    }
  }

  function karteHtml(b) {
    const t = fam().theke;
    const geplant = F.imPlan(lesen('plan'), b.id);
    const weiter = F.naechsterStatus(b.status);
    const fremd = t && b.theke !== t.id && !b.beispiel;
    return html`<li><article class="karte fa-bestellung${b.status === 'abgelehnt' ? ' fa-abgelehnt' : ''}" id="fa-k-${b.id}" data-karte="${b.id}" aria-labelledby="fa-bt-${b.id}">
      <header class="fa-bestellung-kopf">
        <h3 id="fa-bt-${b.id}" tabindex="-1">${b.von}${b.beispiel ? html` <span class="marke marke--gold">Beispiel</span>` : ''}</h3>
        ${statusMarke(b.status)}
        <p class="klein leise fa-wann">bestellt am ${zeitText(b.erstellt)}</p>
      </header>
      ${postenHtml(b.posten)}
      ${datenHtml(b)}
      ${b.antwort ? html`<div class="fa-antwort-info klein">${icon('sprechblase')}<p><strong>Deine Antwort</strong> vom ${zeitText(b.antwort.zeit)}${b.antwort.termin ? html`, Termin ${F.datumText(b.antwort.termin)}` : ''}${b.antwort.text ? html`: „${b.antwort.text}“` : ''}</p></div>` : ''}
      ${fremd ? html`<p class="klein leise fa-fremd">${icon('info')} Diese Bestellung ging an eine andere Theke als deine jetzige.</p>` : ''}
      <div class="fa-tun nicht-drucken">
        <div class="fa-knoepfe">
          ${b.status === 'neu' ? html`<button type="button" class="knopf knopf--haupt" data-tun="status" data-status="angenommen" data-id="${b.id}">${icon('haken')} Annehmen</button>
            <button type="button" class="knopf knopf--gefahr" data-tun="status" data-status="abgelehnt" data-id="${b.id}">${icon('kreuz')} Ablehnen</button>` : ''}
          ${b.status !== 'neu' && weiter ? html`<button type="button" class="knopf knopf--haupt" data-tun="status" data-status="${weiter}" data-id="${b.id}">${icon(ST[weiter].icon)} Weiter: ${F.STATUS[weiter].name}</button>` : ''}
          ${b.status === 'abgelehnt' ? html`<button type="button" class="knopf" data-tun="status" data-status="angenommen" data-id="${b.id}">${icon('verlauf')} Doch annehmen</button>` : ''}
          ${b.status !== 'abgelehnt' ? html`<button type="button" class="knopf${geplant ? ' fa-erledigt' : ''}" data-tun="plan" data-id="${b.id}">${icon(geplant ? 'haken' : 'plan')} ${geplant ? 'Im Backplan' : 'In den Backplan'}</button>` : ''}
          <button type="button" class="knopf" data-tun="antwort" data-id="${b.id}">${icon('sprechblase')} Antwort schicken</button>
        </div>
        <div class="fa-knoepfe fa-knoepfe--neben">
          <button type="button" class="knopf knopf--klein knopf--leise" data-tun="drucken" data-id="${b.id}">${icon('drucken')} Zettel drucken</button>
          <button type="button" class="knopf knopf--klein knopf--leise fa-loeschen" data-tun="loeschen" data-id="${b.id}">${icon('muell')} Löschen</button>
        </div>
      </div>
    </article></li>`;
  }

  function inhaltHtml() {
    const liste = [...fam().eingang].sort(nachZeit);
    if (!liste.length) {
      return html`<div class="leer">${icon('brief')}<h2>Noch keine Bestellungen</h2>
        <p>Öffne deine Theke und schick den Link herum. Kommt eine Bestellung als Link zurück, tippst du ihn an – oder fügst ihn oben ein.</p>
        <div class="fa-knoepfe fa-mitte"><a class="knopf knopf--haupt" href="#/familie/theke">${icon('markt')} Zu meiner Theke</a><button type="button" class="knopf" data-tun="beispiel">${icon('funkeln')} Beispiel-Bestellung hineinlegen</button></div></div>`;
    }
    const s = F.summe(liste);
    const aktiv = liste.filter((b) => b.status !== 'abgelehnt').length;
    const abgelehnt = liste.length - aktiv;
    return html`<section class="karte karte--polster fa-summe" aria-labelledby="fa-summe-t">
        <h2 id="fa-summe-t">Zu backen</h2>
        <p class="fa-summe-zeile">${s.stueck ? html`<b>Insgesamt ${stueckText(s.stueck)} in ${sortenText(s.sorten.length)}</b> aus ${aktiv === 1 ? '1 Bestellung' : `${zahl(aktiv)} Bestellungen`}${abgelehnt ? ' – abgelehnte zählen nicht mit' : ''}.` : 'Alle Bestellungen sind abgelehnt – es gibt nichts zu backen.'}</p>
        ${s.sorten.length ? html`<div class="tabelle-huelle"><table class="tabelle fa-summe-tabelle">
          <caption class="nur-vorlesen">Stückzahl je Sorte über alle Bestellungen</caption>
          <thead><tr><th scope="col">Sorte</th><th scope="col" class="r">Stück</th></tr></thead>
          <tbody>${s.sorten.map((x) => html`<tr><th scope="row"><a href="#/rezept/${x.rezept}"${sprache(x.rezept)}>${name(x.rezept)}</a></th><td class="r">${zahl(x.stueck)}</td></tr>`)}</tbody>
        </table></div>` : ''}
      </section>
      <section class="fa-liste" aria-labelledby="fa-liste-t">
        <div class="abschnitt-kopf"><h2 id="fa-liste-t">Bestellungen <span class="leise">(${zahl(liste.length)})</span></h2>
          <button type="button" class="knopf nicht-drucken" data-tun="drucken-alle">${icon('drucken')} Bestellzettel drucken</button></div>
        <ol class="fa-bestellungen" role="list">${liste.map(karteHtml)}</ol>
      </section>`;
  }

  function zeichnen(ziel) {
    ort.innerHTML = html`<div class="huelle fa fa-eingang">
      ${unterNav('eingang')}
      ${kopf('Ich backe', 'Eingang', 'Hier landen die Bestellungen, deren Links du geöffnet hast – die neuesten oben.')}
      ${meldung ? html`<div class="hinweis${meldung.art === 'nein' ? ' hinweis--nein' : meldung.art === 'ok' ? ' hinweis--ok' : ''} fa-meldung nicht-drucken" id="fa-meldung">${icon(meldung.art === 'nein' ? 'warnung' : meldung.art === 'ok' ? 'brief' : 'info')}<div>
        <p><strong>${meldung.titel}</strong></p><p>${meldung.text}</p>${meldung.id ? html`<p><a href="#fa-k-${meldung.id}" data-springe="${meldung.id}">Zur Bestellung</a></p>` : ''}</div></div>` : ''}
      <details class="klappe fa-werkzeug nicht-drucken"${meldung && meldung.einfuegen ? html` open` : ''}><summary><span>${icon('link')} Bestell-Link einfügen</span></summary>
        <div class="klappe-inhalt"><p class="klein leise">Hat sich der Link in einem anderen Browser geöffnet? Kopiere ihn und füge ihn hier ein.</p>${einfuegenHtml('fa-ein-code')}</div></details>
      <div id="fa-ein-inhalt">${inhaltHtml()}</div>
    </div>`;
    if (ziel) fokus(ziel);
  }
  const inhaltNeu = (ziel) => { const wo = $('#fa-ein-inhalt', ort); if (!wo) return; wo.innerHTML = inhaltHtml(); const nav = $('.fa-nav', ort); if (nav) nav.outerHTML = String(unterNav('eingang')); if (ziel) fokus(ziel); };
  const karteFokus = (id) => `#fa-bt-${id}`;

  function statusSetzen(id, status) {
    const b = fam().eingang.find((x) => x.id === id);
    if (!b) return;
    listeAendern('eingang', id, (x) => ({ ...x, status }));
    let zusatz = '';
    if (status === 'abgelehnt' && F.imPlan(lesen('plan'), id)) { schreiben('plan', F.ausPlan(lesen('plan'), id)); zusatz = ' Ihre Einträge sind aus dem Backplan genommen.'; }
    inhaltNeu(karteFokus(id));
    melden(`${b.von}: ${F.STATUS[status].name}.${zusatz} ${b.von} erfährt es erst durch deine Antwort.`, { aktion: { text: 'Antwort schicken', fn: () => antwortDialog(id) } });
  }

  function antwortDialog(id) {
    const b = fam().eingang.find((x) => x.id === id);
    if (!b) return;
    const f = fam();
    const vorschlag = b.status === 'neu' ? 'angenommen' : b.status;
    const d = dialog({
      titel: `Antwort an ${b.von}`,
      inhalt: html`<form class="fa-antwort-form" id="fa-af" novalidate>
        <fieldset class="fa-gruppe" aria-describedby="fe-a-status"><legend class="feld-name">Wie steht es um die Bestellung?</legend>
          <div class="fa-wahl fa-wahl--zwei">${Object.keys(F.STATUS).filter((s) => s !== 'neu').map((s) => html`<label class="kasten fa-wahl-feld"><input type="radio" name="fa-a-status" value="${s}" data-feld="a-status"${s === vorschlag ? html` checked` : ''}><span>${icon(ST[s].icon)} ${F.STATUS[s].name}</span></label>`)}</div>
          <p class="feld-fehler" id="fe-a-status" hidden></p></fieldset>
        <div class="feld"><label for="fa-a-termin">${TERMIN_LABEL[b.uebergabe] || 'Termin'} <span class="fa-optional">(freiwillig)</span></label>
          <input class="eingabe" id="fa-a-termin" data-feld="a-termin" type="date" min="${F.heuteText()}" value="${(b.antwort && b.antwort.termin) || b.termin || ''}" aria-describedby="fa-a-termin-hilfe fe-a-termin">
          <p class="feld-hilfe" id="fa-a-termin-hilfe">${b.termin ? `Gewünscht war ${F.datumText(b.termin)}.` : 'Erscheint in der Antwort, zum Beispiel „abholbereit ab …“.'}</p>
          <p class="feld-fehler" id="fe-a-termin" hidden></p></div>
        <div class="feld"><label for="fa-a-text">Kurze Nachricht <span class="fa-optional">(freiwillig)</span></label>
          <textarea class="textfeld" id="fa-a-text" data-feld="a-text" data-zaehle maxlength="200" rows="3" placeholder="Ich freu mich – die Kipferl sind schon im Ofen." aria-describedby="fa-a-text-zahl fe-a-text"></textarea>
          <p class="feld-hilfe" id="fa-a-text-zahl">0 von 200 Zeichen</p>
          <p class="feld-fehler" id="fe-a-text" hidden></p></div>
        <div class="feld"><label for="fa-a-von">Dein Name</label>
          <input class="eingabe" id="fa-a-von" data-feld="a-von" type="text" maxlength="40" autocomplete="nickname" value="${(f.theke && f.theke.von) || f.name}" aria-required="true" aria-describedby="fe-a-von">
          <p class="feld-fehler" id="fe-a-von" hidden></p></div>
        <p class="klein leise">Krümelwerk verschickt nichts: Du bekommst einen Link, den du ${b.von} selbst schickst.</p>
      </form>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">Abbrechen</button><button type="button" class="knopf knopf--haupt" data-antwort-los>${icon('link')} Antwort-Link erstellen</button>`,
      beiSchliessen: () => requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) fokus(karteFokus(id)); }),
    });
    teilenAnbinden(d.el);
    d.el.addEventListener('input', (e) => { if (!(e.target instanceof Element)) return; if (e.target.matches('[data-zaehle]')) zeichenZaehler(e.target); if (e.target.matches('[data-feld]')) fehlerWeg(e.target); });
    d.el.addEventListener('change', (e) => { if (e.target instanceof Element && e.target.matches('[data-feld]')) fehlerWeg(e.target); });
    const los = () => {
      const form = $('#fa-af', d.el);
      if (!form) return;
      const status = ($$('[name="fa-a-status"]', form).find((r) => r.checked) || {}).value;
      const termin = $('#fa-a-termin', form).value;
      const text = F.saeubern($('#fa-a-text', form).value), von = F.saeubern($('#fa-a-von', form).value);
      const fehler = {};
      if (!F.STATUS[status]) fehler['a-status'] = 'Wähle aus, wie es um die Bestellung steht.';
      if (termin && !F.datumGueltig(termin)) fehler['a-termin'] = 'Bitte ein gültiges Datum wählen.';
      if (F.laenge(text) > 200) fehler['a-text'] = 'Höchstens 200 Zeichen.';
      if (!von) fehler['a-von'] = 'Bitte gib deinen Namen an, damit klar ist, wer antwortet.';
      else if (F.laenge(von) > 40) fehler['a-von'] = 'Höchstens 40 Zeichen.';
      if (Object.keys(fehler).length) { fehlerZeigen(form, fehler); return; }
      const a = ohneLeere({ bestellung: b.id, status, zeit: new Date().toISOString(), von, text, termin });
      const code = F.antwortKodieren(a);
      if (!code) { melden('Die Antwort ließ sich nicht in einen Link verwandeln.'); return; }
      const link = F.linkBauen('antwort', code, basis());
      listeAendern('eingang', b.id, (x) => ({ ...x, status, antwort: ohneLeere({ text: text || '', termin: termin || undefined, zeit: a.zeit }) }));
      if (status === 'abgelehnt' && F.imPlan(lesen('plan'), b.id)) schreiben('plan', F.ausPlan(lesen('plan'), b.id));
      if (!fam().name) schreiben('familie.name', von);
      d.inhalt.innerHTML = html`<p class="fa-satz">${statusMarke(status)} ${F.antwortSatz(a, b)}</p>${text ? html`<p class="fa-zitat">„${text}“</p>` : ''}
        ${teilenHtml({ link, nachricht: F.nachrichtAntwort(a, link, b), titel: `Antwort an ${b.von}`, qrTitel: `QR-Code mit der Antwort für ${b.von}`, qrText: `${b.von} kann ihn mit der Handykamera abscannen.` })}
        <p class="klein leise">Erst wenn ${b.von} den Link öffnet, steht deine Antwort in seinem oder ihrem Ausgang.</p>`;
      $('.dialog-fuss', d.el).innerHTML = String(html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>`);
      $('h2', d.el).focus();
      ansagen('Der Antwort-Link ist fertig. Teile ihn oder kopiere ihn.');
      inhaltNeu();
    };
    d.el.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('[data-antwort-los]')) los(); });
    d.el.addEventListener('submit', (e) => { e.preventDefault(); los(); });
  }

  function drucken(id) {
    const fertig = () => { ort.classList.remove('fa-druck-einzeln'); for (const k of $$('.fa-druck-diese', ort)) k.classList.remove('fa-druck-diese'); };
    if (id) { const k = $(`#fa-k-${id}`, ort); if (k) { k.classList.add('fa-druck-diese'); ort.classList.add('fa-druck-einzeln'); } }
    window.addEventListener('afterprint', fertig, { once: true });
    window.print();
    setTimeout(fertig, 1000);
  }

  ab.push(
    an(ort, 'click', '[data-tun="status"]', (e, b) => statusSetzen(b.dataset.id, b.dataset.status)),
    an(ort, 'click', '[data-tun="plan"]', (e, knopf) => {
      const id = knopf.dataset.id, b = fam().eingang.find((x) => x.id === id);
      if (!b) return;
      if (F.imPlan(lesen('plan'), id)) { melden(`Die Bestellung von ${b.von} steht schon im Backplan.`, { aktion: { text: 'Zum Backplan', fn: () => gehe('plan') } }); return; }
      schreiben('plan', F.planErgaenzen(lesen('plan'), b, { id: neueId }));
      inhaltNeu(`#fa-k-${id} [data-tun="plan"]`);
      melden(`${stueckText(b.posten.reduce((a, p) => a + p.stueck, 0))} für ${b.von} stehen jetzt im Backplan.`, { aktion: { text: 'Zum Backplan', fn: () => gehe('plan') } });
    }),
    an(ort, 'click', '[data-tun="antwort"]', (e, b) => antwortDialog(b.dataset.id)),
    an(ort, 'click', '[data-tun="drucken"]', (e, b) => drucken(b.dataset.id)),
    an(ort, 'click', '[data-tun="drucken-alle"]', () => drucken(null)),
    an(ort, 'click', '[data-springe]', (e, a) => { e.preventDefault(); fokus(karteFokus(a.dataset.springe)); }),
    an(ort, 'click', '[data-tun="loeschen"]', async (e, knopf) => {
      const id = knopf.dataset.id, b = fam().eingang.find((x) => x.id === id);
      if (!b) return;
      const geplant = F.imPlan(lesen('plan'), id);
      const ja = await fragen({ titel: 'Bestellung löschen?', text: `Die Bestellung von ${b.von} verschwindet aus deinem Eingang${geplant ? ', und ihre Einträge im Backplan werden entfernt' : ''}. ${b.von} erfährt davon nichts.`, ja: 'Löschen', gefahr: true });
      if (!ja) return;
      const liste = [...fam().eingang].sort(nachZeit);
      const i = liste.findIndex((x) => x.id === id);
      const naechste = liste[i + 1] || liste[i - 1];
      schreiben('familie.eingang', fam().eingang.filter((x) => x.id !== id));
      if (geplant) schreiben('plan', F.ausPlan(lesen('plan'), id));
      if (meldung && meldung.id === id) { meldung = null; zeichnen(naechste ? karteFokus(naechste.id) : 'h1'); } else inhaltNeu(naechste ? karteFokus(naechste.id) : '#fa-ein-inhalt h2');
      melden('Bestellung gelöscht.');
    }),
    abonnieren('familie', () => { if (!eigen) inhaltNeu(); }),
    abonnieren('plan', () => { if (!eigen) inhaltNeu(); }),
  );
  zeichnen();
  return { titel: 'Eingang', neu: (ziel) => inhaltNeu(ziel) };
}

// ───────── Ausgang (wer bestellt) ─────────

function ausgangSeite(ort, frage, ab) {
  function karteHtml(b) {
    return html`<li><article class="karte fa-bestellung${b.status === 'abgelehnt' ? ' fa-abgelehnt' : ''}" id="fa-k-${b.id}" aria-labelledby="fa-bt-${b.id}">
      <header class="fa-bestellung-kopf">
        <h3 id="fa-bt-${b.id}" tabindex="-1">${b.thekeName || 'Bestellung'}${b.beispiel ? html` <span class="marke marke--gold">Beispiel</span>` : ''}</h3>
        ${statusMarke(b.status, 'ausgang')}
        <p class="klein leise fa-wann">${b.bei ? `bei ${b.bei} · ` : ''}bestellt am ${zeitText(b.erstellt)}</p>
      </header>
      ${postenHtml(b.posten)}
      ${datenHtml(b)}
      ${b.antwort ? html`<div class="zettel fa-antwort-zettel"><p class="zettel-kopf">${icon('sprechblase')} Antwort${b.bei ? ` von ${b.bei}` : ''}</p>
        <p>${F.antwortSatz({ ...b.antwort, status: b.status, von: b.bei }, b)}</p>${b.antwort.text ? html`<p>„${b.antwort.text}“</p>` : ''}</div>` : ''}
      <div class="fa-tun nicht-drucken"><div class="fa-knoepfe">
        <button type="button" class="knopf" data-tun="link" data-id="${b.id}">${icon('qr')} Bestell-Link zeigen</button>
        <button type="button" class="knopf knopf--klein knopf--leise fa-loeschen" data-tun="loeschen" data-id="${b.id}">${icon('muell')} Löschen</button>
      </div></div>
    </article></li>`;
  }
  function inhaltHtml() {
    const liste = [...fam().ausgang].sort(nachZeit);
    if (!liste.length) {
      return html`<div class="leer">${icon('senden')}<h2>Noch keine Bestellungen</h2><p>Zum Bestellen brauchst du eine Einladung – den Link zur Theke von der Person, die backt. Zum Ausprobieren gibt es eine Beispiel-Theke.</p>
        <div class="fa-knoepfe fa-mitte"><a class="knopf knopf--haupt" href="#/familie">${icon('familie')} Zur Übersicht</a></div></div>`;
    }
    return html`<ol class="fa-bestellungen" role="list">${liste.map(karteHtml)}</ol>`;
  }
  function zeichnen() {
    ort.innerHTML = html`<div class="huelle fa">
      ${unterNav('ausgang')}
      ${kopf('Ich bestelle', 'Ausgang', 'Deine Bestellungen aus diesem Browser. Antwortet die Person, die backt, bekommst du einen Antwort-Link – öffne ihn, dann steht hier der neue Stand.')}
      <details class="klappe fa-werkzeug"><summary><span>${icon('link')} Antwort-Link einfügen</span></summary>
        <div class="klappe-inhalt"><p class="klein leise">Hat sich der Link in einem anderen Browser geöffnet? Kopiere ihn und füge ihn hier ein.</p>${einfuegenHtml('fa-aus-code')}</div></details>
      <div id="fa-aus-inhalt">${inhaltHtml()}</div>
    </div>`;
  }
  const inhaltNeu = (ziel) => { const wo = $('#fa-aus-inhalt', ort); if (!wo) return; wo.innerHTML = inhaltHtml(); if (ziel) fokus(ziel); };
  ab.push(
    an(ort, 'click', '[data-tun="link"]', (e, knopf) => {
      const b = fam().ausgang.find((x) => x.id === knopf.dataset.id);
      if (!b) return;
      const link = F.linkBauen('bestellung', F.bestellungKodieren(b), basis());
      const theke = { name: b.thekeName, von: b.bei };
      const d = dialog({
        titel: 'Bestell-Link',
        inhalt: html`<p>Deine Bestellung${b.thekeName ? ` für „${b.thekeName}“` : ''} als Link – falls du ihn noch einmal schicken musst.</p>${teilenHtml({ link, nachricht: F.nachrichtBestellung(b, link, theke), titel: `Plätzchen-Bestellung${b.thekeName ? ` für ${b.thekeName}` : ''}`, qrTitel: 'QR-Code mit deiner Bestellung', qrText: 'Zum Abscannen mit der Handykamera' })}`,
        fuss: html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Schließen</button>`,
      });
      teilenAnbinden(d.el);
    }),
    an(ort, 'click', '[data-tun="loeschen"]', async (e, knopf) => {
      const id = knopf.dataset.id, b = fam().ausgang.find((x) => x.id === id);
      if (!b) return;
      const ja = await fragen({ titel: 'Bestellung löschen?', text: `Die Bestellung verschwindet aus deinem Ausgang. ${b.bei || 'Wer backt'} bekommt davon nichts mit – sag am besten selbst Bescheid, wenn du sie zurückziehen möchtest.`, ja: 'Löschen', gefahr: true });
      if (!ja) return;
      const liste = [...fam().ausgang].sort(nachZeit);
      const i = liste.findIndex((x) => x.id === id);
      const naechste = liste[i + 1] || liste[i - 1];
      schreiben('familie.ausgang', fam().ausgang.filter((x) => x.id !== id));
      inhaltNeu(naechste ? `#fa-bt-${naechste.id}` : 'h1');
      melden('Bestellung gelöscht.');
    }),
    abonnieren('familie', () => { if (!eigen) inhaltNeu(); }),
  );
  zeichnen();
  return { titel: 'Ausgang' };
}

// ───────── Antwort (wer bestellt) ─────────

function antwortSeite(ort, frage) {
  if (!frage.a) {
    fehlerSeite(ort, { vorzeile: 'Antwort', titel: 'Hier fehlt die Antwort', text: 'Öffne den Antwort-Link aus deiner Nachricht oder füge ihn hier ein.' });
    return { titel: 'Antwort' };
  }
  const erg = F.antwortLesen(frage.a);
  if (!erg.ok) {
    fehlerSeite(ort, { vorzeile: 'Antwort', titel: 'Diese Antwort lässt sich nicht öffnen', text: erg.fehler });
    return { titel: 'Antwort fehlerhaft' };
  }
  const a = erg.antwort;
  let b = fam().ausgang.find((x) => x.id === a.bestellung);
  let stand = 'unbekannt';
  if (b) {
    const alt = b.antwort && b.antwort.zeit;
    if (alt && alt > a.zeit) stand = 'aelter';
    else if (alt === a.zeit && b.status === a.status) stand = 'gleich';
    else {
      listeAendern('ausgang', b.id, (x) => ({ ...x, status: a.status, bei: a.von, antwort: ohneLeere({ text: a.text || '', termin: a.termin, zeit: a.zeit }) }));
      b = fam().ausgang.find((x) => x.id === a.bestellung);
      stand = 'neu';
    }
  }
  const satz = F.antwortSatz(a, b);
  if (stand === 'neu') kruemelSagen(satz, { stimmung: a.status === 'abgelehnt' ? 'ruhig' : 'jubelt' });

  ort.innerHTML = html`<div class="huelle fa">
    ${unterNav(null)}
    ${kopf('Antwort auf deine Bestellung', `Antwort von ${a.von}`, '')}
    <section class="karte karte--polster karte--gold fa-ergebnis fa-schmal" aria-labelledby="fa-ant-t">
      <p class="fa-satz-marke">${statusMarke(a.status)}</p>
      <h2 id="fa-ant-t" class="fa-satz">${satz}</h2>
      ${a.text ? html`<div class="zettel"><p class="zettel-kopf">${icon('sprechblase')} ${a.von} schreibt</p><p>${a.text}</p></div>` : ''}
      <p class="klein leise">Gesendet am ${zeitText(a.zeit)}.</p>
      ${stand === 'neu' ? html`<div class="hinweis hinweis--ok">${icon('haken')}<div><p>Der Stand deiner Bestellung ist aktualisiert.</p></div></div>` : ''}
      ${stand === 'gleich' ? html`<div class="hinweis">${icon('info')}<div><p>Diese Antwort hattest du schon geöffnet – dein Ausgang ist auf dem neuesten Stand.</p></div></div>` : ''}
      ${stand === 'aelter' ? html`<div class="hinweis">${icon('info')}<div><p>Du hast schon eine neuere Antwort zu dieser Bestellung. Der Stand im Ausgang bleibt deshalb, wie er ist.</p></div></div>` : ''}
      ${stand === 'unbekannt' ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div><p><strong>Die passende Bestellung ist in diesem Browser nicht gespeichert.</strong> Vielleicht hast du in einem anderen Browser oder auf einem anderen Gerät bestellt – öffne den Link dort, dann wird dein Ausgang aktualisiert. Die Nachricht oben kannst du trotzdem lesen.</p></div></div>` : ''}
      ${b ? html`<h3>Deine Bestellung${b.thekeName ? ` für „${b.thekeName}“` : ''}</h3>${postenHtml(b.posten)}${datenHtml(b)}` : ''}
      <div class="fa-knoepfe"><a class="knopf knopf--haupt" href="#/familie/ausgang">${icon('senden')} Zum Ausgang</a></div>
    </section>
  </div>`;
  return { titel: `Antwort von ${a.von}` };
}

// ───────── Einstieg ─────────

export async function zeigen(ort, { teile, frage }) {
  await stil('familie');
  bloecke.clear();
  const teil = teile.teil || '';
  const seiten = { '': uebersicht, theke: thekeSeite, bestellen: bestellSeite, eingang: eingangSeite, ausgang: ausgangSeite, antwort: antwortSeite };
  const neuZeichnen = { fn: null };
  const ab = [
    an(ort, 'submit', '[data-einfuegen]', einfuegenAbschicken),
    an(ort, 'input', '[data-einfuegen] textarea', entprellen(einfuegenPruefen, 250)),
    an(ort, 'input', '[data-feld]', (e, el) => fehlerWeg(el)),
    an(ort, 'change', '[data-feld]', (e, el) => fehlerWeg(el)),
    ...teilenAnbinden(ort),
    an(ort, 'click', '[data-tun="beispiel"]', () => {
      if (!fam().eingang.some((b) => b.id === BEISPIEL_ID)) schreiben('familie.eingang', [beispielBestellung(), ...fam().eingang]);
      if (teil === 'eingang') { erg.neu && erg.neu(`#fa-bt-${BEISPIEL_ID}`); melden('Die Beispiel-Bestellung von Jonas liegt jetzt in deinem Eingang.'); return; }
      if (neuZeichnen.fn) neuZeichnen.fn();
      melden('Die Beispiel-Bestellung von Jonas liegt jetzt in deinem Eingang.', { aktion: { text: 'Zum Eingang', fn: () => gehe('familie/eingang') } });
    }),
    an(ort, 'click', '[data-tun="beispiel-weg"]', () => {
      const geplant = F.imPlan(lesen('plan'), BEISPIEL_ID);
      schreiben('familie.eingang', fam().eingang.filter((b) => b.id !== BEISPIEL_ID));
      if (geplant) schreiben('plan', F.ausPlan(lesen('plan'), BEISPIEL_ID));
      if (neuZeichnen.fn) neuZeichnen.fn();
      melden(`Die Beispiel-Bestellung ist entfernt${geplant ? ' – auch aus dem Backplan' : ''}.`);
    }),
  ];
  const aufraeumen = () => { ab.forEach((fn) => fn()); clearTimeout(kruemelZeit); bloecke.clear(); ort.classList.remove('fa-druck-einzeln'); };
  const seite = Object.prototype.hasOwnProperty.call(seiten, teil) ? seiten[teil] : null;
  if (!seite) {
    fehlerSeite(ort, { titel: 'Diese Seite gibt es nicht', text: 'Im Familienbereich gibt es Übersicht, Theke, Eingang und Ausgang – die Adresse führt ins Leere.', einfuegen: false });
    return { titel: 'Familie', aufraeumen };
  }
  const erg = seite(ort, frage || {}, ab, neuZeichnen) || {};
  return { titel: erg.titel || 'Familie', aufraeumen };
}
