// Einkaufsliste: aus dem Backplan berechnet, nach Regalen sortiert, mit Richtpreisen, Vorrat, eigenen Preisen,
// Marktvergleich, Einkaufsmodus und Weitergabe (Teilen, Kopieren, Drucken, Datei, QR-Code fürs Handy).
import { html, roh, icon, an, $, melden, ansagen, dialog, fragen, stil } from '../kern/dom.js';
import { lesen, setzen, aendern, abonnieren, neueId } from '../kern/speicher.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { ZUTATEN } from '../daten/zutaten.js';
import { KETTEN } from '../daten/preise.js';
import { einkaufsliste, vergleich, alsText, qrText, ladenText, zahlLesen, planZuText, planAusText, standText, packungText, GUETE, EINHEIT, MAX_STUECK } from '../rechnen/einkauf.js';
import { geld, zahl } from '../rechnen/mengen.js';
import { istEigeneId } from '../rechnen/eigene.js';

const offen = new Set();          // aufgeklappte Artikel (bleibt, solange die App offen ist)
let modus = false;                // Einkaufsmodus
let richtpreisOffen = false;      // Erklärung „Was heißt Richtpreis?“ aufgeklappt
const VORSCHLAEGE = ['Backpapier', 'Frischhaltefolie', 'Geschenktüten', 'Gebäckdosen', 'Schleifenband'];
const GUETE_ART = {
  3: { marke: 'ok', icon: 'haken', text: 'Richtpreis aus einer aktuellen Quelle' },
  2: { marke: '', icon: 'daumen', text: 'Richtpreis aus einer älteren oder mittelbaren Quelle, oder aus dem Preisniveau der Kette umgerechnet' },
  1: { marke: 'achtung', icon: 'frage', text: 'Richtpreis geschätzt – kein aktueller Beleg gefunden' },
  eigen: { marke: 'info', icon: 'stift', text: 'Von dir eingetragener oder gescannter Preis' },
};
const CHECKED = roh(' checked');

const zustand = () => {
  const l = lesen('liste') || {};
  return {
    plan: lesen('plan') || [], profil: lesen('profil'), preise: lesen('preise') || {},
    markt: KETTEN[l.markt] ? l.markt : 'aldi', vorrat: l.vorrat || {}, abgehakt: l.abgehakt || {}, eigene: l.eigene || [],
  };
};
const berechnen = (z) => einkaufsliste(z.plan, { profil: z.profil, vorrat: z.vorrat, eigenePreise: z.preise, markt: z.markt, abgehakt: z.abgehakt, eigene: z.eigene });
// Eigene Rezepte („mein-…“) gibt es nur auf diesem Gerät – auf einem anderen stünde unter derselben Kennung ein fremdes Rezept
// oder gar keins. Deshalb reisen sie nicht im Link mit; der Dialog sagt, wie viele fehlen.
const teilbar = (plan) => liste_(plan).filter((p) => p && !istEigeneId(p.rezept));
const eigeneImPlan = (plan) => liste_(plan).filter((p) => p && istEigeneId(p.rezept) && REZEPT[p.rezept]).length;
const handyLink = (plan) => `${location.origin}${location.pathname}#/einkauf?plan=${planZuText(teilbar(plan))}`;
const liste_ = (x) => (Array.isArray(x) ? x : []);          // alte oder von Hand geänderte Sicherung: Liste erwartet, etwas anderes gefunden
const positiv = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : null; };
const domId = (id) => id.replace(/[^a-z0-9-]/gi, '_');
const teilenGeht = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

function gueteMarke(a) {
  if (a.guete == null) return html`<span class="marke ek-guete">${icon('frage')} ohne Preis</span>`;
  const g = GUETE_ART[a.guete];
  return html`<span class="marke ek-guete${g.marke ? ` marke--${g.marke}` : ''}" title="${g.text}">${icon(g.icon)} ${GUETE[a.guete]}</span>`;
}

// ───────── Bausteine der Liste ─────────

