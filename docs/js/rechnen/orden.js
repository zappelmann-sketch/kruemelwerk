// Backtagebuch und Orden rechnen – ohne DOM, läuft auch in Node. Alles wird aus dem Zustand abgeleitet
// (tagebuch, favoriten, plan, gesehen, familie, profil); gespeichert wird nur orden[<id>] = '<ISO-Datum>' beim ersten Erreichen.
// Der Zustand kann aus einer eingespielten Sicherung stammen – jede Funktion hier verträgt fehlende und kaputte Felder und wirft nie.
import { REZEPT } from '../daten/rezepte/index.js';
import { ORDEN } from '../daten/orden.js';

const istObjekt = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const liste = (x) => (Array.isArray(x) ? x : []);
const zwei = (n) => String(n).padStart(2, '0');
/** Rezept zu einer Kennung – nur eigene Einträge, damit „constructor“ oder „toString“ aus einer Sicherung kein Rezept sind. */
export const rezeptVon = (id, rezepte = REZEPT) => (typeof id === 'string' && istObjekt(rezepte) && Object.hasOwn(rezepte, id) ? rezepte[id] : null);

/** Datum aus Date, ISO-Text, „JJJJ-MM-TT“ (als Ortszeit, mittags) oder Millisekunden; unbrauchbar → null. */
export function datumLesen(wert) {
  let d = null;
  if (wert instanceof Date) d = new Date(wert.getTime());
  else if (typeof wert === 'string') {
    const nur = /^(\d{4})-(\d{2})-(\d{2})$/.exec(wert.trim());
    d = nur ? new Date(Number(nur[1]), Number(nur[2]) - 1, Number(nur[3]), 12) : new Date(wert);
  } else if (typeof wert === 'number' && Number.isFinite(wert)) d = new Date(wert);
  if (!d || Number.isNaN(d.getTime())) return null;
  const j = d.getFullYear();
  return j >= 2000 && j <= 2200 ? d : null;
}

/** „JJJJ-MM-TT“ eines Datums in Ortszeit. */
export const tagSchluessel = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;

/** 1. Advent eines Jahres (Ortszeit, Mitternacht): vier Sonntage vor Weihnachten – 2026 ist es der 29. November. */
export function ersterAdvent(jahr) {
  const weihnachten = new Date(jahr, 11, 25);
  const tag = weihnachten.getDay();                       // 0 = Sonntag
  const vierter = new Date(jahr, 11, 25 - (tag === 0 ? 7 : tag));
  return new Date(vierter.getFullYear(), vierter.getMonth(), vierter.getDate() - 21);
}

/** Zählt als „vor dem 1. Advent“: vom 1. Oktober bis zum Samstag vor dem 1. Advent. */
export function vorDemAdvent(d) {
  if (!(d instanceof Date)) return false;
  const j = d.getFullYear();
  return d >= new Date(j, 9, 1) && d < ersterAdvent(j);
}

/**
 * Tagebuch geprüft und vereinheitlicht: [{ id, rezept, stueck, datum (Date|null), tag ('JJJJ-MM-TT'|null), notiz, sterne, index }].
 * index = Stelle im gespeicherten Feld (zum Ändern und Löschen). Kaputte Einträge (keine Objekte) fallen heraus.
 */
export function tagebuchLesen(zustand) {
  const roh = istObjekt(zustand) ? liste(zustand.tagebuch) : [];
  const aus = [];
  roh.forEach((e, index) => {
    if (!istObjekt(e)) return;
    const datum = datumLesen(e.datum);
    const n = Number(e.stueck);
    const s = Math.round(Number(e.sterne));
    aus.push({
      id: typeof e.id === 'string' || typeof e.id === 'number' ? String(e.id) : `eintrag-${index}`,
      rezept: typeof e.rezept === 'string' ? e.rezept : '',
      stueck: Number.isFinite(n) && n > 0 ? Math.min(100000, Math.round(n)) : 0,
      datum, tag: datum ? tagSchluessel(datum) : null,
      notiz: typeof e.notiz === 'string' ? e.notiz : '',
      sterne: Number.isFinite(s) ? Math.min(5, Math.max(0, s)) : 0,
      index,
    });
  });
  return aus;
}

