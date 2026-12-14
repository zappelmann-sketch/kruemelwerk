// Passt ein Rezept zum Gesundheitsprofil? Regel-Engine ohne DOM (läuft auch in Node für Tests und Prüfer).
// Gerechnet wird nur aus den Zutaten (ZUTATEN: al, spur, lak, m, w, gi, naehr) und dem Feld `anpassung` der Rezepte – nie aus Handeinträgen.
//
//   bewerten(rezept, profil) → {
//     stufe:    'ok' | 'tausch' | 'achtung' | 'nein'           Gesamturteil (das strengste aller Profile)
//     ursprung: 'geeignet' | 'anpassen' | 'nein'               passt, wie es im Rezept steht · passt erst mit Tausch · passt nicht
//     unsicher: true, wenn mindestens eine Einordnung nicht sicher ist (Schätzung, Grenzfall, fehlende Angaben)
//     tausch:   { '<zutat>': { zu, faktor, grund, text, wort, merk, profile } }   nur gefüllt, wenn profil.anpassen (für posten())
//     vorschlag: wie tausch, aber immer gefüllt (was getauscht würde)
//     hinweise: [{ profil, stufe, titel, text, kurz, ursprung, unsicher }]   je eingeschaltetem Profil genau einer
//     grund:    Hauptgrund in Kurzform („Ohne Nüsse: enthält Marzipanrohmasse“), leer bei „passt“
//   }
//   marken(urteil) → Marken für Karten · uebersicht(profil) → alle Rezepte nach Stufe · widersprueche(profil) → Auswahl, die sich
//   widerspricht · schrittHinweise(rezept, urteil.tausch, einstellungen) → was sich durch die Tausche an den Arbeitsschritten ändert ·
//   ofenAnpassung(rezept, urteil.tausch, einstellungen) → die niedrigere Backtemperatur, wenn die Tausche sie verlangen
//   profil = { aktiv: ['glutenfrei', …], nurPassende, anpassen }
//
// Ablauf: 1. Für jede Zutat prüfen, ob ein Profil sie nicht verträgt. 2. Für diese Zutaten einen Ersatz suchen, den das Rezept
// erlaubt (anpassung.<art>.ok) und der zu allen Profilen passt. 3. Für Ernährungsweisen mit Zahlen-Kriterien (Keto, Low Carb,
// High Protein, Mediterran, Low GI) die kleinste Auswahl weiterer Tausche suchen, mit der die Kriterien erfüllt sind. 4. Das
// Rezept mit Tausch neu durchrechnen und jedes Profil auf dem Ergebnis prüfen – so bleibt z. B. Marzipan Mandel, auch wenn das
// Mehl getauscht wurde.
import { ZUTATEN } from '../daten/zutaten.js';
import { PROFIL, TAUSCH, RICHTWERTE as RW } from '../daten/profile.js';
import { REZEPTE } from '../daten/rezepte/index.js';
import { posten, gewicht, zahl, temperatur, temperaturKuehler } from './mengen.js';
import { naehrwerte } from './naehrwerte.js';
import { kennwerte, zielGrad, profilGrad, istKnapp, konflikte } from './ernaehrung.js';

export const STUFEN = {
  ok: { name: 'passt', marke: 'ok', icon: 'haken' },
  tausch: { name: 'mit Anpassung', marke: 'info', icon: 'verlauf' },
  achtung: { name: 'mit Vorsicht', marke: 'achtung', icon: 'warnung' },
  nein: { name: 'passt nicht', marke: 'nein', icon: 'kreuz' },
};
/** Stufen von gut nach schlecht */
export const REIHENFOLGE = ['ok', 'tausch', 'achtung', 'nein'];
const RANG = { ok: 0, tausch: 1, achtung: 2, nein: 3 };
const schlimmer = (a, b) => (RANG[b] > RANG[a] ? b : a);

const AL_KURZ = { gluten: 'Gluten', ei: 'Ei', milch: 'Milch', nuss: 'Schalenfrüchte', erdnuss: 'Erdnüsse', soja: 'Soja', sesam: 'Sesam', sulfit: 'Sulfite', lupine: 'Lupinen', sellerie: 'Sellerie', senf: 'Senf' };
const EIER = ['ei', 'eigelb', 'eiweiss'];
const NAMEN = {
  'weizenmehl-405': 'Weizenmehl', 'weizenmehl-550': 'Weizenmehl', hartweizengriess: 'Hartweizengrieß', margarine: 'Backmargarine', 'glutenfreie-mehlmischung': 'glutenfreie Mehlmischung', 'backoblaten-gf': 'glutenfreie Backoblaten',
  'laktosefreie-butter': 'laktosefreie Butter', sonnenblumenoel: 'neutrales Öl', zartbitterkuvertuere: 'Zartbitter-Kuvertüre', vollmilchkuvertuere: 'Vollmilch-Kuvertüre',
};

