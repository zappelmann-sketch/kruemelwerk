// Eigene Rezepte und eigene Zutaten: Aus Eingaben, einer Sicherung oder einer eingelesenen Datei werden saubere Objekte in der
// Form der eingebauten Stammdaten – danach rechnet der Rest der App mit ihnen wie mit jedem anderen Rezept.
// Ohne DOM: läuft im Browser und in Node (Tests). Geprüft wird in rechnen/pruefen.js.
import { ZUTATEN, ALLERGENE, REGALE, MASSE } from '../daten/zutaten.js';
import { KATEGORIEN, LAENDER, SCHRITTE, GERAETE } from '../daten/begriffe.js';
import { posten } from './mengen.js';
import { naehrwerte } from './naehrwerte.js';
import { TAGS, ANPASSUNGEN, rezeptPruefen } from './pruefen.js';
import { umschreiben } from './kennzahlen.js';

/** Kennungen eigener Rezepte und Zutaten beginnen so – kein eingebautes Rezept und keine Stammzutat tut das. */
export const VORSILBE = 'mein-';
export const istEigeneId = (id) => typeof id === 'string' && id.length <= 64 && /^mein-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);

/** Grenzen, die auch die Maske kennen soll (maxlength, max). */
export const GRENZEN = {
  name: 70, untertitel: 140, region: 60, geschichte: 1200, gruppe: 40, zutatHinweis: 80, schrittTitel: 80, schrittText: 900, zusatz: 300,
  tipp: 300, problem: 160, loesung: 400, lagerOrt: 200, zutatName: 60, fotoAlt: 160,
  gruppen: 8, postenJeGruppe: 40, schritte: 40, tipps: 12, pannen: 12, rezepte: 300, zutaten: 300, stueck: 5000,
};
/** Merkmale, die sich bei einer eigenen Zutat ankreuzen lassen (Schlüssel wie ZUTATEN[].m). */
export const MERKMALE_EIGEN = { tier: 'tierisch (nicht vegan)', honig: 'Honig', alkohol: 'Alkohol', zucker: 'zählt als zugesetzter Zucker', gelatine: 'Gelatine' };
export const NAEHR_FELDER = ['kcal', 'fett', 'ges', 'kh', 'zucker', 'ballast', 'eiweiss', 'salz'];
// Mit diesen fünf Angaben vom Etikett gelten die Nährwerte als bekannt; gesättigte Fette, Ballaststoffe und Salz dürfen fehlen (= 0).
const NAEHR_NOETIG = ['kcal', 'fett', 'kh', 'zucker', 'eiweiss'];
const LAGER_ORT = 'In einer gut schließenden Dose, kühl und trocken.';

// Steuerzeichen raus, Leerraum glätten, kürzen. Zeilenumbrüche bleiben nur im Langtext.
const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim() : '');
const zahl = (v, min, max, sonst = null) => {
  if (v == null || v === '' || (typeof v !== 'number' && typeof v !== 'string')) return sonst;   // Objekte aus präparierten Dateien nie umwandeln
  const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : sonst;
};
const ganz = (v, min, max, sonst = null) => { const n = zahl(v, min, max, null); return n == null ? sonst : Math.round(n); };
const liste = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const ZEIT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/** „Omas Nusskipferl“ → „mein-omas-nusskipferl“. Ist die Kennung vergeben (vergeben(id) → true), kommt eine Zahl dahinter. */
export function neueKennung(name, vergeben = () => false) {
  const kern = umschreiben(String(name ?? '')).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'rezept';
  let id = VORSILBE + kern;
  for (let n = 2; vergeben(id) && n < 10000; n++) id = `${VORSILBE}${kern}-${n}`;
  return id;
}

/** Gasstufe zu einer Temperatur für Ober-/Unterhitze (grobe Zuordnung haushaltsüblicher Gasherde). */
export function gasStufe(ober) {
  const t = Number(ober) || 0;
  return t <= 155 ? '1' : t <= 165 ? '1–2' : t <= 172 ? '2' : t <= 185 ? '2–3' : t <= 195 ? '3' : t <= 210 ? '3–4' : t <= 225 ? '4' : '5';
}

