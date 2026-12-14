// Backtagebuch: was aus deinem Ofen kam – als Zeitleiste mit Sternen und Notizen, dazu eine kleine Bilanz und die Orden.
// Einträge legt der Backmodus an; hier lassen sie sich bewerten, kommentieren, löschen und von Hand nachtragen.
// Der Zustand kann aus einer Sicherung stammen: Alles läuft über tagebuchLesen() aus rechnen/orden.js, das Kaputtes aussortiert.
import { html, icon, an, $, $$, ansagen, melden, dialog, stil } from '../kern/dom.js';
import { lesen, setzen, aendern, abonnieren, neueId } from '../kern/speicher.js';
import { REZEPTE, REZEPT } from '../daten/rezepte/index.js';
import { LAENDER } from '../daten/begriffe.js';
import { bildTag, bildFarbe } from '../kern/eigene.js';
import { zahl } from '../rechnen/mengen.js';
import { ordenStand, neuErreicht, bilanz, tagebuchLesen, sortieren, datumLesen, tagSchluessel, rezeptVon } from '../rechnen/orden.js';
import { figur, sagen } from '../teile/kruemel.js';

const BALKEN = 8;                       // so viele Sorten zeigt das Diagramm; die Tabelle nennt alle
const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const rohListe = () => { const t = lesen('tagebuch'); return Array.isArray(t) ? t : []; };
const komma = (w) => (Math.round(w * 10) / 10).toFixed(1).replace('.', ',');
const datumLang = (d) => (d ? d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'ohne Datum');
const datumKurz = (d) => (d ? d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'ohne Datum');
const monatText = (d) => (d ? d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }) : 'Ohne Datum');
const sterneText = (n) => (n ? `${n} von 5 ${n === 1 ? 'Stern' : 'Sternen'}` : 'keine Wertung');
// Gelöschte eigene Rezepte: Ihr Name bleibt im Tagebuch-Eintrag stehen (kern/eigene.js, rezeptLoeschen).
const gemerkt = (id) => { const t = rohListe().find((x) => istObjekt(x) && x.rezept === id && typeof x.name === 'string' && x.name); return t ? t.name.slice(0, 80) : ''; };
const nameVon = (id) => (rezeptVon(id) ? rezeptVon(id).name : gemerkt(id) || 'Rezept nicht mehr vorhanden');
const sprache = (r) => (r && LAENDER[r.land] && LAENDER[r.land].sprache !== 'de' ? LAENDER[r.land].sprache : null);
const rezeptLink = (id) => {
  const r = rezeptVon(id);
  if (!r) return html`<span class="tb-fehlt">${gemerkt(id) || 'Rezept nicht mehr vorhanden'}</span>`;
  const l = sprache(r);
  return html`<a class="tippbar" href="#/rezept/${r.id}"${l ? html` lang="${l}"` : ''}>${r.name}</a>`;
};

// ───────── Bilanz ─────────