/** Name einer Zutat für den Fließtext („Mehl“, „gemahlene Mandeln“, „Ei“). */
export const nennen = (z) => NAMEN[z] || ZUTATEN[z].kurz || ZUTATEN[z].name.replace(/\s*\([^)]*\)$/, '');
const aufzaehlen = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}`);
const einmal = (l) => [...new Set(l)];
const gramm = (g) => `${zahl(g, g < 0.1 ? 2 : 1)} g`;
const erstGross = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** Darf das Rezept diese Tauschart? Laktosefreie Butter geht immer, alles andere nur mit anpassung.<art>.ok === true. */
export const erlaubt = (rezept, art) => !!(TAUSCH[art] && TAUSCH[art].immer) || !!(rezept.anpassung && rezept.anpassung[art] && rezept.anpassung[art].ok === true);
const anpassungsHinweis = (rezept, art) => (rezept.anpassung && rezept.anpassung[art] && rezept.anpassung[art].hinweis) || '';

/**
 * Wie verträgt ein Profil eine Zutat? Liste von Befunden { stufe: 'nein'|'stoert'|'achtung', art, a?, m?, text? }.
 * 'stoert' = Laktose: soll getauscht werden, wenn es geht; was bleibt, bewertet die Laktoserechnung.
 */
function befunde(p, z, rezept) {
  const zt = ZUTATEN[z];
  const al = zt.al || [], spur = zt.spur || [], m = zt.w ? [...(zt.m || []), ...zt.w] : zt.m || [];
  const aus = [];
  for (const a of p.allergene || []) {
    if (al.includes(a)) {
      const w = p.weich && p.weich[z];
      if (w && (!w.nurMit || erlaubt(rezept, w.nurMit))) aus.push({ stufe: 'achtung', art: 'weich', text: w.text });
      else aus.push({ stufe: 'nein', art: 'allergen', a });
    } else if (spur.includes(a)) aus.push({ stufe: 'achtung', art: 'spur', a });
  }
  for (const mk of Object.keys(p.merkmale || {})) if (m.includes(mk)) aus.push({ stufe: 'nein', art: 'merkmal', m: mk });
  for (const mk of Object.keys(p.achtung || {})) if (m.includes(mk)) aus.push({ stufe: 'achtung', art: 'merkmal', m: mk });
  if (p.laktose && (zt.lak || 0) >= RW.laktosefrei) aus.push({ stufe: 'stoert', art: 'laktose' });
  // Eigene Zutaten: Hat niemand Allergene und Merkmale bestätigt, kann kein Profil „passt“ sagen, das sich auf sie stützt.
  if (zt.ohneAngaben && ((p.allergene || []).length || Object.keys(p.merkmale || {}).length || Object.keys(p.achtung || {}).length || p.laktose)) aus.push({ stufe: 'achtung', art: 'unbekannt', a: 'angaben' });
  // Auch eine bestätigte eigene Zutat kennt nur Allergene und die Merkmale aus EIGEN_ERFRAGT. Fragt das Profil nach mehr
  // (Fruchtzucker, Histamin, ganze Nüsse, rohes Ei, Farbstoffe, Cumarin), bleibt das offen – also nie „passt“.
  else if (zt.eigen && fragtMehr(p)) aus.push({ stufe: 'achtung', art: 'unbekannt', a: 'eigen' });
  else if (zt.eigen && p.laktose && al.includes('milch')) aus.push({ stufe: 'achtung', art: 'unbekannt', a: 'laktose' });
  // „Nicht vegan: Butter“ sagt schon alles – „Enthält Milch: Butter“ wäre doppelt.
  if (aus.some((b) => b.stufe === 'nein' && b.art === 'merkmal')) return aus.filter((b) => !(b.stufe === 'nein' && b.art === 'allergen'));
  return aus;
}
const unvertraeglich = (p, z, rezept) => befunde(p, z, rezept).some((b) => b.stufe === 'nein' || b.stufe === 'stoert');

/** Passt eine (Ersatz-)Zutat zu allen Profilen? streng: auch keine Vorsicht-Befunde (für Wunsch-Tausche wie Zucker → Erythrit). */
const passtZuAllen = (z, profile, rezept, streng) => profile.every((p) => !befunde(p, z, rezept).some((b) => b.stufe !== 'achtung' || streng));

const wortMuster = new Map();
function fundstelle(text, wort) {
  if (!wortMuster.has(wort)) wortMuster.set(wort, new RegExp(`(^|[^\\p{L}])${wort}(?![\\p{L}])`, 'u'));
  const t = wortMuster.get(wort).exec(text);
  return t ? t.index : -1;
}

/** Mögliche Ersatzzutaten für z aus den erlaubten Arten; was der Anpassungshinweis des Rezepts nennt, kommt zuerst. */
function kandidaten(rezept, z, arten) {
  const aus = [];
  for (const [art, t] of Object.entries(TAUSCH)) {
    if (!arten.has(art) || !t.regeln[z] || !erlaubt(rezept, art)) continue;
    const hinweis = anpassungsHinweis(rezept, art);
    const liste = t.regeln[z].map((r, i) => ({ ...r, art, i, pos: r.wort ? fundstelle(hinweis, r.wort) : -1 }));
    liste.sort((a, b) => (a.pos < 0) - (b.pos < 0) || (a.pos >= 0 && b.pos >= 0 ? a.pos - b.pos : 0) || a.i - b.i);
    aus.push(...liste);
  }
  return aus;
}

const KEINE = new Set();
const zutatenVon = (rezept) => einmal(rezept.zutaten.flatMap((g) => g.posten.map((p) => p.z)));

/**
 * Tauschplan: { '<zutat>': { zu, faktor, grund (Art), text, wort, merk, profile } }
 * zielArten: Tauscharten, die zusätzlich für Zahlen-Kriterien angewandt werden; zielProfile: die Ernährungsweisen, die sie brauchen.
 * Ein Ersatz für ein Zahlen-Kriterium hat Vorrang: Gemahlene Mandeln statt Mehl erfüllen „glutenfrei“ und „Keto“ zugleich.
 */
function planen(rezept, profile, zielArten = KEINE, zielProfile = []) {
  const plan = {};
  for (const z of zutatenVon(rezept)) {
    let wer = profile.filter((p) => unvertraeglich(p, z, rezept));
    let arten = new Set(wer.flatMap((p) => p.tausch || []));
    // Wer nur tauscht, weil er es sich wünscht (Zucker → Erythrit), nimmt keinen Ersatz, den ein anderes Profil auch nur mit Vorsicht sieht.
    let streng = false;
    if (!wer.length) {
      wer = profile.filter((p) => p.wunsch && (ZUTATEN[z].m || []).includes(p.wunsch.merkmal));
      arten = new Set(wer.map((p) => p.wunsch.art));
      streng = true;
    }
    const passt = (c) => ZUTATEN[c.zu] && passtZuAllen(c.zu, profile, rezept, streng);
    let k = zielArten.size ? kandidaten(rezept, z, zielArten).find(passt) : null;
    const wollen = k ? zielProfile.filter((p) => p.zielArten.includes(k.art)) : [];
    if (!k && wer.length) k = kandidaten(rezept, z, arten).find(passt);
    if (k) plan[z] = { zu: k.zu, faktor: k.faktor, grund: k.art, text: k.grund, wort: k.wort || '', merk: k.merk || '', profile: einmal([...wer, ...wollen].map((p) => p.id)) };
  }
  return plan;
}

/** Cumarin je Stück: { zimt (g Zimt je Stück), mg (Cumarin je Stück bei Cassia-Zimt), quellen, geschaetzt } */
export function cumarin(rezept, { zeilen = null, stueck = rezept.ergibt.stueck } = {}) {
  const liste = zeilen || posten(rezept, { stueck });
  let zimt = 0, geschaetzt = false;
  const quellen = [];
  for (const r of liste) {
    if (!(ZUTATEN[r.z].m || []).includes('cumarin')) continue;
    const anteil = r.z === 'zimt' ? 1 : RW.zimtInMischung;
    if (anteil < 1) geschaetzt = true;
    zimt += r.gramm * r.haftet * anteil;
    if (!quellen.includes(nennen(r.z))) quellen.push(nennen(r.z));
  }
  return { zimt: zimt / stueck, mg: (zimt / stueck) * RW.cassia, quellen, geschaetzt };
}
/** Nach wie vielen Stück ist die tolerierbare Tagesmenge Cumarin (BfR: 0,1 mg je kg) bei diesem Körpergewicht erreicht? */
export function stueckBisTagesmenge(rezept, kg, c = cumarin(rezept)) {
  return c.mg > 0 ? (kg * RW.tdi) / c.mg : Infinity;
}
const stueckText = (n) => (n < 1 ? 'schon mit weniger als einem Stück' : `nach etwa ${zahl(Math.round(n))} Stück`);

/** Werte eines Rezepts ohne eine Tauschart (für den Vergleich „ohne Tausch wären es …“). */
function ohneArt(ctx, art) {
  const plan = Object.fromEntries(Object.entries(ctx.plan).filter(([, t]) => t.grund !== art));
  return naehrwerte(ctx.rezept, posten(ctx.rezept, { tausch: plan }), ctx.stueck);
}

/** „Zucker gegen Erythrit und Mehl gegen gemahlene Mandeln“ */
function tauschTeile(eintraege) {
  const nachZiel = new Map();
  for (const [z, t] of eintraege) { if (!nachZiel.has(t.zu)) nachZiel.set(t.zu, []); nachZiel.get(t.zu).push(nennen(z)); }
  return aufzaehlen([...nachZiel].map(([zu, von]) => `${aufzaehlen(einmal(von))} gegen ${nennen(zu)}`));
}

/**
 * Sätze zu einer Tauschart. Der Anpassungshinweis des Rezepts beschreibt den ganzen Tausch dieser Art mit dem Ersatz, den er nennt.
 * Tauscht Krümelwerk nur einen Teil (Laktose: Butter wird laktosefreie Butter, nur die Milch läuft über „ohne Milch“) oder einen
 * anderen Ersatz (Kokosöl statt Backmargarine), stehen stattdessen die Begründungen der Tauschregeln da.
 */
function artSaetze(rezept, plan, art, dieser = Object.entries(plan).filter(([, t]) => t.grund === art)) {
  const hinweis = anpassungsHinweis(rezept, art);
  const ganz = zutatenVon(rezept).filter((z) => TAUSCH[art].regeln[z]).every((z) => plan[z] && plan[z].grund === art);
  const passend = dieser.every(([, t]) => !t.wort || fundstelle(hinweis, t.wort) >= 0);
  const saetze = hinweis && ganz && passend ? [hinweis] : dieser.map(([, t]) => t.text);
  return einmal([...saetze, ...dieser.map(([, t]) => t.merk).filter(Boolean)]);
}

/** Text zu den Tauschen eines Profils. */
function tauschSaetze(p, ctx, eigene) {
  const teile = tauschTeile(eigene);
  const saetze = [ctx.anpassen ? `Krümelwerk tauscht ${teile}.` : `Tausche ${teile} – oder schalte im Gesundheitsprofil „Zutaten automatisch tauschen“ ein.`];
  for (const art of einmal(eigene.map(([, t]) => t.grund))) saetze.push(...artSaetze(ctx.rezept, ctx.plan, art, eigene.filter(([, x]) => x.grund === art)));
  return einmal(saetze);
}

/** Die Sätze eines Hinweises – um die herauszusuchen, die den Ofen betreffen. */
const saetzeVon = (text) => text.split(/(?<=[.!?])\s+(?=[\p{Lu}„\d])/u);
// Betrifft ein Satz das Backen selbst (Temperatur, Backzeit, Bräunung, Herausnehmen)? „30 Minuten länger kühlen“ gehört nicht dazu,
// das Rösten von Mehl vor dem Teig und ein Satz zum Brauch („… backen sie ohnehin ohne Ei“) auch nicht.
const OFEN_SATZ = /\d+\s*(?:Grad|°C)|\b[Bb]acke\b|\bbackst\b|\bbacken\b|Backzeit|\bbräun(?:t|en)\b|\b[ai]m Ofen\b|aus dem Ofen|ab der \p{L}+ Minute|nach \p{L}+ Minuten nach|Minuten? (?:kürzer|früher)|[Nn]imm[^.;:]*heraus|\bdunkeln\b|\bverbrenn|Bräunung|nach (?:der )?(?:Zeit|Uhr|Farbe)(?![\p{L}])/u;
const KEIN_OFEN_SATZ = /\brösten\b|\bohnehin (?:ohne|oft|mit)\b/;
const ABSENKUNG = /(\d+)\s*(?:Grad|°C)\s*(?:kühler|niedriger)/g;
const ETWAS_KUEHLER = /\b(?:etwas|ein wenig|leicht) (?:kühler|niedriger)\b/;

/** Die Sätze der Tausche, die den Ofen betreffen – je Tauschart die des Hinweises, sonst ihr allgemeiner Ofen-Hinweis. */
function ofenSaetze(rezept, plan, art) {
  const zumOfen = artSaetze(rezept, plan, art).flatMap(saetzeVon).filter((t) => OFEN_SATZ.test(t) && !KEIN_OFEN_SATZ.test(t));
  return zumOfen.length ? zumOfen : TAUSCH[art].ofen ? [TAUSCH[art].ofen] : [];
}
const tauschArten = (plan) => einmal(Object.values(plan).map((t) => t.grund)).filter((art) => TAUSCH[art]);

/**
 * Verlangen die Tausche eine niedrigere Backtemperatur? null oder { grad, mehrere, ungefaehr, alt, neu, kurz }:
 *   grad      die größte Absenkung, die ein Hinweis nennt („Backe sie 15 Grad kühler“) – nie die Summe; 0 bei „etwas kühler“
 *   mehrere   die Hinweise nennen unterschiedliche Absenkungen
 *   ungefaehr nur „etwas kühler“, ohne Zahl
 *   alt       die Angabe des Rezepts für den Ofen des Nutzers („175 °C Ober-/Unterhitze“)
 *   neu       die abgesenkte Angabe („160 °C Ober-/Unterhitze“) – null am Gasherd und bei „etwas kühler“
 *   kurz      „160 °C statt 175 °C Ober-/Unterhitze“ (null, wenn neu fehlt)
 * einstellungen: { ofen, grad }. Rezeptkopf, Backmodus, Backplan und Demo-Ofen zeigen damit dieselbe Temperatur wie die Schritte.
 */
export function ofenAnpassung(rezept, tausch, einstellungen = {}) {
  const plan = tausch || {};
  if (!rezept.ofen || !(rezept.ofen.ober > 0) || !rezept.schritte.some((s) => s.backen)) return null;
  const saetze = tauschArten(plan).flatMap((art) => ofenSaetze(rezept, plan, art));
  const grade = einmal(saetze.flatMap((t) => [...t.matchAll(ABSENKUNG)].map((m) => Number(m[1])))).sort((x, y) => y - x);
  const ungefaehr = !grade.length && saetze.some((t) => ETWAS_KUEHLER.test(t));
  if (!grade.length && !ungefaehr) return null;
  const alt = temperatur(rezept, einstellungen);
  const neu = grade.length ? temperaturKuehler(rezept, einstellungen, grade[0]) : null;
  // „160 °C statt 175 °C Ober-/Unterhitze“ – die Ofenart steht nur einmal da
  return { grad: grade[0] || 0, mehrere: grade.length > 1, ungefaehr, alt, neu, kurz: neu ? `${neu.replace(/ (?:Ober-\/Unterhitze|Umluft)$/, '')} statt ${alt}` : null };
}

/** Zusatz neben der Backtemperatur, wenn die Tausche kühler backen lassen („für dein Profil, sonst 175 °C“) – sonst ''. */
export const ofenZusatz = (o) => (!o ? ''
  : o.neu ? `für dein Profil, sonst ${o.alt.replace(/ (?:Ober-\/Unterhitze|Umluft)$/, '')}`
    : o.ungefaehr ? 'für dein Profil etwas kühler' : 'für dein Profil etwa eine halbe Stufe niedriger');

/**
 * Was sich durch die Tausche an den Arbeitsschritten ändert: { <Schrittnummer ab 0>: ['Hinweis', …] }.
 * Der Anpassungshinweis des Rezepts (oder die Begründung der Tauschregel) steht beim ersten Schritt, der eine getauschte Zutat
 * verarbeitet. Beim Backschritt stehen seine Sätze zum Ofen noch einmal (im Backmodus liegt der erste Schritt dann lange zurück) –
 * oder, wenn er zum Backen nichts sagt, der allgemeine Ofen-Hinweis der Tauschart. Nennen die Hinweise eine niedrigere Temperatur,
 * folgt dort, was das für den Ofen des Nutzers heißt (einstellungen: { ofen, grad }); bei mehreren Angaben gilt die größte.
 * Dieselbe Temperatur steht schon bei dem Schritt, der den Ofen vorheizt ({temp} im Text) – sonst wäre er beim Backen zu heiß.
 * tausch: urteil.tausch oder urteil.vorschlag aus bewerten().
 */
export function schrittHinweise(rezept, tausch, einstellungen = {}) {
  const aus = {};
  const plan = tausch || {};
  const dazu = (i, texte) => { for (const t of texte) { aus[i] ||= []; if (t && !aus[i].includes(t)) aus[i].push(t); } };
  const backen = rezept.schritte.findIndex((s) => s.backen);
  for (const art of tauschArten(plan)) {
    const zutaten = Object.keys(plan).filter((z) => plan[z].grund === art);
    const schluessel = rezept.zutaten.flatMap((g) => g.posten).filter((x) => zutaten.includes(x.z)).map((x) => x.k || x.z);
    const nutzt = (s) => (s.nimm || []).some((k) => schluessel.includes(k)) || schluessel.some((k) => (s.text || '').includes(`{${k}}`) || (s.text || '').includes(`{${k}*`) || (s.text || '').includes(`{${k}:`));
    const erster = Math.max(0, rezept.schritte.findIndex(nutzt));
    dazu(erster, artSaetze(rezept, plan, art));
    if (backen >= 0 && backen !== erster) dazu(backen, ofenSaetze(rezept, plan, art));
  }
  const o = backen >= 0 ? ofenAnpassung(rezept, plan, einstellungen) : null;
  if (o) {
    const gas = !o.neu && !o.ungefaehr;
    if (o.mehrere) dazu(backen, [`Die Anpassungen nennen unterschiedliche Absenkungen: Nimm die größte (${o.grad} Grad), nicht die Summe.`]);
    if (o.neu) dazu(backen, [`Für deinen Ofen heißt das: ${o.kurz}.`]);
    else if (gas) dazu(backen, ['Am Gasherd heißt das: etwa eine halbe Stufe niedriger.']);
    const vorheizen = o.neu ? `Mit den getauschten Zutaten backst du kühler: ${o.kurz}.`
      : gas ? 'Mit den getauschten Zutaten backst du kühler: Stell den Gasherd etwa eine halbe Stufe niedriger ein.'
        : 'Mit den getauschten Zutaten backst du etwas kühler, als es hier steht.';
    rezept.schritte.forEach((s, i) => { if (i < backen && /\{temp\}/.test(s.text || '')) dazu(i, [vorheizen]); });
  }
  return aus;
}

/** Warum gibt es für diese Zutaten keinen Tausch? */
function warumNicht(p, ctx, zutaten) {
  const saetze = [];
  let ohneErsatz = false;
  for (const z of zutaten) {
    const arten = (p.tausch || []).filter((art) => TAUSCH[art].regeln[z]);
    if (!arten.length) { ohneErsatz = true; continue; }
    const verboten = arten.filter((art) => !erlaubt(ctx.rezept, art));
    if (verboten.length === arten.length) {
      for (const art of verboten) {
        const h = anpassungsHinweis(ctx.rezept, art);
        saetze.push(h ? `Ein Tausch gelingt hier nicht: ${h}` : `„${TAUSCH[art].name}“ ist für dieses Rezept nicht erprobt.`);
      }
    } else saetze.push(`Für ${nennen(z)} passt kein Ersatz zu deinen übrigen Einstellungen.`);
  }
  if (ohneErsatz && !saetze.length) saetze.push('Dafür gibt es keinen Ersatz, der genauso gelingt.');
  return einmal(saetze);
}

// ── Ernährungsweisen mit Zahlen-Kriterien (Profile mit `ziele`) ──

/** Reihenfolge, in der Tauscharten für Zahlen-Kriterien probiert werden: erst der Zucker, dann das Mehl, dann das Fett. */
const ZIEL_FOLGE = ['zuckerarm', 'nussmehl', 'olivenoel', 'vollkorn'];

/** Prozentzahl fürs Auge: ganze Zahl, nahe an einer Grenze mit einer Nachkommastelle – und nie auf der falschen Seite der Grenze. */
function prozent(x, ...grenzen) {
  const g = grenzen.filter((v) => v != null).sort((a, b) => Math.abs(x - a) - Math.abs(x - b))[0];
  if (g == null || Math.abs(x - g) >= 1) return zahl(Math.round(x));
  let r = Math.round(x * 10) / 10;
  if (x > g && r <= g) r = g + 0.1;
  if (x < g && r >= g) r = g - 0.1;
  return zahl(r, 1);
}

/** Ein Kennwert als Satzteil: „46 % der Energie aus Kohlenhydraten“ */
function kennText(ziel, k) {
  const g = ziel.max ?? ziel.min;
  switch (ziel.kennzahl) {
    case 'kh': return `${prozent(k.kh, g)} % der Energie aus Kohlenhydraten`;
    case 'fett': return `${prozent(k.fett, g)} % der Energie aus Fett`;
    case 'eiweiss': return `${prozent(k.eiweiss, g, ziel.fast)} % der Energie aus Eiweiß`;
    case 'ges': return `${prozent(k.ges, g)} % gesättigte Fettsäuren im Fett`;
    case 'basis': return `${prozent(k.basis, g)} % der Energie aus Nüssen, Samen, Olivenöl, Früchten und Vollkorn`;
    default: return k.khStueck < RW.khEgal ? `weniger als ${zahl(RW.khEgal)} g Kohlenhydrate je Stück` : `ein geschätzter glykämischer Index von etwa ${zahl(Math.round(k.gi))}`;
  }
}
const kennTexte = (p, k) => aufzaehlen(p.ziele.map((z) => kennText(z, k)));
/** Halbsatz für Vergleiche: „wären es 38 % der Energie aus Kohlenhydraten“ · „läge der geschätzte glykämische Index bei etwa 61“ */
function vergleich(p, k, bleibt = false) {
  if (p.ziele.length === 1 && p.ziele[0].kennzahl === 'gi' && k.khStueck >= RW.khEgal) return `${bleibt ? 'bliebe' : 'läge'} der geschätzte glykämische Index bei etwa ${zahl(Math.round(k.gi))}`;
  return `${bleibt ? 'blieben' : 'wären'} es ${kennTexte(p, k)}`;
}

/** Der ganze Satz zu einem Zahlen-Kriterium, mit Grenze und Einordnung. */
function zielSatz(p, ziel, k, n) {
  const g = ziel.max ?? ziel.min;
  const grad = zielGrad(ziel, k);
  switch (ziel.kennzahl) {
    case 'kh': return `Kohlenhydrate liefern ${prozent(k.kh, g)} % der Energie (${gramm(n.jeStueck.kh)} je Stück); die Grenze für ${p.kurz} liegt bei ${zahl(g)} %.`;
    case 'fett': return `Fett liefert ${prozent(k.fett, g)} % der Energie (${gramm(n.jeStueck.fett)} je Stück); die Grenze für ${p.kurz} liegt bei ${zahl(g)} %.`;
    case 'eiweiss': return `Eiweiß liefert ${prozent(k.eiweiss, g, ziel.fast)} % der Energie (${gramm(n.jeStueck.eiweiss)} je Stück). ${grad === 2
      ? `Das ist ein hoher Proteingehalt (ab ${zahl(g)} %).`
      : grad === 1 ? `Damit ist das Gebäck eine Proteinquelle (ab ${zahl(ziel.fast)} %); ein hoher Proteingehalt beginnt bei ${zahl(g)} %.`
        : `Als Proteinquelle gilt ein Lebensmittel ab ${zahl(ziel.fast)} %, ein hoher Proteingehalt beginnt bei ${zahl(g)} %.`}`;
    case 'ges': return `Vom Fett sind ${prozent(k.ges, g)} % gesättigte Fettsäuren; die Grenze für ${p.kurz} liegt bei einem Drittel.`;
    case 'basis': return `${prozent(k.basis, g)} % der Energie stammen aus Nüssen, Samen, Olivenöl, Früchten oder Vollkorn; mindestens ein Drittel soll es sein.`;
    default:
      if (k.khStueck < RW.khEgal) return `Ein Stück enthält weniger als ${zahl(RW.khEgal)} g verwertbare Kohlenhydrate – der glykämische Index spielt dann praktisch keine Rolle.`;
      return `Geschätzter glykämischer Index: etwa ${zahl(Math.round(k.gi))}; glykämische Last je Stück etwa ${zahl(k.gl, k.gl < 10 ? 1 : 0)}. ${grad === 2
        ? `Bis ${zahl(g)} ordnet Krümelwerk das als niedrig ein.`
        : grad === 1 ? `Zwischen ${zahl(g)} und ${zahl(ziel.fast)} lässt sich nicht sicher sagen, ob der Wert niedrig ist – als niedrig gilt ein gemessener Wert bis ${zahl(RW.giNiedrig)}.`
          : `Als niedrig gilt ein Wert bis ${zahl(RW.giNiedrig)}.`}`;
  }
}

/** Ein Stand der Rechnung: Tauschplan, Zutatenzeilen, Nährwerte und Kennwerte. */
function rechne(rezept, profile, stueck, zielArten = KEINE, zielProfile = []) {
  const plan = planen(rezept, profile, zielArten, zielProfile);
  const zeilen = posten(rezept, { stueck, tausch: plan });
  const n = naehrwerte(rezept, zeilen, stueck);
  return { plan, zeilen, n, k: kennwerte(zeilen, n) };
}

/** Alle nicht leeren Teilmengen – die kleinsten zuerst, bei gleicher Größe in der Reihenfolge der Liste. */
function teilmengen(liste) {
  const aus = [];
  for (let maske = 1; maske < 1 << liste.length; maske++) aus.push(liste.filter((_, i) => maske & (1 << i)));
  return aus.sort((a, b) => a.length - b.length);
}

/**
 * Sucht die kleinste Auswahl an Tauscharten, mit der möglichst viele Zahlen-Kriterien sicher erfüllt sind. Passt das Rezept schon
 * so, wird nichts getauscht („von Haus aus geeignet“). Bringt ein Tausch kein Kriterium weiter, unterbleibt er.
 */
function zielSuche(rezept, profile, stueck, zieler) {
  const basis = rechne(rezept, profile, stueck);
  basis.grade = zieler.map((p) => profilGrad(p, basis.k));
  if (basis.grade.every((g) => g === 2)) return basis;
  const offen = zieler.filter((p, i) => basis.grade[i] < 2);
  // Für die Suche zählt ein nur knapp erreichtes Kriterium weniger als ein klar erreichtes: Bringt ein weiterer Tausch eine sichere
  // Einordnung, ist das die bessere Wahl. Was schon ohne Tausch passt, bleibt dagegen unangetastet – auch wenn es knapp ist.
  const noten = (st) => {
    st.grade ||= zieler.map((p) => profilGrad(p, st.k));
    st.noten = zieler.map((p, i) => (st.grade[i] === 2 && offen.includes(p) && p.ziele.some((z) => istKnapp(z, st.k)) ? 1.5 : st.grade[i]));
    st.erfuellt = st.noten.filter((g) => g === 2).length;
    st.summe = st.noten.reduce((a, b) => a + b, 0);
    return st;
  };
  let stand = noten(basis);
  const zutaten = zutatenVon(rezept);
  const moeglich = ZIEL_FOLGE.filter((art) => offen.some((p) => p.zielArten.includes(art)) && erlaubt(rezept, art) && zutaten.some((z) => TAUSCH[art].regeln[z]));
  if (!moeglich.length) return stand;
  // Bringen alle Tausche zusammen kein Kriterium weiter, tut es auch keine kleinere Auswahl – das spart bei den meisten Rezepten die Suche.
  const voll = noten(rechne(rezept, profile, stueck, new Set(moeglich), offen));
  if (!voll.noten.some((g, i) => g > basis.noten[i])) return stand;
  for (const auswahl of teilmengen(moeglich)) {
    const st = auswahl.length === moeglich.length ? voll : noten(rechne(rezept, profile, stueck, new Set(auswahl), offen));
    if (st.erfuellt > stand.erfuellt || (st.erfuellt === stand.erfuellt && st.summe > stand.summe)) stand = st;
    if (stand.erfuellt === zieler.length) break;
  }
  // Wem der Tausch nichts gebracht hat, der hat ihn nicht veranlasst – es sei denn, er bliebe sonst ohne Begründung.
  zieler.forEach((p, i) => {
    if (stand.noten[i] > basis.noten[i]) return;
    for (const t of Object.values(stand.plan)) { const rest = t.profile.filter((id) => id !== p.id); if (rest.length) t.profile = rest; }
  });
  return stand;
}

/** Warum verfehlt das Rezept ein Zahlen-Kriterium – und was brächte ein Tausch? */
function zielGruende(p, ctx) {
  const { rezept } = ctx;
  if (!p.zielArten.length) return p.ohneTausch ? [p.ohneTausch] : [];
  const zutaten = zutatenVon(rezept);
  const saetze = [], moeglich = [];
  for (const art of p.zielArten) {
    if (!zutaten.some((z) => TAUSCH[art].regeln[z])) continue;       // nichts im Rezept, was diese Art tauschen könnte
    if (erlaubt(rezept, art)) { moeglich.push(art); continue; }
    const h = anpassungsHinweis(rezept, art);
    saetze.push(h ? `„${TAUSCH[art].name}“ gelingt hier nicht: ${h}` : `„${TAUSCH[art].name}“ ist für dieses Rezept nicht erprobt.`);
  }
  if (moeglich.length) {
    const st = rechne(rezept, ctx.profile, ctx.stueck, new Set(moeglich), [p]);
    const helfer = Object.entries(st.plan).filter(([, t]) => moeglich.includes(t.grund));
    const gesperrt = moeglich.filter((art) => !helfer.some(([, t]) => t.grund === art));
    if (gesperrt.length) saetze.push(`${aufzaehlen(gesperrt.map((art) => `„${TAUSCH[art].name}“`))} verträgt sich nicht mit deinen übrigen Einstellungen.`);
    if (!helfer.length) return saetze;
    if (profilGrad(p, st.k) > 0) saetze.push(`Wenn du ${tauschTeile(helfer)} tauschst, ${vergleich(p, st.k)} – das verträgt sich aber nicht mit deinen übrigen Ernährungsweisen.`);
    else saetze.push(`Auch wenn du ${tauschTeile(helfer)} tauschst, ${vergleich(p, st.k, true)}.`);
  }
  return saetze;
}

/** Titel eines Hinweises: Ernährungsweisen sagen dazu, ob das Rezept von Haus aus passt oder angepasst werden muss. */
function titelVon(p, stufe, ursprung, unsicher, sonder) {
  if (!p.weise) return `${p.kurz} – ${STUFEN[stufe].name}`;
  if (stufe === 'nein') return `${p.kurz} – passt nicht`;
  if (sonder) return `${p.kurz} – ${sonder}${ursprung === 'anpassen' ? ' (mit Anpassung)' : ''}`;
  const wie = ursprung === 'anpassen' ? 'passt mit Anpassung' : 'passt von Haus aus';
  if (stufe !== 'achtung') return `${p.kurz} – ${wie}`;
  return unsicher ? `${p.kurz} – ${wie}, aber unsicher` : `${p.kurz} – ${ursprung === 'anpassen' ? 'mit Anpassung und Vorsicht' : 'mit Vorsicht'}`;
}

/** Ein Profil auf dem getauschten Rezept prüfen → { profil, stufe, titel, text, kurz, ursprung, unsicher } */
function profilPruefen(p, ctx) {
  const { rezept, zeilen } = ctx;
  let stufe = 'ok', titel = null, unsicher = false, sonder = '', fremd = false;
  const kurz = { nein: '', tausch: '', achtung: '' };     // Hauptgrund je Stufe, der erste zählt
  const neinS = [], tauschS = [], achtungS = [], extraS = [], schlussS = [];
  const inZeilen = einmal(zeilen.map((r) => r.z));

  // 1. Befunde je Zutat, gesammelt nach Grund
  const gruppen = new Map();
  for (const z of inZeilen) {
    for (const b of befunde(p, z, rezept)) {
      if (b.stufe === 'stoert') continue;
      const schluessel = b.art === 'weich' ? `w:${b.text}` : `${b.stufe}:${b.art}:${b.a || b.m}`;
      if (!gruppen.has(schluessel)) gruppen.set(schluessel, { ...b, zutaten: [] });
      gruppen.get(schluessel).zutaten.push(z);
    }
  }
  const neinZutaten = [];
  for (const g of gruppen.values()) {
    const namen = aufzaehlen(einmal(g.zutaten.map(nennen)));
    if (g.stufe === 'nein') {
      neinZutaten.push(...g.zutaten);
      if (g.art === 'allergen') {
        const arten = g.a === 'nuss' ? einmal(g.zutaten.map((z) => ZUTATEN[z].nuss).filter(Boolean)) : [];
        neinS.push(`Enthält ${AL_KURZ[g.a] || g.a}${arten.length ? ` (${aufzaehlen(arten)})` : ''}: ${namen}.`);
      } else neinS.push(p.merkmale[g.m].replace('{z}', namen));
      kurz.nein ||= `enthält ${namen}`;
    } else if (g.art === 'spur') {
      achtungS.push(`Kann je nach Hersteller ${AL_KURZ[g.a] || g.a} enthalten: ${namen} – ${g.a === 'gluten' ? 'achte auf das Glutenfrei-Zeichen' : 'prüf das Etikett'}.`);
      kurz.achtung ||= `Spuren möglich (${namen})`;
    } else if (g.art === 'weich') {
      achtungS.push(g.text);
      kurz.achtung ||= `${namen} prüfen`;
    } else if (g.art === 'unbekannt') {
      unsicher = true;
      achtungS.push(g.a === 'laktose' ? `Wie viel Laktose in ${namen} steckt, weiß Krümelwerk nicht – das Etikett sagt es.`
        : g.a === 'eigen' ? `Von ${namen} (eigene Zutat) kennt Krümelwerk nur Allergene und die Angaben, die du eingetragen hast. Ob die Zutat für dieses Profil eine Rolle spielt, sagt dir das Etikett.`
          : `Für ${namen} (eigene Zutat) sind keine Allergene und Inhaltsstoffe bestätigt – prüf das Etikett, bevor du dich auf diese Einschätzung verlässt.`);
      kurz.achtung ||= g.a === 'eigen' ? `Eigene Zutat prüfen (${namen})` : `Angaben fehlen (${namen})`;
    } else {
      achtungS.push(erstGross(p.achtung[g.m].replace('{z}', namen)));
      kurz.achtung ||= namen;
    }
    stufe = schlimmer(stufe, g.stufe);
  }
  if (neinZutaten.length) neinS.push(...warumNicht(p, ctx, einmal(neinZutaten)));

  // 2. Tausche, die dieses Profil braucht
  const eigene = Object.entries(ctx.plan).filter(([, t]) => t.profile.includes(p.id));
  if (eigene.length) {
    tauschS.push(...tauschSaetze(p, ctx, eigene));
    stufe = schlimmer(stufe, 'tausch');
    kurz.tausch = eigene.slice(0, 2).map(([z, t]) => `${nennen(z)} → ${nennen(t.zu)}`).join(', ');
  }

  // 3. Zahlen-Kriterien der Ernährungsweisen: erst die Zahlen, dann der Tausch, dann der Vergleich
  if (p.ziele) {
    const { k, n } = ctx;
    const grad = profilGrad(p, k);
    const zeigen = ctx.anpassen || !eigene.length ? { k, n } : ctx.roh;        // die Zahlen, die auch auf der Rezeptseite stehen
    const tauschText = tauschS.splice(0);
    for (const ziel of p.ziele) extraS.push(zielSatz(p, ziel, zeigen.k, zeigen.n));
    if (p.ziele.some((z) => z.kennzahl === 'fett') && grad === 2 && k.fett100 <= RW.fettarm100) extraS.push(`Mit ${gramm(k.fett100)} Fett je 100 g dürfte das Gebäck sogar „fettarm“ heißen (höchstens ${zahl(RW.fettarm100)} g je 100 g).`);
    if (eigene.length) {
      extraS.push(...tauschText);
      extraS.push(ctx.anpassen ? `Ohne Tausch ${vergleich(p, ctx.roh.k)}.` : `Mit dem Tausch ${vergleich(p, k)}.`);
      if (eigene.some(([, t]) => t.zu === 'erythrit') && !tauschText.some((t) => t.includes('abführend'))) extraS.push('Erythrit ist ein Zuckeralkohol: Er zählt nicht als verwertbares Kohlenhydrat, kann in größeren Mengen aber abführend wirken.');
    } else if (grad > 0 && Object.keys(ctx.plan).length && profilGrad(p, ctx.roh.k) < grad) {
      // Passt das Rezept nur dank der Tausche anderer Einstellungen, ist es für diese Ernährungsweise nicht „von Haus aus“ geeignet.
      fremd = true;
      extraS.push(`Das gilt mit den Tauschen deiner übrigen Einstellungen – ohne sie ${vergleich(p, ctx.roh.k)}.`);
    }
    const verfehlt = p.ziele.find((z) => zielGrad(z, k) < 2);
    if (grad === 0) {
      stufe = 'nein';
      kurz.nein = kennText(verfehlt, k);
      extraS.push(...zielGruende(p, ctx));
    } else if (grad === 1) {
      stufe = schlimmer(stufe, 'achtung');
      kurz.achtung = kennText(verfehlt, k);
      sonder = verfehlt.fastTitel || 'nur zum Teil erfüllt';
      if (verfehlt.schaetzung) unsicher = true;
    }
    // Unsichere Einordnungen: Schätzung mit Lücken, eigene Zutaten, Werte knapp an der Grenze
    const zweifel = [];
    for (const ziel of p.ziele) {
      if (ziel.kennzahl === 'gi' && k.khStueck >= RW.khEgal && k.giOffen > RW.giOffen) zweifel.push(`Für ${zahl(Math.round(k.giOffen * 100))} % der Kohlenhydrate liegt kein Wert für den glykämischen Index vor – die Schätzung ist entsprechend unsicher.`);
      if ((ziel.kennzahl === 'gi' || ziel.kennzahl === 'basis') && k.eigenAnteil > RW.eigenOffen) zweifel.push('Deine eigenen Zutaten kann Krümelwerk hier nicht einordnen – das macht die Einordnung unsicher.');
      if (istKnapp(ziel, k)) zweifel.push('Der Wert liegt knapp an der Grenze. Nährwerte schwanken von Produkt zu Produkt – sicher ist diese Einordnung deshalb nicht.');
    }
    if (zweifel.length) {
      unsicher = true;
      extraS.push(...einmal(zweifel));
      if (grad > 0) { stufe = schlimmer(stufe, 'achtung'); kurz.achtung ||= 'Einordnung unsicher'; }
    }
    // Fehlen Nährwerte eigener Zutaten, stimmt kein Anteil – dann sagt Krümelwerk weder „passt“ noch „passt nicht“.
    if (n.unvollstaendig.length) {
      extraS.push(`Für ${aufzaehlen(n.unvollstaendig)} sind keine Nährwerte hinterlegt – die Anteile stimmen deshalb nicht, und Krümelwerk kann das Rezept nicht einordnen.`);
      unsicher = true;
      stufe = 'achtung';
      sonder = 'nicht einzuordnen';
      kurz.achtung = 'Nährwerte unvollständig';
    }
  }

  // 4. Besondere Prüfungen
  if (p.laktose) {
    const n = ctx.n;
    const je100 = n.stueckgewicht > 0 ? (n.laktose / n.stueckgewicht) * 100 : 0;
    if (je100 < RW.laktosefrei) extraS.push(`${eigene.length ? 'Damit ist das Gebäck' : 'Das Gebäck ist'} praktisch laktosefrei (unter 0,1 g Laktose je 100 g).`);
    else {
      const quellen = einmal(zeilen.filter((r) => (ZUTATEN[r.z].lak || 0) >= RW.laktosefrei).map((r) => nennen(r.z)));
      extraS.push(`Es ${eigene.length ? 'bleiben' : 'stecken'} etwa ${gramm(n.laktose)} Laktose je Stück darin${quellen.length ? ` (aus ${aufzaehlen(quellen)})` : ''}. Zum Vergleich: Ein Glas Milch hat rund ${zahl(Math.round(RW.milchGlas))} g. Viele vertragen kleine Mengen – das ist aber sehr verschieden.`);
      stufe = schlimmer(stufe, 'achtung');
      kurz.achtung = `${gramm(n.laktose)} Laktose je Stück`;
    }
  }

  if (p.diabetes) {
    const mit = ctx.n;
    const zuckerTausch = eigene.some(([, t]) => t.grund === 'zuckerarm');
    const ohne = zuckerTausch ? ohneArt(ctx, 'zuckerarm') : mit;
    const zeigen = ctx.anpassen ? mit : ohne;        // die Zahlen, die auch auf der Rezeptseite stehen
    const zahlen = (n) => `${gramm(n.jeStueck.kh)} Kohlenhydrate – ${zahl(n.be, 1)} BE oder ${zahl(n.ke, 1)} KE –, davon ${gramm(n.zusatzzucker)} zugesetzter Zucker`;
    const tauschText = tauschS.splice(0);          // hier in eigener Reihenfolge: erst die Zahlen, dann der Tausch
    extraS.push(`Je Stück (etwa ${gewicht(zeigen.stueckgewicht)}) ${zahlen(zeigen)}.`);
    if (zuckerTausch) {
      extraS.push(...tauschText);
      extraS.push(ctx.anpassen
        ? `Ohne Tausch wären es ${gramm(ohne.jeStueck.kh)} Kohlenhydrate (${zahl(ohne.be, 1)} BE).`
        : `Mit Erythrit wären es ${gramm(mit.jeStueck.kh)} Kohlenhydrate (${zahl(mit.be, 1)} BE).`);
      extraS.push('Erythrit ist ein Zuckeralkohol ohne nennenswerte Wirkung auf den Blutzucker; in größeren Mengen kann er abführend wirken. Die Kohlenhydrate aus Mehl, Nüssen und Früchten bleiben.');
    } else if (zeigen.zusatzzucker > 0.05 && !erlaubt(rezept, 'zuckerarm')) extraS.push('Den Zucker durch Erythrit zu ersetzen, gelingt bei diesem Rezept nicht.');
    if (mit.be >= RW.beAchtung) { stufe = schlimmer(stufe, 'achtung'); extraS.push('Ein Stück zählt damit als ganze BE oder mehr.'); }
    schlussS.push('Ob das Gebäck zu dir passt, kann Krümelwerk nicht beurteilen – die Insulindosis stimmst du mit deinem Diabetesteam ab.');
    titel = `Kohlenhydrate: ${zahl(zeigen.be, 1)} BE je Stück`;
    kurz.achtung = kurz.tausch = `${zahl(mit.be, 1)} BE je Stück`;
  }

  if (p.herz) {
    const ges = ctx.n.jeStueck.ges;
    extraS.push(`Je Stück ${gramm(ges)} gesättigte Fettsäuren – etwa ${zahl(Math.round((ges / RW.gesTag) * 100))} % der Obergrenze von rund ${RW.gesTag} g am Tag (DGE: höchstens 10 % der Energie, bei 2000 kcal).`);
    if (inZeilen.includes('butter') && erlaubt(rezept, 'milchfrei')) {
      const alt = naehrwerte(rezept, posten(rezept, { tausch: { ...ctx.plan, butter: { zu: 'margarine', faktor: 1 } } }), ctx.stueck).jeStueck.ges;
      if (alt < ges - 0.05) extraS.push(`Mit Backmargarine statt Butter wären es etwa ${gramm(alt)} – das Rezept verträgt den Tausch.`);
    }
    if (ges >= RW.gesAchtung) stufe = schlimmer(stufe, 'achtung');
    titel = `Gesättigte Fette: ${gramm(ges)} je Stück`;
    kurz.achtung = `${gramm(ges)} gesättigte Fette je Stück`;
  }

  if (p.cumarin) {
    const c = cumarin(rezept, { zeilen, stueck: ctx.stueck });
    if (c.mg > 0) {
      const n = stueckBisTagesmenge(rezept, p.cumarin.kg, c);
      extraS.push(`Zimt: Mit Cassia-Zimt steckt in einem Stück etwa ${zahl(c.mg, c.mg < 0.1 ? 2 : 1)} mg Cumarin${c.geschaetzt ? ' (Gewürzmischung zur Hälfte als Zimt gerechnet)' : ''}. Bei ${p.cumarin.kg} kg Körpergewicht ist die tolerierbare Tagesmenge (0,1 mg je kg, BfR) ${stueckText(n)} erreicht; kurzzeitig etwas mehr ist unbedenklich. Ceylon-Zimt enthält kaum Cumarin.`);
      if (n <= p.cumarin.achtungBis) { stufe = schlimmer(stufe, 'achtung'); kurz.achtung ||= `Cumarin: Tagesmenge ${stueckText(n)}`; }
    }
  }

  if (p.rohesEi) {
    const backen = rezept.schritte.findIndex((s) => s.backen);
    const roh = [];
    for (const g of rezept.zutaten) {
      for (const z of g.posten) {
        const k = z.k || z.z;
        const zeile = zeilen.find((r) => r.k === k);
        if (!zeile || !EIER.includes(zeile.z)) continue;
        const spaeter = !rezept.ofen || backen < 0 || rezept.schritte.some((s, i) => i > backen && (s.nimm || []).includes(k));
        if (spaeter) roh.push(`${nennen(zeile.z)} (${g.gruppe || 'ungebacken'})`);
      }
    }
    if (roh.length) {
      achtungS.push(`Rohes Ei, das nicht mitgebacken wird: ${aufzaehlen(einmal(roh))}. Es kann Salmonellen enthalten – eine Glasur aus Puderzucker und Zitronensaft ist die sichere Wahl.`);
      stufe = schlimmer(stufe, 'achtung');
      kurz.achtung ||= 'rohes Ei';
    } else if (zeilen.some((r) => EIER.includes(r.z) || ZUTATEN[r.z].regal === 'mehl')) {
      schlussS.push('Durchgebacken ist alles unbedenklich; rohen Teig mit Ei oder Mehl bitte nicht naschen.');
    }
  }

  // Fehlen Nährwerte eigener Zutaten, sind alle Zahlen zu niedrig – das gehört zu jedem Profil, das mit Zahlen arbeitet.
  if ((p.diabetes || p.herz) && ctx.n.unvollstaendig.length) {
    extraS.push(`Für ${aufzaehlen(ctx.n.unvollstaendig)} sind keine Nährwerte hinterlegt – die Zahlen sind deshalb zu niedrig.`);
    stufe = schlimmer(stufe, 'achtung');
    kurz.achtung ||= 'Nährwerte unvollständig';
  }

  // 5. Freundliche Bestätigung, Zusatzinfos und feste Sätze
  if (stufe === 'ok' && !neinS.length && !achtungS.length && p.frei) extraS.unshift(p.frei);
  for (const i of stufe === 'nein' ? [] : p.info || []) {
    const da = i.zutaten.filter((z) => inZeilen.includes(z));
    if (da.length) schlussS.push(i.text.replace('{z}', aufzaehlen(einmal(da.map(nennen)))));
  }
  if (p.immer && stufe !== 'nein') schlussS.push(p.immer);

  const text = [...neinS, ...tauschS, ...achtungS, ...extraS, ...schlussS].join(' ');
  const ursprung = stufe === 'nein' ? 'nein' : eigene.length || fremd ? 'anpassen' : 'geeignet';
  return { profil: p.id, stufe, titel: titel || titelVon(p, stufe, ursprung, unsicher, sonder), text, kurz: kurz[stufe] || '', ursprung, unsicher };
}

function auswerten(rezept, profile, anpassen) {
  const stueck = rezept.ergibt.stueck;
  const zieler = profile.filter((p) => p.ziele);
  // Ohne Zahlen-Kriterien bleibt es beim einfachen Plan; Nährwerte werden dann erst gerechnet, wenn ein Profil sie braucht.
  const stand = zieler.length ? zielSuche(rezept, profile, stueck, zieler) : null;
  const plan = stand ? stand.plan : planen(rezept, profile);
  const zeilen = stand ? stand.zeilen : posten(rezept, { stueck, tausch: plan });
  let n = stand ? stand.n : null, k = stand ? stand.k : null, roh = null;
  const ctx = {
    rezept, plan, zeilen, stueck, anpassen, profile,
    get n() { return (n ||= naehrwerte(rezept, zeilen, stueck)); },
    get k() { return (k ||= kennwerte(zeilen, this.n)); },
    /** das Rezept, wie es geschrieben steht – ohne jeden Tausch */
    get roh() {
      if (!roh) { const z = posten(rezept, { stueck }); const nn = naehrwerte(rezept, z, stueck); roh = { n: nn, k: kennwerte(z, nn) }; }
      return roh;
    },
  };
  const hinweise = profile.map((p) => profilPruefen(p, ctx));
  let stufe = 'ok';
  for (const h of hinweise) stufe = schlimmer(stufe, h.stufe);
  const haupt = stufe === 'ok' ? null : hinweise.find((h) => h.stufe === stufe);
  const vorschlag = Object.fromEntries(Object.entries(plan).map(([z, t]) => [z, { zu: t.zu, faktor: t.faktor, grund: t.grund, text: t.text, wort: t.wort, merk: t.merk, profile: t.profile }]));
  return {
    stufe, ursprung: stufe === 'nein' ? 'nein' : Object.keys(plan).length ? 'anpassen' : 'geeignet', unsicher: hinweise.some((h) => h.unsicher),
    tausch: anpassen ? vorschlag : {}, vorschlag, hinweise, grund: haupt ? `${PROFIL[haupt.profil].kurz}: ${haupt.kurz}` : '',
  };
}

// Zwischenspeicher je Rezept und Profilzustand – die Startseite fragt 36 Rezepte bei jedem Zeichnen zweimal.
const speicher = new Map();

/** Merkmale, die die Maske für eigene Zutaten abfragt (dieselben wie MERKMALE_EIGEN in rechnen/eigene.js). */
export const EIGEN_ERFRAGT = ['tier', 'honig', 'alkohol', 'zucker', 'gelatine'];
function fragtMehr(p) {
  return !!(p.rohesEi || p.cumarin) || [...Object.keys(p.merkmale || {}), ...Object.keys(p.achtung || {})].some((k) => !EIGEN_ERFRAGT.includes(k));
}

/** Passt das Rezept zum Profil? Ohne eingeschaltete Profile immer „passt“. */
export function bewerten(rezept, profil) {
  const aktiv = einmal((profil && profil.aktiv) || []).filter((id) => PROFIL[id]).sort();
  if (!rezept || !aktiv.length) return { stufe: 'ok', ursprung: 'geeignet', unsicher: false, tausch: {}, vorschlag: {}, hinweise: [], grund: '' };
  const anpassen = !!profil.anpassen;
  const schluessel = `${rezept.id}|${aktiv.join(',')}|${anpassen ? 1 : 0}`;
  const da = speicher.get(schluessel);
  if (da && da.rezept === rezept) return da.urteil;
  const urteil = auswerten(rezept, aktiv.map((id) => PROFIL[id]), anpassen);
  if (speicher.size > 4000) speicher.clear();
  speicher.set(schluessel, { rezept, urteil });
  return urteil;
}

/** Kennzeichnung der Herkunft eines Urteils (urteil.ursprung): passt das Rezept, wie es steht, oder erst mit Tausch? */
export const URSPRUNG = {
  geeignet: { name: 'passt von Haus aus', kurz: 'von Haus aus', icon: 'haken' },
  anpassen: { name: 'passt mit Anpassung', kurz: 'mit Anpassung', icon: 'verlauf' },
  nein: { name: 'passt nicht', kurz: 'passt nicht', icon: 'kreuz' },
};

/**
 * Marken für Rezeptkarten, Rezeptkopf und Backplan: erst die Stufe, dann – nur bei „mit Vorsicht“ – ob dafür getauscht wird und
 * ob die Einordnung unsicher ist. Beruht die Vorsicht allein auf einer unsicheren Einordnung, heißt die Marke gleich „unsicher“.
 * @returns {{ marke, icon, name, vor }[]}  vor: Wort davor, nur für Screenreader („Einordnung unsicher“)
 */
export function marken(urteil) {
  const stufe = { ...STUFEN[urteil.stufe], vor: '' };
  if (urteil.stufe !== 'achtung') return [stufe];
  const unsicher = { name: 'unsicher', marke: 'achtung', icon: 'frage', vor: 'Einordnung ' };
  const nurUnsicher = urteil.unsicher && urteil.hinweise.filter((h) => h.stufe === 'achtung').every((h) => h.unsicher);
  const aus = [nurUnsicher ? unsicher : stufe];
  if (urteil.ursprung === 'anpassen') aus.push({ ...STUFEN.tausch, vor: '' });
  if (urteil.unsicher && !nurUnsicher) aus.push(unsicher);
  return aus;
}

/**
 * Alle Rezepte nach Stufe: { gesamt, zahlen: { ok, tausch, achtung, nein }, stufen: { ok: [{ rezept, urteil, grund }], … },
 *   ursprung: { geeignet, anpassen, nein } (Anzahl), unsicher (Anzahl der Rezepte mit unsicherer Einordnung, die nicht „passt nicht“ sind) }
 */
export function uebersicht(profil, rezepte = REZEPTE) {
  const stufen = { ok: [], tausch: [], achtung: [], nein: [] };
  const ursprung = { geeignet: 0, anpassen: 0, nein: 0 };
  let unsicher = 0;
  for (const r of rezepte) {
    const u = bewerten(r, profil);
    stufen[u.stufe].push({ rezept: r, urteil: u, grund: u.grund });
    ursprung[u.ursprung]++;
    if (u.unsicher && u.stufe !== 'nein') unsicher++;
  }
  return { gesamt: rezepte.length, stufen, zahlen: Object.fromEntries(REIHENFOLGE.map((s) => [s, stufen[s].length])), ursprung, unsicher };
}

/**
 * Widersprüche in der Auswahl: die Regeln aus KONFLIKTE (rechnen/ernaehrung.js) und – wenn zur Auswahl kein einziges Rezept
 * passt – die Paare, die das schon zu zweit bewirken.
 * @returns {{ art: 'leer'|'widerspruch'|'spannung'|'hinweis'|'doppelt', profile: string[], titel, text }[]}
 */
export function widersprueche(profil, rezepte = REZEPTE) {
  const aktiv = einmal((profil && profil.aktiv) || []).filter((id) => PROFIL[id]);
  const aus = konflikte(aktiv);
  if (!aktiv.length || !rezepte.length) return aus;
  const anpassen = !!(profil && profil.anpassen);
  const passend = (ids) => rezepte.some((r) => bewerten(r, { aktiv: ids, anpassen }).stufe !== 'nein');
  if (passend(aktiv)) return aus;
  const kurz = (id) => PROFIL[id].kurz;
  const allein = aktiv.filter((id) => !passend([id]));
  const paare = [];
  if (!allein.length && aktiv.length <= 6) {
    for (let i = 0; i < aktiv.length; i++) for (let j = i + 1; j < aktiv.length; j++) if (!passend([aktiv[i], aktiv[j]])) paare.push([aktiv[i], aktiv[j]]);
  }
  const text = allein.length
    ? `Zu ${aufzaehlen(allein.map(kurz))} passt schon allein kein Rezept der Sammlung.`
    : paare.length ? `Schon ${aufzaehlen(paare.map(([a, b]) => `${kurz(a)} mit ${kurz(b)}`))} lässt kein Rezept übrig. Schalte eines davon aus, dann zeigt Krümelwerk wieder Rezepte.`
      : 'Jede Einstellung für sich lässt Rezepte übrig, erst alle zusammen keines mehr. Schalte eine davon aus, dann zeigt Krümelwerk wieder Rezepte.';
  return [{ art: 'leer', profile: allein.length ? allein : paare.length ? einmal(paare.flat()) : aktiv, titel: 'Zu dieser Auswahl passt kein Rezept', text }, ...aus];
}
