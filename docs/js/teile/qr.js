// QR-Codes als SVG: So wandern Einkaufsliste, Rezept oder Bestellung vom Rechner aufs Handy – ganz ohne Server.
import qrcode from '../../vendor/qrcode.js';
import { roh, esc } from '../kern/dom.js';

qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

/** Module eines QR-Codes als Zeilen aus true/false; null, wenn der Text nicht hineinpasst. */
export function qrModule(text, stufe = 'M') {
  try {
    const qr = qrcode(0, stufe);
    qr.addData(String(text), 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    return Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => qr.isDark(y, x)));
  } catch { return null; }
}

/**
 * QR-Code als fertiges SVG (wie roh()). Immer schwarz auf weiß mit hellem Rand – so liest ihn jede Kamera,
 * auch im dunklen Thema.
 * @param {string} text  Inhalt, meist ein Link
 * @param {{ klasse?: string, titel?: string, rand?: number, stufe?: 'L'|'M'|'Q'|'H' }} o
 */
export function qrSvg(text, { klasse = '', titel = 'QR-Code', rand = 3, stufe = 'M' } = {}) {
  const m = qrModule(text, stufe) || qrModule(text, 'L');
  if (!m) return roh('');
  let d = '';
  m.forEach((zeile, y) => {
    for (let x = 0; x < zeile.length; x++) {
      if (!zeile[x]) continue;
      let l = 1;
      while (zeile[x + l]) l++;
      d += `M${x + rand} ${y + rand}h${l}v1h-${l}z`;
      x += l;
    }
  });
  const g = m.length + rand * 2;
  return roh(`<svg class="qr${klasse ? ' ' + esc(klasse) : ''}" viewBox="0 0 ${g} ${g}" role="img" aria-label="${esc(titel)}" shape-rendering="crispEdges"><rect width="${g}" height="${g}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`);
}
