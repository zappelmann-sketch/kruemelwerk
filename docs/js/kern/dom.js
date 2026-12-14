// Kleine Helfer rund ums DOM: sicheres HTML aus Vorlagen, Ereignisse, Dialoge, Meldungen, Ansagen für Screenreader.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

class Roh { constructor(s) { this.s = s; } toString() { return this.s; } }
/** Kennzeichnet einen Text als fertiges HTML, das html`` nicht noch einmal maskieren soll. */
export const roh = (s) => new Roh(String(s ?? ''));

function wert(v) {
  if (v == null || v === false || v === true) return '';
  if (v instanceof Roh) return v.s;
  if (Array.isArray(v)) return v.map(wert).join('');
  return esc(v);
}
const ARIA = /\saria-[a-z]+=["']$/;
/**
 * html`<p>${text}</p>` – maskiert alle eingesetzten Werte; Listen werden aneinandergehängt; Ergebnis ist „roh“.
 * Wahrheitswerte ergeben nichts (für `${bedingung && html`…`}`) – außer direkt in einem ARIA-Attribut: `aria-pressed="${an}"` wird „true“/„false“.
 */
export function html(teile, ...werte) {
  let aus = teile[0];
  for (let i = 0; i < werte.length; i++) {
    const v = werte[i];
    aus += (typeof v === 'boolean' && ARIA.test(teile[i]) ? String(v) : wert(v)) + teile[i + 1];
  }
  return new Roh(aus);
}

export const $ = (sel, wurzel = document) => wurzel.querySelector(sel);
export const $$ = (sel, wurzel = document) => [...wurzel.querySelectorAll(sel)];

export const icon = (name, klasse = '') => roh(`<svg class="icon${klasse ? ' ' + klasse : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`);

/** Ereignis-Delegation: an(wurzel, 'click', '[data-tun]', (ereignis, treffer) => …). Rückgabe: Funktion zum Abmelden. */
export function an(wurzel, typ, selektor, fn, optionen) {
  const h = (e) => {
    const t = e.target instanceof Element ? e.target.closest(selektor) : null;
    if (t && wurzel.contains(t)) fn(e, t);
  };
  wurzel.addEventListener(typ, h, optionen);
  return () => wurzel.removeEventListener(typ, h, optionen);
}

/** Text für Screenreader ansagen, ohne den Fokus zu verschieben. */
export function ansagen(text, dringend = false) {
  const el = document.getElementById(dringend ? 'ansage-dringend' : 'ansage-ruhig');
  if (!el) return;
  el.textContent = '';
  setTimeout(() => { el.textContent = text; }, 60);
}

// Die jüngste Meldung mit Knopf: Die nächste Tab-Taste führt dorthin (ein einziger Lauscher für alle Meldungen).
let offeneAktion = null;   // { knopf, vorher }
function tabZurMeldung(e) {
  const m = offeneAktion;
  if (!m || e.key !== 'Tab' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  if (!document.contains(m.knopf)) { offeneAktion = null; return; }
  if (document.activeElement === m.knopf || document.querySelector('dialog[open]')) return;
  e.preventDefault();
  m.vorher = document.activeElement;
  m.knopf.focus();
}
if (typeof document !== 'undefined') document.addEventListener('keydown', tabZurMeldung, true);

/**
 * Kurzmeldung unten im Bild. aktion: { text, fn }
 * Eine Meldung mit Knopf bleibt länger stehen, wartet, solange Zeiger oder Fokus auf ihr ruhen, und ist mit der
 * Tastatur sofort erreichbar: Die nächste Tab-Taste springt auf den Knopf, Tab oder Esc führen zurück an die alte Stelle.
 */
export function melden(text, { aktion = null, dauer = 4200 } = {}) {
  const ort = document.getElementById('meldungen');
  if (!ort) return;
  const el = document.createElement('div');
  el.className = 'meldung';
  el.innerHTML = `<span style="flex:1">${esc(text)}</span>`;
  let weg = false, uhr = null, eintrag = null;
  const zeit = aktion ? Math.max(dauer, 10000) : dauer;
  const schliessen = () => {
    if (weg) return;
    weg = true; clearTimeout(uhr);
    if (eintrag && offeneAktion === eintrag) offeneAktion = null;
    el.remove();
  };
  const laufen = () => { clearTimeout(uhr); if (!weg) uhr = setTimeout(schliessen, zeit); };
  if (aktion) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'knopf knopf--klein'; b.textContent = aktion.text;
    const hinweis = document.createElement('span');
    hinweis.className = 'nur-vorlesen'; hinweis.textContent = ' Mit der Tab-Taste erreichst du den Knopf.';
    el.append(hinweis, b);
    eintrag = { knopf: b, vorher: null };
    const zurueck = () => { const v = eintrag.vorher; if (v && document.contains(v) && typeof v.focus === 'function') v.focus(); else b.blur(); };
    b.addEventListener('click', () => { const v = eintrag.vorher; schliessen(); aktion.fn(); if (v && document.contains(v) && document.activeElement === document.body) v.focus(); });
    b.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' && e.key !== 'Escape') return;
      e.preventDefault(); e.stopPropagation();
      zurueck();
      if (e.key === 'Escape') schliessen(); else if (offeneAktion === eintrag) offeneAktion = null;   // Tab führt nur einmal hierher
    });
    el.addEventListener('pointerenter', () => clearTimeout(uhr));
    el.addEventListener('pointerleave', laufen);
    el.addEventListener('focusin', () => clearTimeout(uhr));
    el.addEventListener('focusout', laufen);
    offeneAktion = eintrag;
  }
  ort.append(el);
  while (ort.children.length > 3) ort.firstElementChild.remove();
  laufen();
}