/** Neueste zuerst; Einträge ohne brauchbares Datum ans Ende. */
export function sortieren(eintraege) {
  return [...eintraege].sort((a, b) => (b.datum ? b.datum.getTime() : -Infinity) - (a.datum ? a.datum.getTime() : -Infinity) || a.index - b.index);
}

/**
 * Bilanz des Tagebuchs: { eintraege, stueck, sorten, backtage, jeSorte: [{ rezept, stueck, mal, schnitt }], liebling: { rezept, grund: 'sterne'|'oft', schnitt, mal } | null }
 * Stück zählen auch Einträge, deren Rezept es nicht mehr gibt; Sorten und Lieblingsrezept nur bekannte Rezepte.
 */
export function bilanz(eintraege, rezepte = REZEPT) {
  const je = new Map();
  let stueck = 0;
  const tage = new Set();
  for (const e of liste(eintraege)) {
    stueck += e.stueck || 0;
    if (e.tag) tage.add(e.tag);
    if (!rezeptVon(e.rezept, rezepte)) continue;
    const s = je.get(e.rezept) || { rezept: e.rezept, stueck: 0, mal: 0, sterne: 0, bewertet: 0 };
    s.stueck += e.stueck || 0; s.mal += 1;
    if (e.sterne > 0) { s.sterne += e.sterne; s.bewertet += 1; }
    je.set(e.rezept, s);
  }
  const name = (id) => String((rezeptVon(id, rezepte) || {}).name || id);
  const jeSorte = [...je.values()].map((s) => ({ rezept: s.rezept, stueck: s.stueck, mal: s.mal, schnitt: s.bewertet ? s.sterne / s.bewertet : 0 }))
    .sort((a, b) => b.stueck - a.stueck || b.mal - a.mal || name(a.rezept).localeCompare(name(b.rezept), 'de'));
  const bewertete = jeSorte.filter((s) => s.schnitt > 0);
  let liebling = null;
  if (bewertete.length) {
    const b = [...bewertete].sort((x, y) => y.schnitt - x.schnitt || y.mal - x.mal || y.stueck - x.stueck)[0];
    liebling = { rezept: b.rezept, grund: 'sterne', schnitt: b.schnitt, mal: b.mal };
  } else if (jeSorte.length) {
    const b = [...jeSorte].sort((x, y) => y.mal - x.mal || y.stueck - x.stueck)[0];
    liebling = { rezept: b.rezept, grund: 'oft', schnitt: 0, mal: b.mal };
  }
  return { eintraege: liste(eintraege).length, stueck, sorten: je.size, backtage: tage.size, jeSorte, liebling };
}

const ANGENOMMEN_NICHT = new Set(['neu', 'abgelehnt']);

/** Die Kennzahlen, aus denen die Orden-Regeln lesen. */
function fakten(z, heute, rezepte) {
  const eintraege = tagebuchLesen(z);
  const ende = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + 1);   // Einträge aus der Zukunft zählen für Datumsorden nicht
  const datiert = eintraege.filter((e) => e.datum && e.datum < ende);
  const bekannt = eintraege.filter((e) => rezeptVon(e.rezept, rezepte));
  const jeTag = new Map();
  for (const e of datiert) jeTag.set(e.tag, (jeTag.get(e.tag) || 0) + e.stueck);
  const familie = istObjekt(z.familie) ? z.familie : {};
  const eingang = liste(familie.eingang).filter(istObjekt);
  const beispiele = new Set(eingang.filter((b) => b.beispiel).map((b) => b.id));
  const plan = liste(z.plan).filter(istObjekt);
  const gesehen = istObjekt(z.gesehen) ? z.gesehen : {};
  return {
    eintraege: eintraege.length,
    sorten: new Set(bekannt.map((e) => e.rezept)).size,
    laender: new Set(bekannt.map((e) => rezepte[e.rezept].land).filter(Boolean)).size,
    gesamt: eintraege.reduce((s, e) => s + e.stueck, 0),
    tagHoechst: Math.max(0, ...jeTag.values()),
    backtage: jeTag.size,
    reife: bekannt.some((e) => Number((rezepte[e.rezept].lagerung || {}).reife) >= 3),
    frueh: datiert.some((e) => vorDemAdvent(e.datum)),
    bewertet: eintraege.filter((e) => e.sterne > 0).length,
    notizen: eintraege.filter((e) => e.notiz.trim()).length,
    favoriten: new Set(liste(z.favoriten).filter((id) => rezeptVon(id, rezepte))).size,
    planSorten: new Set(plan.map((p) => p.rezept).filter((id) => rezeptVon(id, rezepte))).size,
    profile: istObjekt(z.profil) ? new Set(liste(z.profil.aktiv).filter((p) => typeof p === 'string' && p)).size : 0,
    bestellung: eingang.some((b) => !b.beispiel && typeof b.status === 'string' && !ANGENOMMEN_NICHT.has(b.status))
      || plan.some((p) => p.bestellung && !beispiele.has(p.bestellung)),
    kitzeln: gesehen.kitzeln === true,
    puderzucker: gesehen.puderzucker === true,
  };
}