/**
 * Eigene Zutat (aus der Maske, dem Zustand oder einer Datei) → Eintrag in der Form von ZUTATEN. null, wenn der Name fehlt.
 * roh: { name, mehrzahl?, einheit: 'g' | 'ml' | 'stk', gJe? (Gramm je ml bzw. je Stück), regal?,
 *        naehr?: { kcal, fett, ges, kh, zucker, ballast, eiweiss, salz } je 100 g, al?: [Allergen-Kürzel], alBekannt?: true, m?: [Merkmale] }
 * Fehlen Angaben, sagt der Eintrag das: ohneAngaben (Allergene und Merkmale nicht bestätigt) und ohneNaehr (keine Nährwerte) –
 * die App rechnet dann mit 0 und verspricht nichts.
 */
export function zutatFertigen(roh) {
  if (!istObjekt(roh)) return null;
  const name = text(roh.name, GRENZEN.zutatName);
  if (name.length < 2) return null;
  const einheit = ['g', 'ml', 'stk'].includes(roh.einheit) ? roh.einheit : 'g';
  const n = istObjekt(roh.naehr) ? roh.naehr : {};
  const naehrDa = NAEHR_NOETIG.every((f) => zahl(n[f], 0, f === 'kcal' ? 900 : 100) != null);
  const zt = {
    name, regal: typeof roh.regal === 'string' && Object.hasOwn(REGALE, roh.regal) && roh.regal !== 'haus' ? roh.regal : 'back', einheit,
    naehr: Object.fromEntries(NAEHR_FELDER.map((f) => [f, naehrDa ? zahl(n[f], 0, f === 'kcal' ? 900 : 100, 0) : 0])),
    kurz: name, eigen: true,
  };
  if (einheit !== 'g') zt.gJe = zahl(roh.gJe, 0.01, 2000, einheit === 'ml' ? 1 : 10);
  if (einheit === 'stk') { const mehr = text(roh.mehrzahl, GRENZEN.zutatName) || name; Object.assign(zt, { stueck: name, stuecke: mehr, mehr }); }
  const al = [...new Set(liste(roh.al, 20).filter((a) => typeof a === 'string' && Object.hasOwn(ALLERGENE, a)))];
  if (al.length) zt.al = al;
  const m = [...new Set(liste(roh.m, 20).filter((x) => typeof x === 'string' && Object.hasOwn(MERKMALE_EIGEN, x)))];
  if (m.length) zt.m = m;
  // Bestätigt ist nur, was vollständig verstanden wurde: Ein unbekanntes Kürzel („Gluten“, „nuesse“) darf nicht still wegfallen
  const verstanden = (v, erlaubt) => v == null || (Array.isArray(v) && v.length <= 20 && v.every((x) => typeof x === 'string' && Object.hasOwn(erlaubt, x)));
  if (roh.alBekannt !== true || !verstanden(roh.al, ALLERGENE) || !verstanden(roh.m, MERKMALE_EIGEN)) zt.ohneAngaben = true;
  if (!naehrDa) zt.ohneNaehr = true;
  return zt;
}

/** Eigene Zutat für den Zustand: nur bekannte Felder, saubere Werte (was zutatFertigen() später wieder liest). null, wenn der Name fehlt. */
export function zutatSaeubern(roh) {
  const zt = zutatFertigen(roh);
  if (!zt) return null;
  const aus = { name: zt.name, einheit: zt.einheit, regal: zt.regal, al: zt.al || [], alBekannt: !zt.ohneAngaben, m: zt.m || [] };
  if (zt.einheit !== 'g') aus.gJe = zt.gJe;
  if (zt.einheit === 'stk' && zt.mehr !== zt.name) aus.mehrzahl = zt.mehr;
  aus.naehr = zt.ohneNaehr ? null : { ...zt.naehr };
  return aus;
}

