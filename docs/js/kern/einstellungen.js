// Wendet die Einstellungen auf das Dokument an (Thema, Schrift, Größe, Bewegung) und hält sie aktuell.
import { lesen, abonnieren } from './speicher.js';

const dunkel = window.matchMedia('(prefers-color-scheme: dark)');
const kontrast = window.matchMedia('(prefers-contrast: more)');

export function themaErmitteln(e = lesen('einstellungen')) {
  if (e.thema && e.thema !== 'auto') return e.thema;
  if (kontrast.matches) return 'kontrast';
  return dunkel.matches ? 'dunkel' : 'hell';
}

export function anwenden() {
  const e = lesen('einstellungen');
  const d = document.documentElement;
  const thema = themaErmitteln(e);
  d.dataset.thema = thema;
  if (e.schrift === 'lesbar') d.dataset.schrift = 'lesbar'; else delete d.dataset.schrift;
  if (e.grosseKnoepfe) d.dataset.knoepfe = 'gross'; else delete d.dataset.knoepfe;
  if (e.bewegung === 'aus' || e.bewegung === 'an') d.dataset.bewegung = e.bewegung; else delete d.dataset.bewegung;
  d.style.setProperty('--skala', String((e.schriftgroesse || 100) / 100));
  const farbe = { hell: '#14503f', dunkel: '#0b1b17', kontrast: '#000000' }[thema];
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', farbe);
}

export function einrichten() {
  anwenden();
  abonnieren('einstellungen', anwenden);
  dunkel.addEventListener('change', anwenden);
  kontrast.addEventListener('change', anwenden);
}

/** Kurzform für Rechenfunktionen: nur die Felder, die Mengen und Temperaturen beeinflussen. */
export const kuechenEinstellungen = () => {
  const e = lesen('einstellungen');
  return { ofen: e.ofen, grad: e.grad, blecheGleichzeitig: e.blecheGleichzeitig, loeffel: e.loeffel, knetMenge: e.knetMenge, strompreis: e.strompreis };
};
