// Liefer-Demo „Krümel-Express“: ein durchgespielter Bestellablauf aus der Einkaufsliste.
// Es wird nichts bestellt, nichts übertragen und nichts bezahlt – das steht auf jedem Schritt.
// Die Adresse bleibt im Arbeitsspeicher; nur wer „merken“ wählt, legt sie im eigenen Browser ab.
import { html, icon, an, $, ansagen, melden, fragen, stil } from '../kern/dom.js';
import { lesen, setzen } from '../kern/speicher.js';
import { einkaufsliste } from '../rechnen/einkauf.js';
import { geld, zahl } from '../rechnen/mengen.js';

const MINDEST = 25;                // Mindestbestellwert der Demo
const GEBUEHR = 3.9;               // Liefergebühr unter FREI_AB
const FREI_AB = 60;
const DAUER = 60;                  // Sekunden, bis die nachgespielte Lieferung „ankommt“
const SCHRITTE = ['Warenkorb', 'Lieferung', 'Zahlung', 'Übersicht', 'Bestätigung'];
const ZAHLUNG = {
  rechnung: { name: 'Rechnung', text: 'Zahlen nach Erhalt der Ware.' },
  lastschrift: { name: 'Lastschrift', text: 'Echte Dienste fragen hier nach der IBAN – die Demo nicht.' },
  karte: { name: 'Kredit- oder Debitkarte', text: 'Echte Dienste fragen hier nach Kartendaten – die Demo nicht.' },
  bar: { name: 'Bar bei Lieferung', text: 'Passend bereithalten.' },
};
const STATUS = [
  { ab: 0, name: 'Bestellung eingegangen', text: 'Krümel-Express hat deine Demo-Bestellung angenommen.', icon: 'haken' },
  { ab: 12, name: 'Wird gepackt', text: 'Mehl, Butter und Co. wandern in die Kisten.', icon: 'paket' },
  { ab: 30, name: 'Unterwegs', text: 'Der Lieferwagen ist losgefahren.', icon: 'laster' },
  { ab: DAUER, name: 'Geliefert', text: 'Alles ist angekommen – in dieser Demo natürlich nur auf dem Bildschirm.', icon: 'haus' },
];
const FELDER = [
  { id: 'name', name: 'Name', auto: 'name', breit: true, pruefen: (v) => (v.length < 2 ? 'Bitte gib einen Namen an, damit der Fahrer weiß, wo er klingeln soll.' : '') },
  { id: 'strasse', name: 'Straße und Hausnummer', auto: 'street-address', breit: true, pruefen: (v) => (!v ? 'Bitte gib Straße und Hausnummer an.' : !/\d/.test(v) ? 'Da fehlt noch die Hausnummer.' : '') },
  { id: 'plz', name: 'Postleitzahl', auto: 'postal-code', modus: 'numeric', max: 5, pruefen: (v) => (/^\d{5}$/.test(v) ? '' : 'Bitte fünf Ziffern, zum Beispiel 10115.') },
  { id: 'ort', name: 'Ort', auto: 'address-level2', pruefen: (v) => (v.length < 2 ? 'Bitte gib den Ort an.' : '') },
  { id: 'hinweis', name: 'Hinweis für den Fahrer', frei: true, breit: true, platzhalter: 'z. B. Hinterhaus, 2. Stock', pruefen: () => '' },
];
// Echte Dienste: nur Angaben, die konzept/recherche/dienste.md als belegt führt (Stand der Recherche 13.12.2026). Alphabetisch, ohne Wertung.
const ECHTE_DIENSTE = [
  { name: 'dm', art: 'Drogerie-Onlineshop mit Backzutaten wie Backpulver', url: 'https://www.dm.de/', daten: [['Mindestbestellwert', 'keiner'], ['Versand', '4,95 €, mit dm-Konto ab 59 € kostenlos'], ['Abholung', 'Express-Abholung im Markt ab 2 Stunden']] },
  { name: 'flaschenpost', art: 'Getränke und ein wachsendes Lebensmittelsortiment', url: 'https://www.flaschenpost.de/', daten: [['Mindestbestellwert', '29 €'], ['Liefergebühr', '3,90 € unter 50 €, 1,80 € bis 69 €, darüber kostenlos']] },
  { name: 'Knuspr', art: 'Lieferung im Zeitfenster aus eigenem Lager', url: 'https://www.knuspr.de/', daten: [['Gebiet', 'Berlin, Potsdam, München, Frankfurt, Wiesbaden, Mainz, Darmstadt, Hanau, Augsburg und Umland'], ['Liefergebühr', '1,90 bis 6,90 €, ab 79 € kostenlos']] },
  { name: 'Picnic', art: 'Bestellung nur über die App, Lieferung montags bis samstags auf festen Routen', url: 'https://picnic.app/de/', daten: [['Liefergebühr', 'kostenlos ab dem Mindestbestellwert']] },
  { name: 'REWE Lieferservice', art: 'Lieferung im Zeitfenster oder Abholung im Markt', url: 'https://shop.rewe.de/', daten: [['Mindestbestellwert', 'meist 50 € (AGB, Stand Juli 2026)'], ['Liefergebühr', '0 bis 4,90 €, ab 120 € kostenlos']] },
];