function zutatenFertigen(quelle) {
  const gruppen = [];
  const vergeben = new Set();
  for (const g of liste(quelle, GRENZEN.gruppen)) {
    if (!istObjekt(g)) continue;
    const zeilen = [];
    for (const p of liste(g.posten, GRENZEN.postenJeGruppe)) {
      if (!istObjekt(p) || typeof p.z !== 'string' || !/^[a-z0-9-]{1,64}$/.test(p.z)) continue;
      const zt = Object.hasOwn(ZUTATEN, p.z) ? ZUTATEN[p.z] : null;
      const zeile = { z: p.z, m: zahl(p.m, 0.0001, 100000, 0) };
      if (typeof p.e === 'string' && Object.hasOwn(MASSE, p.e) && zt && zt.mass && zt.mass[p.e]) zeile.e = p.e;
      // Der Schlüssel der Zeile bleibt, wie er ist – die Schritt-Texte nennen ihn. Nur Doppelte bekommen eine Zahl.
      let k = typeof p.k === 'string' && /^[a-z0-9-]{1,64}$/.test(p.k) ? p.k : p.z;
      for (let n = 2; vergeben.has(k) && n < 1000; n++) k = `${p.z}-${n}`;
      vergeben.add(k);
      if (k !== p.z) zeile.k = k;
      const hinweis = text(p.hinweis, GRENZEN.zutatHinweis);
      if (hinweis) zeile.hinweis = hinweis;
      if (p.optional === true) zeile.optional = true;
      const haftet = zahl(p.haftet, 0.01, 1, null);
      if (haftet != null && haftet < 1) zeile.haftet = haftet;
      zeilen.push(zeile);
    }
    if (zeilen.length) gruppen.push({ gruppe: text(g.gruppe, GRENZEN.gruppe), posten: zeilen });
  }
  return gruppen;
}

function ofenFertigen(q) {
  if (!istObjekt(q)) return null;
  const ober = ganz(q.ober, 1, 400, 0);
  const von = ganz(Array.isArray(q.minuten) ? q.minuten[0] : null, 1, 600, 0);
  const bis = Math.max(von, ganz(Array.isArray(q.minuten) ? q.minuten[1] : null, 1, 600, von));
  const umluft = ganz(q.umluft, 1, 400, null);
  return {
    ober, umluft: umluft != null && umluft < ober ? umluft : Math.max(0, ober - 20), gas: text(q.gas, 12) || gasStufe(ober),
    schiene: text(q.schiene, 40) || 'mittlere Schiene', minuten: [von, bis], proBlech: ganz(q.proBlech, 1, 500, 0),
    mehrereBleche: q.mehrereBleche !== false,
    braeunung: { stufe: ganz(istObjekt(q.braeunung) ? q.braeunung.stufe : null, 1, 5, 3), text: text(istObjekt(q.braeunung) ? q.braeunung.text : '', GRENZEN.zusatz) },
  };
}

function schritteFertigen(quelle, r) {
  const zeilen = new Set(r.zutaten.flatMap((g) => g.posten.map((p) => p.k || p.z)));
  const aus = [];
  let markiert = null;          // der Schritt, den die Eingabe ausdrücklich als Backschritt nennt
  for (const s of liste(quelle, GRENZEN.schritte)) {
    if (!istObjekt(s)) continue;
    const art = typeof s.art === 'string' && Object.hasOwn(SCHRITTE, s.art) ? s.art : 'vorbereiten';
    const schritt = { art, titel: text(s.titel, GRENZEN.schrittTitel) || SCHRITTE[art].name, text: text(s.text, GRENZEN.schrittText) };
    const nimm = [...new Set(liste(s.nimm, 60).filter((k) => typeof k === 'string' && zeilen.has(k)))];
    if (nimm.length) schritt.nimm = nimm;
    const geraete = [...new Set(liste(s.geraete, 20).filter((g) => typeof g === 'string' && Object.hasOwn(GERAETE, g)))];
    if (geraete.length) schritt.geraete = geraete;
    const minuten = zahl(s.minuten, 0.5, 20000, null);
    if (minuten != null) schritt.minuten = minuten;
    const wecker = istObjekt(s.timer) ? zahl(s.timer.minuten, 0.5, 20000, null) : null;
    if (wecker != null) schritt.timer = { name: text(s.timer.name, 60) || schritt.titel, minuten: wecker };
    for (const feld of ['tipp', 'warnung']) { const t = text(s[feld], GRENZEN.zusatz); if (t) schritt[feld] = t; }
    if (!schritt.text && !text(s.titel, GRENZEN.schrittTitel)) continue;      // ganz leere Schritte entfallen
    if (s.backen === true && art === 'backen' && !markiert) markiert = schritt;
    aus.push(schritt);
  }
  // Wird gebacken, hängt der Backwecker am ersten Schritt der Art „Backen“ (ein ausdrücklich markierter hat Vorrang).
  if (r.ofen) {
    const back = markiert || aus.find((s) => s.art === 'backen');
    if (back) { back.backen = true; delete back.timer; }
  }
  return aus;
}

