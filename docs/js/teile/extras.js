// Kleine Überraschungen, die niemandem im Weg stehen.
import { bewegungErlaubt } from '../kern/dom.js';
import { lesen, setzen } from '../kern/speicher.js';
import { kuerzelAn, tipptText } from './tasten.js';

const merken = (name) => setzen('gesehen', { ...lesen('gesehen'), [name]: true });

/** Lässt ein paar Sekunden lang Puderzucker über die Seite rieseln. */
export function puderzucker() {
  if (!bewegungErlaubt() || document.querySelector('.zuckerschnee')) return false;
  const el = document.createElement('div');
  el.className = 'zuckerschnee';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = Array.from({ length: 40 }, (_, i) => `<i style="--x:${(i * 37) % 100};--g:${2 + (i % 4)};--t:${3 + (i % 5) * 0.6};--v:${(i % 10) * 0.25};--w:${((i * 13) % 60) - 30}"></i>`).join('');
  document.body.append(el);
  setTimeout(() => el.remove(), 8000);
  return true;
}

export function einrichten() {
  // Wer „zimt“ tippt (außerhalb von Eingabefeldern), bekommt Puderzucker – nur solange die Tastenkürzel eingeschaltet sind,
  // denn auch das ist ein Kürzel aus einzelnen Zeichen (WCAG 2.1.4).
  let getippt = '';
  document.addEventListener('keydown', (e) => {
    if (!kuerzelAn() || tipptText(e.target)) { getippt = ''; return; }
    if (e.ctrlKey || e.altKey || e.metaKey || e.key.length !== 1) return;
    getippt = (getippt + e.key.toLowerCase()).slice(-4);
    if (getippt === 'zimt' && puderzucker()) merken('puderzucker');
  });
  // Dreimal schnell aufs Zeichen im Kopf tippen: dasselbe für Handys.
  let tipps = [];
  const logo = document.querySelector('.logo-zeichen');
  if (logo) logo.addEventListener('click', (e) => {
    const jetzt = Date.now();
    tipps = [...tipps.filter((t) => jetzt - t < 1200), jetzt];
    if (tipps.length >= 3) { tipps = []; e.preventDefault(); if (puderzucker()) merken('puderzucker'); }
  });
}