function bilanzHtml(b) {
  const lieb = b.liebling;
  const top = b.jeSorte.slice(0, BALKEN);
  const hoechst = Math.max(1, ...top.map((s) => s.stueck));
  const rest = b.jeSorte.slice(BALKEN);
  return html`
    <div class="kennzahlen tb-kennzahlen">
      <div class="kennzahl"><b>${zahl(b.stueck)}</b><span>Stück gebacken</span></div>
      <div class="kennzahl"><b>${zahl(b.sorten)}</b><span>${b.sorten === 1 ? 'Sorte' : 'Sorten'} von ${REZEPTE.length}</span></div>
      <div class="kennzahl"><b>${zahl(b.backtage)}</b><span>${b.backtage === 1 ? 'Backtag' : 'Backtage'}</span></div>
      <div class="kennzahl tb-liebling">${lieb ? html`<b>${rezeptLink(lieb.rezept)}</b><span>Lieblingsrezept – ${lieb.grund === 'sterne' ? `im Schnitt ${komma(lieb.schnitt)} von 5 Sternen` : lieb.mal === 1 ? 'bisher einmal gebacken' : `${lieb.mal}-mal gebacken`}</span>` : html`<b>–</b><span>Lieblingsrezept: noch offen</span>`}</div>
    </div>
    ${b.jeSorte.length ? html`<figure class="tb-diagramm" aria-labelledby="tb-dia-titel">
      <figcaption class="tb-dia-titel" id="tb-dia-titel">Stück je Sorte${rest.length ? html` <span class="leise">(die ${BALKEN} meistgebackenen)</span>` : ''}</figcaption>
      <div class="tb-balken" aria-hidden="true">${top.map((s) => html`<div class="tb-balken-zeile">
        <span class="tb-balken-name"${sprache(rezeptVon(s.rezept)) ? html` lang="${sprache(rezeptVon(s.rezept))}"` : ''}>${nameVon(s.rezept)}</span>
        <span class="tb-balken-spur"><i style="width:${Math.max(1.5, (s.stueck / hoechst) * 100).toFixed(1)}%"></i></span>
        <span class="tb-balken-zahl zahl">${zahl(s.stueck)}</span></div>`)}</div>
      ${rest.length ? html`<p class="klein leise tb-dia-rest" aria-hidden="true">Dazu ${rest.length === 1 ? 'eine weitere Sorte' : `${rest.length} weitere Sorten`} mit zusammen ${zahl(rest.reduce((n, s) => n + s.stueck, 0))} Stück.</p>` : ''}
      <div class="nur-vorlesen"><table>
        <caption>Stück je Sorte, alle ${b.jeSorte.length} Sorten</caption>
        <thead><tr><th scope="col">Sorte</th><th scope="col">Stück</th><th scope="col">Wie oft gebacken</th></tr></thead>
        <tbody>${b.jeSorte.map((s) => html`<tr><th scope="row">${nameVon(s.rezept)}</th><td>${zahl(s.stueck)}</td><td>${s.mal === 1 ? 'einmal' : `${s.mal}-mal`}</td></tr>`)}</tbody>
      </table></div>
    </figure>` : ''}`;
}

// ───────── Zeitleiste ─────────

function sterneHtml(e, name) {
  const id = `tb-s-${e.index}`;
  return html`<fieldset class="tb-sterne" data-wert="${e.sterne}">
    <legend class="tb-sterne-titel">Deine Wertung<span class="nur-vorlesen"> für ${name} vom ${datumKurz(e.datum)}</span></legend>
    <div class="tb-sterne-wahl">
      <label class="tb-stern tb-stern--keine"><input type="radio" name="${id}" value="0" data-sterne="${e.index}"${e.sterne === 0 ? html` checked` : ''}><span>keine<span class="nur-vorlesen"> Wertung</span></span></label>
      ${[1, 2, 3, 4, 5].map((n) => html`<label class="tb-stern${n <= e.sterne ? ' an' : ''}" data-n="${n}"><input type="radio" name="${id}" value="${n}" data-sterne="${e.index}"${e.sterne === n ? html` checked` : ''}><span class="nur-vorlesen">${n === 1 ? '1 Stern' : `${n} Sterne`}</span>${icon('stern')}</label>`)}
      <span class="tb-sterne-text" aria-hidden="true">${e.sterne ? `${e.sterne} von 5` : ''}</span>
    </div>
  </fieldset>`;
}