/**
 * Macht aus einer Eingabe ein vollständiges Rezept in der Form der eingebauten: nimmt nur bekannte Felder, kürzt Texte, setzt
 * Vorgaben (Land, Kategorie, Lagerung, Umluft, Gasstufe …) und rechnet das Stückgewicht aus den Zutaten.
 * Was der Mensch angeben muss (Name, Stückzahl, Zutaten mit Menge, Schritte, beim Backen Temperatur, Zeit und Stück je Blech),
 * bleibt leer bzw. 0, wenn es fehlt – das meldet danach rezeptPruefen(rezept, { streng: false }).
 * Die Zutaten müssen bekannt sein (ZUTATEN einschließlich der eigenen), sonst bleibt die Zeile ohne Küchenmaß stehen und die Prüfung meldet sie.
 */
export function rezeptFertigen(roh) {
  const q = istObjekt(roh) ? roh : {};
  const r = { id: istEigeneId(q.id) ? q.id : '', eigen: true, name: text(q.name, GRENZEN.name), untertitel: text(q.untertitel, GRENZEN.untertitel) };
  const aussprache = text(q.aussprache, 60);
  if (aussprache) r.aussprache = aussprache;
  r.land = typeof q.land === 'string' && Object.hasOwn(LAENDER, q.land) ? q.land : 'DE';
  const region = text(q.region, GRENZEN.region);
  if (region) r.region = region;
  r.kategorie = typeof q.kategorie === 'string' && Object.hasOwn(KATEGORIEN, q.kategorie) ? q.kategorie : 'muerbe';
  r.schwierigkeit = ganz(q.schwierigkeit, 1, 3, 1);
  r.kinder = q.kinder === true;
  r.geschichte = text(q.geschichte, GRENZEN.geschichte);
  r.ergibt = { stueck: ganz(istObjekt(q.ergibt) ? q.ergibt.stueck : null, 1, GRENZEN.stueck, 0), gewicht: 0 };
  r.zutaten = zutatenFertigen(q.zutaten);
  const ofen = ofenFertigen(q.ofen);
  if (ofen) r.ofen = ofen;
  // Ohne Backen verdampft nichts; mit Backen gilt die Vorgabe des Rechenkerns, wenn nichts anderes angegeben ist.
  // Eine 0 beim Backen stammt aus der Zeit ohne Ofen (Rezept umgestellt) – dann ebenfalls die Vorgabe.
  const verlust = zahl(q.backverlust, 0, 0.6, null);
  if (!ofen) r.backverlust = 0; else if (verlust != null && verlust > 0) r.backverlust = verlust;
  r.schritte = schritteFertigen(q.schritte, r);
  r.geraete = [...new Set([...liste(q.geraete, 30), ...r.schritte.flatMap((s) => s.geraete || [])].filter((g) => typeof g === 'string' && Object.hasOwn(GERAETE, g)))];
  const arbeit = r.schritte.filter((s) => !['kuehlen', 'ruhen', 'backen', 'abkuehlen', 'trocknen'].includes(s.art)).reduce((sum, s) => sum + (s.minuten || 0), 0);
  const zeiten = istObjekt(q.zeiten) ? q.zeiten : {};
  r.zeiten = { arbeit: ganz(zeiten.arbeit, 1, 6000, Math.max(5, Math.round(arbeit)) || 30), ruhe: ganz(zeiten.ruhe, 0, 43200, 0) };
  r.omasTipps = liste(q.omasTipps, GRENZEN.tipps).map((t) => text(t, GRENZEN.tipp)).filter(Boolean);
  r.pannen = liste(q.pannen, GRENZEN.pannen).filter(istObjekt).map((p) => ({ problem: text(p.problem, GRENZEN.problem), loesung: text(p.loesung, GRENZEN.loesung) })).filter((p) => p.problem && p.loesung);
  const lager = istObjekt(q.lagerung) ? q.lagerung : {};
  r.lagerung = { ort: text(lager.ort, GRENZEN.lagerOrt) || LAGER_ORT, tage: ganz(lager.tage, 1, 730, 14) };
  const reife = ganz(lager.reife, 1, 90, null);
  if (reife != null) r.lagerung.reife = reife;
  const frieren = text(lager.einfrieren, GRENZEN.lagerOrt);
  if (frieren) r.lagerung.einfrieren = frieren;
  // Aussagen wie „glutenfrei gelingt“ (anpassung) und Gesundheitshinweise (hinweise) gehören zu erprobten, mitgebrachten Rezepten.
  // In eigenen Rezepten könnte sie niemand sehen oder ändern, und eine fremde Datei könnte damit etwas versprechen – also nie übernehmen.
  r.anpassung = {};
  const tags = new Set(liste(q.tags, 20).filter((t) => TAGS.includes(t)));
  if (ofen) tags.delete('ohne-backen'); else tags.add('ohne-backen');
  r.tags = TAGS.filter((t) => tags.has(t));
  if (q.foto === true) { r.foto = true; const alt = text(q.fotoAlt, GRENZEN.fotoAlt); if (alt) r.fotoAlt = alt; }
  for (const feld of ['erstellt', 'geaendert']) if (typeof q[feld] === 'string' && ZEIT.test(q[feld])) r[feld] = q[feld];
  // Stückgewicht aus den Zutaten – dafür müssen alle Zutaten bekannt sein und die Stückzahl stehen.
  try {
    if (r.ergibt.stueck > 0 && r.zutaten.length) {
      const n = naehrwerte(r, posten(r), r.ergibt.stueck);
      if (Number.isFinite(n.stueckgewicht) && n.stueckgewicht > 0) r.ergibt.gewicht = Math.max(0.5, Math.round(n.stueckgewicht * 10) / 10);
    }
  } catch { /* unbekannte Zutat: meldet die Prüfung */ }
  return r;
}