let demo = null;                   // Zustand der Demo – nur im Arbeitsspeicher

function neueDemo() {
  const gemerkt = lesen('lieferdemo.adresse');
  return {
    schritt: 0, korb: null, markt: '', adresse: { name: '', strasse: '', plz: '', ort: '', hinweis: '', ...(gemerkt || {}) }, merken: !!gemerkt,
    fenster: '', zahlung: '', nummer: '', start: 0, fehler: {}, gesagt: -1,
  };
}

/** Lieferfenster zu je zwei Stunden ab frühestens zwei Stunden nach jetzt (Mo–Sa 8–20 Uhr, Heiligabend und Silvester bis 14 Uhr). */
export function zeitfenster(jetzt = new Date(), anzahl = 6) {
  const aus = [];
  const t = new Date(jetzt);
  t.setMinutes(0, 0, 0);
  t.setHours(t.getHours() + 2);
  if (t.getHours() % 2) t.setHours(t.getHours() + 1);
  for (let i = 0; aus.length < anzahl && i < 400; i++) {
    const h = t.getHours(), m = t.getMonth(), d = t.getDate();
    const frei = t.getDay() === 0 || (m === 11 && (d === 25 || d === 26)) || (m === 0 && d === 1);
    const schluss = m === 11 && (d === 24 || d === 31) ? 14 : 20;
    if (frei || h + 2 > schluss) { t.setDate(t.getDate() + 1); t.setHours(8, 0, 0, 0); continue; }
    if (h < 8) { t.setHours(8, 0, 0, 0); continue; }
    aus.push({ id: t.toISOString(), von: new Date(t), bis: new Date(t.getTime() + 7200000) });
    t.setHours(h + 2);
  }
  return aus;
}

function fensterText(f, jetzt = new Date()) {
  const tag = (x) => { const y = new Date(x); y.setHours(0, 0, 0, 0); return y; };
  const diff = Math.round((tag(f.von) - tag(jetzt)) / 86400000);
  const name = diff === 0 ? 'Heute' : diff === 1 ? 'Morgen' : f.von.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'numeric' });
  return `${name}, ${f.von.getHours()}–${f.bis.getHours()} Uhr`;
}

function korbAusListe() {
  const l = lesen('liste') || {};
  const liste = einkaufsliste(lesen('plan') || [], { profil: lesen('profil'), vorrat: l.vorrat, eigenePreise: lesen('preise'), markt: l.markt });
  return {
    markt: liste.kette.name,
    korb: liste.artikel.filter((a) => a.packPreis != null && a.packungen).map((a) => ({ id: a.id, name: a.name, packText: a.packText, preis: a.packPreis, menge: a.packungen })),
    ohnePreis: liste.artikel.filter((a) => a.packPreis == null).length + liste.eigene.length,
  };
}

function rechnung() {
  const waren = Math.round((demo.korb || []).reduce((s, p) => s + p.menge * p.preis, 0) * 100) / 100;
  const gebuehr = waren >= FREI_AB || waren === 0 ? 0 : GEBUEHR;
  return { waren, gebuehr, gesamt: waren + gebuehr, fehlt: Math.max(0, MINDEST - waren), artikel: (demo.korb || []).filter((p) => p.menge > 0).length };
}

const demoHinweis = () => html`<div class="hinweis hinweis--achtung ek-lf-demo nicht-drucken">${icon('info')}<p><strong>Nur eine Demo:</strong> Es wird nichts bestellt, nichts übertragen und nichts bezahlt. Krümel-Express gibt es nicht – hier kannst du ausprobieren, wie eine Bestellung abläuft.</p></div>`;

function schritteHtml() {
  return html`<ol class="ek-lf-schritte" aria-label="Schritte der Demo-Bestellung">${SCHRITTE.map((s, i) => html`<li class="${i < demo.schritt ? 'ist-fertig' : ''}"${i === demo.schritt ? html` aria-current="step"` : ''}>
    <span class="ek-lf-schritt-name">${s}</span><span class="nur-vorlesen">${i < demo.schritt ? ' (erledigt)' : i === demo.schritt ? ' (aktuell)' : ''}</span></li>`)}</ol>`;
}