/**
 * Öffnet einen modalen Dialog (natives <dialog>: Fokusfalle und Esc bringt der Browser mit).
 * { titel, inhalt (html`` oder Text), fuss (html``), breit, klasse, beiSchliessen(rueckgabe) }
 * Knöpfe mit data-schliessen="wert" schließen den Dialog und geben den Wert zurück.
 */
export function dialog({ titel, inhalt, fuss = '', breit = false, klasse = '', beiSchliessen = null }) {
  const vorher = document.activeElement;
  const d = document.createElement('dialog');
  const id = 'dlg' + Math.random().toString(36).slice(2, 8);
  d.className = `dialog${breit ? ' dialog--breit' : ''}${klasse ? ' ' + klasse : ''}`;
  d.setAttribute('aria-labelledby', id);
  d.innerHTML = `<div class="dialog-kopf"><h2 id="${id}" tabindex="-1">${esc(titel)}</h2>
    <button type="button" class="knopf knopf--rund knopf--leise" data-schliessen="" aria-label="Schließen">${icon('kreuz')}</button></div>
    <div class="dialog-inhalt">${wert(inhalt)}</div>${fuss ? `<div class="dialog-fuss">${wert(fuss)}</div>` : ''}`;
  document.body.append(d);
  let fertig = false;
  const schliessen = (rueckgabe = '') => { if (!fertig) d.close(String(rueckgabe)); };
  d.addEventListener('click', (e) => {
    if (e.target === d) { schliessen(''); return; }                       // Klick auf den Schleier
    const b = e.target instanceof Element ? e.target.closest('[data-schliessen]') : null;
    if (b) schliessen(b.dataset.schliessen);
  });
  d.addEventListener('close', () => {
    fertig = true;
    const r = d.returnValue;
    d.remove();
    if (vorher && document.contains(vorher) && typeof vorher.focus === 'function') vorher.focus();
    if (beiSchliessen) beiSchliessen(r);
  });
  d.showModal();
  const erstes = d.querySelector('[autofocus]') || d.querySelector('.dialog-inhalt input, .dialog-inhalt select, .dialog-inhalt textarea') || d.querySelector('h2');
  if (erstes) erstes.focus();
  return { el: d, schliessen, inhalt: d.querySelector('.dialog-inhalt') };
}

/** Rückfrage mit zwei Knöpfen; löst mit true/false auf. */
export function fragen({ titel, text, ja = 'Ja', nein = 'Abbrechen', gefahr = false }) {
  return new Promise((ok) => {
    dialog({
      titel, inhalt: html`<p>${text}</p>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">${nein}</button><button type="button" class="knopf ${gefahr ? 'knopf--gefahr' : 'knopf--haupt'}" data-schliessen="ja">${ja}</button>`,
      beiSchliessen: (r) => ok(r === 'ja'),
    });
  });
}

export const bewegungErlaubt = () => {
  const d = document.documentElement.dataset.bewegung;
  if (d === 'aus') return false;
  if (d === 'an') return true;
  return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/** Läuft fn höchstens alle ms Millisekunden (für Eingabefelder). */
export function entprellen(fn, ms = 180) {
  let t = null;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

const stile = new Map();
/**
 * Lädt docs/css/<name>.css einmalig nach. Ansichten mit eigener Gestaltung rufen zuerst `await stil('einkauf')` auf –
 * so blitzt nichts ungestaltet auf, und die Startseite lädt nur, was sie braucht.
 */
export function stil(name) {
  if (!stile.has(name)) {
    stile.set(name, new Promise((fertig) => {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = `css/${name}.css`;
      l.onload = l.onerror = () => fertig();
      document.head.append(l);
    }));
  }
  return stile.get(name);
}