/** Fertigen und prüfen in einem Zug → { rezept, fehler, hinweise, werte }. Für Maske, Einhängen und Einlesen. */
export function rezeptBereiten(roh) {
  const rezept = rezeptFertigen(roh);
  const { fehler, hinweise, werte } = rezeptPruefen(rezept, { streng: false });
  if (!rezept.id) fehler.unshift({ feld: 'id', text: 'Dem Rezept fehlt die Kennung.' });
  return { rezept, fehler, hinweise, werte };
}

/** Leeres Rezept für die Maske („Neues Rezept“). */
export function leeresRezept() {
  return {
    id: '', name: '', untertitel: '', land: 'DE', region: '', kategorie: 'muerbe', schwierigkeit: 1, kinder: false, geschichte: '',
    ergibt: { stueck: 40 }, zeiten: { arbeit: 30, ruhe: 0 },
    ofen: { ober: 175, minuten: [10, 12], proBlech: 20, mehrereBleche: true, schiene: 'mittlere Schiene', braeunung: { stufe: 3, text: '' } },
    zutaten: [{ gruppe: '', posten: [] }], geraete: [], schritte: [], omasTipps: [], pannen: [],
    lagerung: { ort: '', tage: 14 }, tags: [], foto: false,
  };
}

/**
 * Entwurf für die Eingabemaske aus beliebiger Eingabe (Rezeptdatei, gespeicherter Entwurf, Sicherung): nur bekannte Felder,
 * Texte auf die GRENZEN gekürzt, Listen begrenzt, Auswahlwerte nur aus den Stammdaten, Zahlen als Zahl oder '' (= fehlt noch).
 * Anders als rezeptFertigen() ergänzt es keine Vorgaben und wirft nichts weg, was der Mensch noch ergänzen soll
 * (Zeilen ohne Menge, Schritte ohne Text). Ohne Kennung, Foto und Zeitstempel – die setzt erst das Speichern.
 */