function korbSeiteHtml() {
  const r = rechnung();
  const anteil = Math.min(100, Math.round((r.waren / MINDEST) * 100));
  return html`<aside class="karte karte--polster ek-lf-korb-seite" aria-labelledby="lf-korb-t">
    <h2 class="ek-seite-titel" id="lf-korb-t">${icon('korb')} Dein Demo-Korb</h2>
    <dl class="ek-lf-rechnung">
      <div><dt>${zahl(r.artikel)} Artikel</dt><dd>${geld(r.waren)}</dd></div>
      <div><dt>Liefergebühr</dt><dd>${r.gebuehr ? geld(r.gebuehr) : 'kostenlos'}</dd></div>
      <div class="ek-lf-gesamt"><dt>Gesamt</dt><dd>${geld(r.gesamt)}</dd></div>
    </dl>
    <div class="ek-lf-ziel">
      ${r.fehlt > 0 ? html`<div class="fortschritt" role="progressbar" aria-label="Mindestbestellwert" aria-valuemin="0" aria-valuemax="${MINDEST}" aria-valuenow="${r.waren.toFixed(2)}" aria-valuetext="${geld(r.waren)} von ${geld(MINDEST)}"><i style="--wert:${anteil}%"></i></div>
        <span>Noch ${geld(r.fehlt)} bis zum Mindestbestellwert von ${geld(MINDEST)}.</span>`
        : html`<span>${icon('haken')} Mindestbestellwert von ${geld(MINDEST)} erreicht.</span>`}
      <span>${r.waren >= FREI_AB ? 'Die Lieferung ist kostenlos.' : `Ab ${geld(FREI_AB)} liefert Krümel-Express kostenlos.`}</span>
      <span>Preise: Richtpreise wie bei ${demo.markt || 'deinem Markt'}.</span>
    </div>
  </aside>`;
}

function feldHtml(f) {
  const fehler = demo.fehler[f.id] || '';
  const id = `lf-${f.id}`;
  return html`<div class="feld${f.breit ? ' ek-lf-breit' : ''}">
    <label for="${id}">${f.name}${f.frei ? html` <span class="leise">(freiwillig)</span>` : ''}</label>
    <input class="eingabe" id="${id}" name="${f.id}" data-feld="${f.id}" data-fokus="f-${f.id}" value="${demo.adresse[f.id] || ''}"${f.auto ? html` autocomplete="${f.auto}"` : html` autocomplete="off"`}${f.modus ? html` inputmode="${f.modus}"` : ''}${f.max ? html` maxlength="${f.max}"` : html` maxlength="120"`}${f.platzhalter ? html` placeholder="${f.platzhalter}"` : ''}${f.frei ? '' : html` aria-required="true"`}${fehler ? html` aria-invalid="true"` : ''} aria-describedby="${id}-f">
    <p class="feld-fehler" id="${id}-f"${fehler ? '' : html` hidden`}>${fehler}</p>
  </div>`;
}

function wahlHtml({ name, legende, optionen, gewaehlt, fehler }) {
  return html`<fieldset class="ek-lf-wahl"${fehler ? html` aria-invalid="true"` : ''} aria-describedby="lf-${name}-f">
    <legend>${legende}</legend>
    <div class="ek-lf-wahl-liste">${optionen.map((o) => html`<label class="ek-lf-option">
      <input type="radio" name="${name}" value="${o.id}" data-fokus="o-${name}-${o.id}"${o.id === gewaehlt ? html` checked` : ''}>
      <span><b>${o.name}</b>${o.text ? html`<small>${o.text}</small>` : ''}</span></label>`)}</div>
    <p class="feld-fehler" id="lf-${name}-f"${fehler ? '' : html` hidden`}>${fehler || ''}</p>
  </fieldset>`;
}

