// Einstellungen: alles, was sich in Krümelwerk einstellen lässt. Jede Änderung wirkt sofort und wird angesagt –
// einen Speichern-Knopf gibt es nicht. Die Ansicht wird nie ganz neu gezeichnet: Nach jeder Änderung (auch aus einer
// eingespielten Sicherung oder aus einem zweiten Fenster) gleicht abgleichen() nur die Bedienelemente an.
import { html, icon, an, $, $$, ansagen, melden, fragen, entprellen, bewegungErlaubt, stil } from '../kern/dom.js';
import { lesen, setzen, abonnieren, STANDARD, SICHERUNG_GRENZE, exportieren, importieren, allesLoeschen, speicherVerfuegbar } from '../kern/speicher.js';
import { themaErmitteln } from '../kern/einstellungen.js';
import { DIENSTE, erlauben, erlaubt, einwilligen } from '../kern/extern.js';
import { WECKTOENE, tonProbe } from '../teile/wecker.js';
import * as vorlesen from '../teile/vorlesen.js';
import { figur } from '../teile/kruemel.js';
import { REZEPTE } from '../daten/rezepte/index.js';
import { APP } from '../daten/app.js';
import { zahl } from '../rechnen/mengen.js';

const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const kopie = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));
const holen = (o, pfad) => pfad.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
const einst = (pfad) => holen(lesen('einstellungen') || {}, pfad);
const setze = (pfad, wert) => setzen(`einstellungen.${pfad}`, wert);
const idVon = (pfad) => `es-${pfad.replace(/\./g, '-')}`;
/** Für die Suche: klein, ohne Akzente, Umlaute und ihre Umschreibung gleich behandelt. */
const glatt = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
const komma = (w, stellen = 1) => (Math.round(w * 10 ** stellen) / 10 ** stellen).toFixed(stellen).replace('.', ',');
const ERKENNUNG = !!(window.SpeechRecognition || window.webkitSpeechRecognition);
const STIMME_AUTO = 'Stimme des Geräts (automatisch)';
const MEDIEN = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)'].map((m) => window.matchMedia(m));

const GRUPPEN = [
  { id: 'darstellung', name: 'Darstellung und Bedienung', icon: 'kontrast' },
  { id: 'ton', name: 'Ton und Wecker', icon: 'wecker' },
  { id: 'vorlesen', name: 'Vorlesen und Sprache', icon: 'laut' },
  { id: 'kueche', name: 'Küche', icon: 'ofen' },
  { id: 'kruemel', name: 'Krümel', icon: 'kochmuetze' },
  { id: 'dienste', name: 'Dienste außerhalb der App', icon: 'globus' },
  { id: 'daten', name: 'Meine Daten', icon: 'schloss' },
  { id: 'ueber', name: 'Hilfe und Rechtliches', icon: 'info' },
];

const THEMA_NAME = { hell: 'hell', dunkel: 'dunkel', kontrast: 'Kontrast' };
const WAHLEN = {
  thema: { legende: 'Farbthema', optionen: [
    { wert: 'auto', name: 'Automatisch', text: 'folgt deinem Gerät' },
    { wert: 'hell', name: 'Hell', text: 'Pergament und Tannengrün' },
    { wert: 'dunkel', name: 'Dunkel', text: 'Kerzenschein am Abend' },
    { wert: 'kontrast', name: 'Kontrast', text: 'Schwarz, Weiß und Gelb' },
  ] },
  schrift: { legende: 'Schrift', optionen: [
    { wert: 'standard', name: 'Standard', text: 'Inter – klar und modern' },
    { wert: 'lesbar', name: 'Gut lesbar', text: 'Atkinson Hyperlegible – jeder Buchstabe eindeutig' },
  ] },
  bewegung: { legende: 'Bewegung', optionen: [
    { wert: 'auto', name: 'Wie das System', text: '' },
    { wert: 'aus', name: 'Wenig Bewegung', text: 'keine Übergänge, kein Vorspann, kein Konfetti' },
    { wert: 'an', name: 'Mit Bewegung', text: 'auch wenn dein Gerät weniger wünscht' },
  ] },
  weckton: { legende: 'Weckton', optionen: Object.entries(WECKTOENE).map(([id, t]) => ({ wert: id, name: t.name, text: { glocke: 'klingelt wie ein alter Küchenwecker', gong: 'vier sanfte Töne, nacheinander', ofen: 'piept wie ein Backofen' }[id] || '' })) },
  ofen: { legende: 'Dein Ofen', optionen: [
    { wert: 'ober', name: 'Ober-/Unterhitze', text: 'ein Blech nach dem anderen' },
    { wert: 'umluft', name: 'Umluft', text: 'etwa 20 Grad weniger, mehrere Bleche gleichzeitig' },
    { wert: 'gas', name: 'Gasherd', text: 'Gasstufen statt Grad' },
  ] },
  grad: { legende: 'Temperatur in', optionen: [
    { wert: 'C', name: 'Grad Celsius (°C)', text: '' },
    { wert: 'F', name: 'Grad Fahrenheit (°F)', text: 'für Öfen aus den USA' },
  ] },
  blecheGleichzeitig: { legende: 'Bleche gleichzeitig bei Umluft', zahl: true, optionen: [1, 2, 3, 4].map((n) => ({ wert: String(n), name: n === 1 ? '1 Blech' : `${n} Bleche`, text: '' })) },
};

const REGLER = {
  schriftgroesse: { name: 'Schriftgröße', min: 90, max: 160, schritt: 10, faktor: 1, text: (w) => `${Math.round(w)} %`, worte: (w) => `${Math.round(w)} Prozent` },
  lautstaerke: { name: 'Lautstärke', min: 0, max: 100, schritt: 5, faktor: 100, text: (w) => `${Math.round(w * 100)} %`, worte: (w) => `${Math.round(w * 100)} Prozent`, links: 'leise', rechts: 'laut' },
  'vorlesen.tempo': { name: 'Tempo', min: 5, max: 20, schritt: 1, faktor: 10, text: (w) => `${komma(w)}-fach`, worte: (w) => (Math.abs(w - 1) < 0.05 ? 'normales Tempo' : `${komma(w)}-faches Tempo`), links: 'langsam', rechts: 'schnell' },
  'vorlesen.hoehe': { name: 'Tonhöhe', min: 0, max: 20, schritt: 1, faktor: 10, text: (w) => komma(w), worte: (w) => `${komma(w)}, ${w < 0.95 ? 'tiefer' : w > 1.05 ? 'höher' : 'normal'}`, links: 'tief', rechts: 'hoch' },
};