function artikelHtml(a, kette) {
  const d = domId(a.id);
  const auf = offen.has(a.id);
  const eintrag = lesen('preise')?.[a.id];
  const eigen = eintrag && typeof eintrag === 'object' ? eintrag : null;      // auch kaputte Einträge, damit man sie löschen kann
  const eigenPreis = eigen && positiv(eigen.preis), eigenMenge = eigen && positiv(eigen.menge);
  const einheit = EINHEIT[a.einheit];
  const preisWo = a.guete === 'eigen'
    ? `dein Preis${a.produkt ? `: ${a.produkt}` : ''}${a.ean ? `, Strichcode ${a.ean}` : ''}`
    : `Richtpreis ${KETTEN[a.preisMarkt]?.name || kette.name}, ${GUETE[a.guete] || 'ohne Preis'}`;
  return html`<li class="ek-artikel${a.abgehakt ? ' ist-im-wagen' : ''}">
    <label class="ek-zeile">
      <input type="checkbox" class="ek-haken" data-haken="${a.id}" data-fokus="h-${a.id}"${a.abgehakt ? CHECKED : ''}>
      <span class="ek-name">
        <span class="ek-titel">${a.name}${a.optional ? html` <span class="marke">nach Wunsch</span>` : ''}</span>
        <span class="ek-bedarf"><b>${a.bedarfText}</b>${a.vorrat ? html` <span class="leise">(${a.vorratText} hast du schon)</span>` : ''} ${gueteMarke(a)}</span>
        ${a.produkt ? html`<span class="ek-produkt">${icon('barcode')}<span><span class="nur-vorlesen">Gescanntes Produkt: </span>${a.produkt}</span></span>` : ''}
      </span>
      <span class="ek-preis">
        <b class="ek-summe-artikel">${a.summe != null ? geld(a.summe) : '–'}</b>
        <span class="ek-pack">${a.packungen ? html`${a.packungen} × ${a.packText}` : ''}</span>
      </span>
    </label>
    <button type="button" class="ek-mehr" aria-expanded="${auf}" aria-controls="ek-d-${d}" data-mehr="${a.id}" data-fokus="m-${a.id}">
      ${icon('runter')}<span class="nur-vorlesen">Mehr zu ${a.name}</span></button>
    <div class="ek-detail" id="ek-d-${d}"${auf ? '' : roh(' hidden')}>
      <dl class="ek-fakten">
        <div><dt>Gebraucht für</dt><dd><ul class="ek-rezepte">${a.rezepte.map((r) => html`<li><a href="#/rezept/${r.id}">${zahl(r.stueck)} ${r.name}</a>: ${r.text}</li>`)}</ul></dd></div>
        ${a.packMenge ? html`<div><dt>Packung</dt><dd>${a.packText} für ${geld(a.packPreis)} <span class="leise">(${preisWo})</span></dd></div>` : html`<div><dt>Preis</dt><dd>Für diesen Artikel gibt es noch keinen Richtpreis – trag deinen eigenen ein.</dd></div>`}
        ${a.restText || a.uebrig.length ? html`<div><dt>Bleibt übrig</dt><dd>${[a.restText, ...a.uebrig.map((u) => u.text)].filter(Boolean).join(' und ')}</dd></div>` : ''}
        ${a.tipp ? html`<div><dt>Tipp</dt><dd>${a.tipp}</dd></div>` : ''}
      </dl>
      <div class="ek-formen">
        <form class="ek-form" data-form="vorrat" data-id="${a.id}" novalidate>
          <label class="feld-name" for="ek-v-${d}">Habe ich schon</label>
          <div class="ek-eingabe-reihe">
            <span class="ek-mit-einheit"><input class="eingabe" id="ek-v-${d}" name="menge" data-fokus="v-${a.id}" inputmode="decimal" autocomplete="off" value="${a.vorrat ? zahl(a.vorrat, 1) : ''}" aria-describedby="ek-v-${d}-h ek-v-${d}-f"><span aria-hidden="true">${einheit}</span></span>
            <button type="submit" class="knopf knopf--klein" data-fokus="vs-${a.id}">Übernehmen</button>
          </div>
          <p class="feld-hilfe" id="ek-v-${d}-h">Menge in ${einheit === 'Stück' ? 'Stück' : einheit}. Gebraucht werden ${a.gesamtText} – reicht dein Vorrat, rutscht der Artikel nach „Schon zu Hause“.</p>
          <p class="feld-fehler" id="ek-v-${d}-f" hidden></p>
          <button type="button" class="knopf knopf--klein knopf--leise" data-alles-da="${a.id}">${icon('haus')} Habe alles da</button>
        </form>
        <form class="ek-form" data-form="preis" data-id="${a.id}" novalidate>
          <fieldset>
            <legend class="feld-name">Eigener Preis</legend>
            <div class="ek-eingabe-reihe">
              <span class="feld"><label class="klein" for="ek-p-${d}">Preis</label><span class="ek-mit-einheit"><input class="eingabe" id="ek-p-${d}" name="preis" data-fokus="p-${a.id}" inputmode="decimal" autocomplete="off" value="${eigenPreis ? zahl(eigenPreis, 2) : ''}" placeholder="${a.packPreis != null ? zahl(a.packPreis, 2) : ''}" aria-describedby="ek-p-${d}-f"><span aria-hidden="true">€</span></span></span>
              <span class="feld"><label class="klein" for="ek-pm-${d}">für eine Packung mit</label><span class="ek-mit-einheit"><input class="eingabe" id="ek-pm-${d}" name="menge" data-fokus="pm-${a.id}" inputmode="decimal" autocomplete="off" value="${eigenMenge ? zahl(eigenMenge, 1) : a.packMenge || ''}" aria-describedby="ek-p-${d}-f"><span aria-hidden="true">${einheit}</span></span></span>
            </div>
            <p class="feld-fehler" id="ek-p-${d}-f" hidden></p>
            <div class="reihe reihe--eng">
              <button type="submit" class="knopf knopf--klein" data-fokus="ps-${a.id}">Preis speichern</button>
              ${eigen ? html`<button type="button" class="knopf knopf--klein knopf--gefahr" data-preis-weg="${a.id}">Eigenen Preis löschen</button>` : ''}
            </div>
          </fieldset>
        </form>
      </div>
    </div>
  </li>`;
}

function eigeneHtml(liste) {
  return html`<section class="ek-gruppe" aria-labelledby="ek-eigene-t">
    <h2 class="ek-regal" id="ek-eigene-t">Eigene Posten ${liste.eigene.length ? html`<span class="ek-anzahl">${liste.eigene.length}</span>` : ''}</h2>
    ${liste.eigene.length ? html`<ul class="ek-artikel-liste" role="list">${liste.eigene.map((e) => html`<li class="ek-artikel ek-artikel--eigen${e.abgehakt ? ' ist-im-wagen' : ''}">
      <label class="ek-zeile"><input type="checkbox" class="ek-haken" data-haken="eigen:${e.id}" data-fokus="h-eigen:${e.id}"${e.abgehakt ? CHECKED : ''}>
        <span class="ek-name"><span class="ek-titel">${e.text}</span>${e.menge ? html`<span class="ek-bedarf"><b>${e.menge}</b></span>` : ''}</span></label>
      <button type="button" class="ek-mehr ek-loeschen" data-eigen-weg="${e.id}" data-fokus="w-${e.id}" aria-label="${e.text} von der Liste löschen">${icon('muell')}</button>
    </li>`)}</ul>` : ''}
    <form class="ek-neu nicht-drucken" data-form="eigen" novalidate>
      <div class="feld ek-neu-text"><label for="ek-neu-text">Was noch fehlt</label>
        <input class="eingabe" id="ek-neu-text" name="text" data-fokus="neu-text" maxlength="80" autocomplete="off" placeholder="z. B. Backpapier" aria-describedby="ek-neu-f"></div>
      <div class="feld ek-neu-menge"><label for="ek-neu-menge">Menge <span class="leise">(frei)</span></label>
        <input class="eingabe" id="ek-neu-menge" name="menge" data-fokus="neu-menge" maxlength="30" autocomplete="off" placeholder="2 Rollen"></div>
      <button type="submit" class="knopf">${icon('plus')} Dazuschreiben</button>
      <p class="feld-fehler" id="ek-neu-f" hidden></p>
    </form>
    <div class="ek-vorschlaege nicht-drucken" role="group" aria-label="Schnell dazuschreiben">
      ${VORSCHLAEGE.filter((v) => !liste.eigene.some((e) => e.text === v)).map((v) => html`<button type="button" class="chip" data-vorschlag="${v}">${icon('plus')} ${v}</button>`)}
    </div>
  </section>`;
}