function schrittHtml(fenster) {
  const r = rechnung();
  const knoepfe = (zurueck, weiter) => html`<div class="ek-lf-knoepfe">${zurueck}${weiter}</div>`;
  const zurueckKnopf = html`<button type="button" class="knopf" data-zurueck data-fokus="zurueck">${icon('links')} Zurück</button>`;
  if (demo.schritt === 0) {
    if (!demo.korb.length) {
      return html`<section class="ek-lf-schritt" aria-labelledby="lf-h"><h2 id="lf-h" tabindex="-1">Warenkorb</h2>
        <div class="leer">${icon('korb')}<h3>Der Demo-Korb ist leer</h3><p>Er füllt sich aus deiner Einkaufsliste. Leg zuerst ein Rezept in den Backplan – dann kannst du hier die Bestellung durchspielen.</p>
        <div class="reihe" style="justify-content:center"><a class="knopf knopf--haupt" href="#/">Rezepte ansehen</a><a class="knopf" href="#/einkauf">Zur Einkaufsliste</a></div></div></section>`;
    }
    return html`<section class="ek-lf-schritt" aria-labelledby="lf-h"><h2 id="lf-h" tabindex="-1">Warenkorb</h2>
      <p class="leise">Aus deiner Einkaufsliste übernommen – ändere die Mengen nach Belieben.${demo.ohnePreis ? ` ${demo.ohnePreis === 1 ? 'Ein Posten ohne Preis fehlt' : `${demo.ohnePreis} Posten ohne Preis fehlen`} hier.` : ''}</p>
      <ul class="ek-lf-posten" role="list">${demo.korb.map((p) => html`<li class="${p.menge ? '' : 'ist-null'}">
        <span class="ek-lf-name">${p.name}<small>${p.packText} · je ${geld(p.preis)}</small></span>
        <div class="zaehler" role="group" aria-label="Packungen ${p.name}">
          <button type="button" data-menge-schritt="-1" data-id="${p.id}" data-fokus="minus-${p.id}" aria-label="Eine Packung weniger ${p.name}">${icon('minus')}</button>
          <input type="number" inputmode="numeric" min="0" max="99" step="1" value="${p.menge}" data-menge="${p.id}" data-fokus="menge-${p.id}" aria-label="Packungen ${p.name}">
          <button type="button" data-menge-schritt="1" data-id="${p.id}" data-fokus="plus-${p.id}" aria-label="Eine Packung mehr ${p.name}">${icon('plus')}</button>
        </div>
        <span class="ek-lf-zeilenpreis"><span>Summe</span><b>${geld(p.menge * p.preis)}</b></span>
      </li>`)}</ul>
      <p class="feld-fehler" id="lf-korb-f"${demo.fehler.korb ? '' : html` hidden`}>${demo.fehler.korb || ''}</p>
      <div class="reihe reihe--eng" style="margin-top:var(--s3)"><button type="button" class="knopf knopf--klein knopf--leise" data-korb-neu data-fokus="korb-neu">${icon('verlauf')} Wieder wie in der Einkaufsliste</button></div>
      ${knoepfe(html`<a class="knopf" href="#/einkauf">${icon('links')} Zur Einkaufsliste</a>`, html`<button type="button" class="knopf knopf--haupt" data-weiter data-fokus="weiter">Weiter zur Lieferung ${icon('rechts')}</button>`)}
    </section>`;
  }
  if (demo.schritt === 1) {
    const gemerkt = lesen('lieferdemo.adresse');
    return html`<form class="ek-lf-schritt" aria-labelledby="lf-h" data-schritt-form novalidate><h2 id="lf-h" tabindex="-1">Lieferadresse und Zeitfenster</h2>
      <p class="leise">Die Adresse bleibt in diesem Browserfenster und wird nirgendwohin geschickt.</p>
      <div class="ek-lf-felder">${FELDER.map(feldHtml)}
        <label class="schalter ek-lf-breit"><span class="schalter-text">Adresse auf diesem Gerät merken<small>Nur in deinem Browser. Ohne Haken vergisst Krümelwerk sie, sobald du die Seite schließt.</small></span>
          <input type="checkbox" role="switch" data-merken data-fokus="merken"${demo.merken ? html` checked` : ''}></label>
        ${gemerkt ? html`<div class="ek-lf-breit"><button type="button" class="knopf knopf--klein knopf--gefahr" data-adresse-weg data-fokus="adresse-weg">${icon('muell')} Gemerkte Adresse löschen</button></div>` : ''}
      </div>
      <div style="margin-top:var(--s5)">${wahlHtml({ name: 'fenster', legende: 'Wann soll geliefert werden?', optionen: fenster.map((f) => ({ id: f.id, name: fensterText(f) })), gewaehlt: demo.fenster, fehler: demo.fehler.fenster })}</div>
      ${knoepfe(zurueckKnopf, html`<button type="submit" class="knopf knopf--haupt" data-fokus="weiter">Weiter zur Zahlung ${icon('rechts')}</button>`)}
    </form>`;
  }
  if (demo.schritt === 2) {
    return html`<form class="ek-lf-schritt" aria-labelledby="lf-h" data-schritt-form novalidate><h2 id="lf-h" tabindex="-1">Zahlungsart</h2>
      <div class="hinweis">${icon('schloss')}<p>Du wählst hier nur die Art. Krümelwerk fragt <strong>nie</strong> nach Karten-, Konto- oder anderen Zahlungsdaten – es gibt dafür keine Felder.</p></div>
      <div style="margin-top:var(--s4)">${wahlHtml({ name: 'zahlung', legende: 'Wie möchtest du bezahlen?', optionen: Object.entries(ZAHLUNG).map(([id, z]) => ({ id, ...z })), gewaehlt: demo.zahlung, fehler: demo.fehler.zahlung })}</div>
      ${knoepfe(zurueckKnopf, html`<button type="submit" class="knopf knopf--haupt" data-fokus="weiter">Weiter zur Übersicht ${icon('rechts')}</button>`)}
    </form>`;
  }
  if (demo.schritt === 3) {
    const f = fenster.find((x) => x.id === demo.fenster);
    const a = demo.adresse;
    return html`<section class="ek-lf-schritt" aria-labelledby="lf-h"><h2 id="lf-h" tabindex="-1">Alles richtig?</h2>
      <div class="ek-lf-uebersicht">
        <div class="karte karte--polster"><h3>${icon('korb')} Warenkorb</h3><p>${zahl(r.artikel)} Artikel für ${geld(r.waren)}${r.gebuehr ? `, dazu ${geld(r.gebuehr)} Liefergebühr` : ', Lieferung kostenlos'}.</p>
          <button type="button" class="knopf knopf--klein knopf--leise" data-gehe="0">Ändern<span class="nur-vorlesen">: Warenkorb</span></button></div>
        <div class="karte karte--polster"><h3>${icon('laster')} Lieferung</h3><p>${a.name}<br>${a.strasse}<br>${a.plz} ${a.ort}${a.hinweis ? html`<br><span class="leise">${a.hinweis}</span>` : ''}</p><p><b>${f ? fensterText(f) : ''}</b></p>
          <button type="button" class="knopf knopf--klein knopf--leise" data-gehe="1">Ändern<span class="nur-vorlesen">: Lieferung</span></button></div>
        <div class="karte karte--polster"><h3>${icon('geld')} Zahlung</h3><p>${ZAHLUNG[demo.zahlung]?.name || ''}</p>
          <button type="button" class="knopf knopf--klein knopf--leise" data-gehe="2">Ändern<span class="nur-vorlesen">: Zahlung</span></button></div>
        <div class="karte karte--polster"><h3>${icon('bon')} Zu zahlen</h3><p class="ek-lf-nummer">${geld(r.gesamt)}</p><p class="klein leise">In der Demo zahlst du nichts.</p></div>
      </div>
      <p class="klein leise" style="margin-top:var(--s4)">Mit dem Klick unten wird nichts bestellt und nichts übertragen. Krümelwerk spielt nur nach, wie es weitergehen würde.</p>
      ${knoepfe(zurueckKnopf, html`<button type="button" class="knopf knopf--haupt knopf--gross" data-abschicken data-fokus="abschicken">${icon('senden')} Demo-Bestellung abschicken</button>`)}
    </section>`;
  }
  return '';
}