const SCHALTER = {
  grosseKnoepfe: { name: 'Große Knöpfe', text: 'Alle Knöpfe und Felder werden größer – leichter zu treffen, auch mit Teig an den Fingern.', an: 'Große Knöpfe sind an.', aus: 'Große Knöpfe sind aus.' },
  kuerzel: { name: 'Tastenkürzel', text: 'Einzelne Tasten als Abkürzung: ? öffnet die Hilfe, / springt zur Rezeptsuche, g und danach r, p, e, o oder f wechselt die Seite; im Backmodus V zum Vorlesen und W für den Wecker. Abschalten, wenn du mit Sprachsteuerung arbeitest oder die Kürzel dich stören. Tab, Enter, Esc und die Pfeiltasten funktionieren immer.', an: 'Tastenkürzel sind an.', aus: 'Tastenkürzel sind aus. Tab, Enter, Esc und die Pfeiltasten funktionieren weiter.' },
  vorspann: { name: 'Vorspann beim Start zeigen', text: 'Der kurze Auftakt mit dem Zimtstern läuft einmal je Sitzung – nur, wenn Bewegung erlaubt ist.', an: 'Der Vorspann läuft wieder beim Start.', aus: 'Kein Vorspann mehr beim Start.' },
  ton: { name: 'Töne abspielen', text: 'Weckerklingeln, Ticken und Probetöne.', an: 'Töne sind an.', aus: 'Töne sind aus. Ein Wecker zeigt sich dann nur noch im Bild und vibriert, wenn das Gerät es kann.' },
  ticken: { name: 'Leises Ticken', text: 'Tickt jede Sekunde, solange ein Wecker läuft.', an: 'Ticken ist an.', aus: 'Ticken ist aus.' },
  haptik: { name: 'Vibration', text: 'Das Handy vibriert, wenn ein Wecker klingelt.', an: 'Vibration ist an.', aus: 'Vibration ist aus.' },
  'vorlesen.auto': { name: 'Im Backmodus automatisch vorlesen', text: 'Jeder Schritt wird vorgelesen, sobald du weiterblätterst.', an: 'Im Backmodus wird jeder Schritt vorgelesen.', aus: 'Im Backmodus wird nur noch auf Wunsch vorgelesen.' },
  sprachbefehle: { name: 'Sprachbefehle im Backmodus', text: 'Sag „weiter“, „zurück“, „vorlesen“, „Wecker“ oder „stopp“, wenn du Teig an den Händen hast. Das Mikrofon geht erst im Backmodus an.', an: '', aus: 'Sprachbefehle sind aus.' },
  loeffel: { name: 'Kleine Mengen in Löffeln', text: 'Gewürze, Backpulver und Co. in Teelöffeln und Esslöffeln statt in Gramm – das Gramm steht klein daneben.', an: 'Kleine Mengen stehen in Teelöffeln und Esslöffeln.', aus: 'Alle Mengen stehen in Gramm.' },
  wachhalten: { name: 'Bildschirm beim Backen wach halten', text: 'Im Backmodus und solange ein Wecker läuft, geht der Bildschirm nicht aus.', an: 'Der Bildschirm bleibt beim Backen wach.', aus: 'Der Bildschirm darf beim Backen ausgehen.' },
  kruemel: { name: 'Krümel zeigen', text: 'Das Maskottchen unten rechts. Ohne Krümel kommen seine Hinweise als kurze Meldung.', an: 'Krümel ist wieder da.', aus: 'Krümel macht Pause. Seine Hinweise kommen als kurze Meldung.' },
  tipps: { name: 'Backtipps zeigen', text: 'Kleine Ratschläge von Krümel rund ums Backen.', an: 'Backtipps sind an.', aus: 'Backtipps sind aus.' },
};

/** Was „Meine Daten“ einzeln zurücksetzen kann. */
const ZURUECK = [
  { id: 'einstellungen', name: 'Nur die Einstellungen', text: 'Darstellung, Ton, Vorlesen, Küche und Krümel stehen wieder auf Anfang. Einwilligungen für fremde Dienste werden zurückgenommen.', pfade: ['einstellungen'] },
  { id: 'plan', name: 'Backplan und Einkaufsliste', text: 'Leert den Backplan mit Zeitplanung, die eigenen Posten auf der Einkaufsliste mit allen Häkchen und dem Vorrat, den gewählten Markt und die Adresse der Liefer-Demo.', pfade: ['plan', 'planung', 'liste', 'lieferdemo'] },
  { id: 'preise', name: 'Eigene Preise', text: 'Löscht alle Preise, die du eingetragen oder gescannt hast. Die Richtpreise der App bleiben.', pfade: ['preise'] },
  { id: 'tagebuch', name: 'Tagebuch und Orden', text: 'Löscht alle Einträge im Backtagebuch und die gesammelten Orden. Orden, die auf Lieblingsrezepten, Backplan, Gesundheitsprofil oder Familie beruhen, kommen beim nächsten Blick ins Tagebuch wieder.', pfade: ['tagebuch', 'orden'], gesehen: ['kitzeln', 'puderzucker'] },
  { id: 'familie', name: 'Familie', text: 'Löscht den Namen deiner Theke und alle Bestellungen – eingegangene und abgeschickte.', pfade: ['familie'] },
  { id: 'eigene', name: 'Eigene Rezepte', text: 'Löscht alle Rezepte und Zutaten, die du selbst angelegt hast, mit ihren Fotos und dem angefangenen Entwurf. Sie verschwinden auch aus Backplan und Lieblingsrezepten; im Backtagebuch bleibt der Name stehen. Das lässt sich nicht rückgängig machen – lade vorher eine Sicherung herunter, wenn du unsicher bist.', pfade: ['eigene'], endgueltig: true },
];

// Was eine eingespielte Sicherung enthalten darf: erlaubte Werte und Bereiche. Alles andere steht danach wieder auf Standard.
const ERLAUBT = {
  'einstellungen.thema': ['auto', 'hell', 'dunkel', 'kontrast'], 'einstellungen.schrift': ['standard', 'lesbar'], 'einstellungen.bewegung': ['auto', 'aus', 'an'],
  'einstellungen.ofen': ['ober', 'umluft', 'gas'], 'einstellungen.grad': ['C', 'F'], 'einstellungen.weckton': Object.keys(WECKTOENE),
};
const BEREICH = {
  'einstellungen.schriftgroesse': [90, 160], 'einstellungen.lautstaerke': [0, 1], 'einstellungen.blecheGleichzeitig': [1, 4],
  'einstellungen.knetMenge': [100, 10000], 'einstellungen.strompreis': [0, 5], 'einstellungen.vorlesen.tempo': [0.5, 2], 'einstellungen.vorlesen.hoehe': [0, 2],
};
/** Legt die Form von STANDARD über eine Sicherung: falsche Typen und unmögliche Werte fallen auf den Standard zurück (z zählt mit). */
function bereinigen(std, w, pfad, z) {
  if (Array.isArray(std)) { if (Array.isArray(w)) return w; z.n++; return kopie(std); }
  if (std === null) { if (w === null || istObjekt(w)) return w; z.n++; return null; }
  if (istObjekt(std)) {
    if (!istObjekt(w)) { z.n++; return kopie(std); }
    const aus = { ...w };
    for (const k of Object.keys(std)) if (k in w) aus[k] = bereinigen(std[k], w[k], pfad ? `${pfad}.${k}` : k, z);
    return aus;
  }
  if (typeof w !== typeof std || (typeof w === 'number' && !Number.isFinite(w))) { z.n++; return std; }
  const b = BEREICH[pfad];
  if (b && (w < b[0] || w > b[1])) { z.n++; return Math.min(b[1], Math.max(b[0], w)); }
  const e = ERLAUBT[pfad];
  if (e && !e.includes(w)) { z.n++; return std; }
  return w;
}

/** Hält ein Element beim Umschalten an derselben Stelle im Bild – größere Schrift oder andere Knöpfe verschieben sonst die Seite. */
function festhalten(el, fn) {
  const vor = el && el.isConnected ? el.getBoundingClientRect().top : null;
  fn();
  if (vor === null || !el.isConnected) return;
  const nach = el.getBoundingClientRect().top;
  if (Math.abs(nach - vor) > 1) window.scrollBy({ top: nach - vor, behavior: 'instant' });
}

const datumText = (wert) => {
  const d = new Date(wert);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
};
const heuteText = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ───────── Bausteine der Seite ─────────

/** nachher: html`` unter dem Schalter, außerhalb des Labels (etwa ein Link) */
function schalterHtml(pfad, { zusatz = '', such = '', nachher = '' } = {}) {
  const s = SCHALTER[pfad], id = idVon(pfad);
  const beschreibung = [`${id}-t`, zusatz ? `${id}-z` : ''].filter(Boolean).join(' ');
  return html`<div class="es-zeile" data-such="${glatt(`${s.name} ${s.text} ${zusatz} ${such}`)}">
    <label class="schalter es-schalter" for="${id}">
      <span class="schalter-text"><span class="es-name" id="${id}-n">${s.name}</span><small id="${id}-t">${s.text}</small>${zusatz ? html`<small class="es-zusatz" id="${id}-z">${icon('info')} ${zusatz}</small>` : ''}</span>
      <input type="checkbox" role="switch" id="${id}" data-schalter="${pfad}" aria-labelledby="${id}-n" aria-describedby="${beschreibung}"${einst(pfad) ? html` checked` : ''}>
    </label>${nachher}</div>`;
}