export function entwurfKuerzen(roh) {
  const q = istObjekt(roh) ? roh : {};
  const t = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
  const z = (v) => zahl(v, -Infinity, Infinity, '');
  const kennung = (v) => typeof v === 'string' && /^[a-z0-9-]{1,64}$/.test(v);
  const o = (v) => (istObjekt(v) ? v : {});
  const r = {
    name: t(q.name, GRENZEN.name), untertitel: t(q.untertitel, GRENZEN.untertitel),
    land: typeof q.land === 'string' && Object.hasOwn(LAENDER, q.land) ? q.land : 'DE', region: t(q.region, GRENZEN.region),
    kategorie: typeof q.kategorie === 'string' && Object.hasOwn(KATEGORIEN, q.kategorie) ? q.kategorie : 'muerbe',
    schwierigkeit: ganz(q.schwierigkeit, 1, 3, 1),
    kinder: q.kinder === true, geschichte: t(q.geschichte, GRENZEN.geschichte),
    ergibt: { stueck: z(o(q.ergibt).stueck) }, zeiten: { arbeit: z(o(q.zeiten).arbeit), ruhe: z(o(q.zeiten).ruhe) },
    mitOfen: typeof q.mitOfen === 'boolean' ? q.mitOfen : istObjekt(q.ofen),
  };
  const aussprache = t(q.aussprache, 60);
  if (aussprache) r.aussprache = aussprache;
  if (istObjekt(q.ofen)) {
    const f = q.ofen, br = o(f.braeunung), min = Array.isArray(f.minuten) ? f.minuten : [];
    r.ofen = {
      ober: z(f.ober), umluft: z(f.umluft), schiene: t(f.schiene, 40) || 'mittlere Schiene', minuten: [z(min[0]), z(min[1])], proBlech: z(f.proBlech),
      mehrereBleche: f.mehrereBleche !== false,
      braeunung: { stufe: [1, 2, 3, 4, 5].includes(br.stufe) ? br.stufe : 3, text: t(br.text, GRENZEN.zusatz) },
    };
    const gas = t(f.gas, 12);
    if (gas) r.ofen.gas = gas;
  }
  const verlust = zahl(q.backverlust, 0, 0.6, null);
  if (verlust != null) r.backverlust = verlust;
  r.zutaten = liste(q.zutaten, GRENZEN.gruppen).filter(istObjekt).map((g) => ({
    gruppe: t(g.gruppe, GRENZEN.gruppe),
    posten: liste(g.posten, GRENZEN.postenJeGruppe).filter((p) => istObjekt(p) && kennung(p.z)).map((p) => {
      const zeile = { z: p.z, m: z(p.m) };
      if (typeof p.e === 'string' && Object.hasOwn(MASSE, p.e)) zeile.e = p.e;
      if (kennung(p.k)) zeile.k = p.k;
      const hinweis = t(p.hinweis, GRENZEN.zutatHinweis);
      if (hinweis) zeile.hinweis = hinweis;
      if (p.optional === true) zeile.optional = true;
      const haftet = zahl(p.haftet, 0.01, 1, null);
      if (haftet != null) zeile.haftet = haftet;
      return zeile;
    }),
  }));
  r.schritte = liste(q.schritte, GRENZEN.schritte).filter(istObjekt).map((s) => {
    const st = { art: typeof s.art === 'string' && Object.hasOwn(SCHRITTE, s.art) ? s.art : 'vorbereiten', titel: t(s.titel, GRENZEN.schrittTitel), text: t(s.text, GRENZEN.schrittText) };
    const nimm = liste(s.nimm, 60).filter(kennung);
    if (nimm.length) st.nimm = nimm;
    const geraete = liste(s.geraete, 20).filter((x) => typeof x === 'string' && Object.hasOwn(GERAETE, x));
    if (geraete.length) st.geraete = geraete;
    const minuten = z(s.minuten);
    if (minuten !== '') st.minuten = minuten;
    if (istObjekt(s.timer)) st.timer = { name: t(s.timer.name, 60), minuten: z(s.timer.minuten) };
    for (const feld of ['tipp', 'warnung']) { const x = t(s[feld], GRENZEN.zusatz); if (x) st[feld] = x; }
    if (s.backen === true) st.backen = true;
    return st;
  });
  r.geraete = liste(q.geraete, 30).filter((x) => typeof x === 'string' && Object.hasOwn(GERAETE, x));
  r.omasTipps = liste(q.omasTipps, GRENZEN.tipps).map((x) => t(x, GRENZEN.tipp));
  r.pannen = liste(q.pannen, GRENZEN.pannen).filter(istObjekt).map((p) => ({ problem: t(p.problem, GRENZEN.problem), loesung: t(p.loesung, GRENZEN.loesung) }));
  const lager = o(q.lagerung);
  r.lagerung = { ort: t(lager.ort, GRENZEN.lagerOrt), tage: z(lager.tage) };
  const reife = z(lager.reife);
  if (reife !== '') r.lagerung.reife = reife;
  const frieren = t(lager.einfrieren, GRENZEN.lagerOrt);
  if (frieren) r.lagerung.einfrieren = frieren;
  r.tags = [...new Set(liste(q.tags, 20).filter((x) => typeof x === 'string' && TAGS.includes(x)))];
  const fotoAlt = t(q.fotoAlt, GRENZEN.fotoAlt);
  if (fotoAlt) r.fotoAlt = fotoAlt;
  return r;
}