function belegHtml(fenster) {
  const r = rechnung();
  const f = fenster.find((x) => x.id === demo.fenster) || { von: new Date(demo.fensterVon), bis: new Date(demo.fensterBis) };
  const a = demo.adresse;
  return html`<section class="ek-lf-beleg" aria-labelledby="lf-h">
    <p class="ek-lf-beleg-kopf"><b>Krümelwerk · Demo-Beleg</b> – keine echte Bestellung, keine Rechnung, nichts bezahlt.</p>
    <h2 id="lf-h" tabindex="-1">Danke! Deine Demo-Bestellung ist eingegangen</h2>
    <p>Bestellnummer <span class="ek-lf-nummer">${demo.nummer}</span><br><span class="klein leise">vom ${new Date(demo.start).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })} Uhr</span></p>
    <div id="lf-verfolgung"></div>
    <h3 style="margin-top:var(--s5)">Beleg</h3>
    <div class="tabelle-huelle"><table class="tabelle">
      <caption class="nur-vorlesen">Bestellte Artikel</caption>
      <thead><tr><th scope="col">Artikel</th><th scope="col" class="r">Menge</th><th scope="col" class="r">Preis</th></tr></thead>
      <tbody>${demo.korb.filter((p) => p.menge > 0).map((p) => html`<tr><th scope="row" style="font-weight:500">${p.name} <span class="leise">(${p.packText})</span></th><td class="r">${p.menge} ×</td><td class="r">${geld(p.menge * p.preis)}</td></tr>`)}
        <tr><th scope="row">Liefergebühr</th><td class="r"></td><td class="r">${r.gebuehr ? geld(r.gebuehr) : 'kostenlos'}</td></tr>
        <tr><th scope="row">Gesamt (Demo, nicht bezahlt)</th><td class="r"></td><td class="r"><b>${geld(r.gesamt)}</b></td></tr></tbody>
    </table></div>
    <p style="margin-top:var(--s4)"><b>Lieferung:</b> ${f.von.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${f.von.getHours()}–${f.bis.getHours()} Uhr an ${a.name}, ${a.strasse}, ${a.plz} ${a.ort}<br><b>Zahlungsart:</b> ${ZAHLUNG[demo.zahlung]?.name || ''} – in der Demo wird nichts abgebucht.</p>
    <div class="ek-lf-knoepfe nicht-drucken">
      <button type="button" class="knopf" data-drucken data-fokus="drucken">${icon('drucken')} Beleg drucken</button>
      <button type="button" class="knopf" data-neu data-fokus="neu">${icon('verlauf')} Neue Demo</button>
      <a class="knopf knopf--haupt" href="#/einkauf">${icon('korb')} Zur Einkaufsliste</a>
    </div>
  </section>`;
}

