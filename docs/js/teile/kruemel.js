// Krümel, das Maskottchen: ein Zimtstern mit Bäckermütze, an einer Spitze angebissen. Er wohnt unten rechts,
// kennt zu jeder Seite einen Rat und führt im Backmodus Schritt für Schritt durchs Rezept.
import { html, roh, icon, an, $, ansagen, melden, stil } from '../kern/dom.js';
import { lesen, setzen, abonnieren } from '../kern/speicher.js';
import { gehe } from '../kern/router.js';
import { REZEPTE, REZEPT } from '../daten/rezepte/index.js';

const STERN = '60,16 72.1,37 96.4,37 84.25,58 96.4,79 72.1,79 60,100 47.9,79 23.6,79 35.75,58 23.6,37 47.9,37';
const INNEN = 'translate(60 58) scale(.74) translate(-60 -58)';
let zaehler = 0;

/** Krümel als SVG. Die Stimmung bestimmt ein Vorfahre über data-stimmung="ruhig|jubelt|alarm|schlaeft". */
export function figur(klasse = '') {
  const maske = `kr-biss-${++zaehler}`;
  return roh(`<svg class="kr-svg${klasse ? ' ' + klasse : ''}" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
  <defs><mask id="${maske}"><rect width="120" height="120" fill="#fff"/><circle cx="103" cy="28" r="13.5" fill="#000"/></mask></defs>
  <ellipse class="kr-schatten" cx="60" cy="113" rx="25" ry="4"/>
  <g class="kr-koerper">
    <g mask="url(#${maske})">
      <polygon points="${STERN}" fill="#b5733a" stroke="#b5733a" stroke-width="13" stroke-linejoin="round"/>
      <polygon points="${STERN}" fill="none" stroke="#8f5526" stroke-width="1.4" stroke-linejoin="round" opacity=".5" transform="translate(60 58) scale(1.16) translate(-60 -58)"/>
      <polygon points="${STERN}" fill="#fffaf0" stroke="#fffaf0" stroke-width="7" stroke-linejoin="round" transform="${INNEN}"/>
    </g>
    <g fill="#b5733a"><circle cx="109" cy="46" r="2.4"/><circle cx="114" cy="37" r="1.6"/><circle cx="92" cy="12" r="1.9"/></g>
    <g class="kr-muetze" fill="#fffdf8" stroke="#cdbb9a" stroke-width="1.6" stroke-linejoin="round">
      <path d="M48 22c-7 0-10-6-7-11 2-4 8-5 11-2 3-6 13-6 16 0 4-3 10-1 11 4 1 5-3 9-9 9z"/><rect x="47.5" y="20" width="25" height="7.5" rx="2.5"/>
    </g>
    <circle cx="43.5" cy="65" r="5" fill="#ef9a86" opacity=".6"/><circle cx="76.5" cy="65" r="5" fill="#ef9a86" opacity=".6"/>
    <g class="kr-teil kr-a-offen" fill="#3a2414"><ellipse cx="50" cy="55" rx="3.6" ry="4.8"/><ellipse cx="70" cy="55" rx="3.6" ry="4.8"/><circle cx="51.3" cy="53.2" r="1.25" fill="#fff"/><circle cx="71.3" cy="53.2" r="1.25" fill="#fff"/></g>
    <g class="kr-teil kr-a-froh" fill="none" stroke="#3a2414" stroke-width="3" stroke-linecap="round"><path d="M46 57q4-6 8 0"/><path d="M66 57q4-6 8 0"/></g>
    <g class="kr-teil kr-a-gross"><circle cx="50" cy="55" r="6" fill="#fff" stroke="#3a2414" stroke-width="2"/><circle cx="70" cy="55" r="6" fill="#fff" stroke="#3a2414" stroke-width="2"/><circle cx="50" cy="55" r="2.6" fill="#3a2414"/><circle cx="70" cy="55" r="2.6" fill="#3a2414"/></g>
    <g class="kr-teil kr-a-zu" fill="none" stroke="#3a2414" stroke-width="3" stroke-linecap="round"><path d="M46 55q4 4 8 0"/><path d="M66 55q4 4 8 0"/></g>
    <path class="kr-teil kr-m-laecheln" d="M52 66q8 8 16 0" fill="none" stroke="#3a2414" stroke-width="3" stroke-linecap="round"/>
    <g class="kr-teil kr-m-offen"><path d="M51 65h18q-1 10-9 10t-9-10z" fill="#3a2414"/><path d="M55.5 72.5q4.5-3 9 0-2 2.5-4.5 2.5t-4.5-2.5z" fill="#e2746a"/></g>
    <ellipse class="kr-teil kr-m-oh" cx="60" cy="69" rx="4" ry="5" fill="#3a2414"/>
    <path class="kr-teil kr-m-klein" d="M56 68q4 2 8 0" fill="none" stroke="#3a2414" stroke-width="2.6" stroke-linecap="round"/>
  </g>
  <g class="kr-teil kr-x-funken" fill="#e7b93f"><path d="M14 30l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M106 70l1.6 4 4 1.6-4 1.6-1.6 4-1.6-4-4-1.6 4-1.6z"/><path d="M24 92l1.3 3.2 3.2 1.3-3.2 1.3L24 101l-1.3-3.2-3.2-1.3 3.2-1.3z"/></g>
  <g class="kr-teil kr-x-zzz" fill="#8f5526" font-family="Georgia, serif" font-weight="700"><text x="88" y="22" font-size="17">z</text><text x="100" y="12" font-size="12">z</text></g>
</svg>`);
}

