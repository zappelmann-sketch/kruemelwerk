// Eigene Rezepte: Übersicht „Meine Rezepte“ (#/eigene) und die Eingabemaske (#/eigene/neu, #/eigene/neu?vorlage=<id>,
// #/eigene/<mein-…>). Die Maske hält ein Rezept-Objekt in der Form von leeresRezept() (rechnen/eigene.js). Eingaben schreiben
// per Delegation hinein; neu gezeichnet werden nur Listen, deren Form sich ändert (Zutatenzeilen, Schritte, Tipps …) – alles
// andere (Vorschau, Prüfung) wird nachgeführt, damit Fokus und Schreibmarke bleiben. Geprüft und gerechnet wird laufend mit
// rezeptBereiten(); gespeichert wird nur über kern/eigene.js.
import { html, roh, esc, icon, an, $, $$, melden, ansagen, dialog, fragen, stil, bewegungErlaubt } from '../kern/dom.js';
import { lesen, setzen, abonnieren, sichern, sofortSchreiben, speicherGrund } from '../kern/speicher.js';
import { gehe } from '../kern/router.js';
import { kuechenEinstellungen } from '../kern/einstellungen.js';
import { REZEPTE, REZEPT } from '../daten/rezepte/index.js';
import { ZUTATEN, REGALE, ALLERGENE, MASSE } from '../daten/zutaten.js';
import { KATEGORIEN, LAENDER, SCHWIERIGKEIT, SCHRITTE, GERAETE } from '../daten/begriffe.js';
import { TAGS } from '../rechnen/pruefen.js';
import { leeresRezept, alsVorlage, rezeptBereiten, entwurfKuerzen, zutatSaeubern, GRENZEN, MERKMALE_EIGEN, NAEHR_FELDER } from '../rechnen/eigene.js';
import { posten, textFuellen, bleche, gewicht, zahl } from '../rechnen/mengen.js';
import { naehrwerte, allergene } from '../rechnen/naehrwerte.js';
import { glaetten, passtZuSuche } from '../rechnen/kennzahlen.js';
import {
  eigeneListe, eigenesRoh, eigeneZutaten, rezeptSpeichern, rezeptLoeschen, rezeptVerdoppeln, zutatSpeichern, zutatVerwendetIn,
  zutatLoeschen, fotoVerkleinern, fotoSchreiben, fotoLesen, fotoLoeschen, ENTWURF, bildTag, rezeptAlsDatei, rezeptAusDatei, entwurfAusDatei,
  einheitGesperrt, istEigeneId, einrichten, herunterladen,
} from '../kern/eigene.js';

// ───────── Feste Texte ─────────
// Anzeigenamen der Merkmale (wie in ansichten/rezept.js; „ohne-backen“ setzt der Schalter „Wird im Ofen gebacken“)
const TAG_NAMEN = {
  klassiker: 'Klassiker', ausstecher: 'Zum Ausstechen', 'ohne-ausstecher': 'Ohne Ausstecher', verschenken: 'Zum Verschenken', schnell: 'Schnell gemacht',
  kinderleicht: 'Kinderleicht', festlich: 'Festlich', 'lange-haltbar': 'Lange haltbar', resteverwertung: 'Resteverwertung', vollkorn: 'Vollkorn',
};
// Bräunungsstufen wie im Bräunungswächter (rechnen/braeunung.js, STUFEN)
const BRAEUNUNG = { 1: 'Weiß – kaum Farbe', 2: 'Hell – zart golden', 3: 'Goldgelb', 4: 'Goldbraun', 5: 'Dunkelbraun' };
const SCHIENEN = ['untere Schiene', 'mittlere Schiene', 'obere Schiene'];
const NAEHR_NAMEN = {
  kcal: ['Brennwert', 'kcal'], fett: ['Fett', 'g'], ges: ['davon gesättigte Fettsäuren', 'g'], kh: ['Kohlenhydrate', 'g'],
  zucker: ['davon Zucker', 'g'], ballast: ['Ballaststoffe', 'g'], eiweiss: ['Eiweiß', 'g'], salz: ['Salz', 'g'],
};
const NAEHR_NOETIG = ['kcal', 'fett', 'kh', 'zucker', 'eiweiss'];
const GRUND = { g: 'Gramm (g)', ml: 'Milliliter (ml)', stk: 'Stück' };
const GRUND_LANG = { g: 'Gramm', ml: 'Milliliter', stk: 'Stück' };
const OFEN_PLATZHALTER = /\{(?:temp(?::\d+)?|backzeit|bleche)\}/;

// ───────── Kleine Helfer ─────────
const kopie = (o) => JSON.parse(JSON.stringify(o));
const istObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// Nur Texte und Zahlen werden zu Text – ein Objekt aus einer präparierten Datei ({ toString: 1 }) brächte String() zum Werfen.
const txt = (v) => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
/** Zahl aus einer Eingabe mit deutschem Komma; null, wenn leer oder keine Zahl. */
function zahlLesen(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = txt(v).trim().replace(/\s+/g, '').replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const zahlZeigen = (v) => (typeof v === 'number' ? (Number.isFinite(v) ? String(v).replace('.', ',') : '') : txt(v));
const fid = (pfad) => 'er-f-' + pfad.replace(/\./g, '-');
const optionen = (paare, wert) => paare.map(([v, t]) => html`<option value="${v}"${String(v) === txt(wert) ? roh(' selected') : ''}>${t}</option>`);
const pflicht = () => html` <span class="er-pflicht">(Pflicht)</span>`;
const frei = () => html` <span class="er-frei">(freiwillig)</span>`;
function pfadLesen(o, pfad) { return pfad.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o); }
function pfadSetzen(o, pfad, wert) {
  const t = pfad.split('.');
  let x = o;
  for (let i = 0; i < t.length - 1; i++) {
    if (x[t[i]] == null || typeof x[t[i]] !== 'object') x[t[i]] = /^\d+$/.test(t[i + 1]) ? [] : {};
    x = x[t[i]];
  }
  x[t[t.length - 1]] = wert;
}
function pfadLoeschen(o, pfad) { const t = pfad.split('.'); const x = pfadLesen(o, t.slice(0, -1).join('.')); if (x && typeof x === 'object') delete x[t[t.length - 1]]; }
function datumText(iso) {
  if (typeof iso !== 'string') return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return `${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}
const zutatName = (z) => (Object.hasOwn(ZUTATEN, z) ? ZUTATEN[z].name : `Unbekannte Zutat (${z})`);
const nachHtml = new WeakMap();
/** innerHTML nur setzen, wenn sich etwas geändert hat; der Fokus bleibt auf dem Element mit derselben Kennung. */
function setzeHtml(el, inhalt) {
  if (!el) return;
  const s = String(inhalt);
  if (nachHtml.get(el) === s) return;
  const aktiv = document.activeElement;
  const id = aktiv && el.contains(aktiv) ? aktiv.id : '';
  el.innerHTML = s;
  nachHtml.set(el, s);
  if (id) { const neu = document.getElementById(id); if (neu) neu.focus({ preventScroll: true }); }
}
/** Liste neu zeichnen und danach ein Element fokussieren (Kennung) – oder das, das vorher den Fokus hatte. */
function neuZeichnen(el, inhalt, fokusId = '') {
  const aktiv = document.activeElement;
  const warDrin = aktiv && el.contains(aktiv);
  const alteId = warDrin ? aktiv.id : '';
  const auswahl = warDrin && typeof aktiv.selectionStart === 'number' ? [aktiv.selectionStart, aktiv.selectionEnd] : null;
  el.innerHTML = String(inhalt);
  nachHtml.delete(el);
  const ziel = document.getElementById(fokusId || alteId);
  if (ziel && (fokusId || warDrin)) {
    ziel.focus({ preventScroll: !fokusId });
    if (!fokusId && auswahl && typeof ziel.setSelectionRange === 'function') { try { ziel.setSelectionRange(auswahl[0], auswahl[1]); } catch { /* nicht jedes Feld kennt eine Schreibmarke */ } }
  }
  return ziel;
}

export async function zeigen(ort, { teile, frage }) {
  await stil('eigene');
  if (!teile.id) return uebersicht(ort);
  return maske(ort, teile.id, frage || {});
}

// ═════════════════════════════════════════ Eigene Zutat (Dialog) ═════════════════════════════════════════
/**
 * Dialog zum Anlegen oder Ändern einer eigenen Zutat. id = Kennung einer vorhandenen, start = Werte zum Vorbelegen.
 * beiFertig(id) läuft nach dem Speichern (nachdem der Dialog geschlossen ist).
 */
function zutatDialog({ id = '', start = {}, beiFertig = null } = {}) {
  // Gespeicherte Werte nur gesäubert übernehmen – eine Sicherung kann alles Mögliche enthalten
  const z = { name: txt(istObj(start) ? start.name : ''), einheit: 'g', regal: 'back', al: [], alBekannt: false, m: [], naehr: null, mehrzahl: '', ...(zutatSaeubern(start) || {}) };
  const preis = id ? (lesen('preise') || {})[id] : null;
  const gJe = z.einheit !== 'g' && z.gJe != null ? zahlZeigen(z.gJe) : '';
  const regale = Object.entries(REGALE).filter(([k]) => k !== 'haus');
  // Steckt die Zutat schon in Rezepten, stehen dort Mengen in ihrer Einheit – die lässt sich dann nicht mehr umstellen.
  const fest = id ? einheitGesperrt(id) : '';
  const drin = fest ? zutatVerwendetIn(id).map((n) => `„${n}“`).join(', ') : '';
  let ergebnis = '';
  const d = dialog({
    titel: id ? 'Eigene Zutat ändern' : 'Eigene Zutat anlegen', breit: true, klasse: 'er-dialog',
    inhalt: html`<div class="stapel er-zd">
      <div class="feld"><label for="er-zd-name">Name${pflicht()}</label>
        <input class="eingabe" id="er-zd-name" type="text" maxlength="${GRENZEN.zutatName}" value="${z.name}" autocomplete="off" aria-required="true" placeholder="z. B. Dinkelmehl Type 630"></div>
      <fieldset class="er-fs"><legend>Wie gibst du die Menge im Rezept an?</legend>
        ${fest ? html`<p class="feld-hilfe er-mit-symbol" id="er-zd-einheit-h">${icon('schloss')}<span>Die Einheit bleibt ${GRUND_LANG[fest]}: Die Zutat steckt schon in ${drin}, und dort stehen die Mengen in ${GRUND_LANG[fest]}.</span></p>` : ''}
        <div class="er-wahl">${[['g', 'in Gramm'], ['ml', 'in Milliliter'], ['stk', 'in Stück']].map(([v, t]) => html`<label class="kasten"><input type="radio" name="er-zd-einheit" value="${v}"${z.einheit === v ? roh(' checked') : ''}${fest && v !== fest ? roh(' disabled') : ''}${fest ? roh(' aria-describedby="er-zd-einheit-h"') : ''}><span>${t}</span></label>`)}</div>
      </fieldset>
      <div class="feld" data-zd-nur="ml"${z.einheit === 'ml' ? '' : roh(' hidden')}>
        <label for="er-zd-ml">1 ml wiegt … g</label>
        <p class="feld-hilfe" id="er-zd-ml-h">Wasser und Milch wiegen etwa 1 g je ml, Öl etwa 0,9 g, Honig etwa 1,4 g.</p>
        <input class="eingabe er-kurz" id="er-zd-ml" type="text" inputmode="decimal" value="${z.einheit === 'ml' ? gJe || '1' : '1'}" autocomplete="off" aria-describedby="er-zd-ml-h"></div>
      <div class="stapel" data-zd-nur="stk"${z.einheit === 'stk' ? '' : roh(' hidden')}>
        <div class="feld"><label for="er-zd-stk">Ein Stück wiegt … g${pflicht()}</label>
          <input class="eingabe er-kurz" id="er-zd-stk" type="text" inputmode="decimal" value="${z.einheit === 'stk' ? gJe : ''}" autocomplete="off" aria-required="true"></div>
        <div class="feld"><label for="er-zd-mehr">Mehrzahl des Namens${frei()}</label>
          <p class="feld-hilfe" id="er-zd-mehr-h">Für „2 Datteln“ statt „2 Dattel“.</p>
          <input class="eingabe" id="er-zd-mehr" type="text" maxlength="${GRENZEN.zutatName}" value="${z.mehrzahl || ''}" autocomplete="off" aria-describedby="er-zd-mehr-h"></div>
      </div>
      <div class="feld"><label for="er-zd-regal">Abteilung im Markt</label>
        <p class="feld-hilfe" id="er-zd-regal-h">Danach sortiert Krümelwerk die Einkaufsliste.</p>
        <select class="auswahl" id="er-zd-regal" aria-describedby="er-zd-regal-h">${optionen(regale, z.regal)}</select></div>
      <fieldset class="er-fs"><legend>Nährwerte je 100 g${frei()}</legend>
        <p class="feld-hilfe">Sie stehen auf der Packung. Brennwert, Fett, Kohlenhydrate, Zucker und Eiweiß reichen – was dann noch fehlt, zählt als 0.</p>
        <div class="er-naehr">${NAEHR_FELDER.map((f) => html`<div class="feld"><label for="er-zd-n-${f}">${NAEHR_NAMEN[f][0]} <span class="er-frei">in ${NAEHR_NAMEN[f][1]}</span></label>
          <input class="eingabe" id="er-zd-n-${f}" type="text" inputmode="decimal" autocomplete="off" value="${z.naehr ? zahlZeigen(z.naehr[f]) : ''}"></div>`)}</div>
      </fieldset>
      <fieldset class="er-fs"><legend>Allergene</legend>
        <p class="feld-hilfe">Kreuze an, was laut Zutatenliste drinsteckt – auf der Packung ist es fett gedruckt.</p>
        <div class="er-kaesten">${Object.entries(ALLERGENE).map(([k, name]) => html`<label class="kasten"><input type="checkbox" name="er-zd-al" value="${k}"${(z.al || []).includes(k) ? roh(' checked') : ''}><span>${name}</span></label>`)}</div>
        <label class="kasten er-bestaetigt"><input type="checkbox" id="er-zd-bekannt"${z.alBekannt ? roh(' checked') : ''}><span><b>Ich habe die Zutatenliste geprüft – die Angaben stimmen.</b></span></label>
      </fieldset>
      <fieldset class="er-fs"><legend>Merkmale${frei()}</legend>
        <div class="er-kaesten">${Object.entries(MERKMALE_EIGEN).map(([k, name]) => html`<label class="kasten"><input type="checkbox" name="er-zd-m" value="${k}"${(z.m || []).includes(k) ? roh(' checked') : ''}><span>${name}</span></label>`)}</div>
      </fieldset>
      <fieldset class="er-fs"><legend>Preis${frei()}</legend>
        <p class="feld-hilfe">Für die Kosten im Rezept und auf der Einkaufsliste – gilt als dein eigener Preis.</p>
        <div class="er-zwei">
          <div class="feld"><label for="er-zd-pm">Packungsgröße in <span data-zd-einheit>${GRUND_LANG[z.einheit] || 'Gramm'}</span></label>
            <input class="eingabe" id="er-zd-pm" type="text" inputmode="decimal" autocomplete="off" value="${preis ? zahlZeigen(preis.menge) : ''}"></div>
          <div class="feld"><label for="er-zd-pe">Preis der Packung in Euro</label>
            <input class="eingabe" id="er-zd-pe" type="text" inputmode="decimal" autocomplete="off" placeholder="z. B. 2,49" value="${preis ? zahlZeigen(preis.preis) : ''}"></div>
        </div>
      </fieldset>
      <div class="hinweis">${icon('info')}<div><p>Ohne bestätigte Allergene sagt Krümelwerk bei Rezepten mit dieser Zutat nie „passt“, sondern „Angaben fehlen“. Ohne Nährwerte sind die berechneten Zahlen zu niedrig.</p></div></div>
      <div id="er-zd-fehler"></div>
    </div>`,
    fuss: html`<button type="button" class="knopf" data-schliessen="">Abbrechen</button><button type="button" class="knopf knopf--haupt" data-zd="speichern">${icon('haken')} Zutat speichern</button>`,
    beiSchliessen: () => { if (ergebnis && beiFertig) beiFertig(ergebnis); },
  });
  const el = d.el;
  const wert = (s) => el.querySelector(s).value.trim();
  el.addEventListener('change', (e) => {
    if (e.target.name !== 'er-zd-einheit') return;
    for (const x of el.querySelectorAll('[data-zd-nur]')) x.hidden = x.dataset.zdNur !== e.target.value;
    el.querySelector('[data-zd-einheit]').textContent = GRUND_LANG[e.target.value];
  });
  el.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('[data-zd="speichern"]')) speichern(); });
  // Der Verweis auf die Fehlerliste kommt zu einem vorhandenen Hilfetext dazu, statt ihn zu verdrängen
  const fehlerVerweis = (f, an_) => {
    const ids = (f.getAttribute('aria-describedby') || '').split(/\s+/).filter((x) => x && x !== 'er-zd-fehler');
    if (an_) ids.push('er-zd-fehler');
    if (ids.length) f.setAttribute('aria-describedby', ids.join(' ')); else f.removeAttribute('aria-describedby');
  };
  function speichern() {
    const fehler = [];
    for (const f of el.querySelectorAll('[aria-invalid="true"]')) { f.removeAttribute('aria-invalid'); fehlerVerweis(f, false); }
    const name = wert('#er-zd-name');
    if (name.length < 2) fehler.push(['er-zd-name', 'Gib der Zutat einen Namen (mindestens zwei Zeichen).']);
    const einheit = (el.querySelector('input[name="er-zd-einheit"]:checked') || {}).value || 'g';
    let gJe = null;
    if (einheit === 'ml') {
      gJe = zahlLesen(wert('#er-zd-ml'));
      if (!wert('#er-zd-ml')) gJe = 1;
      else if (!(gJe > 0 && gJe <= 20)) fehler.push(['er-zd-ml', 'Wie viel Gramm wiegt 1 ml? Bitte eine Zahl zwischen 0,1 und 20.']);
    } else if (einheit === 'stk') {
      gJe = zahlLesen(wert('#er-zd-stk'));
      if (!(gJe > 0 && gJe <= 2000)) fehler.push(['er-zd-stk', 'Gib an, wie viel Gramm ein Stück wiegt.']);
    }
    const naehr = {};
    let teils = false;
    const fehlt = [];
    for (const f of NAEHR_FELDER) {
      const s = wert(`#er-zd-n-${f}`);
      if (!s) { if (NAEHR_NOETIG.includes(f)) fehlt.push(f); continue; }
      teils = true;
      const v = zahlLesen(s), max = f === 'kcal' ? 900 : 100;
      if (v == null || v < 0 || v > max) fehler.push([`er-zd-n-${f}`, `${NAEHR_NAMEN[f][0]}: bitte eine Zahl zwischen 0 und ${max}.`]);
      else naehr[f] = v;
    }
    if (teils && fehlt.length) fehler.push([`er-zd-n-${fehlt[0]}`, 'Für die Nährwerte braucht Krümelwerk mindestens Brennwert, Fett, Kohlenhydrate, Zucker und Eiweiß – oder lass alle Felder leer.']);
    let preisNeu;
    const pm = wert('#er-zd-pm'), pe = wert('#er-zd-pe');
    if (!pm && !pe) preisNeu = preis ? null : undefined;
    else {
      const m = zahlLesen(pm), p = zahlLesen(pe.replace(/€/g, ''));
      if (!(m > 0)) fehler.push(['er-zd-pm', 'Gib die Packungsgröße als Zahl an – oder lass beide Preisfelder leer.']);
      if (!(p > 0 && p < 1000)) fehler.push(['er-zd-pe', 'Gib den Preis in Euro an, zum Beispiel 2,49 – oder lass beide Preisfelder leer.']);
      preisNeu = { preis: p, menge: m };
    }
    const ort = el.querySelector('#er-zd-fehler');
    if (fehler.length) {
      for (const [feldId] of fehler) { const f = el.querySelector('#' + feldId); if (f) { f.setAttribute('aria-invalid', 'true'); fehlerVerweis(f, true); } }
      ort.innerHTML = String(html`<div class="hinweis hinweis--nein" role="alert">${icon('warnung')}<div><p><strong>Noch nicht gespeichert:</strong></p><ul>${fehler.map(([, t]) => html`<li>${t}</li>`)}</ul></div></div>`);
      const erstes = el.querySelector('#' + fehler[0][0]);
      if (erstes) { if (erstes.closest('[hidden]')) erstes.closest('[hidden]').hidden = false; erstes.focus(); }
      return;
    }
    const nichtGespeichert = (text) => { ort.innerHTML = String(html`<div class="hinweis hinweis--nein" role="alert">${icon('warnung')}<div><p>${text}</p></div></div>`); };
    let neuId = '';
    try {
      neuId = zutatSpeichern({
        name, einheit, gJe, mehrzahl: wert('#er-zd-mehr'), regal: el.querySelector('#er-zd-regal').value,
        naehr: teils ? naehr : null,
        al: [...el.querySelectorAll('input[name="er-zd-al"]:checked')].map((x) => x.value), alBekannt: el.querySelector('#er-zd-bekannt').checked,
        m: [...el.querySelectorAll('input[name="er-zd-m"]:checked')].map((x) => x.value),
      }, id, preisNeu);
    } catch (e) { nichtGespeichert(e.message); return; }      // Speicher voll oder Einheit gesperrt – der Text sagt es
    if (!neuId) { nichtGespeichert(`Die Zutat ließ sich nicht speichern – mehr als ${GRENZEN.zutaten} eigene Zutaten fasst Krümelwerk nicht.`); return; }
    ergebnis = neuId;
    d.schliessen('ok');
  }
  return d;
}