function wahlHtml(pfad, { text = '', klasse = '', option = null, vor = '', such = '' } = {}) {
  const w = WAHLEN[pfad], id = idVon(pfad), jetzt = String(einst(pfad));
  return html`<fieldset class="es-zeile es-wahl ${klasse}" id="${id}" data-such="${glatt(`${w.legende} ${text} ${w.optionen.map((o) => `${o.name} ${o.text}`).join(' ')} ${such}`)}"${text ? html` aria-describedby="${id}-t"` : ''}>
    <legend class="es-name">${w.legende}</legend>
    ${text ? html`<p class="es-hilfe" id="${id}-t">${text}</p>` : ''}
    <div class="es-optionen">${w.optionen.map((o) => {
      const knopf = html`<label class="es-option">
        <input type="radio" name="${id}" value="${o.wert}" data-wahl="${pfad}"${w.zahl ? html` data-typ="zahl"` : ''}${jetzt === o.wert ? html` checked` : ''}>
        ${option ? option(o) : ''}
        <span class="es-option-text"><span class="es-option-name">${o.name}</span><small id="${id}-${o.wert}-t">${o.text}</small></span>
      </label>`;
      return vor ? vor(o, knopf) : knopf;
    })}</div>
  </fieldset>`;
}

function reglerHtml(pfad, { text = '', knoepfe = false, such = '' } = {}) {
  const r = REGLER[pfad], id = idVon(pfad);
  const w = Number(einst(pfad));
  const wert = Math.round((Number.isFinite(w) ? w : holen(STANDARD.einstellungen, pfad)) * r.faktor);
  const regler = html`<input type="range" class="regler es-regler-feld" id="${id}" min="${r.min}" max="${r.max}" step="${r.schritt}" value="${wert}" data-regler="${pfad}" aria-valuetext="${r.worte(wert / r.faktor)}"${text ? html` aria-describedby="${id}-t"` : ''}>`;
  return html`<div class="es-zeile es-regler" data-such="${glatt(`${r.name} ${text} ${such}`)}">
    <div class="es-regler-kopf"><label class="es-name" for="${id}">${r.name}</label><output class="es-wert" id="${id}-o" for="${id}" aria-hidden="true">${r.text(wert / r.faktor)}</output></div>
    ${text ? html`<p class="es-hilfe" id="${id}-t">${text}</p>` : ''}
    <div class="es-regler-zeile">
      ${knoepfe ? html`<button type="button" class="knopf knopf--rund es-a" data-schrift="-10" aria-label="Schrift kleiner"><span aria-hidden="true">A−</span></button>` : ''}
      <div class="es-regler-mitte">${regler}${r.links ? html`<div class="es-skala" aria-hidden="true"><span>${r.links}</span><span>${r.rechts}</span></div>` : ''}</div>
      ${knoepfe ? html`<button type="button" class="knopf knopf--rund es-a es-a--gross" data-schrift="10" aria-label="Schrift größer"><span aria-hidden="true">A+</span></button>` : ''}
    </div>
  </div>`;
}

const kachel = (t) => html`<span class="es-kachel es-kachel--${t}"><i class="es-k-kopf"></i><i class="es-k-text"></i><i class="es-k-text es-k-kurz"></i><i class="es-k-knopf"></i></span>`;
const vorschau = (o) => html`<span class="es-vorschau${o.wert === 'auto' ? ' es-vorschau--auto' : ''}" aria-hidden="true">${o.wert === 'auto' ? html`${kachel('hell')}${kachel('dunkel')}` : kachel(o.wert)}</span>`;
const probe = (o) => html`<span class="es-probe es-probe--${o.wert}" aria-hidden="true">Il1 O0 · 250 g Zimt</span>`;

function gruppeHtml(g, inhalt, einleitung = '') {
  return html`<section class="es-gruppe" id="es-g-${g.id}" data-gruppe="${g.id}" data-name="${glatt(g.name)}" aria-labelledby="es-h-${g.id}">
    <h2 class="es-gruppe-titel" id="es-h-${g.id}" tabindex="-1"><span class="es-gruppe-symbol">${icon(g.icon)}</span>${g.name}</h2>
    ${einleitung ? html`<p class="es-einleitung">${einleitung}</p>` : ''}
    <div class="es-karte">${inhalt}</div>
  </section>`;
}

function darstellungHtml() {
  return html`
    ${wahlHtml('thema', { klasse: 'es-wahl--karten es-wahl--themen', option: vorschau, such: 'farbe dunkelmodus nachtmodus hell dunkel kontrast thema aussehen' })}
    ${wahlHtml('schrift', { klasse: 'es-wahl--karten es-wahl--schrift', option: probe, text: 'Atkinson Hyperlegible wurde für Menschen mit Sehschwäche entwickelt: Buchstaben wie I, l und 1 sind klar zu unterscheiden.', such: 'schriftart lesbarkeit legasthenie sehschwaeche' })}
    ${reglerHtml('schriftgroesse', { knoepfe: true, text: 'Wirkt sofort auf die ganze App. Bei 160 % passt immer noch alles aufs Handy.', such: 'gross klein text zoom lupe' })}
    ${schalterHtml('grosseKnoepfe', { such: 'tasten zielgroesse motorik finger' })}
    ${schalterHtml('kuerzel', { such: 'tastatur tastenkombination abkuerzung shortcut hotkey sprachsteuerung spracheingabe bedienung fragezeichen schraegstrich', nachher: html`<p class="es-hilfe es-mehr"><a href="#/hilfe">Alle Tastenkürzel in der Hilfe</a></p>` })}
    ${wahlHtml('bewegung', { text: 'Bewegung heißt: sanfte Übergänge, der Vorspann, Konfetti und Puderzucker. Wem davon schwindlig wird, stellt auf „Wenig Bewegung“ – alles funktioniert genauso.', such: 'animation schwindel reduzieren' })}
    ${schalterHtml('vorspann', { such: 'intro start animation zimtstern' })}`;
}

function tonHtml() {
  const vibriert = typeof navigator.vibrate === 'function';
  return html`
    ${schalterHtml('ton', { such: 'laut stumm klingeln ton' })}
    ${reglerHtml('lautstaerke', { text: 'Gilt für Wecker, Ticken und Probetöne – und nur, solange Töne an sind.', such: 'leise laut volumen' })}
    ${wahlHtml('weckton', { klasse: 'es-wahl--toene', text: 'Ein Ton erklingt nur, wenn du auf „Probe hören“ tippst.', such: 'klingelton alarm wecker glocke gong',
      vor: (o, knopf) => html`<div class="es-ton">${knopf}<button type="button" class="knopf knopf--klein es-probeknopf" data-probe="${o.wert}" aria-label="Probe hören: ${o.name}">${icon('laut')} Probe hören</button></div>` })}
    ${schalterHtml('ticken', { such: 'tick sekunde wecker' })}
    ${schalterHtml('haptik', { zusatz: vibriert ? '' : 'Dieses Gerät oder dieser Browser kann nicht vibrieren. Die Einstellung gilt, sobald du Krümelwerk auf einem Handy öffnest, das es kann.', such: 'vibrieren handy brummen' })}`;
}

function vorlesenHtml() {
  const geht = vorlesen.verfuegbar();
  const sr = SCHALTER.sprachbefehle;
  const sprachZusatz = ERKENNUNG ? DIENSTE.sprache.wozu : 'Dieser Browser bringt keine Spracherkennung mit – deshalb bleibt der Schalter aus. In Edge, Chrome und Safari gibt es sie.';
  return html`
    ${geht ? '' : html`<div class="hinweis hinweis--achtung es-zeile" data-such="vorlesen stimme">${icon('warnung')}<div><p><strong>Vorlesen geht in diesem Browser nicht.</strong> Er bringt keine Sprachausgabe mit. Die Einstellungen hier gelten, sobald du Krümelwerk in einem Browser öffnest, der vorlesen kann.</p></div></div>`}
    <div class="es-zeile" data-such="${glatt('stimme vorlesen sprache sprecher deutsch voice online server automatisch geraet')}">
      <label class="es-name" for="es-stimme">Stimme</label>
      <p class="es-hilfe" id="es-stimme-t">Ohne eigene Wahl liest immer eine Stimme deines Geräts – dabei verlässt kein Text das Gerät. Eine Online-Stimme rechnet der Hersteller deines Browsers auf seinen Servern; dafür geht der vorgelesene Text dorthin, und Krümelwerk fragt vorher um Erlaubnis.</p>
      <select class="auswahl es-stimme" id="es-stimme" aria-describedby="es-stimme-t es-stimme-z"${geht ? '' : html` disabled`}><option value="">${STIMME_AUTO}</option></select>
      <p class="es-hilfe es-stimme-zusatz" id="es-stimme-z">${geht ? 'Stimmen werden geladen …' : ''}</p>
    </div>
    ${reglerHtml('vorlesen.tempo', { such: 'geschwindigkeit schnell langsam vorlesen' })}
    ${reglerHtml('vorlesen.hoehe', { such: 'tonhoehe tief hoch stimme vorlesen' })}
    <div class="es-zeile es-zeile--knopf" data-such="${glatt('probe hören vorlesen stimme test')}">
      <button type="button" class="knopf" data-tun="sprechprobe" aria-pressed="false"${geht ? '' : html` disabled`}>${icon('laut')} Probe hören</button>
      <p class="es-hilfe">Krümel liest einen kurzen Satz mit diesen Einstellungen vor. Nochmal tippen hält an.</p>
    </div>
    ${schalterHtml('vorlesen.auto', { such: 'backmodus automatisch vorlesen' })}
    <div class="es-zeile" data-such="${glatt(`${sr.name} ${sr.text} ${sprachZusatz} mikrofon sprache spracherkennung befehle`)}">
      <label class="schalter es-schalter" for="es-sprachbefehle">
        <span class="schalter-text"><span class="es-name" id="es-sprachbefehle-n">${sr.name}</span><small id="es-sprachbefehle-t">${sr.text}</small>
          <small class="es-zusatz" id="es-sprachbefehle-z">${icon(ERKENNUNG ? 'info' : 'warnung')} ${sprachZusatz}${ERKENNUNG ? ' Deshalb fragt Krümelwerk vorher um Erlaubnis.' : ''}</small></span>
        <input type="checkbox" role="switch" id="es-sprachbefehle" data-schalter="sprachbefehle" aria-labelledby="es-sprachbefehle-n" aria-describedby="es-sprachbefehle-t es-sprachbefehle-z"${ERKENNUNG && einst('sprachbefehle') ? html` checked` : ''}${ERKENNUNG ? '' : html` disabled`}>
      </label></div>`;
}