const TIPPS = [
  'Butter für Mürbeteig kommt kalt aus dem Kühlschrank, für Rührteig zimmerwarm. Das entscheidet über mürbe oder zäh.',
  'Wiege alles ab, bevor du anfängst. Wer mitten im Kneten nach dem Zucker sucht, hat warme Hände und weichen Teig.',
  'Plätzchen backen auf dem Blech nach: Hol sie heraus, wenn die Ränder gerade Farbe bekommen.',
  'Ein Blech nach dem anderen backen – und das Blech zwischendurch abkühlen lassen, sonst zerläuft die nächste Ladung.',
  'Teigreste nur einmal neu verkneten. Mit jedem Mal wird der Teig wärmer und das Gebäck fester.',
  'Lebkuchen und Printen werden in der Dose mit einer Apfelspalte weich. Die Spalte alle zwei Tage wechseln.',
  'Jede Sorte in ihre eigene Dose: Knuspriges zieht sonst Feuchtigkeit vom Lebkuchen und wird weich.',
  'Eiweiß wird nur in einer völlig fettfreien Schüssel steif. Ein Tropfen Zitronensaft auf dem Küchentuch hilft beim Auswischen.',
  'Kuvertüre schmilzt am besten bei milder Hitze. Wasser im Topf darf nur sieden, nie sprudeln – und kein Tropfen darf hinein.',
  'Zwischen zwei Bögen Backpapier ausrollen spart Mehl. Zu viel Streumehl macht Plätzchen trocken.',
  'Heize den Ofen rechtzeitig vor: Die meisten Öfen brauchen 10 bis 15 Minuten, bis die Temperatur wirklich steht.',
  'Stell dir für alles einen Wecker – auch fürs Kühlen. Ich bimmle dann, versprochen.',
];
const zufall = (liste) => liste[Math.floor(Math.random() * liste.length)];

let wurzel = null, blase = null, knopf = null;
let blasenZeit = null, schlafZeit = null, antipper = null, taps = [];

