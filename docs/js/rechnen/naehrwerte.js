// Nährwerte, Allergene und Kennzahlen eines Rezepts – berechnet aus den Zutatenzeilen (posten()).
import { ZUTATEN, ALLERGENE } from '../daten/zutaten.js';

const FELDER = ['kcal', 'fett', 'ges', 'kh', 'zucker', 'ballast', 'eiweiss', 'salz'];
export const BACKVERLUST = 0.1;   // Wasser, das im Ofen verdampft (Anteil am Teiggewicht), wenn das Rezept nichts anderes sagt

/**
 * @returns {{ gesamt, jeStueck, je100, teiggewicht, fertiggewicht, zusatzzucker, laktose, be, ke }}
 * gesamt/jeStueck/je100: Objekte mit kcal, fett, ges, kh, zucker, ballast, eiweiss, salz.
 */
export function naehrwerte(rezept, zeilen, stueck) {
  const gesamt = Object.fromEntries(FELDER.map((f) => [f, 0]));
  let teig = 0, zusatzzucker = 0, laktose = 0, polyole = 0;
  for (const p of zeilen) {
    const zt = ZUTATEN[p.z];
    const g = p.gramm * p.haftet;
    teig += g;
    for (const f of FELDER) gesamt[f] += (zt.naehr[f] * g) / 100;
    if (zt.m && zt.m.includes('zucker')) zusatzzucker += (zt.naehr.zucker * g) / 100;
    if (zt.m && zt.m.includes('polyol')) polyole += g;
    if (zt.lak) laktose += (zt.lak * g) / 100;
  }
  const verlust = rezept.backverlust ?? BACKVERLUST;
  const fertig = teig * (1 - verlust);
  const teilen = (n) => Object.fromEntries(FELDER.map((f) => [f, gesamt[f] / n]));
  const jeStueck = teilen(stueck);
  return {
    gesamt, jeStueck, je100: teilen(fertig / 100),
    teiggewicht: teig, fertiggewicht: fertig, stueckgewicht: fertig / stueck,
    zusatzzucker: zusatzzucker / stueck, laktose: laktose / stueck, polyole: polyole / stueck,
    be: jeStueck.kh / 12, ke: jeStueck.kh / 10,
  };
}

/** Allergene eines Rezepts: { enthalten: [{ id, name, durch: [Zutatennamen], arten }], spuren: [{ id, name, durch }] } */
export function allergene(zeilen) {
  const ent = new Map(), spur = new Map();
  for (const p of zeilen) {
    const zt = ZUTATEN[p.z];
    for (const a of zt.al || []) {
      if (!ent.has(a)) ent.set(a, { id: a, name: ALLERGENE[a], durch: [], arten: [] });
      const e = ent.get(a);
      if (!e.durch.includes(zt.name)) e.durch.push(zt.name);
      if (a === 'nuss' && zt.nuss && !e.arten.includes(zt.nuss)) e.arten.push(zt.nuss);
    }
    for (const a of zt.spur || []) {
      if (!spur.has(a)) spur.set(a, { id: a, name: ALLERGENE[a], durch: [] });
      if (!spur.get(a).durch.includes(zt.name)) spur.get(a).durch.push(zt.name);
    }
  }
  for (const a of ent.keys()) spur.delete(a);
  return { enthalten: [...ent.values()], spuren: [...spur.values()] };
}

/** Merkmale, die in den Zutaten vorkommen: { alkohol: ['Rum …'], honig: […], … } */
export function merkmale(zeilen) {
  const aus = {};
  for (const p of zeilen) for (const m of ZUTATEN[p.z].m || []) (aus[m] ||= []).includes(ZUTATEN[p.z].name) || aus[m].push(ZUTATEN[p.z].name);
  return aus;
}