function kuecheHtml() {
  const knet = Number(einst('knetMenge')) || STANDARD.einstellungen.knetMenge;
  const strom = Number(einst('strompreis'));
  return html`
    ${wahlHtml('ofen', { such: 'backofen ober unterhitze umluft heissluft gas' })}
    ${wahlHtml('grad', { klasse: 'es-wahl--reihe', such: 'celsius fahrenheit temperatur einheit' })}
    ${wahlHtml('blecheGleichzeitig', { klasse: 'es-wahl--reihe es-wahl--bleche', text: 'Umluft verteilt die Hitze, deshalb passen mehrere Bleche übereinander. Bei Ober-/Unterhitze und Gas backt immer ein Blech nach dem anderen – dann ist diese Wahl gesperrt.', such: 'blech backblech mehrere' })}
    <div class="es-zeile" data-such="${glatt('fassungsvermoegen schuessel ruehrschuessel kuechenmaschine knetmenge teig mehl portionen')}">
      <label class="es-name" for="es-knet">Fassungsvermögen deiner Schüssel</label>
      <p class="es-hilfe" id="es-knet-t">So viel Mehl schaffen Schüssel oder Küchenmaschine auf einmal. Bei größeren Mengen teilt Krümelwerk den Teig in Portionen.</p>
      <div class="es-einheit"><input class="eingabe es-zahlfeld" id="es-knet" type="text" inputmode="numeric" autocomplete="off" value="${knet}" aria-describedby="es-knet-t es-knet-f"><span aria-hidden="true">g Mehl</span></div>
      <p class="feld-fehler" id="es-knet-f" hidden></p>
      <div class="chips es-schnell" role="group" aria-label="Schnellwahl Fassungsvermögen">
        ${[[500, 'Schüssel und Handrührgerät'], [1000, 'Küchenmaschine'], [2000, 'Große Küchenmaschine']].map(([g, n]) => html`<button type="button" class="chip" data-knet="${g}" aria-pressed="${knet === g}">${n} · ${zahl(g)} g</button>`)}
      </div>
    </div>
    <div class="es-zeile" data-such="${glatt('strompreis strom kosten kwh euro energie')}">
      <label class="es-name" for="es-strom">Strompreis</label>
      <p class="es-hilfe" id="es-strom-t">Der Arbeitspreis von deiner Stromrechnung. Damit rechnet Krümelwerk, was das Backen an Strom kostet.</p>
      <div class="es-einheit"><input class="eingabe es-zahlfeld" id="es-strom" type="text" inputmode="decimal" autocomplete="off" value="${Number.isFinite(strom) ? strom.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) : ''}" aria-describedby="es-strom-t es-strom-f"><span aria-hidden="true">€ je kWh</span></div>
      <p class="feld-fehler" id="es-strom-f" hidden></p>
    </div>
    ${schalterHtml('loeffel', { such: 'teeloeffel essloeffel tl el gramm mengen' })}
    ${schalterHtml('wachhalten', { zusatz: 'wakeLock' in navigator ? '' : 'Dieser Browser kann den Bildschirm nicht wach halten. Stell die Bildschirmzeit beim Backen notfalls selbst länger ein.', such: 'display bildschirm sperre wach' })}`;
}

function kruemelHtml() {
  return html`<div class="es-kruemel">
      <div class="es-kruemel-figur" data-stimmung="ruhig" aria-hidden="true">${figur()}</div>
      <div class="es-kruemel-schalter">${schalterHtml('kruemel', { such: 'maskottchen figur helfer' })}${schalterHtml('tipps', { such: 'ratschlaege tipps hinweise' })}</div>
    </div>`;
}

function diensteHtml() {
  return html`${Object.entries(DIENSTE).map(([g, d]) => html`<div class="es-zeile es-dienst" data-such="${glatt(`${d.name} ${d.wozu} ${d.anbieter.map((a) => `${a.name} ${a.zweck} ${a.ort}`).join(' ')} einwilligung datenschutz extern`)}">
      <label class="schalter es-schalter" for="es-ext-${g}">
        <span class="schalter-text"><span class="es-name" id="es-ext-${g}-n">${d.name}</span><small id="es-ext-${g}-t">${d.wozu}</small></span>
        <input type="checkbox" role="switch" id="es-ext-${g}" data-extern="${g}" aria-labelledby="es-ext-${g}-n" aria-describedby="es-ext-${g}-t es-ext-${g}-a"${einst(`extern.${g}`) === true ? html` checked` : ''}>
      </label>
      <div class="es-anbieter" id="es-ext-${g}-a"><p class="es-anbieter-titel">Dann geht eine Anfrage an:</p>
        <ul>${d.anbieter.map((a) => html`<li><strong>${a.name}</strong> – ${a.zweck} <span class="leise">(${a.ort})</span></li>`)}</ul></div>
    </div>`)}
    <p class="es-zeile es-fuss klein leise" data-such="${glatt('ip adresse server datenschutz')}">Bei jeder Anfrage erfährt der Anbieter technisch bedingt deine IP-Adresse. Krümelwerk selbst speichert nichts auf einem Server. Vorgabe ist bei allen ${['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs'][Object.keys(DIENSTE).length] || Object.keys(DIENSTE).length}: aus.</p>`;
}