// ═════════════════════════════════════════ Übersicht ═════════════════════════════════════════
async function uebersicht(ort) {
  await Promise.race([einrichten(), new Promise((fertig) => setTimeout(fertig, 800))]).catch(() => {});
  const vorlagen = [...REZEPTE].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  ort.innerHTML = html`<div class="huelle abschnitt er">
    <header class="er-kopf">
      <h1 tabindex="-1">Meine Rezepte</h1>
      <p class="er-einleitung">Leg deine eigenen Rezepte an – mit Zutaten, Arbeitsschritten und Foto. Danach rechnet Krümelwerk sie um wie jedes andere Rezept: Mengen für jede Stückzahl, Nährwerte, Allergene, Backplan und Einkaufsliste.</p>
      <p class="er-privat">${icon('schloss')}<span>Deine Rezepte und Fotos bleiben auf diesem Gerät, nichts wird hochgeladen. In der Sicherung (<a href="#/einstellungen">Einstellungen</a>) sind sie enthalten.</span></p>
      <div class="reihe er-kopf-tun">
        <a class="knopf knopf--haupt" href="#/eigene/neu">${icon('plus')} Neues Rezept</a>
        <button type="button" class="knopf" data-tun="einlesen" id="er-einlesen" aria-describedby="er-einlesen-hilfe">${icon('datei')} Rezept aus Datei einlesen</button>
        <input type="file" id="er-datei" class="nur-vorlesen" accept=".json,application/json" tabindex="-1" aria-hidden="true">
      </div>
      <p class="klein leise" id="er-einlesen-hilfe">Für Rezeptdateien aus Krümelwerk (.json), etwa von Freunden. Ein Rezept, das es hier schon gibt, wird nie überschrieben.</p>
      <div id="er-einlese-meldung"></div>
      <details class="klappe er-vorlage">
        <summary><span>${icon('kopieren')} Ein vorhandenes Rezept als Vorlage nehmen</span></summary>
        <div class="klappe-inhalt">
          <p class="klein leise">Krümelwerk kopiert das Rezept in die Eingabemaske. Dort wandelst du es nach deiner Art ab – das Original bleibt, wie es ist.</p>
          <div class="er-vorlage-reihe">
            <div class="feld"><label for="er-vorlage-wahl">Rezept</label><select class="auswahl" id="er-vorlage-wahl">${optionen(vorlagen.map((r) => [r.id, r.name]), '')}</select></div>
            <button type="button" class="knopf" data-tun="vorlage">${icon('stift')} Als Vorlage öffnen</button>
          </div>
        </div>
      </details>
    </header>
    <div id="er-entwurf"></div>
    <section class="er-block" aria-labelledby="er-rz-titel">
      <h2 id="er-rz-titel" tabindex="-1">Deine Rezepte</h2>
      <div id="er-liste"></div>
    </section>
    <section class="er-block" aria-labelledby="er-zt-titel">
      <div class="abschnitt-kopf"><h2 id="er-zt-titel" tabindex="-1">Meine Zutaten</h2>
        <button type="button" class="knopf" data-tun="zutat-neu" id="er-zutat-neu">${icon('plus')} Neue Zutat</button></div>
      <p class="leise er-absatz">Fehlt eine Zutat in der Auswahl, legst du sie hier oder direkt im Rezept an. Mit Nährwerten und geprüften Allergenen von der Packung rechnet Krümelwerk mit ihr wie mit den eingebauten.</p>
      <div id="er-zliste"></div>
    </section>
  </div>`;

  function entwurfHtml() {
    const e = lesen('eigene.entwurf');
    if (!istObj(e) || !istObj(e.rezept)) return '';
    const ziel = istEigeneId(e.bearbeitet) ? e.bearbeitet : 'neu';
    const name = txt(e.rezept.name).trim() || 'Ohne Namen';
    return html`<div class="hinweis er-entwurf">${icon('notiz')}<div>
      <p><strong>Ein Entwurf wartet auf dich:</strong> „${name}“${ziel !== 'neu' ? ' (Änderungen an einem gespeicherten Rezept)' : ''}${e.zeit ? `, zuletzt bearbeitet am ${datumText(e.zeit)}` : ''}.</p>
      <div class="reihe reihe--eng"><a class="knopf knopf--klein knopf--haupt" href="#/eigene/${ziel}" data-fokus="entwurf-weiter">${icon('stift')} Weiterschreiben</a>
        <button type="button" class="knopf knopf--klein knopf--gefahr" data-tun="entwurf-weg" data-fokus="entwurf-weg">${icon('muell')} Verwerfen</button></div>
    </div></div>`;
  }

  function listeHtml() {
    const liste = eigeneListe();
    if (!liste.length) {
      return html`<div class="leer er-leer">${icon('notiz')}<h3>Noch keine eigenen Rezepte</h3>
        <p>Hast du ein Familienrezept, das hier fehlt? Mit „Neues Rezept“ trägst du es Schritt für Schritt ein. Krümelwerk rechnet die Mengen danach für jede Stückzahl um, zeigt Nährwerte und Allergene und setzt die Zutaten auf die Einkaufsliste.</p>
        <a class="knopf knopf--haupt" href="#/eigene/neu">${icon('plus')} Erstes Rezept anlegen</a></div>`;
    }
    return html`<ul class="er-liste" role="list">${liste.map((e) => {
      const fertig = !!e.rezept;
      const sr = html`<span class="nur-vorlesen">: ${e.name}</span>`;
      return html`<li class="er-eintrag karte">
        <div class="er-eintrag-bild bildflaeche">${icon('plaetzchen')}${bildTag(e.id, { alt: '' })}</div>
        <div class="er-eintrag-text">
          <h3 class="er-eintrag-name">${e.name}</h3>
          <p class="er-eintrag-zustand">${fertig ? html`<span class="marke marke--ok">${icon('haken')} in der App</span>`
            : html`<span class="marke marke--achtung">${icon('warnung')} unvollständig</span> <span class="klein">${(e.fehler[0] || {}).text || ''}</span>`}</p>
          ${e.geaendert ? html`<p class="klein leise">Zuletzt geändert: ${datumText(e.geaendert)}</p>` : ''}
        </div>
        <div class="er-aktionen">
          ${fertig ? html`<a class="knopf knopf--klein" href="#/rezept/${e.id}" data-fokus="ansehen:${e.id}">${icon('auge')} Ansehen${sr}</a>` : ''}
          <a class="knopf knopf--klein" href="#/eigene/${e.id}" data-fokus="bearbeiten:${e.id}">${icon('stift')} Bearbeiten${sr}</a>
          <button type="button" class="knopf knopf--klein" data-tun="kopie" data-id="${e.id}" data-fokus="kopie:${e.id}">${icon('kopieren')} Kopie anlegen${sr}</button>
          <button type="button" class="knopf knopf--klein" data-tun="datei" data-id="${e.id}" data-fokus="datei:${e.id}">${icon('herunter')} Als Datei speichern${sr}</button>
          <button type="button" class="knopf knopf--klein knopf--gefahr" data-tun="loeschen" data-id="${e.id}" data-fokus="loeschen:${e.id}">${icon('muell')} Löschen${sr}</button>
        </div></li>`;
    })}</ul>`;
  }

  function zutatenHtml() {
    const liste = eigeneZutaten();
    if (!liste.length) return html`<p class="leise">Noch keine eigenen Zutaten.</p>`;
    return html`<ul class="er-zliste" role="list">${liste.map((z) => {
      const drin = zutatVerwendetIn(z.id);
      const sr = html`<span class="nur-vorlesen">: ${z.name}</span>`;
      return html`<li class="er-zeintrag">
        <div class="er-zeintrag-text">
          <p class="er-zeintrag-name"><b>${z.name}</b> <span class="leise klein">· gemessen in ${GRUND_LANG[z.einheit] || 'Gramm'}</span></p>
          <p class="er-marken">${z.alBekannt ? html`<span class="marke marke--ok">${icon('haken')} Allergene bestätigt</span>` : html`<span class="marke marke--achtung">${icon('warnung')} Allergen-Angaben fehlen</span>`}
            ${z.naehr ? '' : html`<span class="marke">${icon('info')} ohne Nährwerte</span>`}</p>
          ${drin.length ? html`<p class="klein leise">Steckt in: ${drin.join(', ')}</p>` : ''}
        </div>
        <div class="er-aktionen">
          <button type="button" class="knopf knopf--klein" data-tun="zutat-bearbeiten" data-id="${z.id}" data-fokus="zb:${z.id}">${icon('stift')} Bearbeiten${sr}</button>
          <button type="button" class="knopf knopf--klein knopf--gefahr" data-tun="zutat-loeschen" data-id="${z.id}" data-fokus="zl:${z.id}">${icon('muell')} Löschen${sr}</button>
        </div></li>`;
    })}</ul>`;
  }

  function zeichnen() {
    const aktiv = document.activeElement;
    const schluessel = aktiv && ort.contains(aktiv) ? aktiv.getAttribute('data-fokus') : null;
    const bereich = aktiv && ort.contains(aktiv) ? (aktiv.closest('#er-liste') ? '#er-rz-titel' : aktiv.closest('#er-zliste') ? '#er-zt-titel' : aktiv.closest('#er-entwurf') ? '#er-rz-titel' : null) : null;
    $('#er-entwurf', ort).innerHTML = String(entwurfHtml());
    $('#er-liste', ort).innerHTML = String(listeHtml());
    $('#er-zliste', ort).innerHTML = String(zutatenHtml());
    if (schluessel) {
      const neu = ort.querySelector(`[data-fokus="${CSS.escape(schluessel)}"]`);
      if (neu) neu.focus({ preventScroll: true });
      else if (bereich) $(bereich, ort).focus();
    }
  }
  zeichnen();

  const meldung = $('#er-einlese-meldung', ort);
  const fehlerZeigen = (text) => { meldung.innerHTML = text ? String(html`<div class="hinweis hinweis--nein" role="alert">${icon('warnung')}<div><p>${text}</p></div></div>`) : ''; };
  async function einlesen(datei) {
    fehlerZeigen('');
    if (!datei) return;
    const text = datei.size > 12 * 1024 * 1024 ? null : await datei.text().catch(() => null);
    if (text == null) { fehlerZeigen(`„${datei.name}“ lässt sich nicht lesen oder ist viel zu groß für ein Krümelwerk-Rezept. Es wurde nichts verändert.`); return; }
    let erg;
    // rezeptAusDatei() ändert bei einem Fehler nichts und erklärt ihn auf Deutsch
    try { erg = await rezeptAusDatei(text); } catch (e) { fehlerZeigen(`${e.message} Es wurde nichts verändert.`); return; }
    if (erg.fehler.length) {
      if (!erg.roh) { fehlerZeigen(`${erg.fehler[0].text} Es wurde nichts verändert.`); return; }
      const alt = lesen('eigene.entwurf');
      if (istObj(alt) && istObj(alt.rezept)) {
        const ja = await fragen({ titel: 'Entwurf ersetzen?', text: 'Das Rezept aus der Datei ist noch nicht vollständig und kommt als Entwurf in die Eingabemaske. Dein bisheriger Entwurf wird dabei ersetzt.', ja: 'Ersetzen und weiter' });
        if (!ja) { ansagen('Abgebrochen. Es wurde nichts verändert.'); return; }
      }
      let ent;
      try { ent = await entwurfAusDatei(erg); } catch (e) { fehlerZeigen(`${e.message} Es wurde nichts verändert.`); return; }
      melden(`„${erg.name || 'Das Rezept'}“ ist noch nicht ganz vollständig. Ergänze in der Maske, was fehlt, und speichere es dann.${ent.fotoFehler ? ' Das Foto aus der Datei ließ sich nicht zwischenspeichern.' : ''}`, { dauer: ent.fotoFehler ? 9000 : undefined });
      gehe('eigene/neu');
      return;
    }
    const neu = erg.neueZutaten.length ? ` Neue Zutaten: ${erg.neueZutaten.join(', ')}.` : '';
    melden(`„${erg.name}“ ist eingelesen und steht jetzt in der App.${neu}`, { aktion: { text: 'Ansehen', fn: () => gehe(`rezept/${erg.id}`) } });
  }

  const ab = [
    abonnieren('eigene', zeichnen),
    an(ort, 'change', '#er-datei', (e, i) => { const f = i.files && i.files[0]; einlesen(f).finally(() => { i.value = ''; }); }),
    an(ort, 'click', '[data-tun]', async (e, b) => {
      const tun = b.dataset.tun, id = b.dataset.id;
      if (tun === 'einlesen') $('#er-datei', ort).click();
      else if (tun === 'vorlage') gehe(`eigene/neu?vorlage=${encodeURIComponent($('#er-vorlage-wahl', ort).value)}`);
      else if (tun === 'zutat-neu') zutatDialog({ beiFertig: (zid) => melden(`„${zutatName(zid)}“ ist gespeichert und steht jetzt in der Zutatenauswahl.`) });
      else if (tun === 'entwurf-weg') {
        if (!(await fragen({ titel: 'Entwurf verwerfen?', text: 'Alles, was du im Entwurf geschrieben hast, geht verloren. Gespeicherte Rezepte bleiben, wie sie sind.', ja: 'Verwerfen', gefahr: true }))) return;
        setzen('eigene.entwurf', null);
        fotoLoeschen(ENTWURF).catch(() => {});
        melden('Der Entwurf ist verworfen.');
      } else if (tun === 'kopie') {
        const name = (eigeneListe().find((x) => x.id === id) || {}).name || '';
        let neuId = '';
        try { neuId = await rezeptVerdoppeln(id); } catch (fehler) { melden(fehler.message, { dauer: 9000 }); return; }
        if (neuId) melden(`Kopie von „${name}“ angelegt.`, { aktion: { text: 'Bearbeiten', fn: () => gehe(`eigene/${neuId}`) } });
        else melden('Die Kopie ließ sich nicht anlegen – vervollständige das Rezept zuerst.');
      } else if (tun === 'datei') {
        try { const d = await rezeptAlsDatei(id); herunterladen(d.name, d.inhalt); melden(`Die Datei „${d.name}“ wird heruntergeladen.`); } catch (fehler) { melden(fehler.message); }
      } else if (tun === 'loeschen') {
        const name = (eigeneListe().find((x) => x.id === id) || {}).name || 'Dieses Rezept';
        const ja = await fragen({ titel: 'Rezept löschen?', text: `„${name}“ wird samt Foto von diesem Gerät gelöscht und verschwindet aus Backplan und Lieblingsrezepten. Das lässt sich nicht rückgängig machen – willst du es behalten, speichere es vorher als Datei.`, ja: 'Löschen', gefahr: true });
        if (ja && rezeptLoeschen(id)) melden(`„${name}“ ist gelöscht.`);
      } else if (tun === 'zutat-bearbeiten') {
        const z = eigeneZutaten().find((x) => x.id === id);
        if (z) zutatDialog({ id, start: z, beiFertig: () => melden(`„${zutatName(id)}“ ist geändert.`) });
      } else if (tun === 'zutat-loeschen') {
        const name = zutatName(id), drin = zutatVerwendetIn(id);
        if (drin.length) { melden(`„${name}“ steckt noch in: ${drin.join(', ')}. Nimm sie dort zuerst heraus, dann lässt sie sich löschen.`, { dauer: 9000 }); return; }
        if (!(await fragen({ titel: 'Zutat löschen?', text: `„${name}“ verschwindet aus der Zutatenauswahl, samt deinem Preis dafür.`, ja: 'Löschen', gefahr: true }))) return;
        if (zutatLoeschen(id)) melden(`„${name}“ ist gelöscht.`);
      }
    }),
  ];
  return { titel: 'Meine Rezepte', aufraeumen: () => ab.forEach((f) => f()) };
}