function eintragHtml(e) {
  const r = rezeptVon(e.rezept);
  const name = nameVon(e.rezept);
  const i = e.index;
  const iso = e.datum ? tagSchluessel(e.datum) : '';
  return html`<li class="tb-eintrag" data-index="${i}">
    <article class="tb-karte" aria-labelledby="tb-e-${i}-n">
      <div class="tb-bild bildflaeche"${r ? bildFarbe(r.id) : ''}>${icon('plaetzchen')}${r ? bildTag(r.id) : ''}</div>
      <div class="tb-kopfzeile">
        <h4 class="tb-name" id="tb-e-${i}-n" tabindex="-1">${rezeptLink(e.rezept)}</h4>
        <p class="tb-meta">${e.datum ? html`<time datetime="${iso}">${datumLang(e.datum)}</time>` : 'ohne Datum'} · <b class="zahl">${zahl(e.stueck)}</b> Stück</p>
        ${!r && e.rezept ? html`<p class="tb-hinweis klein leise">${gemerkt(e.rezept) ? 'Ein eigenes Rezept, das inzwischen gelöscht ist.' : html`Gespeichert war „${e.rezept}“ – dieses Rezept gibt es in Krümelwerk nicht mehr.`}</p>` : ''}
      </div>
      <div class="tb-rest">
        ${sterneHtml(e, name)}
        <p class="tb-nur-druck">Wertung: ${sterneText(e.sterne)}</p>
        <div class="feld tb-notiz nicht-drucken">
          <label for="tb-n-${i}">Notiz<span class="nur-vorlesen"> zu ${name} vom ${datumKurz(e.datum)}</span></label>
          <textarea class="textfeld" id="tb-n-${i}" rows="2" maxlength="1000" data-notiz="${i}" placeholder="z. B. nächstes Mal 1 Minute kürzer backen" aria-describedby="tb-n-${i}-h">${e.notiz}</textarea>
          <p class="feld-hilfe" id="tb-n-${i}-h">Wird gespeichert, sobald du das Feld verlässt.</p>
        </div>
        <p class="tb-nur-druck tb-druck-notiz" data-druck="${i}"${e.notiz.trim() ? '' : html` hidden`}>Notiz: ${e.notiz}</p>
        <div class="tb-knoepfe nicht-drucken">
          ${r ? html`<a class="knopf knopf--klein" href="#/rezept/${r.id}?stueck=${Math.max(1, e.stueck || r.ergibt.stueck)}">${icon('verlauf')} Noch einmal backen<span class="nur-vorlesen">: ${name}, ${zahl(Math.max(1, e.stueck || r.ergibt.stueck))} Stück</span></a>` : ''}
          <button type="button" class="knopf knopf--klein knopf--leise tb-weg" data-weg="${i}" aria-label="Löschen: ${name} vom ${datumKurz(e.datum)}">${icon('muell')} Löschen</button>
        </div>
      </div>
    </article>
  </li>`;
}

function zeitleisteHtml(eintraege) {
  const monate = [];
  for (const e of sortieren(eintraege)) {
    const titel = monatText(e.datum);
    if (!monate.length || monate[monate.length - 1].titel !== titel) monate.push({ titel, liste: [] });
    monate[monate.length - 1].liste.push(e);
  }
  return html`${monate.map((m) => html`<div class="tb-monat">
    <h3 class="tb-monat-titel">${m.titel} <span class="tb-monat-zahl">· ${m.liste.length === 1 ? '1 Eintrag' : `${m.liste.length} Einträge`}</span></h3>
    <ol class="tb-eintraege" role="list">${m.liste.map(eintragHtml)}</ol>
  </div>`)}`;
}

function leerHtml() {
  return html`<div class="leer tb-leer">
    <div class="tb-leer-figur" data-stimmung="ruhig" aria-hidden="true">${figur()}</div>
    <h3>Dein Backtagebuch ist noch leer</h3>
    <p>Back ein Rezept im Backmodus bis zum letzten Schritt – dann kannst du es mit einem Tipp hier eintragen. Was du schon ohne Krümelwerk gebacken hast, trägst du oben nach.</p>
    <a class="knopf knopf--haupt" href="#/">${icon('plaetzchen')} Zu den Rezepten</a>
  </div>`;
}

// ───────── Orden ─────────