function datenHtml() {
  return html`
    <div class="es-zeile" data-such="${glatt('speicher localstorage browser groesse daten privat')}">
      <p>Alles, was du einstellst und einträgst, liegt nur in diesem Browser auf diesem Gerät (im „lokalen Speicher“ des Browsers). Es gibt kein Konto und keinen Server. Auf einem anderen Gerät fängst du neu an – oder du nimmst eine Sicherung mit.</p>
      <p class="es-belegt"><span class="es-name">Belegt:</span> <span id="es-groesse" class="zahl"></span></p>
      <div class="hinweis hinweis--achtung" id="es-kein-speicher"${speicherVerfuegbar() ? html` hidden` : ''}>${icon('warnung')}<div><p><strong>Dieser Browser lässt gerade nichts speichern</strong> – zum Beispiel im privaten Fenster. Deine Einstellungen gelten nur, bis du die Seite schließt. Lade dir am besten eine Sicherung herunter.</p></div></div>
    </div>
    <div class="es-zeile es-sicherung" data-such="${glatt('sicherung backup export import herunterladen einspielen datei umzug geraet')}">
      <h3 class="es-name es-unter">Sicherung</h3>
      <p class="es-hilfe">Eine Datei mit allem – auch mit deinen eigenen Rezepten und ihren Fotos –, zum Aufbewahren oder um auf ein anderes Gerät umzuziehen.</p>
      <div class="es-knoepfe">
        <button type="button" class="knopf" data-tun="sichern">${icon('herunter')} Sicherung herunterladen</button>
        <button type="button" class="knopf" data-tun="einspielen" aria-describedby="es-einspielen-t">${icon('hoch')} Sicherung einspielen</button>
        <input type="file" id="es-datei" class="nur-vorlesen" accept=".json,application/json" tabindex="-1" aria-hidden="true">
      </div>
      <p class="es-hilfe" id="es-einspielen-t">Beim Einspielen fragt Krümelwerk vorher nach. Eine kaputte oder fremde Datei verändert nichts.</p>
      <div class="hinweis hinweis--nein" id="es-import-fehler" hidden>${icon('warnung')}<div><p></p></div></div>
    </div>
    <div class="es-zeile" data-such="${glatt(`zuruecksetzen loeschen ${ZURUECK.map((z) => z.name).join(' ')}`)}">
      <h3 class="es-name es-unter">Einzeln zurücksetzen</h3>
      <ul class="es-zurueck" role="list">${ZURUECK.map((z) => html`<li><div><p class="es-zurueck-name">${z.name}</p><p class="es-hilfe" id="es-zr-${z.id}-t">${z.text}</p></div>
        <button type="button" class="knopf knopf--klein knopf--gefahr" data-zuruecksetzen="${z.id}" aria-describedby="es-zr-${z.id}-t">${icon(z.endgueltig ? 'muell' : 'verlauf')} ${z.endgueltig ? 'Löschen' : 'Zurücksetzen'}<span class="nur-vorlesen">: ${z.name}</span></button></li>`)}</ul>
    </div>
    <div class="es-zeile es-gefahrzone" data-such="${glatt('alles loeschen zuruecksetzen neu anfangen')}">
      <h3 class="es-name es-unter">Alles löschen</h3>
      <p class="es-hilfe" id="es-alles-t">Löscht wirklich alles aus diesem Browser: Einstellungen, Backplan, Einkaufsliste, Preise, eigene Rezepte mit Fotos, Tagebuch, Orden, Wecker und Bestellungen. Danach ist Krümelwerk wie am ersten Tag.</p>
      <button type="button" class="knopf knopf--gefahr" data-tun="alles" aria-describedby="es-alles-t">${icon('muell')} Alles löschen</button>
    </div>
    <p class="es-zeile klein" data-such="${glatt('backtagebuch tagebuch orden')}">${icon('buch')} Was du gebacken hast und welche Orden du gesammelt hast, steht im <a href="#/tagebuch">Backtagebuch</a>.</p>`;
}

function ueberHtml() {
  const links = [['hilfe', 'Hilfe und Tastenkürzel'], ['barrierefreiheit', 'Erklärung zur Barrierefreiheit'], ['datenschutz', 'Datenschutzerklärung'], ['impressum', 'Impressum'], ['bildnachweise', 'Bildnachweise']];
  return html`<div class="es-zeile" data-such="${glatt('version stand hilfe barrierefreiheit datenschutz impressum bildnachweise rechtliches')}">
    <p><strong>${APP.name} – ${APP.unterzeile}</strong><br><span class="leise">Version ${APP.version} · Stand ${APP.standText} · ${REZEPTE.length} Rezepte</span></p>
    <ul class="es-links" role="list">${links.map(([pfad, name]) => html`<li><a href="#/${pfad}">${name}</a></li>`)}</ul>
  </div>`;
}

// ───────── Ansicht ─────────