// ═════════════════════════════════════════ Maske ═════════════════════════════════════════
/** Rezept (leer, Vorlage, gespeichert, Entwurf oder aus einer Datei) in die Form bringen, mit der die Maske arbeitet. */
function normalisieren(q, id) {
  const leer = leeresRezept();
  // Nur bekannte Felder mit passendem Typ, Texte auf die Grenzen gekürzt (rechnen/eigene.js) – so stürzt die Maske an keinem
  // Rohwert aus einer Datei, einer Sicherung oder einem alten Entwurf ab, und nichts Fremdes wandert in den nächsten Entwurf.
  const f = entwurfKuerzen(q);
  const r = { ...leer, ...f, id };
  // Die Ofenangaben bleiben in der Maske immer stehen; mitOfen sagt, ob gebacken wird (beim Prüfen und Speichern fällt ofen sonst weg).
  const o = f.ofen || {};
  r.ofen = { ...leer.ofen, ...o, minuten: o.minuten ? [...o.minuten] : [...leer.ofen.minuten], braeunung: { ...leer.ofen.braeunung, ...(o.braeunung || {}) } };
  if (!r.zutaten.length) r.zutaten = [{ gruppe: '', posten: [] }];
  const vergeben = new Set();
  for (const g of r.zutaten) {
    for (const p of g.posten) {
      let k = p.k || p.z;
      for (let n = 2; vergeben.has(k); n++) k = `${p.z}-${n}`;
      p.k = k; vergeben.add(k);
    }
  }
  r.schritte = f.schritte.map((s) => ({ ...s, titel: s.titel === SCHRITTE[s.art].name ? '' : s.titel }));
  r.tags = f.tags.filter((t) => Object.hasOwn(TAG_NAMEN, t));
  return r;
}