function ordenHtml(stand, heute) {
  const da = stand.filter((o) => o.erreicht).length;
  return html`
    <p class="tb-orden-zahl"><b>${da}</b> von ${stand.length} gesammelt</p>
    <ul class="tb-orden-liste" role="list">${stand.map((o) => {
      const versteckt = o.geheim && !o.erreicht;
      const seit = datumLesen(o.seit);
      const neu = o.erreicht && seit && tagSchluessel(seit) === heute;
      const { ist, soll } = o.fortschritt;
      return html`<li class="tb-orden-karte${o.erreicht ? ' tb-orden-karte--da' : ''}${versteckt ? ' tb-orden-karte--geheim' : ''}${o.stufe >= 3 ? ' tb-orden-karte--meister' : ''}">
        <span class="tb-medaille" aria-hidden="true">${icon(versteckt ? 'frage' : o.icon)}</span>
        <div class="tb-orden-text">
          <h3 class="tb-orden-name">${versteckt ? html`<span aria-hidden="true">???</span><span class="nur-vorlesen">Geheimer Orden</span>` : o.name}${neu ? html` <span class="marke marke--gold tb-neu">${icon('funkeln')} Neu</span>` : ''}</h3>
          <p>${versteckt ? html`<span class="tb-wink">Ein Wink:</span> ${o.wink}` : o.text}</p>
          ${o.erreicht
            ? html`<p class="tb-orden-stand tb-orden-stand--da">${icon('haken')} Erreicht${seit ? ` am ${datumKurz(seit)}` : ''}</p>`
            : html`<p class="tb-orden-stand tb-orden-stand--offen">${soll > 1 ? html`Noch offen · <span class="tb-orden-wert zahl">${zahl(ist)} von ${zahl(soll)}</span>` : 'Noch offen'}</p>
              ${soll > 1 ? html`<div class="fortschritt tb-fortschritt" aria-hidden="true"><i style="--wert:${((ist / soll) * 100).toFixed(1)}%"></i></div>` : ''}`}
        </div>
      </li>`;
    })}</ul>`;
}

// ───────── Ansicht ─────────