export async function zeigen(ort, { frage = {} } = {}) {
  await Promise.all([stil('einstellungen'), stil('kruemel')]);

  ort.innerHTML = html`<div class="huelle es">
    <header class="es-kopf">
      <p class="vorzeile">Einstellungen</p>
      <h1 tabindex="-1">Deine Werkstatt, wie du sie magst</h1>
      <p class="es-einleitung es-einleitung--kopf">Jede Änderung wirkt sofort und bleibt in diesem Browser gespeichert – einen Speichern-Knopf brauchst du nicht.</p>
    </header>
    <div class="es-spalten">
      <div class="es-seite">
        <div class="es-suche" role="search">
          <label class="es-such-label" for="es-such">Einstellung finden</label>
          <div class="suche">${icon('suche')}<input class="eingabe" id="es-such" type="search" autocomplete="off" spellcheck="false" placeholder="z. B. Schrift" aria-describedby="es-treffer"></div>
          <p class="es-treffer" id="es-treffer" aria-live="polite"></p>
        </div>
        <nav class="es-nav" aria-label="Bereiche der Einstellungen">
          <ul class="chips chips--rollen es-nav-liste" role="list">${GRUPPEN.map((g) => html`<li><a class="chip es-nav-link" href="#/einstellungen?zu=${g.id}" data-zu="${g.id}">${icon(g.icon)} ${g.name}</a></li>`)}</ul>
        </nav>
      </div>
      <div class="es-haupt">
        <div class="leer es-nichts" id="es-nichts" hidden>${icon('lupe')}<h2>Dazu gibt es keine Einstellung</h2><p>Versuch es mit einem anderen Wort – oder stöbere in den Bereichen.</p><button type="button" class="knopf knopf--haupt" data-tun="such-leeren">Alle Einstellungen zeigen</button></div>
        ${gruppeHtml(GRUPPEN[0], darstellungHtml())}
        ${gruppeHtml(GRUPPEN[1], tonHtml())}
        ${gruppeHtml(GRUPPEN[2], vorlesenHtml(), 'Krümelwerk liest Rezepte und Schritte mit der Sprachausgabe deines Geräts vor.')}
        ${gruppeHtml(GRUPPEN[3], kuecheHtml(), 'Danach richten sich Temperaturen, Backzeiten, Bleche, Mengenangaben und Stromkosten in allen Rezepten.')}
        ${gruppeHtml(GRUPPEN[4], kruemelHtml())}
        ${gruppeHtml(GRUPPEN[5], diensteHtml(), html`Ohne deine Einwilligung schickt Krümelwerk keine einzige Anfrage an fremde Server. Hier siehst du, welche Daten an wen gehen würden, und kannst jede Einwilligung jederzeit geben oder zurücknehmen. Mehr dazu in der <a href="#/datenschutz">Datenschutzerklärung</a>.`)}
        ${gruppeHtml(GRUPPEN[6], datenHtml())}
        ${gruppeHtml(GRUPPEN[7], ueberHtml())}
      </div>
    </div>
  </div>`;

  const such = $('#es-such', ort), treffer = $('#es-treffer', ort), nichts = $('#es-nichts', ort);
  const knet = $('#es-knet', ort), strom = $('#es-strom', ort), stimme = $('#es-stimme', ort);

  // ───── Anzeige an den Zustand angleichen (nach jeder Änderung, Import, Zurücksetzen, zweitem Fenster) ─────
  function reglerAnzeigen(i) {
    const r = REGLER[i.dataset.regler];
    const w = Number(i.value) / r.faktor;
    const o = $(`#${i.id}-o`, ort);
    if (o) o.textContent = r.text(w);
    i.setAttribute('aria-valuetext', r.worte(w));
  }
  function abgleichen() {
    const e = lesen('einstellungen') || {};
    for (const i of $$('[data-schalter]', ort)) i.checked = i.dataset.schalter === 'sprachbefehle' ? ERKENNUNG && e.sprachbefehle === true : !!holen(e, i.dataset.schalter);
    for (const i of $$('[data-wahl]', ort)) i.checked = String(holen(e, i.dataset.wahl)) === i.value;
    for (const i of $$('[data-regler]', ort)) {
      const r = REGLER[i.dataset.regler];
      const w = Number(holen(e, i.dataset.regler));
      const soll = String(Math.round((Number.isFinite(w) ? w : holen(STANDARD.einstellungen, i.dataset.regler)) * r.faktor));
      if (i.value !== soll) i.value = soll;
      reglerAnzeigen(i);
    }
    for (const i of $$('[data-extern]', ort)) i.checked = !!(e.extern && e.extern[i.dataset.extern] === true);
    $('#es-lautstaerke', ort).disabled = e.ton === false;
    $('#es-blecheGleichzeitig', ort).disabled = e.ofen !== 'umluft';
    const gross = Number(e.schriftgroesse) || 100;
    for (const b of $$('[data-schrift]', ort)) b.setAttribute('aria-disabled', String(Number(b.dataset.schrift) < 0 ? gross <= REGLER.schriftgroesse.min : gross >= REGLER.schriftgroesse.max));
    $('#es-thema-auto-t', ort).textContent = `folgt deinem Gerät – gerade ${THEMA_NAME[themaErmitteln({ ...e, thema: 'auto' })]}`;
    $('#es-bewegung-auto-t', ort).textContent = MEDIEN[2].matches ? 'dein Gerät wünscht gerade wenig Bewegung' : 'dein Gerät hat nichts gegen Bewegung';
    if (document.activeElement !== knet) { knet.value = String(Number(e.knetMenge) || STANDARD.einstellungen.knetMenge); feldFehler(knet, ''); }
    for (const b of $$('[data-knet]', ort)) b.setAttribute('aria-pressed', String(Number(b.dataset.knet) === Number(e.knetMenge)));
    if (document.activeElement !== strom) { const s = Number(e.strompreis); strom.value = Number.isFinite(s) ? s.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) : ''; feldFehler(strom, ''); }
    stimmeWaehlen();
  }
  function feldFehler(feld, text) {
    const f = $(`#${feld.id}-f`, ort);
    feld.setAttribute('aria-invalid', String(!!text));
    if (f) { f.textContent = text; f.hidden = !text; }
  }

  // ───── Stimmen ─────
  let stimmenListe = [];
  function stimmeWaehlen() {
    const soll = einst('vorlesen.stimme') || '';
    if (soll && ![...stimme.options].some((o) => o.value === soll)) stimme.append(new Option(`${soll} (auf diesem Gerät nicht vorhanden)`, soll));
    stimme.value = soll;
  }
  function stimmenZeigen(liste) {
    if (!vorlesen.verfuegbar()) return;
    stimmenListe = liste;
    const lokal = liste.filter((s) => !vorlesen.istOnline(s)), online = liste.filter((s) => vorlesen.istOnline(s));
    stimme.innerHTML = html`<option value="">${STIMME_AUTO}</option>
      ${lokal.length ? html`<optgroup label="Auf diesem Gerät">${lokal.map((s) => html`<option value="${s.name}">${s.name}</option>`)}</optgroup>` : ''}
      ${online.length ? html`<optgroup label="Online – der Text geht an den Browser-Hersteller">${online.map((s) => html`<option value="${s.name}">${s.name} (online)</option>`)}</optgroup>` : ''}`;
    stimmeWaehlen();
    const zusatz = $('#es-stimme-z', ort);
    if (!liste.length) zusatz.textContent = 'Auf diesem Gerät ist keine deutsche Stimme installiert. Vorgelesen wird dann mit der Standardstimme – oft mit fremdem Akzent. Deutsche Stimmen lassen sich in den Sprach- oder Bedienungshilfe-Einstellungen des Geräts nachinstallieren.';
    else if (!lokal.length) zusatz.textContent = `Dieses Gerät bringt nur ${online.length === 1 ? 'eine Online-Stimme' : 'Online-Stimmen'} mit. Bevor Krümelwerk damit vorliest, fragt es, ob der Text dafür an den Hersteller deines Browsers gehen darf.`;
    else zusatz.textContent = `${lokal.length === 1 ? 'Eine deutsche Stimme' : `${lokal.length} deutsche Stimmen`} auf diesem Gerät${online.length ? `, dazu ${online.length === 1 ? 'eine Online-Stimme' : `${online.length} Online-Stimmen`} (mit dem Zusatz „online“)` : ''}.`;
  }
  const stimmenNeu = () => stimmenZeigen(vorlesen.stimmen('de'));
  if (vorlesen.verfuegbar()) {
    vorlesen.stimmenLaden().then((l) => { if (ort.contains(stimme)) stimmenZeigen(l); });
    window.speechSynthesis.addEventListener('voiceschanged', stimmenNeu);
  }

  // ───── Belegter Speicher ─────
  function groesseZeigen() {
    let bytes = 0;
    try { bytes = new Blob([JSON.stringify(lesen())]).size; } catch { /* egal */ }
    const kb = bytes / 1024;
    $('#es-groesse', ort).textContent = `${kb < 10 ? zahl(kb, 1) : zahl(Math.round(kb))} KB – Platz ist für etwa 5.000 KB`;
    $('#es-kein-speicher', ort).hidden = speicherVerfuegbar();
  }
  groesseZeigen();

  // ───── Suche ─────
  function suchen(text) {
    const worte = glatt(text).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const g of $$('.es-gruppe', ort)) {
      const ganzeGruppe = worte.length && worte.every((w) => g.dataset.name.includes(w));
      let m = 0;
      for (const z of $$('.es-zeile', g)) {
        const ok = !worte.length || ganzeGruppe || worte.every((w) => (z.dataset.such || '').includes(w));
        z.hidden = !ok;
        if (ok) m++;
      }
      g.hidden = worte.length > 0 && m === 0;
      n += m;
    }
    ort.querySelector('.es').classList.toggle('es--sucht', worte.length > 0);
    nichts.hidden = !worte.length || n > 0;
    treffer.textContent = !worte.length ? '' : n ? `${n === 1 ? '1 Einstellung' : `${n} Einstellungen`} gefunden` : 'Nichts gefunden';
  }

  // ───── Sprungleiste ─────
  function markieren(id) {
    for (const a of $$('[data-zu]', ort)) { if (a.dataset.zu === id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }
  }
  function springen(id, { fokus = true } = {}) {
    const g = $(`#es-g-${id}`, ort);
    if (!g) return;
    if (such.value) { such.value = ''; suchen(''); }
    g.scrollIntoView({ block: 'start', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
    if (fokus) $('h2', g).focus({ preventScroll: true });
    markieren(id);
  }
  let beobachter = null;
  if ('IntersectionObserver' in window) {
    const sichtbar = new Map();
    beobachter = new IntersectionObserver((eintraege) => {
      for (const x of eintraege) sichtbar.set(x.target.dataset.gruppe, x.isIntersecting);
      const erste = GRUPPEN.find((g) => sichtbar.get(g.id));
      if (erste) markieren(erste.id);
    }, { rootMargin: '-90px 0px -55% 0px' });
    for (const g of $$('.es-gruppe', ort)) beobachter.observe(g);
  }

  // ───── Daten ─────
  const datei = $('#es-datei', ort), importFehler = $('#es-import-fehler', ort);
  function fehlerZeigen(text) {
    importFehler.hidden = !text;
    $('p', importFehler).textContent = text;
    if (text) ansagen(text, true);
  }
  async function herunterladen() {
    const name = `kruemelwerk-sicherung-${heuteText()}.json`;
    // Fotos eigener Rezepte liegen nicht im Zustand, sondern im Bildspeicher des Browsers – sie reisen als Anhang mit. Wäre die
    // Datei damit größer, als sich eine Sicherung einspielen lässt (SICHERUNG_GRENZE), kommen die kleinen Fotos hinein, notfalls keine.
    const mitFotos = (lesen('eigene.rezepte') || []).filter((r) => r && r.foto).length;
    let text = exportieren(), art = 'ohne', anzahl = 0, fehlen = [];
    if (mitFotos) {
      try {
        const e = await import('../kern/eigene.js');
        for (const klein of [false, true]) {
          const f = await e.fotosFuerSicherung({ klein });
          fehlen = f.fehlen;
          anzahl = Object.keys(f.fotos).length;
          if (!anzahl) break;
          text = exportieren({ fotos: f.fotos });
          if (text.length <= SICHERUNG_GRENZE) { art = klein ? 'klein' : 'gross'; break; }
        }
        if (art === 'ohne') { text = exportieren(); if (anzahl) art = 'zuGross'; }
      } catch { text = exportieren(); art = 'ohne'; fehlen = []; anzahl = 0; }
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    fehlerZeigen('');
    // Die Meldung sagt immer, was die Datei wirklich enthält
    const fotoText = (n) => (n === 1 ? 'einem Foto' : `${n} Fotos`);
    let was = '';
    if (art === 'gross') was = ` – mit ${fotoText(anzahl)}.`;
    else if (art === 'klein') was = ` – mit ${fotoText(anzahl)} in kleiner Fassung (600 × 450 Pixel): In voller Größe wäre die Sicherung zu groß zum Einspielen.`;
    else if (art === 'zuGross') was = ' – ohne Fotos: Selbst verkleinert wären sie zu groß für eine Sicherung. Einzelne Rezepte mit Foto speicherst du unter „Meine Rezepte“ als Datei.';
    else if (mitFotos) was = ' – ohne Fotos: Der Bildspeicher dieses Browsers ließ sich nicht lesen.';
    if (fehlen.length && art !== 'ohne') was += ` ${fehlen.length === 1 ? 'Ein Foto ließ sich nicht lesen und fehlt' : `${fehlen.length} Fotos ließen sich nicht lesen und fehlen`}: ${fehlen.map((n) => `„${n}“`).join(', ')}.`;
    else if (fehlen.length) was = ` – ohne Fotos: ${fehlen.length === 1 ? 'Das Foto ließ sich nicht lesen' : `Die ${fehlen.length} Fotos ließen sich nicht lesen`} (${fehlen.map((n) => `„${n}“`).join(', ')}).`;
    melden(`Sicherung heruntergeladen: ${name}${was}`, { dauer: was.length > 40 ? 10000 : undefined });
  }
  async function einspielen(f) {
    fehlerZeigen('');
    if (!f) return;
    const nichtsVeraendert = ' Es wurde nichts verändert.';
    // Was nicht passt, erklärt importieren() selbst (fehler.message) – ohne dass sich etwas ändert. Vorab wird nur geprüft,
    // ob sich die Rückfrage lohnt; riesige Dateien liest die App gar nicht erst ein.
    const text = f.size > 64 * 1024 * 1024 ? null : await f.text().catch(() => null);
    if (text === null) return fehlerZeigen(`„${f.name}“ lässt sich nicht lesen oder ist viel zu groß für eine Krümelwerk-Sicherung.${nichtsVeraendert}`);
    let o = null;
    try { o = JSON.parse(text); } catch { /* importieren() erklärt den Fehler */ }
    if (istObjekt(o) && o.app === 'kruemelwerk' && o.art === 'rezept') return fehlerZeigen(`„${f.name}“ ist ein einzelnes Rezept und keine Sicherung. Einlesen kannst du es unter „Meine Rezepte“.${nichtsVeraendert}`);
    if (!istObjekt(o) || o.app !== 'kruemelwerk' || !istObjekt(o.daten) || Number(o.daten.v) > STANDARD.v || text.length > SICHERUNG_GRENZE) {
      try { importieren(text); } catch (fehler) { return fehlerZeigen(`${fehler.message}${nichtsVeraendert}`); }
      melden('Sicherung eingespielt.');
      return;
    }
    const z = { n: 0 };
    const daten = bereinigen(STANDARD, o.daten, '', z);
    // Wecker aus der Sicherung sind längst abgelaufen und würden sofort klingeln – die laufenden Wecker bleiben, wie sie sind
    daten.wecker = kopie(lesen('wecker')) || [];
    const vom = datumText(o.exportiert);
    const ja = await fragen({
      titel: 'Sicherung einspielen?',
      text: `Die Sicherung${vom ? ` vom ${vom}` : ''} ersetzt alles, was jetzt in diesem Browser gespeichert ist: Einstellungen, Backplan, Einkaufsliste, Preise, eigene Rezepte mit ihren Fotos, Tagebuch, Orden und Familie. Was du seitdem geändert hast, geht verloren. Laufende Wecker laufen weiter.`,
      ja: 'Sicherung einspielen', gefahr: true,
    });
    if (!ja) { ansagen('Abgebrochen. Es wurde nichts verändert.'); return; }
    try { importieren(JSON.stringify({ app: 'kruemelwerk', daten })); } catch (fehler) { return fehlerZeigen(`${fehler.message}${nichtsVeraendert}`); }
    // Fotos gehören zum eingespielten Stand: die bisherigen weg, die aus der Sicherung hinein
    let fotos = 0;
    try {
      const e = await import('../kern/eigene.js');
      await e.fotosAlleLoeschen();
      if (istObjekt(o.fotos)) fotos = await e.fotosAusSicherung(o.fotos);
    } catch { /* ohne Bildspeicher bleiben die Rezepte ohne Foto */ }
    melden(`Sicherung${vom ? ` vom ${vom}` : ''} eingespielt.${fotos ? ` ${fotos === 1 ? 'Ein Foto ist' : `${fotos} Fotos sind`} wieder da.` : ''}${z.n ? ` ${z.n === 1 ? 'Eine Angabe war' : `${z.n} Angaben waren`} unbrauchbar und ${z.n === 1 ? 'steht' : 'stehen'} wieder auf dem Standardwert.` : ''}`);
  }
  async function zuruecksetzen(id) {
    const z = ZURUECK.find((x) => x.id === id);
    if (!z) return;
    const ja = await fragen({ titel: z.endgueltig ? `${z.name} löschen?` : `${z.name} zurücksetzen?`, text: z.text, ja: z.endgueltig ? 'Endgültig löschen' : 'Zurücksetzen', gefahr: true });
    if (!ja) return;
    if (z.id === 'eigene') {
      // räumt Backplan, Lieblingsrezepte, gemerkte Mengen und Tagebuch-Namen mit auf; die Fotos folgen gleich
      try {
        const e = await import('../kern/eigene.js');
        e.alleRezepteLoeschen();
        await e.fotosAlleLoeschen();
      } catch { /* der Zustand wird gleich trotzdem geleert */ }
      setzen('eigene', kopie(STANDARD.eigene));
      const preise = lesen('preise') || {};
      const rest = Object.fromEntries(Object.entries(preise).filter(([id]) => !id.startsWith('mein-')));
      if (Object.keys(rest).length !== Object.keys(preise).length) setzen('preise', rest);
      melden('Eigene Rezepte: gelöscht.');
      return;
    }
    const alt = z.pfade.map((p) => [p, kopie(lesen(p))]);
    const altGesehen = kopie(lesen('gesehen')) || {};
    for (const p of z.pfade) setzen(p, kopie(STANDARD[p]));
    if (z.gesehen) { const g = { ...altGesehen }; for (const k of z.gesehen) delete g[k]; setzen('gesehen', g); }
    melden(`${z.name}: zurückgesetzt.`, { aktion: { text: 'Rückgängig', fn: () => {
      for (const [p, w] of alt) setzen(p, w);
      if (z.gesehen) setzen('gesehen', altGesehen);
      melden(`${z.name}: wiederhergestellt.`);
    } } });
  }
  async function allesWeg() {
    const ja = await fragen({ titel: 'Wirklich alles löschen?', text: 'Einstellungen, Backplan, Einkaufsliste, eigene Preise, eigene Rezepte mit ihren Fotos, Tagebuch, Orden, Wecker und alle Bestellungen verschwinden aus diesem Browser. Das lässt sich nicht rückgängig machen. Wenn du unsicher bist: Lade vorher eine Sicherung herunter.', ja: 'Ja, alles löschen', nein: 'Lieber nicht', gefahr: true });
    if (!ja) return;
    allesLoeschen();
    try { await (await import('../kern/eigene.js')).fotosAlleLoeschen(); } catch { /* kein Bildspeicher – dann liegt dort auch nichts */ }
    melden('Alles gelöscht. Krümelwerk ist wie am ersten Tag.');
  }

  // ───── Bedienung ─────
  async function sprachSchalter(i) {
    if (!i.checked) { setze('sprachbefehle', false); ansagen(SCHALTER.sprachbefehle.aus); return; }
    i.checked = false;
    if (!ERKENNUNG) return;
    if (!(await einwilligen('sprache'))) { ansagen('Ohne Einwilligung bleiben die Sprachbefehle aus.'); return; }
    setze('sprachbefehle', true);
    ansagen('Sprachbefehle sind an. Im Backmodus kannst du „weiter“, „zurück“, „vorlesen“, „Wecker“ oder „stopp“ sagen.');
  }
  const reglerAnsage = entprellen((i) => { const r = REGLER[i.dataset.regler]; ansagen(`${r.name}: ${r.worte(Number(i.value) / r.faktor)}.`); }, 700);
  function schriftStellen(neu, knopf) {
    const r = REGLER.schriftgroesse;
    const w = Math.min(r.max, Math.max(r.min, Math.round(neu / 10) * 10));
    if (w === Number(einst('schriftgroesse'))) { ansagen(w >= r.max ? 'Größer geht es nicht.' : 'Kleiner geht es nicht.'); return; }
    festhalten(knopf, () => setze('schriftgroesse', w));
    ansagen(`Schriftgröße ${w} Prozent.`);
  }

  const ab = [
    an(ort, 'change', '[data-schalter]', (ev, i) => {
      const pfad = i.dataset.schalter;
      if (pfad === 'sprachbefehle') { sprachSchalter(i); return; }
      festhalten(i, () => setze(pfad, i.checked));
      const s = SCHALTER[pfad];
      ansagen(i.checked ? s.an : s.aus);
    }),
    an(ort, 'change', '[data-wahl]', (ev, i) => {
      if (!i.checked) return;
      const pfad = i.dataset.wahl, w = WAHLEN[pfad];
      const o = w.optionen.find((x) => x.wert === i.value);
      festhalten(i, () => setze(pfad, w.zahl ? Number(i.value) : i.value));
      let extra = '';
      if (pfad === 'ofen') extra = i.value === 'umluft' ? ' Du kannst jetzt wählen, wie viele Bleche gleichzeitig in den Ofen gehen.' : ' Es backt ein Blech nach dem anderen.';
      if (pfad === 'thema' && i.value === 'auto') extra = ` Gerade ${THEMA_NAME[themaErmitteln({ thema: 'auto' })]}.`;
      ansagen(`${w.legende}: ${o ? o.name : i.value}.${extra}`);
    }),
    an(ort, 'input', '[data-regler]', (ev, i) => {
      const r = REGLER[i.dataset.regler];
      const wert = Number(i.value) / r.faktor;
      festhalten(i, () => setze(i.dataset.regler, wert));
      reglerAnzeigen(i);
      reglerAnsage(i);
    }),
    an(ort, 'click', '[data-schrift]', (ev, b) => {
      if (b.getAttribute('aria-disabled') === 'true') { ansagen(Number(b.dataset.schrift) > 0 ? 'Größer geht es nicht.' : 'Kleiner geht es nicht.'); return; }
      schriftStellen((Number(einst('schriftgroesse')) || 100) + Number(b.dataset.schrift), b);
    }),
    an(ort, 'click', '[data-probe]', (ev, b) => {
      if (einst('ton') === false) { melden('Töne sind ausgeschaltet. Schalte oben „Töne abspielen“ ein, dann hörst du die Probe.'); return; }
      tonProbe(b.dataset.probe);
      ansagen(`Probe: ${(WECKTOENE[b.dataset.probe] || {}).name || ''}.`);
    }),
    an(ort, 'change', '#es-stimme', async (ev, s) => {
      const name = s.value, text = s.value ? s.options[s.selectedIndex].text : STIMME_AUTO;
      const gewaehlt = stimmenListe.find((x) => x.name === name);
      // Eine Online-Stimme nur mit Zustimmung – bei „Nein“ springt die Auswahl zurück auf automatisch
      if (gewaehlt && vorlesen.istOnline(gewaehlt) && !erlaubt('stimme') && !(await einwilligen('stimme'))) {
        setze('vorlesen.stimme', '');
        stimme.value = '';
        ansagen(`Ohne Zustimmung keine Online-Stimme. Stimme: ${STIMME_AUTO}.`);
        return;
      }
      setze('vorlesen.stimme', name);
      ansagen(`Stimme: ${text}.`);
    }),
    an(ort, 'click', '[data-tun="sprechprobe"]', (ev, b) => {
      vorlesen.umschalten(['Hallo, ich bin Krümel. So klinge ich, wenn ich dir ein Rezept vorlese: 250 g Butter, 2 Eigelb und ½ TL Zimt.'], { knopf: b });
    }),
    an(ort, 'change', '#es-knet', (ev, i) => {
      const g = Number(String(i.value).replace(/[.\s]|g/g, '').replace(',', '.'));
      if (!Number.isFinite(g) || g < 200 || g > 5000) { feldFehler(i, 'Bitte eine Menge zwischen 200 und 5.000 g Mehl eingeben.'); ansagen('Bitte eine Menge zwischen 200 und 5.000 Gramm Mehl eingeben.'); return; }
      feldFehler(i, '');
      setze('knetMenge', Math.round(g));
      ansagen(`Fassungsvermögen: ${zahl(Math.round(g))} Gramm Mehl.`);
    }),
    an(ort, 'click', '[data-knet]', (ev, b) => {
      const g = Number(b.dataset.knet);
      setze('knetMenge', g);
      knet.value = String(g); feldFehler(knet, '');
      ansagen(`Fassungsvermögen: ${zahl(g)} Gramm Mehl.`);
    }),
    an(ort, 'change', '#es-strom', (ev, i) => {
      const p = Number(String(i.value).trim().replace(/[€\s]|kwh/gi, '').replace(',', '.'));
      if (!Number.isFinite(p) || p < 0.01 || p > 2) { feldFehler(i, 'Bitte einen Preis zwischen 0,01 und 2,00 € je kWh eingeben, zum Beispiel 0,36.'); ansagen('Bitte einen Preis zwischen 1 Cent und 2 Euro je Kilowattstunde eingeben.'); return; }
      feldFehler(i, '');
      const w = Math.round(p * 1000) / 1000;
      setze('strompreis', w);
      i.value = w.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
      ansagen(`Strompreis: ${i.value} Euro je Kilowattstunde.`);
    }),
    an(ort, 'change', '[data-extern]', (ev, i) => {
      const g = i.dataset.extern, d = DIENSTE[g];
      erlauben(g, i.checked);
      if (g === 'sprache' && !i.checked && einst('sprachbefehle')) setze('sprachbefehle', false);
      let extra = '';
      if (g === 'stimme' && !i.checked) {
        // Zustimmung zurückgenommen: Eine gewählte Online-Stimme darf nicht mehr lesen – zurück auf automatisch
        const s = vorlesen.stimmen('de').find((x) => x.name === einst('vorlesen.stimme'));
        if (s && vorlesen.istOnline(s)) { setze('vorlesen.stimme', ''); extra = ` Vorgelesen wird wieder mit der ${STIMME_AUTO}.`; }
      }
      ansagen(i.checked ? `${d.name}: Einwilligung erteilt.` : `${d.name}: Einwilligung zurückgenommen. An diese Dienste geht keine Anfrage mehr.${extra}`);
    }),
    an(ort, 'click', '[data-zu]', (ev, a) => { ev.preventDefault(); springen(a.dataset.zu); }),
    an(ort, 'input', '#es-such', entprellen((ev, i) => suchen(i.value), 140)),
    an(ort, 'keydown', '#es-such', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); const erste = ort.querySelector('.es-zeile:not([hidden]) input, .es-zeile:not([hidden]) select, .es-zeile:not([hidden]) button'); if (erste) erste.focus(); } }),
    an(ort, 'click', '[data-tun]', (ev, b) => {
      const tun = b.dataset.tun;
      if (tun === 'sichern') herunterladen();
      else if (tun === 'einspielen') datei.click();
      else if (tun === 'alles') allesWeg();
      else if (tun === 'such-leeren') { such.value = ''; suchen(''); such.focus(); }
    }),
    an(ort, 'change', '#es-datei', (ev, i) => { const f = i.files && i.files[0]; einspielen(f).finally(() => { i.value = ''; }); }),
    an(ort, 'click', '[data-zuruecksetzen]', (ev, b) => zuruecksetzen(b.dataset.zuruecksetzen)),
    abonnieren('einstellungen', abgleichen),
    abonnieren('', entprellen(groesseZeigen, 250)),
  ];
  for (const m of MEDIEN) m.addEventListener('change', abgleichen);
  abgleichen();

  // Sprung aus einer Adresse wie #/einstellungen?zu=kueche – nach dem Router, der zuerst nach oben scrollt
  const zu = frage && GRUPPEN.some((g) => g.id === frage.zu) ? frage.zu : null;
  const sprungUhr = zu ? setTimeout(() => springen(zu), 80) : null;

  return {
    titel: 'Einstellungen',
    aufraeumen: () => {
      ab.forEach((f) => f());
      for (const m of MEDIEN) m.removeEventListener('change', abgleichen);
      if (beobachter) beobachter.disconnect();
      clearTimeout(sprungUhr);
      if (vorlesen.verfuegbar()) { window.speechSynthesis.removeEventListener('voiceschanged', stimmenNeu); vorlesen.stopp(); }
    },
  };
}
