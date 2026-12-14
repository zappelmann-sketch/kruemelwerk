// Kennwerte und Regeln für die Ernährungsweisen (Keto, Low Carb, Low Fat, High Protein, Mediterran, Low GI …) – ohne DOM,
// läuft im Browser und in Node. Die Urteile selbst fällt rechnen/eignung.js; hier stehen die Zahlen dahinter.
//
// Alle Anteile beziehen sich auf den Brennwert des ganzen Rezepts (Stammdaten: kcal je 100 g): Fett zählt 9 kcal je Gramm,
// verwertbare Kohlenhydrate und Eiweiß je 4 kcal. Zuckeralkohole wie Erythrit führen die Stammdaten mit 0 g Kohlenhydraten.
import { ZUTATEN } from '../daten/zutaten.js';
import { KONFLIKTE, PROFIL, RICHTWERTE as RW } from '../daten/profile.js';

/**
 * Kennwerte eines Rezepts aus seinen Zutatenzeilen (posten()) und Nährwerten (naehrwerte()) – nach einem Tausch neu gerechnet.
 * @returns {{ kh, fett, eiweiss, ges, basis, gi, giOffen, gl, khStueck, fett100, eigenAnteil, kcal }}
 *   kh, fett, eiweiss  Anteil an der Energie in %
 *   ges                Anteil der gesättigten Fettsäuren am Fett in %
 *   basis              Anteil der Energie aus Nüssen, Samen, Olivenöl, Früchten, Hülsenfrüchten und Vollkorn in %
 *   gi                 geschätzter glykämischer Index: Mittel der Zutaten, gewichtet nach ihren verwertbaren Kohlenhydraten (FAO/WHO 1998)
 *   giOffen            Anteil der Kohlenhydrate (0–1) aus Zutaten, für die kein GI-Wert vorliegt
 *   gl                 glykämische Last je Stück (GI × Kohlenhydrate je Stück ÷ 100)
 *   khStueck           verwertbare Kohlenhydrate je Stück in g;  fett100  Fett je 100 g Gebäck
 *   eigenAnteil        Anteil der Energie (0–1) aus eigenen Zutaten des Geräts – für sie kennt die App weder GI noch Herkunft
 */
export function kennwerte(zeilen, n) {
  const g = n.gesamt;
  const kcal = g.kcal > 0 ? g.kcal : 0;
  const anteil = (x) => (kcal > 0 ? (x / kcal) * 100 : 0);
  let khMit = 0, khOhne = 0, summe = 0, basis = 0, eigen = 0;
  for (const p of zeilen) {
    const zt = ZUTATEN[p.z];
    const gramm = p.gramm * p.haftet;
    const kh = (zt.naehr.kh * gramm) / 100;
    const energie = (zt.naehr.kcal * gramm) / 100;
    if (kh > 0) {
      if (typeof zt.gi === 'number') { khMit += kh; summe += kh * zt.gi; } else khOhne += kh;
    }
    if ((zt.w || []).includes('basis')) basis += energie;
    if (zt.eigen) eigen += energie;
  }
  const khAlle = khMit + khOhne;
  const gi = khMit > 0 ? summe / khMit : 0;
  return {
    kh: anteil(g.kh * 4), fett: anteil(g.fett * 9), eiweiss: anteil(g.eiweiss * 4),
    ges: g.fett > 0 ? (g.ges / g.fett) * 100 : 0,
    basis: anteil(basis), gi, giOffen: khAlle > 0 ? khOhne / khAlle : 0, gl: (gi * n.jeStueck.kh) / 100,
    khStueck: n.jeStueck.kh, fett100: n.je100.fett, eigenAnteil: kcal > 0 ? eigen / kcal : 0, kcal,
  };
}

/**
 * Erfüllt ein Kennwert ein Ziel? 2 = ja · 1 = im Bereich „fast“ (Proteinquelle, GI-Grenzbereich) · 0 = nein.
 * Sonderfall glykämischer Index: Bei weniger als 1 g verwertbaren Kohlenhydraten je Stück spielt er praktisch keine Rolle.
 */
export function zielGrad(ziel, k) {
  if (ziel.kennzahl === 'gi' && k.khStueck < RW.khEgal) return 2;
  const w = k[ziel.kennzahl];
  if (ziel.max != null) return w <= ziel.max ? 2 : ziel.fast != null && w <= ziel.fast ? 1 : 0;
  return w >= ziel.min ? 2 : ziel.fast != null && w >= ziel.fast ? 1 : 0;
}

/** Schlechtester Grad über alle Ziele eines Profils (2, wenn es keine Zahlen-Ziele hat). */
export const profilGrad = (p, k) => (p.ziele || []).reduce((g, z) => Math.min(g, zielGrad(z, k)), 2);

/** Liegt ein erfülltes Ziel so nah an seiner Schwelle, dass andere Produkte oder Stückgrößen es kippen könnten? */
export function istKnapp(ziel, k) {
  if (ziel.fast != null || zielGrad(ziel, k) !== 2) return false;
  if (ziel.kennzahl === 'gi' && k.khStueck < RW.khEgal) return false;
  const w = k[ziel.kennzahl];
  const grenze = ziel.max ?? ziel.min;
  return Math.abs(grenze - w) < grenze * RW.knapp;
}

const KONFLIKT_ART = { widerspruch: 'Widerspruch', spannung: 'Verträgt sich schlecht', doppelt: 'Doppelt', hinweis: 'Zu beachten' };
const KONFLIKT_NAME = { diabetes: 'Diabetes' };          // „Kohlenhydrate“ (kurz) wäre in einer Überschrift missverständlich
/** Wie ein Profil in Überschriften und auf Knöpfen heißt („Keto“, „Ohne Nüsse“, „Diabetes“). */
export const rufname = (id) => KONFLIKT_NAME[id] || PROFIL[id].kurz;
const RANG = { widerspruch: 0, spannung: 1, hinweis: 2, doppelt: 3 };
const aufzaehlen = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}`);

/**
 * Welche der eingeschalteten Profile widersprechen, reiben oder doppeln sich? Reine Regelprüfung nach KONFLIKTE.
 * @param {string[]} aktiv  Kennungen der eingeschalteten Profile
 * @returns {{ art, profile: string[], titel, text }[]}  das Schwerste zuerst
 */
export function konflikte(aktiv) {
  const an = new Set((aktiv || []).filter((id) => PROFIL[id]));
  const aus = [];
  for (const regel of KONFLIKTE) {
    const a = regel.a.filter((id) => an.has(id)), b = regel.b.filter((id) => an.has(id));
    if (!a.length || !b.length) continue;
    const namen = (ids) => aufzaehlen(ids.map(rufname));
    const titel = `${KONFLIKT_ART[regel.art]}: ${namen(a)} ${a.length + b.length > 2 ? 'mit' : 'und'} ${namen(b)}`;
    aus.push({ art: regel.art, profile: [...a, ...b], titel, text: regel.text });
  }
  return aus.sort((x, y) => RANG[x.art] - RANG[y.art]);
}