export async function zeigen(ort, { frage = {} } = {}) {
  await Promise.all([stil('tagebuch'), stil('kruemel')]);
  let gratuliert = false;           // Krümel gratuliert höchstens einmal je Besuch
  let still = false;                // eigene Änderungen an Sternen und Notizen zeichnen nichts neu
  const uhren = new Set();

  ort.innerHTML = html`<div class="huelle tb">
    <header class="tb-kopf">
      <p class="vorzeile">Backtagebuch</p>
      <h1 tabindex="-1">Was aus deinem Ofen kam</h1>
      <p class="tb-einleitung">Was du im Backmodus fertig backst, kannst du hier eintragen. Vergib Sterne, notier dir, was du nächstes Mal anders machst – und sammle nebenbei ein paar Orden.</p>
      <div class="reihe tb-tun nicht-drucken">
        <button type="button" class="knopf knopf--haupt" data-tun="neu">${icon('plus')} Eintrag nachtragen</button>
        <a class="knopf" href="#/tagebuch?zu=orden" data-zu="orden">${icon('orden')} Zu den Orden</a>
        <button type="button" class="knopf" data-tun="drucken" id="tb-drucken">${icon('drucken')} Drucken</button>
      </div>
    </header>
    <section class="tb-bilanz" id="tb-bilanz" aria-labelledby="tb-bilanz-titel">
      <h2 id="tb-bilanz-titel">Deine Bilanz</h2>
      <div id="tb-bilanz-inhalt"></div>
    </section>
    <section class="tb-zeitleiste" aria-labelledby="tb-zl-titel">
      <h2 id="tb-zl-titel" tabindex="-1">Deine Backtage</h2>
      <div id="tb-liste"></div>
    </section>
    <section class="tb-orden nicht-drucken" id="tb-orden" aria-labelledby="tb-orden-titel">
      <h2 id="tb-orden-titel" tabindex="-1">${icon('orden')} Orden</h2>
      <p class="tb-einleitung">Kleine Abzeichen für schöne Backmomente – ohne Punkte und ohne Eile. Zwei davon verstecken sich.</p>
      <div id="tb-orden-inhalt"></div>
    </section>
  </div>`;

  const liste = $('#tb-liste', ort), bilanzOrt = $('#tb-bilanz-inhalt', ort), ordenOrt = $('#tb-orden-inhalt', ort);

  function bilanzZeichnen(eintraege) {
    const b = bilanz(eintraege);
    $('#tb-bilanz', ort).hidden = !b.eintraege;
    bilanzOrt.innerHTML = b.eintraege ? bilanzHtml(b) : '';
  }
  function listeZeichnen(eintraege) {
    liste.innerHTML = eintraege.length ? zeitleisteHtml(eintraege) : leerHtml();
    $('#tb-drucken', ort).hidden = !eintraege.length;
  }
  /** Orden neu bewerten, frisch erreichte mit Datum merken, Krümel gratulieren lassen. */
  function ordenPruefen({ spaeter = 0 } = {}) {
    const jetzt = new Date();
    const neu = neuErreicht(ordenStand(lesen(), { heute: jetzt }));
    if (neu.length) {
      const alt = istObjekt(lesen('orden')) ? lesen('orden') : {};
      const datum = jetzt.toISOString();
      setzen('orden', { ...alt, ...Object.fromEntries(neu.map((id) => [id, datum])) });
    }
    const stand = ordenStand(lesen(), { heute: jetzt });
    ordenOrt.innerHTML = ordenHtml(stand, tagSchluessel(jetzt));
    if (!neu.length) return;
    const namen = neu.map((id) => `„${stand.find((o) => o.id === id).name}“`);
    const text = neu.length === 1
      ? `Glückwunsch, ein neuer Orden: ${namen[0]}. ${stand.find((o) => o.id === neu[0]).text}`
      : neu.length <= 3 ? `Glückwunsch, ${neu.length} neue Orden: ${namen.slice(0, -1).join(', ')} und ${namen[namen.length - 1]}.`
        : `Glückwunsch, ${neu.length} neue Orden auf einmal – darunter ${namen[0]} und ${namen[1]}. Schau sie dir unten an.`;
    const kurz = `${neu.length === 1 ? 'Neuer Orden' : 'Neue Orden'}: ${namen.join(', ')}.`;
    const melde = () => {
      if (!ort.contains(ordenOrt)) return;
      if (gratuliert) { ansagen(kurz); return; }
      gratuliert = true;
      sagen(text, { stimmung: 'jubelt', aktion: { text: 'Ansehen', fn: () => springen('orden') } });
    };
    const uhr = setTimeout(() => { uhren.delete(uhr); melde(); }, spaeter);
    uhren.add(uhr);
  }
  function alles() {
    const eintraege = tagebuchLesen(lesen());
    bilanzZeichnen(eintraege);
    listeZeichnen(eintraege);
    ordenPruefen({ spaeter: 2500 });
  }

  function springen(ziel) {
    const h = ziel === 'orden' ? $('#tb-orden-titel', ort) : ziel === 'liste' ? $('#tb-zl-titel', ort) : null;
    if (!h) return;
    h.scrollIntoView({ block: 'start' });
    h.focus({ preventScroll: true });
  }

  // ───── Ändern ─────
  function eintragAendern(index, fn) {
    const t = rohListe();
    if (!istObjekt(t[index])) return false;
    still = true;
    try { setzen('tagebuch', t.map((e, i) => (i === index ? fn({ ...e }) : e))); } finally { still = false; }
    return true;
  }
  function sterneSetzen(input) {
    const index = Number(input.dataset.sterne), n = Number(input.value);
    const e = tagebuchLesen(lesen()).find((x) => x.index === index);
    if (!e || !eintragAendern(index, (x) => ({ ...x, sterne: n }))) return;
    const feld = input.closest('.tb-sterne');
    feld.dataset.wert = String(n);
    for (const l of $$('.tb-stern[data-n]', feld)) l.classList.toggle('an', Number(l.dataset.n) <= n);
    $('.tb-sterne-text', feld).textContent = n ? `${n} von 5` : '';
    const druck = feld.parentElement.querySelector('.tb-nur-druck');
    if (druck) druck.textContent = `Wertung: ${sterneText(n)}`;
    ansagen(n ? `${nameVon(e.rezept)}: ${sterneText(n)}.` : `${nameVon(e.rezept)}: Wertung entfernt.`);
    bilanzZeichnen(tagebuchLesen(lesen()));
    ordenPruefen({ spaeter: 600 });
  }
  function notizSpeichern(feld) {
    const index = Number(feld.dataset.notiz);
    const text = feld.value.slice(0, 1000);
    const vorher = (rohListe()[index] || {}).notiz;
    if ((typeof vorher === 'string' ? vorher : '') === text) return;
    if (!eintragAendern(index, (x) => ({ ...x, notiz: text }))) return;
    const hilfe = $(`#tb-n-${index}-h`, ort);
    if (hilfe) {
      hilfe.textContent = text.trim() ? 'Gespeichert.' : 'Notiz gelöscht.';
      const uhr = setTimeout(() => { uhren.delete(uhr); if (hilfe.isConnected) hilfe.textContent = 'Wird gespeichert, sobald du das Feld verlässt.'; }, 2500);
      uhren.add(uhr);
    }
    const druck = $(`[data-druck="${index}"]`, ort);
    if (druck) { druck.textContent = `Notiz: ${text}`; druck.hidden = !text.trim(); }
    ansagen(text.trim() ? 'Notiz gespeichert.' : 'Notiz gelöscht.');
    ordenPruefen({ spaeter: 600 });
  }
  function loeschen(index) {
    const t = rohListe();
    const eintrag = t[index];
    if (!istObjekt(eintrag)) return;
    const sichtbar = $$('.tb-eintrag', ort).map((li) => Number(li.dataset.index));
    const pos = sichtbar.indexOf(index);
    const name = nameVon(eintrag.rezept);
    still = true;
    try { setzen('tagebuch', t.filter((_, i) => i !== index)); } finally { still = false; }
    alles();
    // Fokus: auf den Eintrag, der jetzt an derselben Stelle steht – sonst auf die Überschrift der Zeitleiste
    const reste = $$('.tb-name', ort);
    const ziel = reste[Math.min(pos, reste.length - 1)] || $('#tb-zl-titel', ort);
    ziel.focus();
    melden(`Eintrag gelöscht: ${name}.`, { aktion: { text: 'Rückgängig', fn: () => {
      still = true;
      try { aendern('tagebuch', (alt) => { const k = Array.isArray(alt) ? [...alt] : []; k.splice(Math.min(index, k.length), 0, eintrag); return k; }); } finally { still = false; }
      alles();
      const zurueck = $(`.tb-eintrag[data-index="${Math.min(index, rohListe().length - 1)}"] .tb-name`, ort);
      if (zurueck) zurueck.focus();
      ansagen(`${name} ist wieder im Tagebuch.`);
    } } });
  }

  function nachtragen() {
    const heute = tagSchluessel(new Date());
    const sortiert = [...REZEPTE].sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const menge = (id) => { const m = Number((lesen('mengen') || {})[id]); return Number.isFinite(m) && m > 0 ? Math.round(m) : REZEPT[id].ergibt.stueck; };
    let neuIndex = null, stueckGeaendert = false;
    const d = dialog({
      titel: 'Eintrag nachtragen',
      inhalt: html`<form id="tb-neu" class="stapel" novalidate>
        <p class="klein leise">Für alles, was du ohne den Backmodus gebacken hast.</p>
        <div class="feld"><label for="tb-neu-rezept">Was hast du gebacken?</label>
          <select class="auswahl" id="tb-neu-rezept">${sortiert.map((r) => html`<option value="${r.id}">${r.name}</option>`)}</select></div>
        <div class="feld"><label for="tb-neu-datum">Wann?</label>
          <input class="eingabe" type="date" id="tb-neu-datum" value="${heute}" min="2000-01-01" max="${heute}" aria-describedby="tb-neu-datum-f">
          <p class="feld-fehler" id="tb-neu-datum-f" hidden></p></div>
        <div class="feld"><label for="tb-neu-stueck">Wie viele Stück?</label>
          <input class="eingabe tb-neu-stueck" type="number" inputmode="numeric" id="tb-neu-stueck" min="1" max="10000" step="1" value="${menge(sortiert[0].id)}" aria-describedby="tb-neu-stueck-f">
          <p class="feld-fehler" id="tb-neu-stueck-f" hidden></p></div>
      </form>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">Abbrechen</button><button type="submit" form="tb-neu" class="knopf knopf--haupt">${icon('plus')} Eintragen</button>`,
      beiSchliessen: () => {
        if (neuIndex === null) return;
        const h = $(`.tb-eintrag[data-index="${neuIndex}"] .tb-name`, ort);
        if (h) { h.scrollIntoView({ block: 'center' }); h.focus({ preventScroll: true }); }
      },
    });
    const wahl = $('#tb-neu-rezept', d.el), datum = $('#tb-neu-datum', d.el), stueck = $('#tb-neu-stueck', d.el);
    const fehler = (feld, text) => {
      const f = $(`#${feld.id}-f`, d.el);
      feld.setAttribute('aria-invalid', String(!!text));
      f.textContent = text; f.hidden = !text;
    };
    wahl.addEventListener('change', () => { if (!stueckGeaendert) stueck.value = String(menge(wahl.value)); });
    stueck.addEventListener('input', () => { stueckGeaendert = true; });
    $('#tb-neu', d.el).addEventListener('submit', (ev) => {
      ev.preventDefault();
      const tag = datumLesen(datum.value);
      const n = Number(stueck.value);
      const tagOk = !!tag && /^\d{4}-\d{2}-\d{2}$/.test(datum.value) && datum.value <= heute;
      const nOk = Number.isInteger(n) && n >= 1 && n <= 10000;
      fehler(datum, tagOk ? '' : 'Bitte ein Datum bis heute wählen.');
      fehler(stueck, nOk ? '' : 'Bitte eine ganze Zahl zwischen 1 und 10.000 eingeben.');
      if (!tagOk) { datum.focus(); return; }
      if (!nOk) { stueck.focus(); return; }
      const wann = datum.value === heute ? new Date() : tag;
      const r = REZEPT[wahl.value];
      still = true;
      try { aendern('tagebuch', (t) => [{ id: neueId('t'), rezept: r.id, stueck: n, datum: wann.toISOString(), notiz: '', sterne: 0 }, ...(Array.isArray(t) ? t : [])]); } finally { still = false; }
      neuIndex = 0;
      alles();
      ansagen(`Eingetragen: ${zahl(n)} Stück ${r.name} am ${datumKurz(wann)}.`);
      d.schliessen('ja');
    });
  }

  alles();
  const ab = [
    an(ort, 'change', '[data-sterne]', (ev, i) => { if (i.checked) sterneSetzen(i); }),
    an(ort, 'change', '[data-notiz]', (ev, f) => notizSpeichern(f)),
    an(ort, 'click', '[data-weg]', (ev, b) => loeschen(Number(b.dataset.weg))),
    an(ort, 'click', '[data-zu]', (ev, a) => { ev.preventDefault(); springen(a.dataset.zu); }),
    an(ort, 'click', '[data-tun]', (ev, b) => {
      if (b.dataset.tun === 'neu') nachtragen();
      else if (b.dataset.tun === 'drucken') window.print();
    }),
    // Änderungen von außen (zweites Fenster, eingespielte Sicherung, Krümel gekitzelt …)
    abonnieren('tagebuch', () => { if (!still) alles(); }),
    ...['favoriten', 'plan', 'familie', 'profil', 'gesehen'].map((p) => abonnieren(p, () => ordenPruefen({ spaeter: 2500 }))),
  ];
  // Beim Verlassen der Seite (Router räumt auf) die gerade getippte Notiz nicht verlieren
  const merken = () => { const f = document.activeElement; if (f && f.matches && f.matches('[data-notiz]') && ort.contains(f)) notizSpeichern(f); };

  if (frage && (frage.zu === 'orden' || frage.zu === 'liste')) { const uhr = setTimeout(() => springen(frage.zu), 80); uhren.add(uhr); }

  return {
    titel: 'Backtagebuch',
    aufraeumen: () => { merken(); ab.forEach((f) => f()); uhren.forEach(clearTimeout); },
  };
}