const ja = (wahr) => ({ ist: wahr ? 1 : 0, soll: 1 });
/** Regel je Orden: aus den Fakten → { ist, soll }. Erreicht ist er, wenn ist ≥ soll. */
const REGELN = {
  'erstes-blech': (f) => ({ ist: f.eintraege, soll: 1 }),
  tellerbunt: (f) => ({ ist: f.sorten, soll: 5 }),
  weltreise: (f) => ({ ist: f.laender, soll: 5 }),
  'lebkuchen-geduld': (f) => ja(f.reife),
  fruehaufsteher: (f) => ja(f.frueh),
  hundertschaft: (f) => ({ ist: f.tagHoechst, soll: 100 }),
  ofenwarm: (f) => ({ ist: f.backtage, soll: 5 }),
  tausendsassa: (f) => ({ ist: f.gesamt, soll: 1000 }),
  feinschmecker: (f) => ({ ist: f.bewertet, soll: 5 }),
  'omas-notizbuch': (f) => ({ ist: f.notizen, soll: 3 }),
  herzenssache: (f) => ({ ist: f.favoriten, soll: 3 }),
  'gut-geplant': (f) => ({ ist: f.planSorten, soll: 3 }),
  'an-alle-gedacht': (f) => ja(f.profile > 0),
  familienbaeckerei: (f) => ja(f.bestellung),
  kitzelmeister: (f) => ja(f.kitzeln),
  'puderzucker-schnee': (f) => ja(f.puderzucker),
};

/**
 * Stand aller Orden: [{ id, name, text, icon, stufe, geheim, wink, erreicht, abgeleitet, seit, fortschritt: { ist, soll } }]
 * erreicht = jetzt aus dem Zustand abgeleitet ODER früher schon erreicht (orden[id] gespeichert) – einmal verdient bleibt verdient.
 * seit = gespeichertes ISO-Datum des ersten Erreichens oder null.
 * @param {object} zustand   der ganze Zustandsbaum (darf leer oder kaputt sein)
 * @param {{ heute?: Date|string, rezepte?: object }} o   heute für Datumsgrenzen; rezepte zum Nachschlagen (Tests)
 */
export function ordenStand(zustand, { heute = new Date(), rezepte = REZEPT } = {}) {
  let f;
  const z = istObjekt(zustand) ? zustand : {};
  const tag = datumLesen(heute) || new Date();
  try { f = fakten(z, tag, istObjekt(rezepte) ? rezepte : REZEPT); } catch { f = null; }
  const gespeichert = istObjekt(z.orden) ? z.orden : {};
  return ORDEN.map((o) => {
    let p = { ist: 0, soll: 1 };
    try { if (f && REGELN[o.id]) p = REGELN[o.id](f); } catch { /* bleibt 0 */ }
    const soll = Math.max(1, Number(p.soll) || 1);
    const ist = Math.max(0, Number(p.ist) || 0);
    const seitDatum = datumLesen(gespeichert[o.id]);
    const abgeleitet = ist >= soll;
    const erreicht = abgeleitet || !!seitDatum;
    return {
      id: o.id, name: o.name, text: o.text, icon: o.icon, stufe: o.stufe || 1, geheim: !!o.geheim, wink: o.wink || '',
      erreicht, abgeleitet, seit: seitDatum ? seitDatum.toISOString() : null,
      fortschritt: { ist: erreicht ? soll : Math.min(ist, soll), soll },
    };
  });
}

/** Kennungen der Orden, die jetzt erreicht sind, aber noch kein gespeichertes Datum haben. */
export const neuErreicht = (stand) => liste(stand).filter((o) => o && o.erreicht && !o.seit).map((o) => o.id);