const rezeptId = () => (/^#\/rezept\/([a-z0-9-]+)/.exec(location.hash) || [])[1];

/** Was Krümel zur aktuellen Seite zu sagen hat. */
function zurSeite() {
  const seite = document.body.dataset.ansicht || 'start';
  const r = REZEPT[rezeptId()];
  if (seite === 'rezept' && r) {
    return { text: `${r.name} – gute Wahl. Soll ich dich Schritt für Schritt hindurchführen? Ich sage dir, was du wann brauchst, und stelle die Wecker.`,
      aktionen: mitTipp([{ text: 'Jetzt backen', fn: () => gehe(`rezept/${r.id}/backen`) }]) };
  }
  const texte = {
    plan: 'Im Backplan siehst du, was du wann backst – am besten Lebkuchen zuerst, die brauchen Zeit in der Dose.',
    einkauf: 'Die Liste entsteht aus deinem Backplan. Hake ab, was im Wagen liegt, und trag ein, was du schon zu Hause hast.',
    ofen: 'Hier laufen alle Wecker zusammen. Stell ruhig mehrere – ich behalte jeden im Blick.',
    familie: 'Hier kann die Familie Plätzchen bei dir bestellen. Schick ihnen einfach den Link zu deiner Theke.',
    profil: 'Stell hier ein, was du nicht verträgst. Ich prüfe dann jedes Rezept und schlage passende Zutaten vor.',
    einstellungen: 'Größere Schrift, dunkles Thema, andere Stimme? Hier richtest du dir die Werkstatt ein.',
    tagebuch: 'Hier steht, was aus deinem Ofen kam. Schreib dir auf, was du nächstes Mal anders machst – das ist das halbe Geheimnis guter Plätzchen.',
    hilfe: 'Hier findest du alles in Ruhe erklärt – auch die Tastenkürzel. Wenn etwas unklar bleibt: Tipp mich einfach auf der passenden Seite an.',
    text: 'Das Kleingedruckte – ehrlich und ohne Haken. Kurz gesagt: Was du hier einträgst, bleibt in deinem Browser.',
  };
  if (texte[seite]) return { text: texte[seite], aktionen: mitTipp([]) };
  return { text: 'Worauf hast du Lust? Ich suche dir gern ein Rezept aus – oder verrate dir einen Kniff.',
    aktionen: mitTipp([{ text: 'Überrasch mich', fn: () => gehe(`rezept/${zufall(REZEPTE).id}`) }]) };
}
function tipp() { sagen(zufall(TIPPS), { aktionen: [{ text: 'Noch einer', fn: tipp }], dauer: 0 }); }
// Backtipps lassen sich in den Einstellungen abschalten – dann bietet Krümel sie nicht mehr an.
const mitTipp = (aktionen) => (lesen('einstellungen.tipps') === false ? aktionen : [...aktionen, { text: 'Backtipp', fn: tipp }]);

/** Stimmung der Figur: ruhig | jubelt | alarm | schlaeft */
export function stimmung(name = 'ruhig') {
  if (wurzel) wurzel.dataset.stimmung = name;
}

function schlafenSpaeter() {
  clearTimeout(schlafZeit);
  schlafZeit = setTimeout(() => { if (wurzel && blase.hidden && wurzel.dataset.stimmung === 'ruhig') stimmung('schlaeft'); }, 90000);
}
function wecken() {
  if (wurzel && wurzel.dataset.stimmung === 'schlaeft') stimmung('ruhig');
  schlafenSpaeter();
}

/** Sprechblase schließen. */
export function still() {
  if (!wurzel) return;
  clearTimeout(blasenZeit);
  blase.hidden = true;
  knopf.setAttribute('aria-expanded', 'false');
  if (wurzel.dataset.stimmung === 'jubelt') stimmung('ruhig');
}

/**
 * Krümel meldet sich mit einer Sprechblase.
 * @param {string} text
 * @param {{ stimmung?: string, aktion?: {text, fn}, aktionen?: {text, fn}[], dauer?: number, leise?: boolean }} o
 *        dauer in Millisekunden (0 = bleibt, bis man sie schließt); leise = nicht für Screenreader ansagen
 */
export function sagen(text, { stimmung: laune = 'ruhig', aktion = null, aktionen = null, dauer = 11000, leise = false } = {}) {
  const liste = aktionen || (aktion ? [aktion] : []);
  if (!wurzel || lesen('einstellungen.kruemel') === false) {
    // Ohne Maskottchen geht die Nachricht nicht verloren.
    if (liste.length) melden(text, { aktion: liste[0] }); else if (!leise) ansagen(text);
    return;
  }
  clearTimeout(blasenZeit);
  $('.kr-text', blase).textContent = text;
  const ort = $('.kr-aktionen', blase);
  ort.innerHTML = html`${liste.map((a, i) => html`<button type="button" class="knopf knopf--klein${i ? '' : ' knopf--haupt'}" data-kr="${i}">${a.text}</button>`)}`;
  ort._aktionen = liste;
  blase.hidden = false;
  knopf.setAttribute('aria-expanded', 'true');
  stimmung(laune);
  if (!leise) ansagen(`Krümel: ${text}`);
  if (dauer > 0) blasenZeit = setTimeout(still, dauer);
  schlafenSpaeter();
}

/**
 * Eine Ansicht übernimmt, was beim Antippen von Krümel geschieht (z. B. „nächster Schritt“).
 * @returns Funktion, die das wieder zurücknimmt
 */
export function beiTipp(fn) {
  antipper = fn;
  return () => { if (antipper === fn) antipper = null; };
}

function angetippt() {
  wecken();
  // Kleine Überraschung: Wer Krümel sechsmal schnell antippt, kitzelt ihn.
  const jetzt = Date.now();
  taps = [...taps.filter((t) => jetzt - t < 2500), jetzt];
  if (taps.length >= 6) {
    taps = [];
    setzen('gesehen', { ...lesen('gesehen'), kitzeln: true });
    wurzel.classList.remove('kr--kitzel'); void wurzel.offsetWidth; wurzel.classList.add('kr--kitzel');
    return sagen('Hihihi – hör auf, das kitzelt! Mir fallen ja die Krümel ab.', { stimmung: 'jubelt', dauer: 6000 });
  }
  if (antipper) return antipper();
  if (!blase.hidden) return still();
  const s = zurSeite();
  sagen(s.text, { aktionen: s.aktionen, dauer: 0 });
}

function sichtbarkeit() {
  if (wurzel) wurzel.hidden = lesen('einstellungen.kruemel') === false;
}

export async function einrichten() {
  const ort = document.getElementById('kruemel-ort');
  if (!ort || wurzel) return;
  await stil('kruemel');
  ort.innerHTML = html`<div class="kr" data-stimmung="ruhig">
    <button type="button" class="kr-figur" aria-label="Krümel, dein Backhelfer: Tipp zur Seite anzeigen" aria-expanded="false" aria-controls="kr-blase">${figur()}</button>
    <div class="kr-blase" id="kr-blase" role="group" aria-label="Krümel sagt" hidden>
      <p class="kr-text"></p>
      <div class="kr-aktionen"></div>
      <button type="button" class="kr-zu" aria-label="Sprechblase schließen">${icon('kreuz')}</button>
    </div>
  </div>`;
  wurzel = $('.kr', ort); blase = $('.kr-blase', ort); knopf = $('.kr-figur', ort);
  sichtbarkeit();
  abonnieren('einstellungen.kruemel', sichtbarkeit);

  knopf.addEventListener('click', angetippt);
  $('.kr-zu', ort).addEventListener('click', () => { still(); knopf.focus(); });
  an(ort, 'click', '[data-kr]', (e, b) => {
    const a = ($('.kr-aktionen', blase)._aktionen || [])[Number(b.dataset.kr)];
    still();
    if (a && a.fn) a.fn();
  });
  ort.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !blase.hidden) { still(); knopf.focus(); } });
  window.addEventListener('hashchange', still);
  document.addEventListener('pointerdown', wecken, { passive: true });
  document.addEventListener('keydown', wecken);
  schlafenSpaeter();

  // Klingelt ein Wecker, schlägt auch Krümel Alarm.
  const alarm = () => {
    const laut = (lesen('wecker') || []).some((w) => w.status === 'klingelt');
    if (laut) stimmung('alarm'); else if (wurzel.dataset.stimmung === 'alarm') stimmung('ruhig');
  };
  abonnieren('wecker', alarm);
  alarm();

  // Beim allerersten Besuch stellt er sich vor – nach dem Vorspann.
  if (!lesen('gesehen').kruemelHallo && lesen('einstellungen.kruemel') !== false) {
    const hallo = () => setTimeout(() => {
      setzen('gesehen', { ...lesen('gesehen'), kruemelHallo: true });
      sagen('Hallo, ich bin Krümel. Tipp mich an, wenn du einen Rat brauchst – ich führe dich auch Schritt für Schritt durchs Rezept.', { dauer: 14000 });
    }, 900);
    if (document.documentElement.classList.contains('vs-an')) document.addEventListener('kw:vorspann-ende', hallo, { once: true }); else hallo();
  }
}