/** Kopie eines (eingebauten oder eigenen) Rezepts als Vorlage für ein eigenes: ohne Kennung, mit „(meine Art)“ am Namen. */
export function alsVorlage(rezept) {
  const k = JSON.parse(JSON.stringify(rezept));
  delete k.id; delete k.erstellt; delete k.geaendert; delete k.foto; delete k.fotoAlt; delete k.eigen;
  k.name = `${String(rezept.name).slice(0, GRENZEN.name - 13)} (meine Art)`;
  return k;
}

// ── Austausch als Datei ──────────────────────────────────────────────────────────────────────────────────────────────
export const DATEI_ART = 'rezept';
const FOTO_MUSTER = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const DATEI_GRENZE = 9000000;     // Zeichen; ein Rezept mit Foto liegt bei 0,2 bis 0,5 MB

/** Welche eigenen Zutaten braucht dieses Rezept (auch roh, etwa aus einer Sicherung)? → Kennungen */
export const eigeneZutatenVon = (rezept) => [...new Set(liste(istObjekt(rezept) ? rezept.zutaten : null, 1000).flatMap((g) => liste(istObjekt(g) ? g.posten : null, 1000).map((p) => (istObjekt(p) ? p.z : null))).filter(istEigeneId))];

/**
 * Sagen zwei eigene Zutaten (roh oder gesäubert) dasselbe über Einheit, Gewicht je ml/Stück, Nährwerte, Allergene und Merkmale?
 * Name, Abteilung und Bestätigung zählen nicht. Beim Einlesen entscheidet das, ob eine Zutat gleicher Kennung dieselbe ist.
 */