async function maske(ort, teilId, frage) {
  const neu = teilId === 'neu';
  const bearbeitet = neu ? '' : teilId;
  const entwurf = lesen('eigene.entwurf');
  const hatEntwurf = istObj(entwurf) && istObj(entwurf.rezept);
  const vorlage = neu && typeof frage.vorlage === 'string' && REZEPT[frage.vorlage] ? REZEPT[frage.vorlage] : null;
  let quelle = null, weiter = false, fotoZustand = 'bleibt';
  if (vorlage) quelle = alsVorlage(vorlage);
  else if (hatEntwurf && txt(entwurf.bearbeitet) === bearbeitet && (neu || istEigeneId(bearbeitet))) {
    quelle = entwurf.rezept; weiter = true;
    fotoZustand = ['bleibt', 'neu', 'weg'].includes(entwurf.foto) ? entwurf.foto : 'bleibt';
  } else if (neu) quelle = leeresRezept();
  else if (istEigeneId(teilId)) quelle = eigenesRoh(teilId);

  if (!quelle) {
    const eingebaut = REZEPT[teilId] && !istEigeneId(teilId);
    ort.innerHTML = html`<div class="huelle abschnitt"><div class="leer">${icon('lupe')}<h1 tabindex="-1">Dieses Rezept gibt es hier nicht</h1>
      <p>${eingebaut ? 'Eingebaute Rezepte lassen sich nicht ändern – aber du kannst eins als Vorlage für dein eigenes nehmen.' : 'Vielleicht wurde es gelöscht, oder die Adresse hat einen Tippfehler.'}</p>
      <div class="reihe" style="justify-content:center">${eingebaut ? html`<a class="knopf knopf--haupt" href="#/eigene/neu?vorlage=${teilId}">${icon('kopieren')} Als Vorlage nehmen</a>` : ''}
      <a class="knopf${eingebaut ? '' : ' knopf--haupt'}" href="#/eigene">Zu meinen Rezepten</a></div></div></div>`;
    return { titel: 'Rezept nicht gefunden' };
  }

  const form = normalisieren(quelle, bearbeitet);
  const gespeichert = bearbeitet ? eigenesRoh(bearbeitet) : null;
  const andererEntwurf = hatEntwurf && !weiter ? entwurf : null;
  // Fotos: das neue des Entwurfs (Bildspeicher, Kennung ENTWURF) und das schon gespeicherte des Rezepts
  let fotoNeu = null, fotoAlt = null, vorschauUrl = '';
  if (fotoZustand === 'neu') { fotoNeu = await fotoLesen(ENTWURF).catch(() => null); if (!fotoNeu) fotoZustand = 'bleibt'; }
  if (gespeichert && gespeichert.foto) fotoAlt = await fotoLesen(bearbeitet).catch(() => null);

  let geaendert = false, versucht = false, gespeichertGerade = false;
  let entwurfUhr = null, pruefUhr = null, ansageUhr = null;
  // weg: Die Ansicht ist aufgeräumt. Was danach noch zurückkommt (Foto, Dialog, Rückfrage), ändert nichts mehr.
  let weg = false;
  const dialoge = new Set();
  const merken = (d) => { dialoge.add(d); d.el.addEventListener('close', () => dialoge.delete(d)); return d; };
  let stand = { fehler: [], hinweise: [], rechnung: null, b: null };
  const backen = () => form.mitOfen === true;
  const titelName = gespeichert ? txt(gespeichert.name) : '';

  // ───── Vorlagen für Felder ─────
  function eingabe(pfad, label, { pflichtfeld = false, freiwillig = false, hilfe = '', max = 0, zahlfeld = false, ganz = false, platz = '', klasse = '', sr = '' } = {}) {
    const id = fid(pfad);
    const w = pfadLesen(form, pfad);
    return html`<div class="feld ${klasse}"><label for="${id}">${label}${pflichtfeld ? pflicht() : ''}${freiwillig ? frei() : ''}${sr ? html`<span class="nur-vorlesen"> ${sr}</span>` : ''}</label>
      ${hilfe ? html`<p class="feld-hilfe" id="${id}-hilfe">${hilfe}</p>` : ''}
      <input class="eingabe" id="${id}" type="text" data-pfad="${pfad}" value="${zahlfeld ? zahlZeigen(w) : txt(w)}"${max ? html` maxlength="${max}"` : ''}${zahlfeld ? roh(` inputmode="${ganz ? 'numeric' : 'decimal'}"`) : ''}${platz ? html` placeholder="${platz}"` : ''}${hilfe ? html` aria-describedby="${id}-hilfe"` : ''}${pflichtfeld ? roh(' aria-required="true"') : ''} autocomplete="off"></div>`;
  }
  function textfeld(pfad, label, { pflichtfeld = false, freiwillig = false, hilfe = '', max = 0, platz = '', zeilen = 3, klasse = '', sr = '' } = {}) {
    const id = fid(pfad);
    return html`<div class="feld ${klasse}"><label for="${id}">${label}${pflichtfeld ? pflicht() : ''}${freiwillig ? frei() : ''}${sr ? html`<span class="nur-vorlesen"> ${sr}</span>` : ''}</label>
      ${hilfe ? html`<p class="feld-hilfe" id="${id}-hilfe">${hilfe}</p>` : ''}
      <textarea class="textfeld" id="${id}" data-pfad="${pfad}" rows="${zeilen}"${max ? html` maxlength="${max}"` : ''}${platz ? html` placeholder="${platz}"` : ''}${hilfe ? html` aria-describedby="${id}-hilfe"` : ''}${pflichtfeld ? roh(' aria-required="true"') : ''}>${txt(pfadLesen(form, pfad))}</textarea></div>`;
  }
  function auswahl(pfad, label, paare, { zahlwert = false, hilfe = '', freiwillig = false } = {}) {
    const id = fid(pfad);
    return html`<div class="feld"><label for="${id}">${label}${freiwillig ? frei() : ''}</label>${hilfe ? html`<p class="feld-hilfe" id="${id}-hilfe">${hilfe}</p>` : ''}
      <select class="auswahl" id="${id}" data-pfad="${pfad}"${zahlwert ? roh(' data-art="zahl"') : ''}${hilfe ? html` aria-describedby="${id}-hilfe"` : ''}>${optionen(paare, pfadLesen(form, pfad))}</select></div>`;
  }
  const kasten = (pfad, text, an_) => html`<label class="kasten"><input type="checkbox" id="${fid(pfad)}" data-pfad="${pfad}"${an_ ? roh(' checked') : ''}><span>${text}</span></label>`;
  function knopfKlein(id, tun, icn, label, daten = {}, { gefahr = false, aus = false } = {}) {
    return html`<button type="button" class="knopf knopf--rund knopf--klein knopf--leise${gefahr ? ' er-weg' : ''}" id="${id}" data-tun="${tun}"${roh(Object.entries(daten).map(([k, v]) => ` data-${k}="${esc(v)}"`).join(''))} aria-label="${label}"${aus ? roh(' aria-disabled="true"') : ''}>${icon(icn)}</button>`;
  }

  // ───── Zutaten ─────
  const gesamtZeilen = () => form.zutaten.reduce((n, g) => n + g.posten.length, 0);
  function einheitPaare(z) {
    const zt = Object.hasOwn(ZUTATEN, z) ? ZUTATEN[z] : null;
    return [['', zt ? GRUND[zt.einheit] || 'Gramm (g)' : 'Gramm (g)'], ...Object.keys((zt && zt.mass) || {}).filter((k) => Object.hasOwn(MASSE, k)).map((k) => [k, MASSE[k][2] ? `${MASSE[k][0]} (${MASSE[k][2]})` : MASSE[k][0]])];
  }
  function zeileHtml(gi, pi, p, anzahl) {
    const zt = Object.hasOwn(ZUTATEN, p.z) ? ZUTATEN[p.z] : null;
    const name = zutatName(p.z);
    const basis = `zutaten.${gi}.posten.${pi}`;
    return html`<li class="er-zeile" id="er-zeile-${gi}-${pi}">
      <div class="er-zeile-kopf">
        <button type="button" class="er-zutat-knopf" id="er-zt-${gi}-${pi}" data-tun="zutat-tauschen" data-g="${gi}" data-p="${pi}" aria-label="${name} – andere Zutat wählen">
          <span class="er-zutat-name">${name}</span>${icon('stift')}</button>
        ${zt && zt.eigen ? html`<span class="marke marke--info">eigene Zutat</span>` : ''}
        ${zt && zt.ohneAngaben ? html`<span class="marke marke--achtung">${icon('warnung')} Allergene nicht bestätigt</span>` : ''}
        ${zt && zt.ohneNaehr ? html`<span class="marke">ohne Nährwerte</span>` : ''}
        ${!zt ? html`<span class="marke marke--nein">${icon('warnung')} gibt es nicht mehr</span>` : ''}
        <span class="er-schluessel klein leise">Platzhalter <code>{${p.k}}</code></span>
      </div>
      <div class="er-zeile-felder">
        ${eingabe(`${basis}.m`, 'Menge', { zahlfeld: true, klasse: 'er-menge', sr: `für ${name}`, platz: 'z. B. 250' })}
        <div class="feld er-einheit"><label for="${fid(`${basis}.e`)}">Einheit<span class="nur-vorlesen"> für ${name}</span></label>
          <select class="auswahl" id="${fid(`${basis}.e`)}" data-pfad="${basis}.e" data-leer-weg>${optionen(einheitPaare(p.z), p.e || '')}</select></div>
        ${eingabe(`${basis}.hinweis`, html`Hinweis <span class="er-frei">(z. B. weich)</span>`, { max: GRENZEN.zutatHinweis, klasse: 'er-hinweisfeld', sr: `zu ${name}` })}
        <label class="kasten er-optional"><input type="checkbox" id="${fid(`${basis}.optional`)}" data-pfad="${basis}.optional"${p.optional ? roh(' checked') : ''}><span>nach Wunsch<span class="nur-vorlesen"> (${name})</span></span></label>
      </div>
      <div class="er-zeile-tun">
        ${knopfKlein(`er-zt-${gi}-${pi}-hoch`, 'zeile-hoch', 'pfeil-hoch', `${name} nach oben`, { g: gi, p: pi }, { aus: pi === 0 })}
        ${knopfKlein(`er-zt-${gi}-${pi}-runter`, 'zeile-runter', 'pfeil-runter', `${name} nach unten`, { g: gi, p: pi }, { aus: pi === anzahl - 1 })}
        ${knopfKlein(`er-zt-${gi}-${pi}-weg`, 'zeile-weg', 'muell', `${name} entfernen`, { g: gi, p: pi }, { gefahr: true })}
      </div></li>`;
  }
  function zutatenHtml() {
    const mehrere = form.zutaten.length > 1;
    return html`${form.zutaten.map((g, gi) => html`<fieldset class="er-gruppe" id="er-gruppe-${gi}">
      <legend class="${mehrere ? '' : 'nur-vorlesen'}">${mehrere ? `Gruppe ${gi + 1}` : 'Zutatenliste'}</legend>
      ${mehrere || g.gruppe ? eingabe(`zutaten.${gi}.gruppe`, 'Name der Gruppe', { freiwillig: true, max: GRENZEN.gruppe, platz: gi === 0 ? 'z. B. Für den Teig' : 'z. B. Füllung oder Glasur', sr: mehrere ? `(Gruppe ${gi + 1})` : '' }) : ''}
      ${g.posten.length ? html`<ul class="er-zeilen" role="list">${g.posten.map((p, pi) => zeileHtml(gi, pi, p, g.posten.length))}</ul>`
        : html`<p class="leise er-noch-nichts">Noch keine Zutat${mehrere ? ' in dieser Gruppe' : ''}.</p>`}
      <div class="reihe er-gruppe-tun">
        <button type="button" class="knopf" id="er-zt-neu-${gi}" data-tun="zeile-neu" data-g="${gi}"${g.posten.length >= GRENZEN.postenJeGruppe ? roh(' aria-disabled="true"') : ''}>${icon('plus')} Zutat hinzufügen${mehrere ? html`<span class="nur-vorlesen"> (Gruppe ${gi + 1})</span>` : ''}</button>
        ${mehrere ? html`<button type="button" class="knopf knopf--leise er-weg-text" id="er-gr-weg-${gi}" data-tun="gruppe-weg" data-g="${gi}">${icon('muell')} Gruppe ${gi + 1} entfernen</button>` : ''}
      </div>
    </fieldset>`)}
    <button type="button" class="knopf knopf--leise" id="er-gruppe-neu" data-tun="gruppe-neu"${form.zutaten.length >= GRENZEN.gruppen ? roh(' aria-disabled="true"') : ''}>${icon('plus')} Weitere Gruppe hinzufügen (z. B. Füllung, Glasur)</button>`;
  }

  // ───── Schritte ─────
  function backIndex() {
    if (!backen()) return -1;
    const voll = (s) => txt(s.text).trim() || txt(s.titel).trim();
    const markiert = form.schritte.findIndex((s) => s.backen === true && s.art === 'backen' && voll(s));
    return markiert >= 0 ? markiert : form.schritte.findIndex((s) => s.art === 'backen' && voll(s));
  }
  function schrittHtml(s, i, anzahl, back) {
    const b = `schritte.${i}`;
    const nr = i + 1;
    return html`<li class="er-schritt" id="er-schritt-${i}"><fieldset class="er-schritt-fs">
      <legend class="er-schritt-nr">Schritt ${nr}</legend>
      <div class="er-schritt-kopf">
        ${auswahl(`${b}.art`, html`Art des Schritts<span class="nur-vorlesen"> ${nr}</span>`, Object.entries(SCHRITTE).map(([k, v]) => [k, v.name]))}
        ${eingabe(`${b}.titel`, 'Überschrift', { freiwillig: true, max: GRENZEN.schrittTitel, platz: SCHRITTE[s.art].name, sr: `von Schritt ${nr}` })}
      </div>
      <div class="feld er-schritt-text">
        <label for="${fid(`${b}.text`)}">Was ist zu tun?${pflicht()}<span class="nur-vorlesen"> Schritt ${nr}</span></label>
        <textarea class="textfeld" id="${fid(`${b}.text`)}" data-pfad="${b}.text" rows="4" maxlength="${GRENZEN.schrittText}" aria-required="true">${s.text}</textarea>
        <div class="reihe reihe--eng"><button type="button" class="knopf knopf--klein" id="er-me-${i}" data-tun="menge-einfuegen" data-s="${i}">${icon('waage')} Menge einfügen<span class="nur-vorlesen"> in Schritt ${nr}</span></button></div>
      </div>
      <div class="er-vorschau-huelle">
        <p class="er-vorschau-titel" id="er-vs-titel-${i}">${icon('auge')} So steht es im Rezept:</p>
        <p class="er-vorschau" id="er-vs-${i}"></p>
      </div>
      <div class="er-schritt-zeit">
        ${eingabe(`${b}.minuten`, 'Dauer in Minuten', { freiwillig: true, zahlfeld: true, klasse: 'er-kurzfeld', sr: `(Schritt ${nr})` })}
        ${i === back ? html`<p class="feld-hilfe er-backhinweis">${icon('ofen')} Hier stellt Krümelwerk den Backwecker selbst – mit der Backzeit aus „Zeiten und Backen“.</p>`
          : html`<div class="er-wecker"><label class="kasten"><input type="checkbox" id="er-wecker-${i}" data-wecker="${i}"${istObj(s.timer) ? roh(' checked') : ''}><span>Wecker für diesen Schritt anbieten<span class="nur-vorlesen"> (Schritt ${nr})</span></span></label>
            <p class="feld-hilfe" id="er-wh-${i}"${istObj(s.timer) && zahlLesen(s.minuten) == null ? '' : roh(' hidden')}>${icon('info')} Trag dafür eine Dauer ein – sonst gibt es keinen Wecker.</p></div>`}
      </div>
      <details class="klappe er-zusatz"${s.tipp || s.warnung ? roh(' open') : ''}><summary><span>${icon('lampe')} Tipp und Achtung${frei()}</span></summary>
        <div class="klappe-inhalt stapel">
          ${textfeld(`${b}.tipp`, 'Tipp', { max: GRENZEN.zusatz, zeilen: 2, sr: `zu Schritt ${nr}` })}
          ${textfeld(`${b}.warnung`, 'Achtung', { max: GRENZEN.zusatz, zeilen: 2, sr: `bei Schritt ${nr}` })}
        </div></details>
      <div class="er-zeile-tun">
        ${knopfKlein(`er-st-${i}-hoch`, 'schritt-hoch', 'pfeil-hoch', `Schritt ${nr} nach oben`, { s: i }, { aus: i === 0 })}
        ${knopfKlein(`er-st-${i}-runter`, 'schritt-runter', 'pfeil-runter', `Schritt ${nr} nach unten`, { s: i }, { aus: i === anzahl - 1 })}
        ${knopfKlein(`er-st-${i}-weg`, 'schritt-weg', 'muell', `Schritt ${nr} entfernen`, { s: i }, { gefahr: true })}
      </div>
    </fieldset></li>`;
  }
  function schritteHtml() {
    const back = backIndex();
    return html`${form.schritte.length ? html`<ol class="er-schritte" role="list">${form.schritte.map((s, i) => schrittHtml(s, i, form.schritte.length, back))}</ol>`
      : html`<p class="leise er-noch-nichts">Noch kein Schritt. Beschreib jeden Handgriff so, wie du ihn jemandem in deiner Küche erklären würdest.</p>`}
    <button type="button" class="knopf" id="er-schritt-neu" data-tun="schritt-neu"${form.schritte.length >= GRENZEN.schritte ? roh(' aria-disabled="true"') : ''}>${icon('plus')} Schritt hinzufügen</button>`;
  }

  // ───── Tipps, Pannen ─────
  function tippsHtml() {
    return html`${form.omasTipps.length ? html`<ul class="er-tipps" role="list">${form.omasTipps.map((t, i) => html`<li class="er-tipp">
        ${eingabe(`omasTipps.${i}`, `Tipp ${i + 1}`, { max: GRENZEN.tipp })}
        ${knopfKlein(`er-tp-${i}-weg`, 'tipp-weg', 'muell', `Tipp ${i + 1} entfernen`, { i }, { gefahr: true })}</li>`)}</ul>` : ''}
      <button type="button" class="knopf knopf--leise" id="er-tipp-neu" data-tun="tipp-neu"${form.omasTipps.length >= GRENZEN.tipps ? roh(' aria-disabled="true"') : ''}>${icon('plus')} Tipp hinzufügen</button>`;
  }
  function pannenHtml() {
    return html`${form.pannen.length ? html`<ul class="er-pannen" role="list">${form.pannen.map((p, i) => html`<li><fieldset class="er-panne"><legend>Panne ${i + 1}</legend>
        ${eingabe(`pannen.${i}.problem`, 'Was geht schief?', { max: GRENZEN.problem, platz: 'z. B. Der Teig bröselt.', sr: `(Panne ${i + 1})` })}
        ${textfeld(`pannen.${i}.loesung`, 'Was hilft?', { max: GRENZEN.loesung, zeilen: 2, sr: `(Panne ${i + 1})` })}
        <div class="er-zeile-tun">${knopfKlein(`er-pn-${i}-weg`, 'panne-weg', 'muell', `Panne ${i + 1} entfernen`, { i }, { gefahr: true })}</div>
      </fieldset></li>`)}</ul>` : ''}
      <button type="button" class="knopf knopf--leise" id="er-panne-neu" data-tun="panne-neu"${form.pannen.length >= GRENZEN.pannen ? roh(' aria-disabled="true"') : ''}>${icon('plus')} Panne mit Lösung hinzufügen</button>`;
  }

  // ───── Foto ─────
  function fotoHtml() {
    if (vorschauUrl) { URL.revokeObjectURL(vorschauUrl); vorschauUrl = ''; }
    const blob = fotoZustand === 'neu' && fotoNeu ? fotoNeu.klein : fotoZustand === 'bleibt' && fotoAlt ? fotoAlt.klein : null;
    if (blob) vorschauUrl = URL.createObjectURL(blob);
    return html`<div class="er-foto-reihe">
      <div class="er-foto-bild bildflaeche">${icon('bild')}${vorschauUrl ? html`<img src="${vorschauUrl}" alt="Vorschau deines Fotos" width="600" height="450">` : ''}</div>
      <div class="stapel stapel--eng">
        <p class="er-foto-stand">${vorschauUrl ? (fotoZustand === 'neu' ? 'Neues Foto – es wird mit dem Rezept gespeichert.' : 'Das gespeicherte Foto des Rezepts.') : 'Noch kein Foto. Ohne Foto zeigt Krümelwerk ein Plätzchen-Symbol.'}</p>
        <div class="reihe reihe--eng">
          <button type="button" class="knopf" id="er-foto-wahl" data-tun="foto-wahl">${icon('kamera')} ${vorschauUrl ? 'Anderes Foto wählen' : 'Foto wählen'}</button>
          ${vorschauUrl ? html`<button type="button" class="knopf knopf--leise er-weg-text" id="er-foto-weg" data-tun="foto-weg">${icon('muell')} Foto entfernen</button>` : ''}
        </div>
      </div>
    </div>`;
  }

  // ───── Seite ─────
  const ofen = form.ofen;
  const schienen = SCHIENEN.includes(ofen.schiene) || !ofen.schiene ? SCHIENEN : [...SCHIENEN, ofen.schiene];
  const ofenPfad = 'ofen';
  const andererName = andererEntwurf ? txt(andererEntwurf.rezept.name).trim() || 'Ohne Namen' : '';
  ort.innerHTML = html`<div class="huelle abschnitt er er-maske">
    <nav class="kruemelpfad nicht-drucken" aria-label="Brotkrumen"><a href="#/eigene">${icon('links')} Meine Rezepte</a></nav>
    <header class="er-kopf">
      <h1 tabindex="-1">${bearbeitet ? 'Rezept bearbeiten' : 'Neues Rezept'}</h1>
      <p class="er-einleitung">${bearbeitet ? html`Du änderst „${titelName}“. Erst mit „Rezept speichern“ gilt die neue Fassung überall in der App.`
        : vorlage ? html`Vorlage: „${vorlage.name}“. Wandle sie nach deiner Art ab – das Original bleibt, wie es ist.`
          : 'Trag dein Rezept Schritt für Schritt ein. Pflicht ist nur, was mit „(Pflicht)“ markiert ist – alles andere macht es schöner.'}</p>
      ${weiter ? html`<div class="hinweis er-banner">${icon('notiz')}<div><p><strong>Du schreibst an deinem Entwurf weiter</strong>${entwurf.zeit ? ` (zuletzt am ${datumText(entwurf.zeit)})` : ''}.</p>
        <div class="reihe reihe--eng"><button type="button" class="knopf knopf--klein" data-tun="entwurf-neu">${icon('verlauf')} ${bearbeitet ? 'Gespeicherten Stand laden' : 'Leer anfangen'}</button></div></div></div>` : ''}
      ${andererEntwurf ? html`<div class="hinweis hinweis--achtung er-banner">${icon('warnung')}<div><p><strong>Du hast noch einen ungespeicherten Entwurf</strong> („${andererName}“). Sobald du hier etwas änderst, ersetzt das ihn.</p>
        <div class="reihe reihe--eng"><a class="knopf knopf--klein" href="#/eigene/${istEigeneId(andererEntwurf.bearbeitet) ? andererEntwurf.bearbeitet : 'neu'}">${icon('stift')} Zum Entwurf</a></div></div></div>` : ''}
    </header>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-grund">
      <h2 id="er-h-grund"><span class="er-nr" aria-hidden="true">1</span> Grunddaten</h2>
      <div class="stapel">
        ${eingabe('name', 'Name des Rezepts', { pflichtfeld: true, max: GRENZEN.name, platz: 'z. B. Omas Nusskipferl' })}
        ${eingabe('untertitel', 'Untertitel', { freiwillig: true, max: GRENZEN.untertitel, platz: 'Ein Satz, der Lust macht' })}
        <div class="er-zwei">
          ${auswahl('kategorie', 'Art des Gebäcks', Object.entries(KATEGORIEN).map(([k, v]) => [k, v.lang]))}
          ${auswahl('schwierigkeit', 'Schwierigkeit', Object.entries(SCHWIERIGKEIT).map(([k, v]) => [Number(k), v]), { zahlwert: true })}
        </div>
        <div class="er-zwei">
          ${auswahl('land', 'Land', Object.entries(LAENDER).sort((a, b) => a[1].name.localeCompare(b[1].name, 'de')).map(([k, v]) => [k, v.name]))}
          ${eingabe('region', 'Region', { freiwillig: true, max: GRENZEN.region, platz: 'z. B. Schwaben' })}
        </div>
        ${kasten('kinder', 'Kinder können mithelfen', form.kinder)}
        ${textfeld('geschichte', 'Geschichte oder Notiz', { freiwillig: true, max: GRENZEN.geschichte, zeilen: 4, hilfe: 'Woher stammt das Rezept, wer hat es immer gebacken? Steht oben auf der Rezeptseite.' })}
        <fieldset class="er-fs"><legend>Merkmale${frei()}</legend>
          <div class="chips">${TAGS.filter((t) => t !== 'ohne-backen' && TAG_NAMEN[t]).map((t) => html`<button type="button" class="chip" data-tag="${t}" aria-pressed="${form.tags.includes(t)}">${TAG_NAMEN[t]}</button>`)}</div>
        </fieldset>
      </div>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-menge">
      <h2 id="er-h-menge"><span class="er-nr" aria-hidden="true">2</span> Menge</h2>
      <div class="er-menge-zeile">
        ${eingabe('ergibt.stueck', 'Das Rezept ergibt … Stück', { pflichtfeld: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Für diese Menge gelten die Zutaten unten. Krümelwerk rechnet danach auf jede andere Stückzahl um.' })}
      </div>
      <p class="er-info" id="er-menge-info"></p>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-zutaten">
      <h2 id="er-h-zutaten"><span class="er-nr" aria-hidden="true">3</span> Zutaten</h2>
      <p class="leise er-absatz">Wähle jede Zutat aus der Liste – so kennt Krümelwerk Nährwerte, Allergene und Preise. Fehlt eine, legst du sie im Auswahlfenster neu an.</p>
      <div id="er-zutaten" class="stapel"></div>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-zeiten">
      <h2 id="er-h-zeiten"><span class="er-nr" aria-hidden="true">4</span> Zeiten und Backen</h2>
      <div class="stapel">
        <div class="er-zwei">
          ${eingabe('zeiten.arbeit', 'Arbeitszeit in Minuten', { pflichtfeld: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Alles, wobei du Hand anlegst – ohne Ruhe- und Backzeit.' })}
          ${eingabe('zeiten.ruhe', 'Ruhe- und Kühlzeit in Minuten', { freiwillig: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Zum Beispiel, wenn der Teig über Nacht kühlt.' })}
        </div>
        <label class="schalter er-schalter"><span class="schalter-text"><span>Wird im Ofen gebacken</span><small>Aus für Konfekt, Pralinen und alles, was ohne Ofen fest wird.</small></span>
          <input type="checkbox" role="switch" id="er-backen"${backen() ? roh(' checked') : ''}></label>
        <div id="er-ofen" class="stapel er-ofen"${backen() ? '' : roh(' hidden')}>
          <div class="er-zwei">
            ${eingabe(`${ofenPfad}.ober`, 'Temperatur Ober-/Unterhitze in °C', { pflichtfeld: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Über 190 °C ist bei Plätzchen nur selten nötig – darunter entsteht weniger Acrylamid.' })}
            ${eingabe(`${ofenPfad}.umluft`, 'Umluft in °C', { freiwillig: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Leer lassen: Krümelwerk nimmt 20 °C weniger.' })}
          </div>
          <fieldset class="er-fs"><legend>Backzeit je Blech in Minuten${pflicht()}</legend>
            <div class="er-zwei er-zwei--fest">
              ${eingabe(`${ofenPfad}.minuten.0`, 'von', { zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', sr: 'Minuten (Backzeit)' })}
              ${eingabe(`${ofenPfad}.minuten.1`, 'bis', { zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', sr: 'Minuten (Backzeit)' })}
            </div>
          </fieldset>
          <div class="er-zwei">
            ${eingabe(`${ofenPfad}.proBlech`, 'Stück je Blech', { pflichtfeld: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Daraus rechnet Krümelwerk Bleche und Backdurchgänge.' })}
            ${auswahl(`${ofenPfad}.schiene`, 'Schiene im Ofen', schienen.map((x) => [x, x.replace(/^./, (c) => c.toUpperCase())]))}
          </div>
          ${kasten(`${ofenPfad}.mehrereBleche`, 'Bei Umluft mehrere Bleche gleichzeitig', ofen.mehrereBleche !== false)}
          ${auswahl(`${ofenPfad}.braeunung.stufe`, 'Wie braun sollen sie werden?', Object.entries(BRAEUNUNG).map(([k, v]) => [Number(k), `Stufe ${k}: ${v}`]), { zahlwert: true, hilfe: 'Danach richtet sich der Bräunungswächter mit der Kamera.' })}
          ${textfeld(`${ofenPfad}.braeunung.text`, 'Woran erkennst du, dass sie fertig sind?', { freiwillig: true, max: GRENZEN.zusatz, zeilen: 2, platz: 'z. B. Die Ränder sind hellgolden, die Mitte noch weich.' })}
        </div>
      </div>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-schritte">
      <h2 id="er-h-schritte"><span class="er-nr" aria-hidden="true">5</span> Arbeitsschritte</h2>
      <details class="klappe er-platzhalter"><summary><span>${icon('info')} So stehen die Mengen im Text – und rechnen sich mit um</span></summary>
        <div class="klappe-inhalt">
          <p>Schreib statt „200 g Butter“ den Platzhalter der Zutatenzeile in geschweiften Klammern. Am einfachsten geht das mit „Menge einfügen“. Dann stimmt die Menge auch, wenn jemand die doppelte Menge backt.</p>
          <dl class="er-pl-liste">
            <div><dt><code>{butter}</code></dt><dd>die ganze Menge: „210 g Butter“</dd></div>
            <div><dt><code>{butter*0.5}</code></dt><dd>die Hälfte davon</dd></div>
            <div><dt><code>{butter:d}</code></dt><dd>nach „mit“, „aus“ oder „zu“ in der passenden Form: „mit 50 g gemahlenen Mandeln“</dd></div>
            <div><dt><code>{stueck}</code></dt><dd>die Stückzahl</dd></div>
            <div><dt><code>{temp}</code></dt><dd>die Backtemperatur, passend zum eingestellten Ofen (Ober-/Unterhitze, Umluft oder Gas)</dd></div>
            <div><dt><code>{backzeit}</code></dt><dd>„10 bis 12 Minuten“</dd></div>
            <div><dt><code>{bleche}</code></dt><dd>„2 Backbleche“ – je nach Menge</dd></div>
          </dl>
        </div></details>
      <div id="er-schritte" class="stapel"></div>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-geraete">
      <h2 id="er-h-geraete"><span class="er-nr" aria-hidden="true">6</span> Geräte</h2>
      <details class="klappe" id="er-geraete-klappe"><summary id="er-geraete-summary"><span>${icon('liste')} Was braucht man? <span class="leise" id="er-geraete-zahl"></span></span></summary>
        <div class="klappe-inhalt"><div class="chips" role="group" aria-label="Geräte">${Object.entries(GERAETE).map(([k, v]) => html`<button type="button" class="chip" data-geraet="${k}" aria-pressed="${form.geraete.includes(k)}">${icon(v.icon)} ${v.name}</button>`)}</div></div>
      </details>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-tipps">
      <h2 id="er-h-tipps"><span class="er-nr" aria-hidden="true">7</span> Tipps, Pannen, Aufbewahren</h2>
      <div class="stapel">
        <div><h3 class="er-h3">Tipps und Tricks${frei()}</h3><p class="leise klein er-absatz">Stehen auf der Rezeptseite unter „Omas Tricks“.</p><div id="er-tipps" class="stapel stapel--eng"></div></div>
        <div><h3 class="er-h3">Pannenhilfe${frei()}</h3><div id="er-pannen" class="stapel stapel--eng"></div></div>
        <fieldset class="er-fs"><legend>Aufbewahren</legend>
          <div class="stapel">
            ${eingabe('lagerung.ort', 'Wo und wie?', { freiwillig: true, max: GRENZEN.lagerOrt, platz: 'In einer gut schließenden Dose, kühl und trocken.' })}
            <div class="er-zwei">
              ${eingabe('lagerung.tage', 'Haltbar in Tagen', { zahlfeld: true, ganz: true, klasse: 'er-kurzfeld' })}
              ${eingabe('lagerung.reife', 'Am besten nach … Tagen', { freiwillig: true, zahlfeld: true, ganz: true, klasse: 'er-kurzfeld', hilfe: 'Wenn sie in der Dose noch durchziehen sollen.' })}
            </div>
            ${eingabe('lagerung.einfrieren', 'Einfrieren', { freiwillig: true, max: GRENZEN.lagerOrt, platz: 'z. B. Gebacken bis zu 3 Monate.' })}
          </div>
        </fieldset>
      </div>
    </section>

    <section class="er-teil karte karte--polster" aria-labelledby="er-h-foto">
      <h2 id="er-h-foto"><span class="er-nr" aria-hidden="true">8</span> Foto${frei()}</h2>
      <p class="leise er-absatz">Das Foto bleibt auf diesem Gerät. Krümelwerk schneidet es auf das Format 4:3 zu und verkleinert es; Aufnahmeort und Kameradaten gehen dabei nicht mit. Bitte nur eigene Fotos – am besten nur vom Gebäck.</p>
      <div id="er-foto"></div>
      <input type="file" id="er-foto-datei" class="nur-vorlesen" accept="image/*" tabindex="-1" aria-hidden="true">
      <div id="er-foto-meldung"></div>
      ${eingabe('fotoAlt', 'Bildbeschreibung', { freiwillig: true, max: GRENZEN.fotoAlt, hilfe: 'Was ist zu sehen? Für alle, die das Foto nicht sehen können – z. B. „Sternförmige Plätzchen mit weißer Glasur auf einem Teller“.' })}
    </section>

    <section class="er-teil karte karte--polster er-pruef" aria-labelledby="er-h-pruefen">
      <h2 id="er-h-pruefen"><span class="er-nr" aria-hidden="true">9</span> Prüfen und speichern</h2>
      <div id="er-alarm"></div>
      <div id="er-pruefung"></div>
      <div class="reihe er-fuss">
        <button type="button" class="knopf knopf--haupt knopf--gross" id="er-speichern" data-tun="speichern">${icon('haken')} Rezept speichern</button>
        <a class="knopf" href="#/eigene">Abbrechen</a>
        <button type="button" class="knopf knopf--leise er-weg-text" id="er-verwerfen" data-tun="verwerfen"${weiter ? '' : roh(' hidden')}>${icon('muell')} Entwurf verwerfen</button>
      </div>
      <p class="klein leise">Beim Tippen merkt sich Krümelwerk deinen Stand als Entwurf auf diesem Gerät. „Abbrechen“ behält ihn – du findest ihn unter „Meine Rezepte“.</p>
    </section>
  </div>`;

  const zutatenOrt = $('#er-zutaten', ort), schritteOrt = $('#er-schritte', ort), tippsOrt = $('#er-tipps', ort), pannenOrt = $('#er-pannen', ort), fotoOrt = $('#er-foto', ort);
  zutatenOrt.innerHTML = String(zutatenHtml());
  schritteOrt.innerHTML = String(schritteHtml());
  tippsOrt.innerHTML = String(tippsHtml());
  pannenOrt.innerHTML = String(pannenHtml());
  fotoOrt.innerHTML = String(fotoHtml());
  const geraeteZahl = () => { $('#er-geraete-zahl', ort).textContent = form.geraete.length ? `(${form.geraete.length} gewählt)` : '(noch keins gewählt)'; };
  geraeteZahl();

  // ───── Entwurf ─────
  let entwurfGewarnt = false;
  function entwurfSichern() {
    clearTimeout(entwurfUhr); entwurfUhr = null;
    if (!geaendert || gespeichertGerade) return;
    const vorher = lesen('eigene.entwurf');
    setzen('eigene.entwurf', { bearbeitet, rezept: kopie(form), foto: fotoZustand, zeit: new Date().toISOString() });
    // Nimmt der Browser den Entwurf nicht an, gilt der alte Stand weiter – und das wird einmal ehrlich gesagt.
    if (!sofortSchreiben()) {
      setzen('eigene.entwurf', vorher);
      if (!entwurfGewarnt) {
        entwurfGewarnt = true;
        melden(`Dein Entwurf lässt sich gerade nicht zwischenspeichern – ${speicherGrund()}. Was du hier einträgst, geht verloren, wenn du die Seite verlässt, ohne das Rezept zu speichern.`, { dauer: 12000 });
      }
    }
  }
  const entwurfPlanen = () => { clearTimeout(entwurfUhr); entwurfUhr = setTimeout(entwurfSichern, 400); };
  async function entwurfWeg() {
    clearTimeout(entwurfUhr); entwurfUhr = null;
    geaendert = false;
    setzen('eigene.entwurf', null);
    await fotoLoeschen(ENTWURF).catch(() => {});
  }
  function veraendert() {
    if (weg) return;          // die Ansicht ist schon verlassen – ein später Rückruf schreibt keinen Entwurf mehr
    geaendert = true;
    entwurfPlanen();
    clearTimeout(pruefUhr); pruefUhr = setTimeout(aktualisieren, 220);
  }

  // ───── Prüfen und rechnen ─────
  /** Eingabe → Rohfassung für rezeptBereiten(); leere Gruppen und leere Schritte fallen weg (wie beim Fertigen), die Zuordnung bleibt. */
  function abbild() {
    const gMap = [], sMap = [];
    const zutaten = [];
    form.zutaten.forEach((g, gi) => { if (g.posten.length) { gMap.push(gi); zutaten.push(g); } });
    const schritte = [];
    form.schritte.forEach((st, si) => { if (txt(st.text).trim() || txt(st.titel).trim()) { sMap.push(si); schritte.push(st); } });
    const r = { ...form, zutaten, schritte };
    delete r.mitOfen;
    if (!backen()) delete r.ofen;
    return { r, gMap, sMap };
  }
  function formPfad(feld, gMap, sMap) {
    const t = String(feld || '').split('.');
    if (t[0] === 'zutaten' && t.length >= 2) {
      const gi = gMap[Number(t[1])];
      if (gi == null) return 'zutaten';
      return t.length === 2 ? `zutaten.${gi}` : ['zutaten', gi, 'posten', ...t.slice(2)].join('.');
    }
    if (t[0] === 'schritte' && t.length >= 2) { const si = sMap[Number(t[1])]; return si == null ? 'schritte' : ['schritte', si, ...t.slice(2)].join('.'); }
    if (t[0] === 'ofen' && !backen()) return 'ofen';
    return t.join('.');
  }
  function textAnpassen(text, sMap) {
    let t = String(text).replace(/^Schritt (\d+)/, (_, n) => `Schritt ${(sMap[Number(n) - 1] ?? Number(n) - 1) + 1}`);
    t = t.replace(/^Rezept [^:]*: /, '');
    // Technische Meldungen des Browsers (etwa bei {backzeit} ohne Ofen) übersetzen
    if (/Cannot read|undefined|is not a function|of null/.test(t)) { const vor = /^(Schritt \d+): /.exec(t); t = `${vor ? `${vor[1]}: ` : ''}Ein Platzhalter in geschweiften Klammern lässt sich nicht ausfüllen.`; }
    return t;
  }
  function berechnen() {
    const { r, gMap, sMap } = abbild();
    const roh_ = { ...r, id: form.id || 'mein-entwurf' };
    let b;
    try { b = rezeptBereiten(roh_); } catch (e) { b = { rezept: null, fehler: [{ feld: '', text: `Das Rezept lässt sich gerade nicht prüfen (${e.message}).` }], hinweise: [], werte: null }; }
    const um = (x) => ({ feld: formPfad(x.feld, gMap, sMap), text: textAnpassen(x.text, sMap) });
    const fehler = b.fehler.filter((x) => x.feld !== 'id').map(um);
    const hinweise = b.hinweise.map(um);
    // Was die Prüfung im Unterbau nicht kennt oder mit einer Vorgabe zudeckt
    const arbeit = zahlLesen(form.zeiten.arbeit);
    if (!(arbeit >= 1)) fehler.unshift({ feld: 'zeiten.arbeit', text: 'Gib die Arbeitszeit in Minuten an.' });
    const stk = zahlLesen(form.ergibt.stueck);
    if (stk > GRENZEN.stueck) { const i = fehler.findIndex((x) => x.feld === 'ergibt.stueck'); const f = { feld: 'ergibt.stueck', text: `Mehr als ${zahl(GRENZEN.stueck)} Stück fasst ein Rezept nicht.` }; if (i >= 0) fehler[i] = f; else fehler.unshift(f); }
    form.schritte.forEach((st, si) => {
      const leer = !txt(st.text).trim() && !txt(st.titel).trim();
      if (leer) hinweise.push({ feld: `schritte.${si}.text`, text: `Schritt ${si + 1} ist leer und fällt beim Speichern weg.` });
      else if (!backen() && OFEN_PLATZHALTER.test(st.text || '')) fehler.push({ feld: `schritte.${si}.text`, text: `Schritt ${si + 1}: {temp}, {backzeit} und {bleche} gibt es nur, wenn das Rezept im Ofen gebacken wird.` });
      if (istObj(st.timer) && zahlLesen(st.minuten) == null && si !== backIndex()) hinweise.push({ feld: `schritte.${si}.minuten`, text: `Schritt ${si + 1}: Für den Wecker fehlt die Dauer.` });
    });
    form.zutaten.forEach((g, gi) => { if (!g.posten.length && form.zutaten.length > 1) hinweise.push({ feld: `zutaten.${gi}`, text: `Gruppe ${gi + 1}${g.gruppe ? ` („${g.gruppe}“)` : ''} hat noch keine Zutat und fällt beim Speichern weg.` }); });
    form.pannen.forEach((p, i) => { if (!!p.problem.trim() !== !!p.loesung.trim()) hinweise.push({ feld: `pannen.${i}.${p.problem.trim() ? 'loesung' : 'problem'}`, text: `Panne ${i + 1} braucht Problem und Lösung, sonst fällt sie weg.` }); });
    let rechnung = null;
    try {
      const rz = b.rezept;
      if (rz && rz.ergibt.stueck > 0 && rz.zutaten.length) {
        const zeilen = posten(rz);
        const n = naehrwerte(rz, zeilen, rz.ergibt.stueck);
        if (Number.isFinite(n.fertiggewicht)) {
          rechnung = { r: rz, zeilen, n, al: allergene(zeilen), kontext: { zeilen, stueck: rz.ergibt.stueck, einstellungen: kuechenEinstellungen() }, bleche: rz.ofen && rz.ofen.proBlech > 0 ? bleche(rz, rz.ergibt.stueck).bleche : 0 };
        }
      }
    } catch { rechnung = null; }
    return { b, fehler, hinweise, rechnung };
  }

  function zielId(pfad) {
    if (!pfad) return '';
    if (document.getElementById(fid(pfad))) return fid(pfad);
    const t = pfad.split('.');
    if (t[0] === 'ofen') {
      if (t[1] === 'minuten') return fid('ofen.minuten.0');
      if (t[1] === 'braeunung') return fid('ofen.braeunung.stufe');
      if (t[1] === 'gas' || t[1] === 'schiene') return fid('ofen.schiene');
      return 'er-backen';
    }
    if (t[0] === 'zutaten') {
      if (t.length === 1) return 'er-zt-neu-0';
      if (t.length === 2) return `er-zt-neu-${t[1]}`;
      if (t.length === 4) return `er-zt-${t[1]}-${t[3]}`;
      return document.getElementById(fid(pfad)) ? fid(pfad) : `er-zt-${t[1]}-${t[3]}`;
    }
    if (t[0] === 'schritte') {
      if (t.length === 1) return 'er-schritt-neu';
      if (t[2] === 'timer') return `er-wecker-${t[1]}`;
      return fid(`schritte.${t[1]}.${['tipp', 'warnung', 'art', 'minuten'].includes(t[2]) ? t[2] : 'text'}`);
    }
    if (t[0] === 'geraete') return 'er-geraete-summary';
    if (t[0] === 'lagerung') return fid('lagerung.tage');
    return '';
  }
  function springen(pfad) {
    const el = document.getElementById(zielId(pfad));
    if (!el) return;
    let d = el.closest('details');
    while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); }
    el.scrollIntoView({ block: 'center', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
    el.focus({ preventScroll: true });
  }

  /** Fehler direkt am Feld: aria-invalid und Fehlertext über aria-describedby – erst nach dem ersten Speicherversuch. */
  function markieren() {
    for (const p of $$('.er-fehltext', ort)) p.remove();
    for (const el of $$('[data-er-beschr]', ort)) {
      el.removeAttribute('aria-invalid');
      if (el.dataset.erBeschr) el.setAttribute('aria-describedby', el.dataset.erBeschr); else el.removeAttribute('aria-describedby');
      el.removeAttribute('data-er-beschr');
    }
    if (!versucht) return;
    const jeZiel = new Map();
    for (const f of stand.fehler) { const id = zielId(f.feld); if (!id) continue; if (!jeZiel.has(id)) jeZiel.set(id, []); jeZiel.get(id).push(f.text); }
    for (const [id, texte] of jeZiel) {
      const el = document.getElementById(id);
      if (!el || !ort.contains(el)) continue;
      const p = document.createElement('p');
      p.className = 'feld-fehler er-fehltext';
      p.id = `${id}-fehler`;
      p.innerHTML = String(html`${icon('warnung')} <span>${texte.join(' ')}</span>`);
      const zeile = el.classList.contains('er-zutat-knopf') ? el.closest('.er-zeile') : null;
      if (zeile) zeile.append(p);
      else if (el.tagName === 'SUMMARY') el.parentElement.after(p);
      else if (el.id === 'er-backen') el.closest('.schalter').after(p);
      else if (el.type === 'checkbox') el.closest('label').after(p);
      else el.after(p);
      el.setAttribute('data-er-beschr', el.getAttribute('aria-describedby') || '');
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', [el.dataset.erBeschr, p.id].filter(Boolean).join(' '));
    }
  }

  // art 'n': Der Wert stammt aus dem schon maskierten Schritt-Text ({n:2|Stern|Sterne}) – nicht noch einmal maskieren
  const markiere = (x, art) => `<b class="er-menge-wert">${art === 'n' ? x : esc(x)}</b>`;
  function vorschauHtml(i) {
    const st = form.schritte[i];
    if (!txt(st.text).trim()) return html`<span class="leise">Hier erscheint dein Text mit den eingesetzten Mengen.</span>`;
    if (!backen() && OFEN_PLATZHALTER.test(st.text)) return html`<span class="er-vorschau-fehler">${icon('warnung')} {temp}, {backzeit} und {bleche} gibt es nur, wenn das Rezept im Ofen gebacken wird.</span>`;
    const rc = stand.rechnung;
    if (!rc) return /\{/.test(st.text) ? html`<span class="leise">Die Mengen erscheinen, sobald Stückzahl und Zutaten mit Mengen stehen.</span> ${st.text}` : html`${st.text}`;
    try { return roh(textFuellen(esc(st.text), rc.r, rc.kontext, markiere)); } catch (e) { return html`<span class="er-vorschau-fehler">${icon('warnung')} ${textAnpassen(e.message, [])}</span>`; }
  }
  function mengeInfoHtml() {
    const rc = stand.rechnung;
    if (!rc) return html`${icon('waage')} <span>Sobald Zutaten mit Mengen stehen, siehst du hier, wie schwer ein Stück wird und wie viele Kalorien es etwa hat.</span>`;
    return html`${icon('waage')} <span>Daraus rechnet Krümelwerk: Ein Stück wiegt etwa <b>${gewicht(rc.n.stueckgewicht)}</b> und hat etwa <b>${zahl(Math.round(rc.n.jeStueck.kcal))} kcal</b>${rc.zeilen.some((z) => ZUTATEN[z.z] && ZUTATEN[z.z].ohneNaehr) ? ' (ohne die Zutaten, für die keine Nährwerte hinterlegt sind)' : ''}.</span>`;
  }
  function rechnungHtml() {
    const rc = stand.rechnung;
    if (!rc) return html`<p class="leise">Sobald Stückzahl und Zutaten mit Mengen stehen, rechnet Krümelwerk hier Stückgewicht, Kalorien und Allergene aus.</p>`;
    const { r, n, al } = rc;
    const zts = [...new Set(rc.zeilen.map((z) => z.z))].map((z) => ZUTATEN[z]).filter(Boolean);
    const ohneNaehr = zts.filter((z) => z.ohneNaehr).map((z) => z.name), ohneAngaben = zts.filter((z) => z.ohneAngaben).map((z) => z.name);
    const alText = al.enthalten.length ? al.enthalten.map((a) => a.name).join(', ') : ohneAngaben.length ? 'keines bekannt – es fehlen aber Angaben (siehe unten)' : 'keines der 14 kennzeichnungspflichtigen';
    return html`<dl class="er-rechnung">
      <div><dt>Gebäck insgesamt</dt><dd>etwa ${gewicht(n.fertiggewicht)}</dd></div>
      <div><dt>Ein Stück wiegt</dt><dd>etwa ${gewicht(n.stueckgewicht)}</dd></div>
      <div><dt>Brennwert je Stück</dt><dd>etwa ${zahl(Math.round(n.jeStueck.kcal))} kcal</dd></div>
      ${r.ofen && rc.bleche ? html`<div><dt>Bleche für ${zahl(r.ergibt.stueck)} Stück</dt><dd>${zahl(rc.bleche)}</dd></div>` : ''}
      <div class="er-rechnung-breit"><dt>Allergene</dt><dd>${alText}${al.spuren.length ? `; Spuren möglich: ${al.spuren.map((a) => a.name).join(', ')}` : ''}</dd></div>
    </dl>
    ${ohneNaehr.length ? html`<p class="klein er-mit-symbol">${icon('info')}<span>Ohne Nährwerte: ${ohneNaehr.join(', ')} – die Zahlen oben sind deshalb zu niedrig.</span></p>` : ''}
    ${ohneAngaben.length ? html`<p class="klein er-mit-symbol">${icon('info')}<span>Allergene nicht bestätigt: ${ohneAngaben.join(', ')} – beim Gesundheitsprofil heißt es für dieses Rezept deshalb „Angaben fehlen“.</span></p>` : ''}
    <p class="klein leise">Berechnet aus den Zutaten (Durchschnittswerte). Maßgeblich ist immer das Etikett deiner Produkte.</p>`;
  }
  function sprung(f, id, art) {
    const ziel = zielId(f.feld);
    return ziel ? html`<button type="button" class="er-sprung" id="${id}" data-sprung="${f.feld}">${icon(art === 'hinweis' ? 'info' : 'warnung')}<span>${f.text}</span></button>`
      : html`<p class="er-sprung er-sprung--text">${icon(art === 'hinweis' ? 'info' : 'warnung')}<span>${f.text}</span></p>`;
  }
  function pruefungHtml() {
    const { fehler, hinweise } = stand;
    return html`${fehler.length
      ? html`<p class="er-status er-status--offen">${icon('warnung')}<span><strong>Noch nicht fertig:</strong> ${fehler.length === 1 ? 'Eine Angabe fehlt oder passt noch nicht.' : `${fehler.length} Angaben fehlen oder passen noch nicht.`}</span></p>
        <div id="er-fehlerliste" class="er-pliste-huelle" tabindex="-1" aria-labelledby="er-fl-titel"><h3 class="er-h3" id="er-fl-titel">Das fehlt noch</h3>
          <ul class="er-pliste" role="list">${fehler.map((f, i) => html`<li>${sprung(f, `er-sf-${i}`, 'fehler')}</li>`)}</ul></div>`
      : html`<p class="er-status er-status--ok">${icon('haken')}<span><strong>Alles da.</strong> Du kannst das Rezept speichern.</span></p>`}
      ${hinweise.length ? html`<h3 class="er-h3">Hinweise</h3><ul class="er-pliste er-pliste--hinweis" role="list">${hinweise.map((f, i) => html`<li>${sprung(f, `er-sh-${i}`, 'hinweis')}</li>`)}</ul>` : ''}
      <h3 class="er-h3">So rechnet Krümelwerk</h3>
      ${rechnungHtml()}`;
  }
  let letzterBack = backIndex();
  function aktualisieren() {
    clearTimeout(pruefUhr); pruefUhr = null;
    // Welcher Schritt der Backschritt ist, kann sich beim Tippen ändern – dann zeigt er statt des Weckers den Backhinweis.
    if (backIndex() !== letzterBack) { letzterBack = backIndex(); neuZeichnen(schritteOrt, schritteHtml()); }
    stand = berechnen();
    setzeHtml($('#er-menge-info', ort), mengeInfoHtml());
    form.schritte.forEach((st, i) => {
      setzeHtml(document.getElementById(`er-vs-${i}`), vorschauHtml(i));
      const w = document.getElementById(`er-wh-${i}`);
      if (w) w.hidden = !(istObj(st.timer) && zahlLesen(st.minuten) == null);
    });
    setzeHtml($('#er-pruefung', ort), pruefungHtml());
    if (!stand.fehler.length) $('#er-alarm', ort).innerHTML = '';
    markieren();
    $('#er-verwerfen', ort).hidden = !(geaendert || weiter);
  }
  aktualisieren();
  if (weiter) ansageUhr = setTimeout(() => ansagen('Du schreibst an deinem Entwurf weiter.'), 900);

  // ───── Zutaten wählen ─────
  function zutatWaehlen(titel, beiWahl) {
    let gewaehlt = '', neuName = null;
    const d = merken(dialog({
      titel, breit: true, klasse: 'er-dialog er-zw',
      inhalt: html`<div class="suche er-zw-suche" role="search">${icon('suche')}<label class="nur-vorlesen" for="er-zw-such">Zutat suchen</label>
          <input class="eingabe" id="er-zw-such" type="search" autocomplete="off" spellcheck="false" placeholder="Suchen, z. B. Butter" aria-describedby="er-zw-zahl"></div>
        <p class="klein leise er-zw-zahl" id="er-zw-zahl" role="status"></p>
        <div id="er-zw-liste" class="er-zw-liste"></div>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">Abbrechen</button>`,
      beiSchliessen: () => {
        if (weg) return;
        if (gewaehlt) beiWahl(gewaehlt);
        else if (neuName != null) merken(zutatDialog({ start: { name: neuName }, beiFertig: (id) => { if (!weg) beiWahl(id, true); } }));
      },
    }));
    const such = d.el.querySelector('#er-zw-such'), liste = d.el.querySelector('#er-zw-liste'), zahlEl = d.el.querySelector('#er-zw-zahl');
    const alle = Object.entries(ZUTATEN).map(([id, z]) => ({ id, z, text: `${z.name} ${z.kurz || ''} ${z.mehr || ''}` })).sort((a, b) => a.z.name.localeCompare(b.z.name, 'de'));
    function zeigenListe() {
      const q = such.value.trim();
      const worte = glaetten(q).split(/\s+/).filter(Boolean);
      const treffer = worte.length ? alle.filter((x) => passtZuSuche(x.text, worte)) : alle;
      const gruppen = [['eigen', 'Meine Zutaten'], ...Object.entries(REGALE)];
      const knopf = (x) => html`<li><button type="button" class="er-zw-knopf" data-wahl="${x.id}"><span>${x.z.name}</span>${x.z.eigen ? html` <span class="marke marke--info">eigene</span>` : ''}<span class="leise klein er-zw-einheit">${GRUND_LANG[x.z.einheit] || ''}</span></button></li>`;
      liste.innerHTML = String(html`${gruppen.map(([k, name]) => {
        const teil = treffer.filter((x) => (k === 'eigen' ? x.z.eigen : !x.z.eigen && x.z.regal === k));
        return teil.length ? html`<section class="er-zw-gruppe"><h3 class="er-zw-titel">${name}</h3><ul class="er-zw-ul" role="list">${teil.map(knopf)}</ul></section>` : '';
      })}
      <div class="er-zw-neu"><p class="klein leise">${treffer.length ? 'Nicht dabei?' : 'Keine Zutat gefunden.'}</p>
        <button type="button" class="knopf" data-neu="1">${icon('plus')} ${q ? `Neue Zutat anlegen: „${q}“` : 'Neue Zutat anlegen'}</button></div>`);
      zahlEl.textContent = worte.length ? (treffer.length === 1 ? '1 Zutat gefunden.' : `${treffer.length} Zutaten gefunden.`) : `${alle.length} Zutaten, nach Abteilung im Markt geordnet.`;
    }
    zeigenListe();
    such.addEventListener('input', zeigenListe);
    such.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        // Enter nimmt den besten Treffer, nicht den ersten der Liste: Die Liste ist nach Abteilungen geordnet, da stünde bei
        // „Butter“ sonst „Butterkekse“ vorn. Erst der genaue Name, dann der kürzeste Name, der so anfängt, sonst der erste.
        e.preventDefault();
        const q = glaetten(such.value.trim());
        const knoepfe = [...liste.querySelectorAll('[data-wahl]')];
        if (!q || !knoepfe.length) return;
        const nameVon = (b) => glaetten(ZUTATEN[b.dataset.wahl].name);
        const beginnt = knoepfe.filter((b) => nameVon(b).startsWith(q)).sort((a, b) => nameVon(a).length - nameVon(b).length);
        const bestes = knoepfe.find((b) => nameVon(b) === q) || beginnt[0] || knoepfe[0];
        gewaehlt = bestes.dataset.wahl; d.schliessen('ok');
      }
      else if (e.key === 'ArrowDown') { const erstes = liste.querySelector('button'); if (erstes) { e.preventDefault(); erstes.focus(); } }
    });
    liste.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (!b) return;
      if (b.dataset.wahl) { gewaehlt = b.dataset.wahl; d.schliessen('ok'); } else if (b.dataset.neu) { neuName = such.value.trim(); d.schliessen('neu'); }
    });
  }
  function neuerSchluessel(z) {
    const vergeben = new Set(form.zutaten.flatMap((g) => g.posten.map((p) => p.k)));
    let k = z;
    for (let n = 2; vergeben.has(k); n++) k = `${z}-${n}`;
    return k;
  }
  const zutatenNeu = (fokusId) => { neuZeichnen(zutatenOrt, zutatenHtml(), fokusId); aktualisieren(); };
  const schritteNeu = (fokusId) => { neuZeichnen(schritteOrt, schritteHtml(), fokusId); aktualisieren(); };
  const tauschen = (liste, i, j) => { [liste[i], liste[j]] = [liste[j], liste[i]]; };

  // ───── Menge einfügen ─────
  function mengeEinfuegen(si) {
    const feld = document.getElementById(fid(`schritte.${si}.text`));
    if (!feld) return;
    // Wo die Schreibmarke zuletzt stand; war sie noch nie im Feld, kommt der Platzhalter ans Ende
    const marke = (feld.dataset.marke || '').split(',').map(Number);
    const start = marke.length === 2 && marke.every(Number.isFinite) ? Math.min(marke[0], feld.value.length) : feld.value.length;
    const ende = marke.length === 2 && marke.every(Number.isFinite) ? Math.min(Math.max(marke[1], start), feld.value.length) : start;
    const zeilen = form.zutaten.flatMap((g) => g.posten);
    let platz = '';
    const d = merken(dialog({
      titel: 'Menge einfügen', klasse: 'er-dialog',
      inhalt: html`<div class="stapel">
        <p class="klein">Krümelwerk setzt den Platzhalter an der Schreibmarke ein. Im Rezept steht dort später die Menge – umgerechnet auf die Stückzahl, die gebacken wird.</p>
        <fieldset class="er-fs"><legend>Welche Menge?</legend><div class="er-wahl">
          <label class="kasten"><input type="radio" name="er-me-form" value="" checked><span>die ganze Menge</span></label>
          <label class="kasten"><input type="radio" name="er-me-form" value="*0.5"><span>die Hälfte</span></label>
          <label class="kasten"><input type="radio" name="er-me-form" value=":d"><span>nach „mit“, „aus“, „zu“</span></label>
        </div></fieldset>
        ${zeilen.length ? html`<h3 class="er-h3">Zutaten</h3><ul class="er-me-liste" role="list">${zeilen.map((p) => html`<li><button type="button" class="er-zw-knopf" data-platz="${p.k}"><span>${zutatName(p.z)}${p.m !== '' ? html` <span class="leise">· ${zahlZeigen(p.m)} ${p.e && MASSE[p.e] ? MASSE[p.e][2] || MASSE[p.e][0] : GRUND_LANG[(ZUTATEN[p.z] || {}).einheit] || ''}</span>` : ''}</span><code class="klein">{${p.k}}</code></button></li>`)}</ul>`
          : html`<p class="leise">Noch keine Zutat in der Liste – leg zuerst die Zutaten an.</p>`}
        <h3 class="er-h3">Weitere Angaben</h3>
        <ul class="er-me-liste" role="list">
          <li><button type="button" class="er-zw-knopf" data-fest="stueck"><span>Stückzahl</span><code class="klein">{stueck}</code></button></li>
          ${backen() ? html`<li><button type="button" class="er-zw-knopf" data-fest="temp"><span>Backtemperatur</span><code class="klein">{temp}</code></button></li>
          <li><button type="button" class="er-zw-knopf" data-fest="backzeit"><span>Backzeit</span><code class="klein">{backzeit}</code></button></li>
          <li><button type="button" class="er-zw-knopf" data-fest="bleche"><span>Anzahl der Bleche</span><code class="klein">{bleche}</code></button></li>` : ''}
        </ul></div>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">Abbrechen</button>`,
      beiSchliessen: () => {
        if (!platz || weg) return;
        const vorher = feld.value;
        const neuText = vorher.slice(0, start) + platz + vorher.slice(ende);
        if (neuText.length > GRENZEN.schrittText) { melden('Der Text wäre zu lang. Kürze ihn zuerst ein wenig.'); feld.focus(); return; }
        feld.value = neuText;
        form.schritte[si].text = neuText;
        feld.focus();
        feld.setSelectionRange(start + platz.length, start + platz.length);
        veraendert();
        aktualisieren();
        ansagen(`${platz} eingefügt.`);
      },
    }));
    d.el.addEventListener('click', (e) => {
      const b = e.target instanceof Element ? e.target.closest('[data-platz], [data-fest]') : null;
      if (!b) return;
      const art = (d.el.querySelector('input[name="er-me-form"]:checked') || {}).value || '';
      platz = b.dataset.platz ? `{${b.dataset.platz}${art}}` : `{${b.dataset.fest}}`;
      d.schliessen('ok');
    });
  }

  // ───── Foto ─────
  const fotoMeldung = (text, art = 'nein') => { $('#er-foto-meldung', ort).innerHTML = text ? String(html`<div class="hinweis hinweis--${art}" role="alert">${icon('warnung')}<div><p>${text}</p></div></div>`) : ''; };
  async function fotoNehmen(datei) {
    fotoMeldung('');
    if (!datei) return;
    let foto;
    try { foto = await fotoVerkleinern(datei); } catch (e) { if (!weg) fotoMeldung(e.message); return; }
    if (weg) return;          // inzwischen woanders: kein Foto in einen fremden Entwurf, keine Vorschau ohne Seite
    fotoNeu = foto; fotoZustand = 'neu';
    let gemerkt = true;
    try { await fotoSchreiben(ENTWURF, foto); } catch { gemerkt = false; }
    if (weg) return;
    neuZeichnen(fotoOrt, fotoHtml(), 'er-foto-wahl');
    veraendert();
    if (!gemerkt) fotoMeldung('Das Foto ist da, lässt sich aber nicht im Entwurf zwischenspeichern. Speichere das Rezept, bevor du die Seite verlässt.', 'achtung');
    ansagen('Foto übernommen. Die Vorschau steht neben dem Knopf.');
  }

  // ───── Speichern ─────
  let speichertGerade = false;
  async function speichern() {
    if (speichertGerade) return;
    clearTimeout(pruefUhr);
    aktualisieren();
    versucht = true;
    if (stand.fehler.length) {
      markieren();
      const n = stand.fehler.length;
      $('#er-alarm', ort).innerHTML = String(html`<p class="er-alarm" role="alert">${icon('warnung')}<span><strong>Noch nicht gespeichert.</strong> ${n === 1 ? 'Eine Angabe fehlt oder passt noch nicht' : `${n} Angaben fehlen oder passen noch nicht`} – die Liste darunter führt dich zum Feld.</span></p>`);
      const liste = $('#er-fehlerliste', ort);
      if (liste) { liste.scrollIntoView({ block: 'start', behavior: bewegungErlaubt() ? 'smooth' : 'auto' }); liste.focus({ preventScroll: true }); }
      return;
    }
    speichertGerade = true;
    const knopf = $('#er-speichern', ort);
    knopf.setAttribute('aria-disabled', 'true');
    let foto;
    if (fotoZustand === 'neu') foto = fotoNeu || (await fotoLesen(ENTWURF).catch(() => null)) || undefined;
    else if (fotoZustand === 'weg') foto = null;
    const { r } = abbild();
    let erg;
    try { erg = await rezeptSpeichern({ ...r, id: bearbeitet }, foto); } catch (e) { erg = { id: '', fehler: [{ feld: '', text: `Das Speichern ist fehlgeschlagen (${e.message}).` }], hinweise: [] }; }
    speichertGerade = false;
    knopf.removeAttribute('aria-disabled');
    if (erg.fehler.length) {
      if (weg) { melden(`Das Rezept ist nicht gespeichert: ${erg.fehler[0].text}`, { dauer: 9000 }); return; }
      if (erg.speicherFehler) {
        // Kein fehlendes Feld, sondern der Browser hat abgelehnt: das ehrlich sagen, ohne Sprung in die Fehlerliste
        $('#er-alarm', ort).innerHTML = String(html`<p class="er-alarm" role="alert">${icon('warnung')}<span><strong>${erg.fehler[0].text}</strong></span></p>`);
        return;
      }
      const { gMap, sMap } = abbild();
      stand.fehler = erg.fehler.map((x) => ({ feld: formPfad(x.feld, gMap, sMap), text: textAnpassen(x.text, sMap) }));
      setzeHtml($('#er-pruefung', ort), pruefungHtml());
      markieren();
      $('#er-alarm', ort).innerHTML = String(html`<p class="er-alarm" role="alert">${icon('warnung')}<span><strong>Noch nicht gespeichert.</strong> ${stand.fehler[0].text}</span></p>`);
      const liste = $('#er-fehlerliste', ort);
      if (liste) liste.focus();
      return;
    }
    gespeichertGerade = true;
    // Nur den eigenen Entwurf abräumen: Wer ein Rezept ohne Änderung speichert, lässt den Entwurf eines anderen stehen.
    if (weiter || geaendert) await entwurfWeg();
    const name = (REZEPT[erg.id] && REZEPT[erg.id].name) || txt(form.name).trim();
    if (erg.fotoFehler) melden(`„${name}“ ist gespeichert – aber ohne Foto: Der Bildspeicher dieses Browsers hat es nicht angenommen.`, { dauer: 9000 });
    else melden(`„${name}“ ist gespeichert und steht jetzt überall in Krümelwerk.`);
    if (!weg) gehe(`rezept/${erg.id}`);
  }

  // ───── Ereignisse ─────
  function wertSetzen(pfad, wert, el) {
    if (wert === '' && el.hasAttribute('data-leer-weg')) pfadLoeschen(form, pfad); else pfadSetzen(form, pfad, wert);
    // Eine neue Temperatur braucht eine neue Gasstufe – die rechnet das Fertigen selbst aus.
    if (pfad === 'ofen.ober') delete form.ofen.gas;
    const st = /^schritte\.(\d+)\.(art|minuten)$/.exec(pfad);
    if (st) {
      const s_ = form.schritte[Number(st[1])];
      if (st[2] === 'minuten' && istObj(s_.timer)) s_.timer.minuten = wert;
      if (st[2] === 'art') {
        const titel = document.getElementById(fid(`schritte.${st[1]}.titel`));
        if (titel) titel.placeholder = SCHRITTE[wert] ? SCHRITTE[wert].name : '';
        if (backen()) { neuZeichnen(schritteOrt, schritteHtml()); aktualisieren(); }
      }
    }
    veraendert();
  }
  async function zeileEntfernen(gi, pi) {
    const p = form.zutaten[gi].posten[pi];
    const name = zutatName(p.z);
    const muster = new RegExp(`\\{${p.k.replace(/[-]/g, '\\-')}(?:[*:][^}]*)?\\}`);
    const in_ = form.schritte.map((s_, i) => (muster.test(s_.text || '') || muster.test(s_.tipp || '') || muster.test(s_.warnung || '') ? i + 1 : 0)).filter(Boolean);
    if (in_.length && !(await fragen({ titel: 'Zutat entfernen?', text: `„${name}“ steht in Schritt ${in_.join(', ')} als Platzhalter {${p.k}}. Entfernst du die Zeile, musst du den Platzhalter dort auch löschen.`, ja: 'Entfernen', gefahr: true }))) return;
    if (weg) return;
    form.zutaten[gi].posten.splice(pi, 1);
    const rest = form.zutaten[gi].posten.length;
    zutatenNeu(rest ? `er-zt-${gi}-${Math.min(pi, rest - 1)}` : `er-zt-neu-${gi}`);
    veraendert();
    ansagen(`${name} entfernt.`);
  }

  const ab = [
    an(ort, 'input', '[data-pfad]', (e, el) => { if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio') return; wertSetzen(el.dataset.pfad, el.value, el); }),
    an(ort, 'change', 'select[data-pfad], input[type="checkbox"][data-pfad]', (e, el) => {
      wertSetzen(el.dataset.pfad, el.type === 'checkbox' ? el.checked : el.dataset.art === 'zahl' ? Number(el.value) : el.value, el);
    }),
    an(ort, 'change', '[data-wecker]', (e, el) => {
      const s_ = form.schritte[Number(el.dataset.wecker)];
      if (!s_) return;
      if (el.checked) s_.timer = { name: istObj(s_.timer) ? s_.timer.name || '' : '', minuten: s_.minuten ?? '' }; else delete s_.timer;
      veraendert();
    }),
    an(ort, 'change', '#er-backen', (e, el) => {
      form.mitOfen = el.checked;
      $('#er-ofen', ort).hidden = !el.checked;
      neuZeichnen(schritteOrt, schritteHtml());
      veraendert();
      aktualisieren();
      ansagen(el.checked ? 'Wird gebacken. Die Angaben zum Ofen stehen jetzt darunter.' : 'Ohne Backen. Die Angaben zum Ofen sind ausgeblendet.');
    }),
    an(ort, 'click', '[data-tag]', (e, b) => {
      const t = b.dataset.tag, an_ = !form.tags.includes(t);
      form.tags = an_ ? [...form.tags, t] : form.tags.filter((x) => x !== t);
      b.setAttribute('aria-pressed', String(an_));
      veraendert();
    }),
    an(ort, 'click', '[data-geraet]', (e, b) => {
      const g = b.dataset.geraet, an_ = !form.geraete.includes(g);
      form.geraete = an_ ? [...form.geraete, g] : form.geraete.filter((x) => x !== g);
      if (!an_) for (const s_ of form.schritte) if (Array.isArray(s_.geraete)) s_.geraete = s_.geraete.filter((x) => x !== g);
      b.setAttribute('aria-pressed', String(an_));
      geraeteZahl();
      veraendert();
    }),
    an(ort, 'click', '[data-sprung]', (e, b) => springen(b.dataset.sprung)),
    an(ort, 'change', '#er-foto-datei', (e, i) => { const f = i.files && i.files[0]; fotoNehmen(f).finally(() => { i.value = ''; }); }),
    an(ort, 'click', '[data-tun]', async (e, b) => {
      const tun = b.dataset.tun;
      if (b.getAttribute('aria-disabled') === 'true') {
        if (/^(zeile|schritt)-(hoch|runter)$/.test(tun)) return;
        if (tun !== 'speichern') melden('Mehr geht hier nicht – die Liste ist voll.');
        return;
      }
      const gi = Number(b.dataset.g), pi = Number(b.dataset.p), si = Number(b.dataset.s), ti = Number(b.dataset.i);
      if (tun === 'zeile-neu') {
        zutatWaehlen('Zutat hinzufügen', (id, neuAngelegt) => {
          form.zutaten[gi].posten.push({ z: id, m: '', k: neuerSchluessel(id) });
          const pNeu = form.zutaten[gi].posten.length - 1;
          zutatenNeu(fid(`zutaten.${gi}.posten.${pNeu}.m`));
          veraendert();
          ansagen(`${zutatName(id)} ${neuAngelegt ? 'angelegt und ' : ''}hinzugefügt. Gib jetzt die Menge ein.`);
        });
      } else if (tun === 'zutat-tauschen') {
        const p = form.zutaten[gi].posten[pi];
        zutatWaehlen(`Andere Zutat statt „${zutatName(p.z)}“`, (id) => {
          p.z = id;
          if (p.e && !(ZUTATEN[id] && ZUTATEN[id].mass && ZUTATEN[id].mass[p.e])) delete p.e;
          zutatenNeu(`er-zt-${gi}-${pi}`);
          veraendert();
          ansagen(`Jetzt: ${zutatName(id)}. Der Platzhalter {${p.k}} bleibt gleich.`);
        });
      } else if (tun === 'zeile-hoch' || tun === 'zeile-runter') {
        const liste = form.zutaten[gi].posten, j = tun === 'zeile-hoch' ? pi - 1 : pi + 1;
        if (j < 0 || j >= liste.length) return;
        tauschen(liste, pi, j);
        zutatenNeu(`er-zt-${gi}-${j}-${tun === 'zeile-hoch' ? 'hoch' : 'runter'}`);
        veraendert();
        ansagen(`${zutatName(liste[j].z)} steht jetzt an Stelle ${j + 1}.`);
      } else if (tun === 'zeile-weg') zeileEntfernen(gi, pi);
      else if (tun === 'gruppe-neu') {
        form.zutaten.push({ gruppe: '', posten: [] });
        const n = form.zutaten.length - 1;
        zutatenNeu(fid(`zutaten.${n}.gruppe`));
        veraendert();
        ansagen(`Gruppe ${n + 1} angelegt. Gib ihr einen Namen, zum Beispiel Füllung.`);
      } else if (tun === 'gruppe-weg') {
        const g = form.zutaten[gi];
        if (g.posten.length && !(await fragen({ titel: 'Gruppe entfernen?', text: `Gruppe ${gi + 1}${g.gruppe ? ` („${g.gruppe}“)` : ''} enthält ${g.posten.length === 1 ? 'eine Zutat' : `${g.posten.length} Zutaten`}. Sie werden mit entfernt.`, ja: 'Entfernen', gefahr: true }))) return;
        if (weg) return;
        form.zutaten.splice(gi, 1);
        zutatenNeu(`er-zt-neu-${Math.max(0, gi - 1)}`);
        veraendert();
        ansagen(`Gruppe ${gi + 1} entfernt.`);
      } else if (tun === 'schritt-neu') {
        const letzte = form.schritte[form.schritte.length - 1];
        form.schritte.push({ art: letzte ? 'vorbereiten' : 'vorbereiten', titel: '', text: '' });
        const n = form.schritte.length - 1;
        schritteNeu(fid(`schritte.${n}.art`));
        veraendert();
        ansagen(`Schritt ${n + 1} angelegt. Wähle die Art und beschreib, was zu tun ist.`);
      } else if (tun === 'schritt-hoch' || tun === 'schritt-runter') {
        const j = tun === 'schritt-hoch' ? si - 1 : si + 1;
        if (j < 0 || j >= form.schritte.length) return;
        tauschen(form.schritte, si, j);
        schritteNeu(`er-st-${j}-${tun === 'schritt-hoch' ? 'hoch' : 'runter'}`);
        veraendert();
        ansagen(`Der Schritt ist jetzt Schritt ${j + 1}.`);
      } else if (tun === 'schritt-weg') {
        const st = form.schritte[si];
        if ((txt(st.text).trim() || txt(st.tipp).trim()) && !(await fragen({ titel: 'Schritt entfernen?', text: `Schritt ${si + 1} und sein Text werden entfernt.`, ja: 'Entfernen', gefahr: true }))) return;
        if (weg) return;
        form.schritte.splice(si, 1);
        const n = form.schritte.length;
        schritteNeu(n ? `er-st-${Math.min(si, n - 1)}-weg` : 'er-schritt-neu');
        veraendert();
        ansagen(`Schritt ${si + 1} entfernt.`);
      } else if (tun === 'menge-einfuegen') mengeEinfuegen(si);
      else if (tun === 'tipp-neu') {
        form.omasTipps.push('');
        neuZeichnen(tippsOrt, tippsHtml(), fid(`omasTipps.${form.omasTipps.length - 1}`));
        veraendert();
      } else if (tun === 'tipp-weg') {
        form.omasTipps.splice(ti, 1);
        neuZeichnen(tippsOrt, tippsHtml(), form.omasTipps.length ? fid(`omasTipps.${Math.min(ti, form.omasTipps.length - 1)}`) : 'er-tipp-neu');
        veraendert(); ansagen(`Tipp ${ti + 1} entfernt.`);
      } else if (tun === 'panne-neu') {
        form.pannen.push({ problem: '', loesung: '' });
        neuZeichnen(pannenOrt, pannenHtml(), fid(`pannen.${form.pannen.length - 1}.problem`));
        veraendert();
      } else if (tun === 'panne-weg') {
        form.pannen.splice(ti, 1);
        neuZeichnen(pannenOrt, pannenHtml(), form.pannen.length ? fid(`pannen.${Math.min(ti, form.pannen.length - 1)}.problem`) : 'er-panne-neu');
        veraendert(); ansagen(`Panne ${ti + 1} entfernt.`);
      } else if (tun === 'foto-wahl') $('#er-foto-datei', ort).click();
      else if (tun === 'foto-weg') {
        if (fotoZustand === 'neu') { fotoNeu = null; fotoLoeschen(ENTWURF).catch(() => {}); }
        fotoZustand = fotoAlt ? 'weg' : 'bleibt';
        neuZeichnen(fotoOrt, fotoHtml(), 'er-foto-wahl');
        fotoMeldung('');
        veraendert();
        ansagen('Foto entfernt.');
      } else if (tun === 'speichern') speichern();
      else if (tun === 'verwerfen') {
        if (!(await fragen({ titel: 'Entwurf verwerfen?', text: bearbeitet ? 'Deine Änderungen gehen verloren. Das gespeicherte Rezept bleibt, wie es ist.' : 'Alles, was du hier eingetragen hast, geht verloren.', ja: 'Verwerfen', gefahr: true }))) return;
        if (weg) return;
        await entwurfWeg();
        melden('Der Entwurf ist verworfen.');
        gehe('eigene');
      } else if (tun === 'entwurf-neu') {
        await entwurfWeg();
        ansagen(bearbeitet ? 'Gespeicherter Stand geladen.' : 'Leeres Rezept.');
        gehe(`eigene/${bearbeitet || 'neu'}`, { ersetzen: true });
      }
    }),
  ];
  // Schreibmarke im Schritt-Text merken: „Menge einfügen“ setzt den Platzhalter genau dort ein.
  ab.push(an(ort, 'focusout', 'textarea[data-pfad$=".text"]', (e, el) => { el.dataset.marke = `${el.selectionStart},${el.selectionEnd}`; }));
  const beimVerlassen = () => { entwurfSichern(); sichern(); };
  window.addEventListener('pagehide', beimVerlassen);

  return {
    titel: bearbeitet ? `${titelName || 'Rezept'} bearbeiten` : 'Neues Rezept',
    aufraeumen: () => {
      ab.forEach((f) => f());
      window.removeEventListener('pagehide', beimVerlassen);
      clearTimeout(pruefUhr); clearTimeout(ansageUhr);
      entwurfSichern();
      weg = true;
      for (const d of [...dialoge]) d.schliessen('');
      if (vorschauUrl) URL.revokeObjectURL(vorschauUrl);
    },
  };
}