function verfolgungHtml(sek) {
  const anteil = Math.min(1, sek / DAUER);
  const stufe = STATUS.reduce((n, s, i) => (sek >= s.ab ? i : n), 0);
  const zeit = (s) => new Date(demo.start + s.ab * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  return html`<div class="ek-lf-weg"><div class="fortschritt" role="progressbar" aria-label="Sendungsverfolgung" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(anteil * 100)}" aria-valuetext="${STATUS[stufe].name}"><i style="--wert:${Math.round(anteil * 100)}%"></i></div>
      <span class="ek-lf-wagen" style="--wert:${Math.round(anteil * 100)}%" aria-hidden="true">${icon(stufe === STATUS.length - 1 ? 'haus' : 'laster')}</span></div>
    <ol class="ek-lf-stufen" role="list">${STATUS.map((s, i) => html`<li class="${i < stufe || stufe === STATUS.length - 1 ? 'ist-fertig' : ''}"${i === stufe && stufe < STATUS.length - 1 ? html` aria-current="step"` : ''}>
      ${icon(i <= stufe ? s.icon : 'uhr')}<span><b>${s.name}</b><small>${i <= stufe ? s.text : 'folgt'}</small></span>${i <= stufe ? html`<time>${zeit(s)}</time>` : html`<span></span>`}</li>`)}</ol>`;
}

function echteDiensteHtml() {
  return html`<section class="ek-lf-echt nicht-drucken" aria-labelledby="lf-echt-t">
    <h2 id="lf-echt-t">Echte Lieferdienste</h2>
    <p class="leise">Wer wirklich liefern lassen möchte: einige Dienste in Deutschland mit Angaben aus unserer Recherche vom 13. Dezember 2026 (Anbieter- und Vergleichsseiten, meist Stand Herbst 2026). Alphabetisch, ohne Empfehlung und ohne Verbindung zu Krümelwerk. Verbindlich sind immer die Angaben des Anbieters nach Eingabe deiner Postleitzahl.</p>
    <ul class="ek-lf-dienste" role="list">${ECHTE_DIENSTE.map((d) => html`<li class="karte karte--polster ek-lf-dienst">
      <h3>${d.name}</h3><p>${d.art}</p>
      <dl>${d.daten.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
      <a href="${d.url}" target="_blank" rel="noopener noreferrer">${d.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, '')} ${icon('aussen')}<span class="nur-vorlesen"> (fremde Seite, öffnet in neuem Tab)</span></a>
    </li>`)}</ul>
    <p class="klein leise ek-lf-quellen">Keinen Lebensmittel-Lieferdienst bieten derzeit Lidl und Kaufland an; Amazon Fresh wurde im Dezember 2024 in Deutschland eingestellt. Krümelwerk gibt beim Klick auf einen dieser Links nichts weiter – du landest einfach auf der Startseite des Anbieters.</p>
  </section>`;
}

export async function zeigen(ort) {
  await stil('einkauf');
  if (!demo) demo = neueDemo();
  if (!demo.korb) Object.assign(demo, korbAusListe());
  let fenster = zeitfenster();
  let uhr = null;

  ort.innerHTML = html`<div class="huelle ek-lf">
    <header class="ek-lf-kopf nicht-drucken">
      <nav class="kruemelpfad" aria-label="Brotkrumen" style="margin:0"><a href="#/einkauf">${icon('links')} Einkaufsliste</a></nav>
      <p class="vorzeile">Liefern lassen · Demo</p>
      <h1 tabindex="-1">Krümel-Express <span class="leise">(Demo)</span></h1>
    </header>
    <div id="lf-inhalt"></div>
    ${echteDiensteHtml()}
  </div>`;
  const inhalt = $('#lf-inhalt', ort);

  let gezeigt = -1;                 // Stufe, die gerade im Bild steht (nur bei einem Wechsel neu zeichnen, damit der Wagen gleitet)
  function verfolgen() {
    const ziel = $('#lf-verfolgung', ort);
    if (!ziel) return;
    const sek = (Date.now() - demo.start) / 1000;
    const stufe = STATUS.reduce((n, s, i) => (sek >= s.ab ? i : n), 0);
    const pct = `${Math.round(Math.min(1, sek / DAUER) * 100)}%`;
    if (stufe !== gezeigt || !ziel.firstElementChild) { ziel.innerHTML = verfolgungHtml(sek); gezeigt = stufe; }
    else {
      const balken = $('.fortschritt', ziel);
      balken.setAttribute('aria-valuenow', String(parseInt(pct, 10)));
      $('i', balken).style.setProperty('--wert', pct);
      $('.ek-lf-wagen', ziel).style.setProperty('--wert', pct);
    }
    if (stufe !== demo.gesagt) {
      if (demo.gesagt >= 0 || stufe > 0) ansagen(`Sendungsstatus: ${STATUS[stufe].name}. ${STATUS[stufe].text}`);
      demo.gesagt = stufe;
    }
    if (sek >= DAUER && uhr) { clearInterval(uhr); uhr = null; }
  }

  function zeichnen({ fokusUeberschrift = false } = {}) {
    const fokus = !fokusUeberschrift && document.activeElement && inhalt.contains(document.activeElement) ? document.activeElement.dataset.fokus : null;
    if (demo.schritt === 4) {
      inhalt.innerHTML = html`${demoHinweis()}${schritteHtml()}${belegHtml(fenster)}`;
      gezeigt = -1;
      verfolgen();
      if (!uhr && (Date.now() - demo.start) / 1000 < DAUER) uhr = setInterval(verfolgen, 1000);
    } else {
      const leer = demo.schritt === 0 && !demo.korb.length;
      inhalt.innerHTML = html`${demoHinweis()}${schritteHtml()}<div class="ek-lf-spalten"><div>${schrittHtml(fenster)}</div>${leer ? '' : korbSeiteHtml()}</div>`;
    }
    if (fokusUeberschrift) $('#lf-h', inhalt)?.focus();
    else if (fokus) [...inhalt.querySelectorAll('[data-fokus]')].find((x) => x.dataset.fokus === fokus)?.focus();
  }

  function gehe(n) {
    demo.schritt = n;
    demo.fehler = {};
    zeichnen({ fokusUeberschrift: true });
    window.scrollTo({ top: 0 });
    ansagen(`Schritt ${n + 1} von ${SCHRITTE.length}: ${SCHRITTE[n]}`);
  }

  function fehlerZeigen(liste) {
    zeichnen();
    const erstes = liste[0];
    const el = erstes === 'fenster' || erstes === 'zahlung' ? $(`input[name="${erstes}"]`, inhalt) : $(`#lf-${erstes}`, inhalt);
    el?.focus();
    ansagen(liste.length === 1 ? 'Ein Feld braucht noch deine Hilfe.' : `${liste.length} Felder brauchen noch deine Hilfe.`, true);
  }

  function weiter() {
    if (demo.schritt === 0) {
      const r = rechnung();
      if (r.fehlt > 0) {
        demo.fehler = { korb: `Der Mindestbestellwert von ${geld(MINDEST)} ist noch nicht erreicht – es fehlen ${geld(r.fehlt)}.` };
        zeichnen(); ansagen(demo.fehler.korb, true); return;
      }
      gehe(1);
    } else if (demo.schritt === 1) {
      demo.fehler = {};
      for (const f of FELDER) { demo.adresse[f.id] = String(demo.adresse[f.id] || '').trim(); const m = f.pruefen(demo.adresse[f.id]); if (m) demo.fehler[f.id] = m; }
      if (!fenster.some((f) => f.id === demo.fenster)) demo.fehler.fenster = 'Bitte wähle ein Zeitfenster.';
      const offen = Object.keys(demo.fehler);
      if (offen.length) { fehlerZeigen(offen); return; }
      const f = fenster.find((x) => x.id === demo.fenster);
      demo.fensterVon = f.von.getTime(); demo.fensterBis = f.bis.getTime();
      if (demo.merken) setzen('lieferdemo', { adresse: { ...demo.adresse } });
      gehe(2);
    } else if (demo.schritt === 2) {
      if (!ZAHLUNG[demo.zahlung]) { demo.fehler = { zahlung: 'Bitte wähle eine Zahlungsart.' }; fehlerZeigen(['zahlung']); return; }
      gehe(3);
    }
  }

  function abschicken() {
    const d = new Date();
    const zz = (n) => String(n).padStart(2, '0');
    const zufall = crypto.getRandomValues ? crypto.getRandomValues(new Uint16Array(1))[0] % 10000 : Math.floor(Math.random() * 10000);
    demo.nummer = `KE-${String(d.getFullYear()).slice(2)}${zz(d.getMonth() + 1)}${zz(d.getDate())}-${String(zufall).padStart(4, '0')}`;
    demo.start = Date.now();
    demo.gesagt = -1;
    gehe(4);
    melden(`Demo-Bestellung ${demo.nummer} angenommen – es wurde nichts bestellt.`);
  }

  const mengeSetzen = (id, n) => {
    const p = demo.korb.find((x) => x.id === id);
    if (!p) return;
    p.menge = Math.max(0, Math.min(99, Math.round(Number(n) || 0)));
    if (demo.fehler.korb && rechnung().fehlt === 0) demo.fehler = {};
    zeichnen();
  };

  const ab = [
    an(inhalt, 'click', '[data-menge-schritt]', (e, b) => { const p = demo.korb.find((x) => x.id === b.dataset.id); if (p) { mengeSetzen(p.id, p.menge + Number(b.dataset.mengeSchritt)); ansagen(`${p.name}: ${p.menge} ${p.menge === 1 ? 'Packung' : 'Packungen'}.`); } }),
    an(inhalt, 'change', '[data-menge]', (e, i) => mengeSetzen(i.dataset.menge, i.value)),
    an(inhalt, 'click', '[data-korb-neu]', () => { Object.assign(demo, korbAusListe()); demo.fehler = {}; zeichnen(); ansagen('Warenkorb wieder wie in der Einkaufsliste.'); }),
    an(inhalt, 'input', '[data-feld]', (e, i) => { demo.adresse[i.dataset.feld] = i.value; }),
    an(inhalt, 'change', '[data-merken]', (e, i) => {
      demo.merken = i.checked;
      if (!i.checked && lesen('lieferdemo.adresse')) { setzen('lieferdemo', null); ansagen('Gemerkte Adresse gelöscht.'); zeichnen(); }
    }),
    an(inhalt, 'click', '[data-adresse-weg]', async () => {
      if (!(await fragen({ titel: 'Gemerkte Adresse löschen?', text: 'Die Adresse wird aus diesem Browser entfernt. Die Felder darüber leert Krümelwerk ebenfalls.', ja: 'Löschen', gefahr: true }))) return;
      setzen('lieferdemo', null);
      demo.adresse = { name: '', strasse: '', plz: '', ort: '', hinweis: '' }; demo.merken = false;
      zeichnen(); $('#lf-name', inhalt)?.focus(); ansagen('Gemerkte Adresse gelöscht.');
    }),
    an(inhalt, 'change', 'input[name="fenster"]', (e, i) => { demo.fenster = i.value; if (demo.fehler.fenster) { delete demo.fehler.fenster; zeichnen(); } }),
    an(inhalt, 'change', 'input[name="zahlung"]', (e, i) => { demo.zahlung = i.value; if (demo.fehler.zahlung) { delete demo.fehler.zahlung; zeichnen(); } }),
    an(inhalt, 'submit', '[data-schritt-form]', (e) => { e.preventDefault(); weiter(); }),
    an(inhalt, 'click', '[data-weiter]', () => weiter()),
    an(inhalt, 'click', '[data-zurueck]', () => gehe(Math.max(0, demo.schritt - 1))),
    an(inhalt, 'click', '[data-gehe]', (e, b) => gehe(Number(b.dataset.gehe))),
    an(inhalt, 'click', '[data-abschicken]', abschicken),
    an(inhalt, 'click', '[data-drucken]', () => window.print()),
    an(inhalt, 'click', '[data-neu]', () => { if (uhr) { clearInterval(uhr); uhr = null; } demo = neueDemo(); Object.assign(demo, korbAusListe()); fenster = zeitfenster(); gehe(0); }),
  ];
  zeichnen();
  return { titel: 'Liefern lassen (Demo)', aufraeumen: () => { ab.forEach((f) => f()); if (uhr) clearInterval(uhr); } };
}