function zuHauseHtml(liste) {
  if (!liste.zuHause.length) return '';
  return html`<section class="ek-gruppe ek-zuhause" aria-labelledby="ek-zh-t">
    <h2 class="ek-regal" id="ek-zh-t">Schon zu Hause <span class="ek-anzahl">${liste.zuHause.length}</span></h2>
    <ul class="ek-artikel-liste" role="list">${liste.zuHause.map((a) => html`<li class="ek-artikel ek-artikel--da">
      <span class="ek-zeile">${icon('haus', 'ek-da-icon')}<span class="ek-name"><span class="ek-titel">${a.name}</span>
        <span class="ek-bedarf">Gebraucht: <b>${a.gesamtText}</b> · Vorrat: ${a.vorratText}</span></span></span>
      <button type="button" class="knopf knopf--klein knopf--leise nicht-drucken" data-doch-kaufen="${a.id}" data-fokus="d-${a.id}">Doch kaufen<span class="nur-vorlesen">: ${a.name}</span></button>
    </li>`)}</ul>
  </section>`;
}

function listeHtml(liste) {
  return html`${liste.gruppen.map((g) => html`<section class="ek-gruppe" aria-labelledby="ek-g-${g.id}">
    <h2 class="ek-regal" id="ek-g-${g.id}">${g.name} <span class="ek-anzahl"><span class="nur-vorlesen">, </span>${g.artikel.length}<span class="nur-vorlesen"> Artikel</span></span></h2>
    <ul class="ek-artikel-liste" role="list">${g.artikel.map((a) => artikelHtml(a, liste.kette))}</ul>
  </section>`)}`;
}