export function zutatGleich(a, b) {
  const kern = (roh) => { const z = zutatSaeubern(roh); return z ? JSON.stringify([z.einheit, z.gJe ?? null, [...z.al].sort(), [...z.m].sort(), z.naehr]) : null; };
  const x = kern(a);
  return x !== null && x === kern(b);
}

/**
 * Ersetzt Zutaten-Kennungen in den Zeilen eines (rohen) Rezepts: neu = { alteKennung: neueKennung }. Der Zeilenschlüssel bleibt
 * dabei, wie er war – so stimmen die Platzhalter in den Schritten weiter ({mein-nougat} meint die Zeile, nicht die Zutat).
 */
export function zutatenUmbenennen(rezept, neu) {
  if (!istObjekt(rezept) || !Array.isArray(rezept.zutaten) || !istObjekt(neu)) return rezept;
  const zeile = (p) => (istObjekt(p) && typeof p.z === 'string' && Object.hasOwn(neu, p.z)
    ? { ...p, k: typeof p.k === 'string' && /^[a-z0-9-]{1,64}$/.test(p.k) ? p.k : p.z, z: neu[p.z] } : p);
  return { ...rezept, zutaten: rezept.zutaten.map((g) => (istObjekt(g) && Array.isArray(g.posten) ? { ...g, posten: g.posten.map(zeile) } : g)) };
}

/**
 * Inhalt einer Rezeptdatei: das Rezept, die eigenen Zutaten, die es braucht (aus dem Zustand: { id: roh }), und das Foto als Data-URL.
 */
export function dateiInhalt(rezept, eigeneZutaten = {}, foto = null) {
  const zutaten = {};
  for (const id of eigeneZutatenVon(rezept)) { const z = zutatSaeubern(eigeneZutaten[id]); if (z) zutaten[id] = z; }
  return JSON.stringify({ app: 'kruemelwerk', art: DATEI_ART, v: 1, exportiert: new Date().toISOString(), rezept, zutaten, foto: typeof foto === 'string' && FOTO_MUSTER.test(foto) ? foto : null }, null, 1);
}

/**
 * Liest eine Rezeptdatei. Wirft einen Fehler mit verständlichem Text, wenn sie nicht passt.
 * → { rezept (roh, noch nicht gefertigt – die eigenen Zutaten müssen zuerst eingehängt sein), zutaten: { id: gesäubert }, foto: Data-URL | null }
 */
export function dateiLesen(inhalt) {
  if (typeof inhalt !== 'string' || inhalt.length > DATEI_GRENZE) throw new Error('Die Datei ist zu groß für ein Krümelwerk-Rezept.');
  let o = null;
  try { o = JSON.parse(inhalt); } catch { throw new Error('Die Datei lässt sich nicht lesen – sie ist beschädigt oder kein Krümelwerk-Rezept.'); }
  if (!istObjekt(o) || o.app !== 'kruemelwerk') throw new Error('Das ist keine Datei aus Krümelwerk.');
  if (o.art !== DATEI_ART || !istObjekt(o.rezept)) throw new Error(istObjekt(o.daten) ? 'Das ist eine vollständige Krümelwerk-Sicherung – sie wird in den Einstellungen eingespielt.' : 'In der Datei steckt kein Rezept.');
  if (zahl(o.v, -Infinity, Infinity, 1) > 1) throw new Error('Dieses Rezept stammt aus einer neueren Version von Krümelwerk und lässt sich hier nicht einlesen.');
  const zutaten = {};
  for (const [id, roh] of Object.entries(istObjekt(o.zutaten) ? o.zutaten : {}).slice(0, 80)) {
    if (!istEigeneId(id)) continue;
    const z = zutatSaeubern(roh);
    // Allergene bestätigt nur, wer das Etikett selbst gesehen hat – nicht die Datei
    if (z) zutaten[id] = { ...z, alBekannt: false };
  }
  return { rezept: o.rezept, zutaten, foto: typeof o.foto === 'string' && o.foto.length < DATEI_GRENZE && FOTO_MUSTER.test(o.foto) ? o.foto : null };
}
