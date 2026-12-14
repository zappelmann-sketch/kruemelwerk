// Kennzahlen eines Rezepts in seiner Grundmenge – für Übersicht, Filter und Sortierung. Einmal gerechnet, dann gemerkt.
import { posten, bleche } from './mengen.js';
import { naehrwerte, allergene, merkmale } from './naehrwerte.js';
import { ZUTATEN } from '../daten/zutaten.js';

const merk = new Map();

/**
 * @returns {{ kcal, kh, zucker, fett, be, gewicht, allergene, merkmale, aktiv, ruhe, backen, gesamt, zutaten: Set, suchtext }}
 * Zeiten in Minuten: aktiv = Arbeitszeit, ruhe = Kühl-/Ruhezeit, backen = alle Bleche nacheinander, gesamt = Summe.
 */
export function kennzahlen(rezept) {
  const da = merk.get(rezept.id);
  if (da && da.rezept === rezept) return da.k;     // ein geändertes eigenes Rezept ist ein neues Objekt → neu rechnen
  const zeilen = posten(rezept);
  const n = naehrwerte(rezept, zeilen, rezept.ergibt.stueck);
  const backen = rezept.ofen ? Math.round(bleche(rezept, rezept.ergibt.stueck).minuten) : 0;
  const aktiv = rezept.zeiten.arbeit, ruhe = rezept.zeiten.ruhe || 0;
  const zutaten = new Set(zeilen.map((z) => z.z));
  const k = {
    kcal: n.jeStueck.kcal, unvollstaendig: n.unvollstaendig || [], kh: n.jeStueck.kh, zucker: n.jeStueck.zucker, fett: n.jeStueck.fett, be: n.be, gewicht: n.stueckgewicht,
    allergene: allergene(zeilen), merkmale: merkmale(zeilen), aktiv, ruhe, backen, gesamt: aktiv + ruhe + backen, zutaten,
    suchtext: [rezept.name, rezept.untertitel, rezept.region || '', ...(rezept.tags || []), ...[...zutaten].map((z) => ZUTATEN[z].name)].join(' ').toLowerCase(),
  };
  merk.set(rezept.id, { rezept, k });
  return k;
}

/** Für die Suche: Umlaute und Akzente angleichen („kipferl“ findet „Kipferl“, „creme“ findet „Crème“). */
export const glaetten = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
/** Umlaute umschreiben, wie man sie ohne deutsche Tastatur tippt: „Pfeffernüsse“ → „pfeffernuesse“. */
export const umschreiben = (s) => glaetten(String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue'));
/**
 * Passt ein Text zu allen Suchwörtern? Jedes Wort darf mit oder ohne Umlaut-Umschreibung vorkommen:
 * „pfeffernüsse“, „pfeffernusse“ und „pfeffernuesse“ finden alle „Pfeffernüsse“.
 */
export function passtZuSuche(text, worte) {
  const a = glaetten(text), b = umschreiben(text);
  return worte.every((w) => a.includes(w) || b.includes(w));
}
