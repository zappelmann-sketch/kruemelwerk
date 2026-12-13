// Backwecker: beliebig viele Wecker, die über alle Ansichten weiterlaufen, das Neuladen überleben und mit
// Glocke, Vibration und Mitteilung klingeln. Gerechnet wird mit festen Endzeiten – ein schlafender Tab verliert keine Sekunde.
import { html, roh, icon, an, melden, ansagen, dialog, $ } from '../kern/dom.js';
import { lesen, setzen, abonnieren, neueId } from '../kern/speicher.js';

const HOECHSTENS = 12;
const hoerer = new Set();
let takt = null, ctx = null, klangUhr = null, sperre = null, klingelFenster = null, leisteSignatur = '', letzteSekunde = 0;

const jetzt = () => Date.now();
const alle = () => lesen('wecker') || [];
const zwei = (n) => String(n).padStart(2, '0');
const einst = () => lesen('einstellungen');

/** 754000 → „12:34“, ab einer Stunde „1:02:34“. */
export function restText(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${zwei(m)}:${zwei(s % 60)}` : `${m}:${zwei(s % 60)}`;
}
/** Für Screenreader: „noch 12 Minuten 34 Sekunden“. */
export function restWorte(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const t = [];
  if (h) t.push(h === 1 ? '1 Stunde' : `${h} Stunden`);
  if (m) t.push(m === 1 ? '1 Minute' : `${m} Minuten`);
  if (!h && (r || !m)) t.push(r === 1 ? '1 Sekunde' : `${r} Sekunden`);
  return 'noch ' + t.join(' ');
}

/** Alle Wecker mit aktueller Restzeit. */
export function liste() {
  const t = jetzt();
  return alle().map((w) => ({ ...w, rest: w.status === 'laeuft' ? Math.max(0, w.ende - t) : w.status === 'pause' ? w.rest : 0 }));
}
export function beiAenderung(fn) { hoerer.add(fn); return () => hoerer.delete(fn); }
const rufen = () => hoerer.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

/** Stellt einen Wecker. minuten darf eine Kommazahl sein. Rückgabe: Kennung (oder null, wenn zu viele laufen). */
export function stellen({ name = 'Backwecker', minuten, rezept = null, art = 'zeit', leise = false }) {
  tonFreischalten();
  if (alle().length >= HOECHSTENS) { melden(`Mehr als ${HOECHSTENS} Wecker gleichzeitig gehen nicht – lösche erst einen.`); return null; }
  const dauer = Math.max(1000, Math.round(Number(minuten) * 60000));
  const w = { id: neueId('w'), name: String(name).slice(0, 60), dauer, ende: jetzt() + dauer, rest: dauer, status: 'laeuft', rezept, art };
  setzen('wecker', [...alle(), w]);
  if (!leise) melden(`Wecker „${w.name}“ läuft: ${restText(dauer)}.`, { aktion: { text: 'Ansehen', fn: () => weckerFenster(w.id) } });
  mitteilungAnbieten();
  return w.id;
}
const aendern = (id, fn) => setzen('wecker', alle().map((w) => (w.id === id ? fn(w) : w)));
export function pausieren(id) { aendern(id, (w) => (w.status === 'laeuft' ? { ...w, status: 'pause', rest: Math.max(0, w.ende - jetzt()) } : w)); }
export function fortsetzen(id) { tonFreischalten(); aendern(id, (w) => (w.status === 'pause' ? { ...w, status: 'laeuft', ende: jetzt() + w.rest } : w)); }
/** Verlängert einen laufenden oder klingelnden Wecker; ein klingelnder läuft danach mit der Zugabe weiter. */
export function verlaengern(id, minuten) {
  tonFreischalten();
  const plus = Math.round(minuten * 60000);
  aendern(id, (w) => (w.status === 'klingelt' ? { ...w, status: 'laeuft', ende: jetzt() + plus, dauer: plus, rest: plus }
    : w.status === 'pause' ? { ...w, rest: w.rest + plus, dauer: w.dauer + plus } : { ...w, ende: w.ende + plus, dauer: w.dauer + plus }));
}
export function loeschen(id) { setzen('wecker', alle().filter((w) => w.id !== id)); }
export function alleAus() { setzen('wecker', alle().filter((w) => w.status !== 'klingelt')); }

// ───────── Ton ─────────
function audio() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; try { ctx = new A(); } catch { return null; } }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
/** Muss in einem Klick aufgerufen werden, damit der Browser später Ton erlaubt. */
export function tonFreischalten() { audio(); }

// Ein Glockenschlag: Grundton plus unharmonische Obertöne, die schnell verklingen.
function schlag(c, ziel, t, f, laut, laenge) {
  [[1, 1], [2.41, .55], [3.9, .3], [5.3, .14]].forEach(([mal, anteil]) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f * mal;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, laut * anteil), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + laenge / Math.sqrt(mal));
    o.connect(g).connect(ziel); o.start(t); o.stop(t + laenge + 0.05);
  });
}
function piep(c, ziel, t, f, laut, laenge) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(laut, t + 0.015); g.gain.setValueAtTime(laut, t + laenge - 0.03); g.gain.linearRampToValueAtTime(0.0001, t + laenge);
  o.connect(g).connect(ziel); o.start(t); o.stop(t + laenge + 0.02);
}
export const WECKTOENE = {
  glocke: { name: 'Weckerglocke', spiel: (c, z, t, l) => { for (let i = 0; i < 30; i++) schlag(c, z, t + i * 0.055, i % 2 ? 2330 : 2060, l * 0.42, 0.2); } },
  gong: { name: 'Sanfter Dreiklang', spiel: (c, z, t, l) => { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => schlag(c, z, t + i * 0.3, f, l * 0.6, 1.7)); } },
  ofen: { name: 'Ofen-Piepen', spiel: (c, z, t, l) => { for (let i = 0; i < 4; i++) piep(c, z, t + i * 0.34, 1975, l * 0.3, 0.18); } },
};
function spielen(art) {
  const e = einst();
  if (!e.ton) return;
  const c = audio();
  if (!c) return;
  const z = c.createGain(); z.gain.value = Math.min(1, Math.max(0, e.lautstaerke ?? 0.8)); z.connect(c.destination);
  (WECKTOENE[art] || WECKTOENE.glocke).spiel(c, z, c.currentTime + 0.03, 1);
}
/** Spielt den eingestellten (oder genannten) Weckton einmal – für die Einstellungen. */
export function tonProbe(art = einst().weckton) { tonFreischalten(); spielen(art); }
function tick_ton() {
  const e = einst();
  if (!e.ton || !e.ticken || document.visibilityState !== 'visible') return;
  const c = audio(); if (!c || c.state !== 'running') return;
  const z = c.createGain(); z.gain.value = (e.lautstaerke ?? 0.8) * 0.12; z.connect(c.destination);
  piep(c, z, c.currentTime + 0.01, 1500, 1, 0.03);
}

// ───────── Klingeln ─────────
const TITEL = '⏰ Zeit ist um · ';
function klangAn() {
  if (klangUhr) return;
  const runde = () => {
    spielen(einst().weckton);
    if (einst().haptik && navigator.vibrate) { try { navigator.vibrate([350, 120, 350, 120, 700]); } catch { /* manche Browser verbieten das ohne Klick */ } }
    if (!document.title.startsWith(TITEL)) document.title = TITEL + document.title;
  };
  runde();
  klangUhr = setInterval(runde, 2600);
}
function klangAus() {
  if (!klangUhr) return;
  clearInterval(klangUhr); klangUhr = null;
  if (navigator.vibrate) { try { navigator.vibrate(0); } catch { /* egal */ } }
  if (document.title.startsWith(TITEL)) document.title = document.title.slice(TITEL.length);
}
function mitteilen(w) {
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      const n = new Notification('Krümelwerk: Zeit ist um!', { body: w.name, tag: 'kw-' + w.id, icon: 'bilder/icon-192.png', requireInteraction: true });
      n.onclick = () => { window.focus(); n.close(); };
    }
  } catch { /* Android erlaubt Mitteilungen nur über einen Service Worker – dann eben ohne */ }
}
function mitteilungAnbieten() {
  if (!('Notification' in window) || Notification.permission !== 'default' || lesen('gesehen').mitteilung) return;
  setzen('gesehen', { ...lesen('gesehen'), mitteilung: true });
  setTimeout(() => melden('Soll der Wecker auch klingeln, wenn die App im Hintergrund ist?', { dauer: 12000, aktion: { text: 'Mitteilung erlauben', fn: () => Notification.requestPermission().catch(() => {}) } }), 1500);
}

/** Die Weckeruhr als Zeichnung. Zeiger und Bogen stellt uhrStellen(). */
export function uhrSvg(klasse = '') {
  const striche = Array.from({ length: 12 }, (_, i) => `<line x1="100" y1="${i % 3 ? 54 : 52}" x2="100" y2="${i % 3 ? 59 : 62}" transform="rotate(${i * 30} 100 112)"/>`).join('');
  return html`<svg class="uhr ${klasse}" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
    <g class="uhr-wellen"><path d="M22 58q-9 14 -6 30"/><path d="M178 58q9 14 6 30"/><path d="M9 50q-12 20 -7 44"/><path d="M191 50q12 20 7 44"/></g>
    <g class="uhr-ganz">
      <path class="uhr-fuss" d="M58 168l-14 20M142 168l14 20"/>
      <g class="uhr-glocke uhr-glocke--l"><path d="M34 58a34 34 0 0 1 52 -30z"/><circle cx="52" cy="30" r="5"/></g>
      <g class="uhr-glocke uhr-glocke--r"><path d="M166 58a34 34 0 0 0 -52 -30z"/><circle cx="148" cy="30" r="5"/></g>
      <g class="uhr-hammer"><line x1="100" y1="44" x2="100" y2="20"/><circle cx="100" cy="17" r="7"/></g>
      <circle class="uhr-rand" cx="100" cy="112" r="72"/>
      <circle class="uhr-blatt" cx="100" cy="112" r="62"/>
      <circle class="uhr-bogen" cx="100" cy="112" r="67" pathLength="100" transform="rotate(-90 100 112)"/>
      <g class="uhr-striche">${roh(striche)}</g>
      <line class="uhr-zeiger uhr-zeiger--gross" x1="100" y1="112" x2="100" y2="66"/>
      <line class="uhr-zeiger uhr-zeiger--sek" x1="100" y1="124" x2="100" y2="60"/>
      <circle class="uhr-mitte" cx="100" cy="112" r="5"/>
    </g></svg>`;
}
/** Stellt Bogen und Zeiger einer Uhr (Element aus uhrSvg) auf einen Wecker ein. */
export function uhrStellen(el, w) {
  if (!el) return;
  const anteil = w && w.dauer ? Math.min(1, Math.max(0, w.rest / w.dauer)) : 0;
  el.style.setProperty('--u-rest', String(anteil * 100));
  el.style.setProperty('--u-gross', `${(1 - anteil) * 360}deg`);
  el.style.setProperty('--u-sek', `${((w ? Math.ceil(w.rest / 1000) : 0) % 60) * -6}deg`);
  el.classList.toggle('uhr--klingelt', !!w && w.status === 'klingelt');
  el.classList.toggle('uhr--pause', !!w && w.status === 'pause');
}

function klingelnZeigen() {
  const laut = liste().filter((w) => w.status === 'klingelt');
  if (!laut.length) { klangAus(); if (klingelFenster) { const f = klingelFenster; klingelFenster = null; f.schliessen('still'); } return; }
  klangAn();
  const zeilen = html`${laut.map((w) => html`<li class="wk-zeile"><strong>${w.name}</strong>
    <span class="reihe reihe--eng"><button type="button" class="knopf knopf--klein" data-plus="${w.id}" data-min="1">+ 1 Min.</button><button type="button" class="knopf knopf--klein" data-plus="${w.id}" data-min="3">+ 3 Min.</button><button type="button" class="knopf knopf--klein knopf--haupt" data-aus="${w.id}">Aus</button></span></li>`)}`;
  if (klingelFenster) { $('.wk-liste', klingelFenster.el).innerHTML = zeilen; return; }
  ansagen(`Zeit ist um: ${laut.map((w) => w.name).join(', ')}`, true);
  klingelFenster = dialog({
    titel: 'Zeit ist um!', klasse: 'wk-fenster',
    inhalt: html`<div class="wk-buehne">${uhrSvg('uhr--klingelt uhr--gross')}</div><ul class="wk-liste" role="list">${zeilen}</ul>
      <p class="klein leise wk-rat">Erst nachsehen, dann ausschalten: Plätzchen backen auf dem heißen Blech noch nach.</p>`,
    fuss: html`<button type="button" class="knopf knopf--haupt knopf--gross knopf--block" data-schliessen="aus" autofocus>${icon('stumm')} Alle ausschalten</button>`,
    beiSchliessen: (r) => { const offen = klingelFenster; klingelFenster = null; if (r !== 'still' && offen) alleAus(); },
  });
  an(klingelFenster.el, 'click', '[data-aus]', (e, b) => loeschen(b.dataset.aus));
  an(klingelFenster.el, 'click', '[data-plus]', (e, b) => verlaengern(b.dataset.plus, Number(b.dataset.min)));
}

/** Fenster zu einem einzelnen Wecker: große Uhr, Pause, Zugabe, Löschen. */
export function weckerFenster(id) {
  const w0 = liste().find((w) => w.id === id);
  if (!w0) return;
  if (w0.status === 'klingelt') { klingelnZeigen(); return; }
  const f = dialog({
    titel: w0.name, klasse: 'wk-fenster',
    inhalt: html`<div class="wk-buehne">${uhrSvg('uhr--gross')}</div>
      <p class="wk-zeit zahl" data-zeit aria-hidden="true"></p><p class="nur-vorlesen" data-worte role="status"></p>
      <div class="reihe wk-knoepfe"><button type="button" class="knopf" data-tun="pause"></button><button type="button" class="knopf" data-tun="plus1">+ 1 Min.</button><button type="button" class="knopf" data-tun="plus5">+ 5 Min.</button><button type="button" class="knopf knopf--gefahr" data-tun="weg">${icon('muell')} Löschen</button></div>`,
    fuss: html`<a class="knopf knopf--leise" href="#/ofen" data-schliessen="">Alle Wecker</a><button type="button" class="knopf knopf--haupt" data-schliessen="">Fertig</button>`,
    beiSchliessen: () => ab(),
  });
  const zeigen = () => {
    const w = liste().find((x) => x.id === id);
    if (!w || w.status === 'klingelt') { f.schliessen(); return; }
    uhrStellen($('.uhr', f.el), w);
    $('[data-zeit]', f.el).textContent = restText(w.rest);
    const knopf = $('[data-tun="pause"]', f.el), soll = w.status === 'pause' ? 'Weiter' : 'Pause';
    if (knopf.dataset.text !== soll) { knopf.dataset.text = soll; knopf.innerHTML = html`${icon(w.status === 'pause' ? 'start' : 'pause')} ${soll}`; $('[data-worte]', f.el).textContent = `${w.status === 'pause' ? 'Angehalten' : 'Läuft'}, ${restWorte(w.rest)}`; }
  };
  const ab = beiAenderung(zeigen);
  an(f.el, 'click', '[data-tun]', (e, b) => {
    const w = liste().find((x) => x.id === id); if (!w) return;
    if (b.dataset.tun === 'pause') (w.status === 'pause' ? fortsetzen : pausieren)(id);
    else if (b.dataset.tun === 'plus1') verlaengern(id, 1);
    else if (b.dataset.tun === 'plus5') verlaengern(id, 5);
    else if (b.dataset.tun === 'weg') { loeschen(id); f.schliessen(); }
    zeigen();
  });
  zeigen();
}

// ───────── Leiste am unteren Rand ─────────
function leiste() {
  const ort = document.getElementById('weckerleiste');
  if (!ort) return;
  const l = liste();
  const signatur = l.map((w) => w.id + w.status).join('|');
  if (signatur !== leisteSignatur) {
    leisteSignatur = signatur;
    ort.innerHTML = l.length ? html`<div class="wl" role="region" aria-label="Wecker">${l.map((w) => html`<button type="button" class="wl-pille${w.status === 'klingelt' ? ' wl-pille--laut' : ''}" data-wecker="${w.id}">
      <svg class="wl-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15"/><circle class="wl-ring-rest" cx="18" cy="18" r="15" pathLength="100" transform="rotate(-90 18 18)"/></svg>
      <span class="wl-name">${w.name}</span><span class="wl-zeit zahl"></span></button>`)}</div>` : '';
  }
  for (const w of l) {
    const el = ort.querySelector(`[data-wecker="${w.id}"]`);
    if (!el) continue;
    const zeit = w.status === 'klingelt' ? 'fertig!' : restText(w.rest) + (w.status === 'pause' ? ' ⏸' : '');
    const z = el.querySelector('.wl-zeit');
    if (z.textContent !== zeit) z.textContent = zeit;
    el.style.setProperty('--u-rest', String(w.dauer ? Math.min(100, (w.rest / w.dauer) * 100) : 0));
    el.setAttribute('aria-label', `Wecker ${w.name}: ${w.status === 'klingelt' ? 'klingelt' : (w.status === 'pause' ? 'angehalten, ' : '') + restWorte(w.rest)}`);
  }
  document.body.classList.toggle('hat-wecker', l.length > 0);
}

async function wachhalten(an_) {
  try {
    if (an_ && einst().wachhalten && 'wakeLock' in navigator && !sperre && document.visibilityState === 'visible') {
      sperre = await navigator.wakeLock.request('screen');
      sperre.addEventListener('release', () => { sperre = null; });
    } else if (!an_ && sperre) { const s = sperre; sperre = null; await s.release(); }
  } catch { sperre = null; }
}

function tick() {
  const t = jetzt();
  const l = alle();
  const faellig = l.filter((w) => w.status === 'laeuft' && w.ende <= t);
  if (faellig.length) {
    setzen('wecker', l.map((w) => (faellig.includes(w) ? { ...w, status: 'klingelt', rest: 0 } : w)));   // löst über das Abo abgleichen() aus
    faellig.forEach(mitteilen);
    return;
  }
  const sek = Math.floor(t / 1000);
  if (sek !== letzteSekunde) { letzteSekunde = sek; if (l.some((w) => w.status === 'laeuft')) tick_ton(); }
  leiste(); rufen();
}
function abgleichen() {
  const l = alle();
  const aktiv = l.some((w) => w.status === 'laeuft' || w.status === 'klingelt');
  if (aktiv && !takt) takt = setInterval(tick, 250);
  if (!aktiv && takt) { clearInterval(takt); takt = null; }
  wachhalten(aktiv);
  klingelnZeigen(); leiste(); rufen();
}

export function einrichten() {
  abonnieren('wecker', abgleichen);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { abgleichen(); tick(); } });
  an(document.body, 'click', '.wl-pille', (e, b) => weckerFenster(b.dataset.wecker));
  abgleichen(); tick();
}