/** Ketten mit genau derselben Summe: [['Lidl', 'Norma', 'Penny'], …] – nur Gruppen ab zwei. */
function gleichstaende(vgl) {
  const nachSumme = new Map();
  for (const v of vgl) { const k = Math.round(v.summe * 100); nachSumme.set(k, [...(nachSumme.get(k) || []), v.name]); }
  return [...nachSumme.values()].filter((g) => g.length > 1);
}
const aufzaehlen = (n) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}` : n[0] || '');

function ladenHtml(liste) {
  const laden = lesen('liste.laden');
  const text = ladenText(laden);
  if (!text) return '';
  const andereKette = laden.kette && KETTEN[laden.kette] && laden.kette !== liste.markt;
  return html`<div class="ek-laden">${icon('ort')}<div>
      <p class="ek-laden-titel">Dein Markt</p>
      <p class="ek-laden-name">${text}</p>
      ${andereKette ? html`<p class="klein leise">Die Preise unten rechnen gerade mit ${liste.kette.name}, nicht mit ${KETTEN[laden.kette].name}.</p>` : ''}
      <a class="klein" href="#/einkauf/maerkte">Anderen Markt suchen</a>
    </div></div>`;
}

function marktHtml(liste, z) {
  const vgl = vergleich(z.plan, { profil: z.profil, vorrat: z.vorrat, eigenePreise: z.preise });
  const min = vgl[0].summe;
  const spanne = Math.max(0, ...vgl.map((v) => v.summe - min));
  const gleich = gleichstaende(vgl);
  return html`<section class="karte karte--polster ek-markt" id="ek-markt" aria-labelledby="ek-markt-t">
    <h2 id="ek-markt-t" class="ek-seite-titel">${icon('markt')} Wo kaufst du ein?</h2>
    ${ladenHtml(liste)}
    <p class="ek-stand"><span class="marke marke--gold">${icon('info')} Richtpreise · Stand ${standText(liste.stand)}</span></p>
    <p class="klein leise ek-ketten-hilfe" id="ek-ketten-hilfe">Summe dieser Liste je Kette. Der Balken zeigt den Aufpreis gegenüber der günstigsten.</p>
    <fieldset class="ek-ketten" aria-describedby="ek-ketten-hilfe">
      <legend class="nur-vorlesen">Markt wählen</legend>
      ${vgl.map((v) => { const mehr = v.summe - min; return html`<label class="ek-kette">
        <input type="radio" name="ek-markt" value="${v.kette}" data-fokus="k-${v.kette}"${v.kette === liste.markt ? CHECKED : ''}>
        <span class="ek-kette-name">${v.name}<small>${v.art}</small></span>
        <span class="ek-balken" aria-hidden="true"><i style="--wert:${spanne ? Math.round((mehr / spanne) * 100) : 0}%"></i></span>
        <span class="ek-kette-betrag"><b>${geld(v.summe)}</b><small>${mehr < 0.005 ? 'am günstigsten' : `${geld(mehr)} mehr`}</small></span>
      </label>`; })}
    </fieldset>
    ${gleich.length ? html`<p class="klein ek-gleich">${icon('info')}<span>Gleicher Betrag bei ${gleich.map(aufzaehlen).join(' sowie bei ')}. Kein Rechenfehler: Wo eine Kette für eine Zutat keinen eigenen Preisbeleg hat, rechnet Krümelwerk mit demselben Richtpreis für Eigenmarken, und deine eigenen Preise gelten für jede Kette. Für diese Liste unterscheiden sich die Ketten deshalb nicht.</span></p>` : ''}
    <details class="klappe ek-klappe" data-klappe-richtpreis${richtpreisOffen ? roh(' open') : ''}><summary><span>Was heißt „Richtpreis“?</span></summary><div class="klappe-inhalt">
      <p>Richtpreise sind Orientierungswerte für die günstigste Eigenmarke, gesammelt im ${standText(liste.stand)} aus Mitteilungen der Händler, Presseberichten und der offenen Preisdatenbank Open Prices. Es sind keine Tagespreise: Angebote, Region und Marke können den Betrag deutlich verändern.</p>
      <p>Wo für eine Kette kein eigener Beleg vorliegt, rechnet Krümelwerk mit ihrem üblichen Preisniveau. Jeder Artikel zeigt, wie sicher sein Preis ist: <b>belegt</b>, <b>plausibel</b> oder <b>geschätzt</b>. Was du selbst einträgst oder scannst, steht als <b>dein Preis</b> da und gilt für jede Kette.</p>
    </div></details>
  </section>`;
}

function wegeHtml() {
  const weg = (href, ic, titel, text) => html`<li><a class="ek-weg" href="${href}">${icon(ic)}<span><b>${titel}</b><small>${text}</small></span>${icon('rechts', 'ek-weg-pfeil')}</a></li>`;
  return html`<section class="karte karte--polster ek-wege" aria-labelledby="ek-wege-t">
    <h2 id="ek-wege-t" class="ek-seite-titel">${icon('korb')} Einkaufen gehen</h2>
    <ul class="ek-wege-liste" role="list">
      ${weg('#/einkauf/maerkte', 'karteort', 'Märkte in der Nähe', 'Supermärkte rund um dich finden')}
      ${weg('#/einkauf/scanner', 'barcode', 'Preis scannen', 'Strichcode erfassen – dein Preis ersetzt den Richtpreis')}
      ${weg('#/einkauf/lieferung', 'laster', 'Liefern lassen', 'Demo: Bestellablauf ausprobieren, nichts wird bestellt')}
    </ul>
  </section>`;
}

function summeHtml(liste) {
  const s = liste.summen;
  const zuViel = s.verbacken > s.kasse + 0.005;
  return html`<div class="ek-summe-feld"><span class="ek-summe-titel">Voraussichtlich an der Kasse</span><b class="ek-summe-betrag">${geld(s.kasse)}</b>
      <span class="ek-summe-klein">bei ${liste.kette.name} · Richtpreise${s.geschaetzt > 0.25 ? ' · viele geschätzt' : ''}</span></div>
    <div class="ek-summe-feld ek-summe-feld--zwei"><span class="ek-summe-titel">${zuViel ? 'Du verbackst Zutaten für' : 'davon verbackst du Zutaten für'}</span><b class="ek-summe-betrag">${geld(s.verbacken)}</b>
      <span class="ek-summe-klein">${zuViel ? 'einiges davon hast du schon zu Hause' : s.kasse - s.verbacken >= 0.01 ? `${geld(s.kasse - s.verbacken)} bleiben im Vorrat` : 'kaum Reste'}</span></div>
    <a class="knopf knopf--klein ek-summe-markt nicht-drucken" href="#ek-markt" data-zum-markt>Markt ändern</a>`;
}

function leerHtml() {
  return html`<div class="leer ek-leer">${icon('korb')}<h2>Deine Einkaufsliste ist noch leer</h2>
    <p>Sie füllt sich von selbst: Öffne ein Rezept, stell die Stückzahl ein und tippe auf „Auf die Einkaufsliste“. Krümelwerk zählt alle Zutaten über alle Rezepte zusammen und rundet auf ganze Packungen.</p>
    <div class="reihe" style="justify-content:center"><a class="knopf knopf--haupt" href="#/">${icon('plaetzchen')} Rezepte ansehen</a><a class="knopf" href="#/plan">${icon('plan')} Zum Backplan</a></div></div>`;
}

// ───────── Ansicht ─────────

export async function zeigen(ort, { frage = {} }) {
  await stil('einkauf');
  ort.innerHTML = html`<div class="huelle ek${modus ? ' ek--modus' : ''}" id="ek">
    <header class="ek-kopf">
      <p class="vorzeile">Einkaufsliste</p>
      <h1 tabindex="-1">Dein Einkaufszettel</h1>
      <p class="ek-fuer" id="ek-fuer"></p>
      <div class="ek-stand-zeile" id="ek-fortschritt"></div>
      <div class="ek-werkzeug nicht-drucken" id="ek-werkzeug">
        <button type="button" class="knopf knopf--haupt" data-tun="modus" aria-pressed="${modus}">${icon('korb')} <span class="ek-modus-text">${modus ? 'Einkaufsmodus beenden' : 'Einkaufsmodus'}</span></button>
        <div class="ek-weitergeben" role="group" aria-label="Liste weitergeben">
          <button type="button" class="knopf knopf--klein" data-tun="handy">${icon('qr')} QR-Code fürs Handy</button>
          ${teilenGeht() ? html`<button type="button" class="knopf knopf--klein" data-tun="teilen">${icon('teilen')} Teilen</button>` : ''}
          <button type="button" class="knopf knopf--klein" data-tun="kopieren">${icon('kopieren')} Als Text kopieren</button>
          <button type="button" class="knopf knopf--klein" data-tun="datei">${icon('herunter')} Als Textdatei</button>
          <button type="button" class="knopf knopf--klein" data-tun="drucken">${icon('drucken')} Drucken</button>
        </div>
      </div>
    </header>
    <div id="ek-angebot"></div>
    <div class="ek-spalten">
      <div class="ek-haupt">
        <div id="ek-liste"></div>
        <div class="ek-summe" id="ek-summe" role="group" aria-label="Summen"></div>
      </div>
      <aside class="ek-seite" id="ek-seite" aria-label="Markt, Preise und Wege zum Einkauf"></aside>
    </div>
  </div>`;

  const wurzel = $('#ek', ort);
  let liste = null;
  let sperre = null, weg = false;

  async function wachHalten(an_) {
    if (an_ && modus && !sperre && lesen('einstellungen.wachhalten') !== false && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      try {
        const s = await navigator.wakeLock.request('screen');
        // Inzwischen Ansicht verlassen oder Einkaufsmodus beendet? Dann die eben erhaltene Sperre gleich wieder freigeben.
        if (weg || !modus || sperre) { s.release().catch(() => {}); return; }
        sperre = s;
        s.addEventListener?.('release', () => { if (sperre === s) sperre = null; });
      } catch { /* Gerät oder Browser verweigert – dann eben ohne */ }
    } else if (!an_ && sperre) { sperre.release().catch(() => {}); sperre = null; }
  }

  function zeichnen() {
    const fokus = document.activeElement && ort.contains(document.activeElement) ? document.activeElement.dataset.fokus : null;
    const z = zustand();
    liste = berechnen(z);
    const leer = !liste.fuer.length;
    $('#ek-fuer', ort).innerHTML = leer ? html`Noch steht kein Rezept im <a href="#/plan">Backplan</a>.` : html`Für: ${liste.fuer.map((f, i) => html`${i ? ', ' : ''}<a href="#/rezept/${f.id}">${zahl(f.stueck)} ${f.name}</a>`)} <a class="ek-plan-link tippbar nicht-drucken" href="#/plan">${icon('stift')} Backplan ändern</a>`;
    const s = liste.summen;
    const pct = s.anzahl ? Math.round((s.abgehakt / s.anzahl) * 100) : 0;
    $('#ek-fortschritt', ort).innerHTML = s.anzahl ? html`<div class="fortschritt ek-balken-gross" role="progressbar" aria-label="Einkauf" aria-valuemin="0" aria-valuemax="${s.anzahl}" aria-valuenow="${s.abgehakt}" aria-valuetext="${s.abgehakt} von ${s.anzahl} im Wagen"><i style="--wert:${pct}%"></i></div>
      <p class="ek-zaehler"><span><b>${s.abgehakt} von ${s.anzahl}</b> im Wagen${s.abgehakt && s.abgehakt === s.anzahl ? html` – ${icon('haken')} alles erledigt` : ''}</span>${s.abgehakt ? html` <button type="button" class="knopf knopf--klein knopf--leise nicht-drucken" data-tun="haken-weg">Haken entfernen</button>` : ''}</p>` : '';
    $('#ek-liste', ort).innerHTML = html`${leer ? leerHtml() : listeHtml(liste)}${leer ? '' : zuHauseHtml(liste)}${eigeneHtml(liste)}
      ${!leer && s.ohnePreis ? html`<p class="klein leise">${s.ohnePreis === 1 ? 'Ein Artikel hat noch keinen Preis und fehlt' : `${s.ohnePreis} Artikel haben noch keinen Preis und fehlen`} in der Summe.</p>` : ''}`;
    const summe = $('#ek-summe', ort);
    summe.hidden = leer || !liste.artikel.length;
    summe.innerHTML = summe.hidden ? '' : summeHtml(liste);
    const klappe = $('[data-klappe-richtpreis]', ort);
    if (klappe) richtpreisOffen = klappe.open;   // Zustand übernehmen, auch wenn das toggle-Ereignis noch aussteht
    $('#ek-seite', ort).innerHTML = leer ? html`${wegeHtml()}` : html`${marktHtml(liste, z)}${wegeHtml()}`;
    $('#ek-werkzeug', ort).hidden = leer && !liste.eigene.length;
    if (fokus) { const el = [...ort.querySelectorAll('[data-fokus]')].find((x) => x.dataset.fokus === fokus); if (el) el.focus({ preventScroll: true }); }
  }

  const fokussieren = (schluessel) => { const el = [...ort.querySelectorAll('[data-fokus]')].find((x) => x.dataset.fokus === schluessel); if (el) el.focus({ preventScroll: false }); };

  // ── Plan aus einem Link übernehmen (QR-Code vom Rechner aufs Handy) ──
  function angebotZeigen(neu) {
    const ziel = $('#ek-angebot', ort);
    const eigen = liste_(lesen('plan')).filter((p) => p && typeof p === 'object');
    const gleich = planZuText(eigen) === planZuText(neu.map((e) => ({ rezept: e.rezept, stueck: e.stueck })));
    const linkWeg = () => { if (/[?&]plan=/.test(location.hash)) history.replaceState(null, '', '#/einkauf'); };
    if (gleich) { linkWeg(); melden('Dieser Backplan ist schon deiner.'); return; }
    const text = neu.map((e) => `${zahl(e.stueck)} ${REZEPT[e.rezept].name}`).join(', ');
    ziel.innerHTML = html`<section class="hinweis ek-angebot nicht-drucken" aria-labelledby="ek-angebot-t">${icon('handy')}<div>
      <h2 class="ek-angebot-titel" id="ek-angebot-t" tabindex="-1">Backplan übernehmen?</h2>
      <p>Dieser Link bringt einen Backplan mit: <b>${text}</b>. Daraus entsteht hier dieselbe Einkaufsliste.</p>
      <div class="reihe reihe--eng">
        <button type="button" class="knopf knopf--haupt" data-plan="ersetzen">${eigen.length ? 'Meinen Plan ersetzen' : 'Plan übernehmen'}</button>
        ${eigen.length ? html`<button type="button" class="knopf" data-plan="dazu">Zu meinem Plan dazulegen</button>` : ''}
        <button type="button" class="knopf knopf--leise" data-plan="nein">Nein, danke</button>
      </div></div></section>`;
    const fertig = (meldung) => { ziel.innerHTML = ''; linkWeg(); if (meldung) melden(meldung); $('h1', ort).focus(); };
    const weg = an(ziel, 'click', '[data-plan]', async (e, b) => {
      const art = b.dataset.plan;
      if (art === 'nein') { weg(); fertig(''); ansagen('Backplan nicht übernommen.'); return; }
      if (art === 'ersetzen' && eigen.length) {
        const ok = await fragen({ titel: 'Backplan ersetzen?', text: `Dein bisheriger Plan (${eigen.map((p) => `${zahl(p.stueck)} ${REZEPT[p.rezept]?.name || p.rezept}`).join(', ')}) wird durch den mitgeschickten ersetzt. Haken, Vorrat und eigene Preise bleiben.`, ja: 'Ersetzen', gefahr: true });
        if (!ok) return;
      }
      weg();
      if (art === 'ersetzen') setzen('plan', neu.map((e) => ({ id: neueId('p'), rezept: e.rezept, stueck: e.stueck })));
      else aendern('plan', (plan) => {
        const aus = liste_(plan).filter((p) => p && typeof p === 'object');
        for (const e of neu) { const da = aus.find((p) => p.rezept === e.rezept); if (da) da.stueck = Math.min(MAX_STUECK, (Number(da.stueck) || 0) + e.stueck); else aus.push({ id: neueId('p'), rezept: e.rezept, stueck: e.stueck }); }
        return aus;
      });
      fertig(art === 'ersetzen' ? 'Backplan übernommen – die Liste ist neu berechnet.' : 'Rezepte dazugelegt – die Liste ist neu berechnet.');
    });
    requestAnimationFrame(() => $('#ek-angebot-t', ort)?.focus());
  }

  // ── Weitergeben ──
  const text = () => alsText(liste, { laden: lesen('liste.laden') });
  async function kopieren(inhalt, gemeldet = 'Einkaufsliste kopiert.') {
    try { await navigator.clipboard.writeText(inhalt); melden(gemeldet); }
    catch {
      const d = dialog({ titel: 'Zum Kopieren markieren', inhalt: html`<p>Das automatische Kopieren hat dieser Browser verweigert. Markiere den Text und kopiere ihn von Hand.</p><label class="nur-vorlesen" for="ek-kopie">Einkaufsliste als Text</label><textarea class="textfeld ek-kopie" id="ek-kopie" readonly rows="12">${inhalt}</textarea>`, fuss: html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>` });
      const feld = $('textarea', d.el); feld.focus(); feld.select();
    }
  }
  async function teilen() {
    const daten = { title: 'Einkaufsliste – Krümelwerk', text: text() };
    if (navigator.share && (!navigator.canShare || navigator.canShare(daten))) {
      try { await navigator.share(daten); } catch (e) { if (e && e.name !== 'AbortError') kopieren(daten.text); }
    } else kopieren(daten.text, 'Teilen kann dieser Browser nicht – die Liste ist stattdessen kopiert.');
  }
  function datei() {
    const heute = new Date().toISOString().slice(0, 10);
    const url = URL.createObjectURL(new Blob(['﻿' + text().replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `einkaufsliste-${heute}.txt`; a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    melden('Die Liste ist als Textdatei gespeichert.');
  }
  // QR-Code fürs Handy: wahlweise die Liste als reiner Text (geht ohne Internet und ohne App) oder ein Link, der den
  // Backplan mitbringt (dann rechnet die App auf dem Handy die Liste selbst, mit Haken und Preisen).
  async function aufsHandy() {
    const plan = liste_(lesen('plan'));
    if (!liste.artikel.length && !liste.eigene.length) { melden('Auf der Liste steht noch nichts – es gibt nichts mitzunehmen.'); return; }
    let qrSvg = null;
    try { ({ qrSvg } = await import('../teile/qr.js')); } catch { qrSvg = null; }
    const bild = (inhalt, titel) => { try { const s = qrSvg ? String(qrSvg(inhalt, { klasse: 'ek-qr-bild', titel }) || '') : ''; return s ? roh(s) : null; } catch { return null; } };
    const q = qrText(liste, { laden: lesen('liste.laden') });
    const url = planZuText(teilbar(plan)) ? handyLink(plan) : '';
    const ohne = eigeneImPlan(plan);
    const ohneText = ohne ? `${ohne === 1 ? 'Dein eigenes Rezept fehlt' : `Deine ${ohne} eigenen Rezepte fehlen`} im Link: Eigene Rezepte gibt es nur auf diesem Gerät – auf dem Handy stünde unter demselben Namen sonst ein anderes Rezept oder gar keins. Nimm sie als Datei mit („Meine Rezepte“ → „Als Datei speichern“) oder die Liste als Text.` : '';
    let art = 'text';
    const knoepfe = html`<div class="reihe reihe--eng ek-qr-tun">
        <button type="button" class="knopf knopf--klein" data-dlg="kopieren">${icon('kopieren')} Als Text kopieren</button>
        ${teilenGeht() ? html`<button type="button" class="knopf knopf--klein" data-dlg="teilen">${icon('teilen')} Teilen</button>` : ''}
        <button type="button" class="knopf knopf--klein" data-dlg="datei">${icon('herunter')} Als Textdatei</button></div>`;
    const inhaltText = () => {
      const qr = q.passt ? bild(q.text, 'QR-Code mit deiner Einkaufsliste als Text') : null;
      if (!qr) {
        return html`<div class="hinweis hinweis--achtung">${icon('info')}<p><strong>Für einen QR-Code ist die Liste zu lang.</strong> Eine Handykamera liest so viel Text vom Bildschirm nicht sicher. Schick sie dir stattdessen – als Text oder als Datei.${url ? ' Oder nimm den Link: Der ist kurz und bringt den Backplan mit.' : ''}</p></div>${knoepfe}`;
      }
      return html`<div class="ek-qr">${qr}</div>
        <p>Richte die Kamera deines Handys auf den Code: Es zeigt die Liste als Text – ganz ohne Internet und ohne App. Von dort kannst du sie in deine Notizen übernehmen.</p>
        ${q.knapp ? html`<p class="klein leise">Die Liste ist lang, deshalb stehen im Code nur die offenen Posten, ohne Packungen und Preise. Die ganze Liste bekommst du als Text oder Datei.</p>` : html`<p class="klein leise">Ohne Preise, damit der Code klein bleibt. Die ganze Liste mit Preisen bekommst du als Text oder Datei.</p>`}
        ${knoepfe}`;
    };
    const inhaltLink = () => {
      if (!url) {
        return html`<p>${ohne ? `Im Backplan ${ohne === 1 ? 'steht nur dein eigenes Rezept' : `stehen nur deine ${ohne} eigenen Rezepte`} – die gibt es nur auf diesem Gerät, ein Link hätte also nichts mitzunehmen. Nimm die Liste als Text.`
          : 'Im Backplan steht noch kein Rezept – ein Link hätte nichts mitzunehmen. Nimm die Liste als Text.'}</p>`;
      }
      const qr = bild(url, 'QR-Code mit dem Link zu deiner Einkaufsliste');
      return html`${ohne ? html`<div class="hinweis hinweis--achtung">${icon('info')}<p>${ohneText}</p></div>` : ''}${qr ? html`<div class="ek-qr">${qr}</div>
        <p>Richte die Kamera deines Handys auf den Code und öffne den Link. Krümelwerk fragt dort, ob es den Backplan übernehmen soll – die Einkaufsliste rechnet sich auf dem Handy dann von selbst.</p>`
        : html`<p>Öffne diesen Link auf deinem Handy – zum Beispiel, indem du ihn dir selbst schickst. Krümelwerk fragt dort, ob es den Backplan übernehmen soll.</p>`}
        <div class="feld"><label for="ek-link">Link zur Liste</label><input class="eingabe" id="ek-link" readonly value="${url}"></div>
        <div class="reihe reihe--eng ek-qr-tun"><button type="button" class="knopf knopf--klein" data-dlg="link">${icon('kopieren')} Link kopieren</button></div>
        <p class="klein leise">Im Link steht nur, welche Rezepte du in welcher Menge backst – nichts Persönliches, keine Preise, kein Konto, und er läuft über keinen Server. Haken, Vorrat und eigene Preise bleiben auf diesem Gerät.</p>`;
    };
    const d = dialog({
      titel: 'Liste aufs Handy',
      inhalt: html`<div class="chips ek-qr-wahl" role="group" aria-label="Was soll der QR-Code enthalten?">
          <button type="button" class="chip" data-qr-art="text" aria-pressed="true">${icon('liste')} Liste als Text</button>
          <button type="button" class="chip" data-qr-art="link" aria-pressed="false">${icon('handy')} Link zur App</button></div>
        <div class="ek-qr-inhalt" id="ek-qr-inhalt">${inhaltText()}</div>`,
      fuss: html`<button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>`,
    });
    $('h2', d.el).focus();
    d.el.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-qr-art], [data-dlg]') : null;
      if (!b) return;
      if (b.dataset.qrArt && b.dataset.qrArt !== art) {
        art = b.dataset.qrArt;
        for (const c of d.el.querySelectorAll('[data-qr-art]')) c.setAttribute('aria-pressed', String(c.dataset.qrArt === art));
        $('#ek-qr-inhalt', d.el).innerHTML = art === 'text' ? inhaltText() : inhaltLink();
        const feld = $('#ek-link', d.el);
        if (feld) feld.addEventListener('focus', () => feld.select());
        ansagen(art === 'text' ? 'QR-Code mit der Liste als Text.' : 'QR-Code mit dem Link zur App.');
      } else if (b.dataset.dlg === 'kopieren') kopieren(text());
      else if (b.dataset.dlg === 'teilen') teilen();
      else if (b.dataset.dlg === 'datei') datei();
      else if (b.dataset.dlg === 'link') kopieren(url, ohne ? `Link kopiert – ohne ${ohne === 1 ? 'dein eigenes Rezept' : `deine ${ohne} eigenen Rezepte`}, die es nur auf diesem Gerät gibt.` : 'Link kopiert.');
    });
  }

  // ── Formulare ──
  function fehler(form, feld, nachricht) {
    const p = $('.feld-fehler', form);
    for (const i of form.querySelectorAll('input')) i.removeAttribute('aria-invalid');
    if (!nachricht) { p.hidden = true; p.textContent = ''; return true; }
    p.hidden = false; p.textContent = nachricht;
    if (feld) { feld.setAttribute('aria-invalid', 'true'); feld.focus(); }
    return false;
  }
  function absenden(e, form) {
    e.preventDefault();
    const art = form.dataset.form, id = form.dataset.id;
    if (art === 'vorrat') {
      const feld = form.elements.menge, n = zahlLesen(feld.value);
      const zt = ZUTATEN[id];
      if (feld.value.trim() === '') { aendern('liste.vorrat', (v) => { const x = { ...(v || {}) }; delete x[id]; return x; }); ansagen('Vorrat gelöscht.'); return; }
      if (!Number.isFinite(n) || n < 0) return fehler(form, feld, 'Bitte gib eine Zahl ab 0 ein, zum Beispiel 250.');
      if (n > 100000) return fehler(form, feld, 'Das ist mehr, als in eine Küche passt – bitte prüf die Zahl.');
      fehler(form, null, '');
      const menge = zt.einheit === 'stk' ? Math.round(n) : n;
      aendern('liste.vorrat', (v) => { const x = { ...(v || {}) }; if (menge > 0) x[id] = menge; else delete x[id]; return x; });
      const neu = liste.zuHause.find((a) => a.id === id);
      ansagen(neu ? `${neu.name} ist ganz vorhanden und steht jetzt unter „Schon zu Hause“.` : `Vorrat gespeichert. Noch zu kaufen: ${liste.artikel.find((a) => a.id === id)?.bedarfText || ''}.`);
      if (neu) { offen.delete(id); fokussieren(`d-${id}`); }
    } else if (art === 'preis') {
      const fp = form.elements.preis, fm = form.elements.menge;
      const preis = zahlLesen(fp.value), menge = zahlLesen(fm.value);
      if (!Number.isFinite(preis) || preis <= 0) return fehler(form, fp, 'Bitte gib den Preis in Euro ein, zum Beispiel 1,29.');
      if (preis > 500) return fehler(form, fp, 'Mehr als 500 € für eine Packung? Bitte prüf den Preis.');
      if (!Number.isFinite(menge) || menge <= 0 || menge > 100000) return fehler(form, fm, `Bitte gib die Packungsgröße in ${EINHEIT[ZUTATEN[id].einheit]} ein, zum Beispiel ${ZUTATEN[id].einheit === 'stk' ? '10' : '250'}.`);
      fehler(form, null, '');
      const markt = lesen('liste.markt');
      aendern('preise', (p) => ({ ...(p || {}), [id]: { preis: Math.round(preis * 100) / 100, menge, markt: KETTEN[markt] ? markt : '', datum: new Date().toISOString().slice(0, 10), ean: '', name: '' } }));
      ansagen(`Dein Preis ist gespeichert: ${geld(preis)} für ${packungText(id, menge)}.`);
    } else if (art === 'eigen') {
      const ft = form.elements.text, text_ = ft.value.trim(), menge = form.elements.menge.value.trim();
      if (!text_) return fehler(form, ft, 'Bitte schreib auf, was noch fehlt.');
      fehler(form, null, '');
      aendern('liste.eigene', (l) => [...liste_(l), { id: neueId('e'), text: text_.slice(0, 80), menge: menge.slice(0, 30) }]);
      ansagen(`${text_} steht auf der Liste.`);
      requestAnimationFrame(() => $('#ek-neu-text', ort)?.focus());
    }
  }

  async function tun(was, knopf) {
    if (was === 'modus') {
      modus = !modus;
      wurzel.classList.toggle('ek--modus', modus);
      knopf.setAttribute('aria-pressed', String(modus));
      $('.ek-modus-text', knopf).textContent = modus ? 'Einkaufsmodus beenden' : 'Einkaufsmodus';
      wachHalten(modus);
      ansagen(modus ? `Einkaufsmodus an: große Schrift, nur die Liste${'wakeLock' in navigator && lesen('einstellungen.wachhalten') !== false ? ', der Bildschirm bleibt an' : ''}.` : 'Einkaufsmodus aus.');
      if (modus) window.scrollTo({ top: 0 });
    } else if (was === 'teilen') teilen();
    else if (was === 'kopieren') kopieren(text());
    else if (was === 'drucken') window.print();
    else if (was === 'datei') datei();
    else if (was === 'handy') aufsHandy();
    else if (was === 'haken-weg') {
      const ok = await fragen({ titel: 'Alle Haken entfernen?', text: 'Alle Artikel gelten dann wieder als „noch nicht im Wagen“. Die Liste selbst bleibt.', ja: 'Haken entfernen' });
      if (ok) { setzen('liste.abgehakt', {}); ansagen('Alle Haken entfernt.'); }
    }
  }

  const ab = [
    an(ort, 'change', '[data-haken]', (e, i) => {
      const key = i.dataset.haken, an_ = i.checked;
      aendern('liste.abgehakt', (h) => { const x = { ...(h || {}) }; if (an_) x[key] = true; else delete x[key]; return x; });
      const s = liste.summen;
      ansagen(`${an_ ? 'Im Wagen' : 'Wieder offen'}. ${s.abgehakt} von ${s.anzahl} erledigt.`);
      if (an_ && s.abgehakt === s.anzahl && s.anzahl > 0) melden('Alles im Wagen – frohes Backen!');
    }),
    an(ort, 'change', 'input[name="ek-markt"]', (e, i) => { setzen('liste.markt', i.value); ansagen(`${KETTEN[i.value].name} gewählt. An der Kasse voraussichtlich ${geld(liste.summen.kasse)}.`); }),
    an(ort, 'click', '[data-mehr]', (e, b) => {
      const id = b.dataset.mehr, auf = !offen.has(id);
      if (auf) offen.add(id); else offen.delete(id);
      b.setAttribute('aria-expanded', String(auf));
      $(`#${b.getAttribute('aria-controls')}`, ort).hidden = !auf;
    }),
    an(ort, 'click', '[data-alles-da]', (e, b) => {
      const id = b.dataset.allesDa, a = liste.artikel.find((x) => x.id === id);
      if (!a) return;
      offen.delete(id);
      aendern('liste.vorrat', (v) => ({ ...(v || {}), [id]: a.gesamt }));
      fokussieren(`d-${id}`);
      ansagen(`${a.name} steht jetzt unter „Schon zu Hause“.`);
    }),
    an(ort, 'click', '[data-doch-kaufen]', (e, b) => {
      const id = b.dataset.dochKaufen;
      aendern('liste.vorrat', (v) => { const x = { ...(v || {}) }; delete x[id]; return x; });
      fokussieren(`h-${id}`);
      ansagen(`${ZUTATEN[id]?.name || ''} steht wieder auf der Liste.`);
    }),
    an(ort, 'click', '[data-preis-weg]', async (e, b) => {
      const id = b.dataset.preisWeg;
      const ok = await fragen({ titel: 'Eigenen Preis löschen?', text: `Für ${ZUTATEN[id]?.name || id} gilt dann wieder der Richtpreis.`, ja: 'Löschen', gefahr: true });
      if (!ok) return;
      aendern('preise', (p) => { const x = { ...(p || {}) }; delete x[id]; return x; });
      fokussieren(`p-${id}`);
      ansagen('Eigener Preis gelöscht, der Richtpreis gilt wieder.');
    }),
    an(ort, 'click', '[data-eigen-weg]', async (e, b) => {
      const id = b.dataset.eigenWeg, eintrag = liste_(lesen('liste.eigene')).find((x) => x && x.id === id);
      if (!eintrag) return;
      const ok = await fragen({ titel: 'Posten löschen?', text: `„${eintrag.text}“ verschwindet von der Liste.`, ja: 'Löschen', gefahr: true });
      if (!ok) return;
      aendern('liste.eigene', (l) => liste_(l).filter((x) => x && x.id !== id));
      aendern('liste.abgehakt', (h) => { const x = { ...(h || {}) }; delete x['eigen:' + id]; return x; });
      ansagen(`${eintrag.text} gelöscht.`);
      $('#ek-neu-text', ort)?.focus();
    }),
    an(ort, 'click', '[data-vorschlag]', (e, b) => {
      const t = b.dataset.vorschlag;
      aendern('liste.eigene', (l) => [...liste_(l), { id: neueId('e'), text: t, menge: '' }]);
      ansagen(`${t} steht auf der Liste.`);
      requestAnimationFrame(() => $('#ek-neu-text', ort)?.focus());
    }),
    an(ort, 'click', '[data-zum-markt]', (e) => { e.preventDefault(); const k = $('#ek-markt', ort); if (!k) return; k.scrollIntoView({ block: 'start' }); $('input[name="ek-markt"]:checked', k)?.focus({ preventScroll: true }); }),
    an(ort, 'submit', 'form[data-form]', absenden),
    an(ort, 'toggle', '[data-klappe-richtpreis]', (e, d) => { richtpreisOffen = d.open; }, true),
    an(ort, 'click', '[data-tun]', (e, b) => tun(b.dataset.tun, b)),
    abonnieren('plan', zeichnen), abonnieren('liste', zeichnen), abonnieren('preise', zeichnen), abonnieren('profil', zeichnen),
  ];
  const sichtbar = () => { if (document.visibilityState === 'visible' && modus) wachHalten(true); };
  document.addEventListener('visibilitychange', sichtbar);

  zeichnen();
  if (modus) wachHalten(true);
  if (frage.plan != null) {
    const neu = planAusText(String(frage.plan));
    if (neu.length) angebotZeigen(neu);
    else { history.replaceState(null, '', '#/einkauf'); melden('Der Link enthält keinen Backplan, den Krümelwerk kennt.'); }
  }

  return {
    titel: 'Einkaufsliste',
    aufraeumen: () => { weg = true; ab.forEach((f) => f()); document.removeEventListener('visibilitychange', sichtbar); wachHalten(false); },
  };
}
