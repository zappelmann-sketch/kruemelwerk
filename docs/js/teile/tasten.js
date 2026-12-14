// Tastenkürzel, die auf jeder Seite gelten. Sie bestehen aus einzelnen Zeichen und lassen sich deshalb in den
// Einstellungen abschalten (WCAG 2.1.4): Wer mit Sprachsteuerung arbeitet, löst sie sonst aus Versehen aus.
// Tab, Enter, Esc und die Pfeiltasten gehören nicht dazu – sie funktionieren immer.
import { lesen } from '../kern/speicher.js';
import { gehe } from '../kern/router.js';

/** Nach „g“: der Buchstabe und wohin er führt. Die Hilfe-Seite zeigt genau diese Liste. */
export const ZIELE = {
  r: { pfad: '', name: 'Rezepte' },
  p: { pfad: 'plan', name: 'Backplan' },
  e: { pfad: 'einkauf', name: 'Einkauf' },
  o: { pfad: 'ofen', name: 'Ofen & Wecker' },
  f: { pfad: 'familie', name: 'Familie' },
  m: { pfad: 'eigene', name: 'Meine Rezepte' },
  t: { pfad: 'tagebuch', name: 'Backtagebuch' },
  s: { pfad: 'einstellungen', name: 'Einstellungen' },
  h: { pfad: 'hilfe', name: 'Hilfe' },
};

export const kuerzelAn = () => lesen('einstellungen.kuerzel') !== false;

/** true, wenn gerade Text getippt wird oder ein Dialog offen ist – dann bleiben die Kürzel still. */
export function tipptText(ziel) {
  if (document.querySelector('dialog[open]')) return true;
  return ziel instanceof Element && !!ziel.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

function zurSuche() {
  const feld = () => document.querySelector('#inhalt input[type="search"]');
  const hin = () => { const f = feld(); if (f) { f.focus(); f.select(); } return !!f; };
  if (hin()) return;
  document.addEventListener('kw:ansicht', hin, { once: true });
  gehe('');
}

let nachG = 0;   // Zeitpunkt des letzten „g“

export function einrichten() {
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing || e.repeat) return;
    if (!kuerzelAn() || tipptText(e.target)) { nachG = 0; return; }
    const taste = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (taste === '?') { e.preventDefault(); nachG = 0; gehe('hilfe'); return; }
    if (taste === '/') { e.preventDefault(); nachG = 0; zurSuche(); return; }
    const jetzt = Date.now();
    if (taste === 'g') { nachG = jetzt; return; }
    if (nachG && jetzt - nachG < 1500 && Object.hasOwn(ZIELE, taste)) {
      e.preventDefault(); e.stopImmediatePropagation();
      nachG = 0;
      gehe(ZIELE[taste].pfad);
      return;
    }
    if (e.key.length === 1) nachG = 0;
  }, true);
}
