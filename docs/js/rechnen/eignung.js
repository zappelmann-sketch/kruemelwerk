// Passt ein Rezept zum Gesundheitsprofil? Regel-Engine ohne DOM (läuft auch in Node für Tests und Prüfer).
// Gerechnet wird nur aus den Zutaten (ZUTATEN: al, spur, lak, m) und dem Feld `anpassung` der Rezepte – nie aus Handeinträgen.
//
//   bewerten(rezept, profil) → {
//     stufe:    'ok' | 'tausch' | 'achtung' | 'nein'           Gesamturteil (das strengste aller Profile)
//     tausch:   { '<zutat>': { zu, faktor, grund, text, profile } }   nur gefüllt, wenn profil.anpassen (für posten())
//     vorschlag: wie tausch, aber immer gefüllt (was getauscht würde)
//     hinweise: [{ profil, stufe, titel, text, kurz }]            je eingeschaltetem Profil genau einer
//     grund:    Hauptgrund in Kurzform („Ohne Nüsse: enthält Marzipanrohmasse“), leer bei „passt“
//   }
//   profil = { aktiv: ['glutenfrei', …], nurPassende, anpassen }
//
// Ablauf: 1. Für jede Zutat prüfen, ob ein Profil sie nicht verträgt. 2. Für diese Zutaten einen Ersatz suchen, den das Rezept
// erlaubt (anpassung.<art>.ok) und der zu allen Profilen passt. 3. Das Rezept mit Tausch neu durchrechnen und jedes Profil auf
// dem Ergebnis prüfen – so bleibt z. B. Marzipan Mandel, auch wenn das Mehl getauscht wurde.
import { ZUTATEN } from '../daten/zutaten.js';
import { PROFIL, TAUSCH, RICHTWERTE as RW } from '../daten/profile.js';
import { REZEPTE } from '../daten/rezepte/index.js';
import { posten, gewicht, zahl } from './mengen.js';
import { naehrwerte } from './naehrwerte.js';

export const STUFEN = {
  ok: { name: 'passt', marke: 'ok', icon: 'haken' },
  tausch: { name: 'mit Tausch', marke: 'info', icon: 'verlauf' },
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
  const al = zt.al || [], spur = zt.spur || [], m = zt.m || [];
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

/** Tauschplan: { '<zutat>': { zu, faktor, grund (Art), text, profile } } */
function planen(rezept, profile) {
  const plan = {};
  const zutaten = einmal(rezept.zutaten.flatMap((g) => g.posten.map((p) => p.z)));
  for (const z of zutaten) {
    let wer = profile.filter((p) => unvertraeglich(p, z, rezept));
    let arten = new Set(wer.flatMap((p) => p.tausch || []));
    let streng = false;
    if (!wer.length) {
      wer = profile.filter((p) => p.wunsch && (ZUTATEN[z].m || []).includes(p.wunsch.merkmal));
      if (!wer.length) continue;
      arten = new Set(wer.map((p) => p.wunsch.art));
      streng = true;
    }
    const k = kandidaten(rezept, z, arten).find((c) => ZUTATEN[c.zu] && passtZuAllen(c.zu, profile, rezept, streng));
    if (k) plan[z] = { zu: k.zu, faktor: k.faktor, grund: k.art, text: k.grund, wort: k.wort || '', profile: wer.map((p) => p.id) };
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

/** Text zu den Tauschen eines Profils. */
function tauschSaetze(p, ctx, eigene) {
  const nachZiel = new Map();
  for (const [z, t] of eigene) { if (!nachZiel.has(t.zu)) nachZiel.set(t.zu, []); nachZiel.get(t.zu).push(nennen(z)); }
  const teile = [...nachZiel].map(([zu, von]) => `${aufzaehlen(einmal(von))} gegen ${nennen(zu)}`);
  const saetze = [ctx.anpassen ? `Krümelwerk tauscht ${aufzaehlen(teile)}.` : `Tausche ${aufzaehlen(teile)} – oder schalte im Gesundheitsprofil „Zutaten automatisch tauschen“ ein.`];
  for (const art of einmal(eigene.map(([, t]) => t.grund))) {
    const dieser = eigene.filter(([, x]) => x.grund === art);
    const hinweis = anpassungsHinweis(ctx.rezept, art);
    // Der Anpassungshinweis des Rezepts beschreibt den ganzen Tausch dieser Art mit dem Ersatz, den er nennt. Tauscht Krümelwerk nur
    // einen Teil (Laktose: Butter wird laktosefreie Butter, nur die Milch läuft über „ohne Milch“) oder einen anderen Ersatz, stehen
    // stattdessen die Begründungen der Tauschregeln da.
    const ganz = einmal(ctx.rezept.zutaten.flatMap((g) => g.posten.map((x) => x.z))).filter((z) => TAUSCH[art].regeln[z]).every((z) => ctx.plan[z] && ctx.plan[z].grund === art);
    const passend = dieser.every(([, t]) => !t.wort || fundstelle(hinweis, t.wort) >= 0);
    if (hinweis && ganz && passend) saetze.push(hinweis);
    else saetze.push(...dieser.map(([, t]) => t.text));
  }
  return einmal(saetze);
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

/** Ein Profil auf dem getauschten Rezept prüfen → { profil, stufe, titel, text, kurz } */
function profilPruefen(p, ctx) {
  const { rezept, zeilen } = ctx;
  let stufe = 'ok', titel = null;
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

  // 3. Besondere Prüfungen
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

  // 4. Freundliche Bestätigung, Zusatzinfos und feste Sätze
  if (stufe === 'ok' && !neinS.length && !achtungS.length && p.frei) extraS.unshift(p.frei);
  for (const i of stufe === 'nein' ? [] : p.info || []) {
    const da = i.zutaten.filter((z) => inZeilen.includes(z));
    if (da.length) schlussS.push(i.text.replace('{z}', aufzaehlen(einmal(da.map(nennen)))));
  }
  if (p.immer && stufe !== 'nein') schlussS.push(p.immer);

  const text = [...neinS, ...tauschS, ...achtungS, ...extraS, ...schlussS].join(' ');
  return { profil: p.id, stufe, titel: titel || `${p.kurz} – ${STUFEN[stufe].name}`, text, kurz: kurz[stufe] || '' };
}

function auswerten(rezept, profile, anpassen) {
  const plan = planen(rezept, profile);
  const stueck = rezept.ergibt.stueck;
  const zeilen = posten(rezept, { stueck, tausch: plan });
  let n = null;
  const ctx = { rezept, plan, zeilen, stueck, anpassen, get n() { return (n ||= naehrwerte(rezept, zeilen, stueck)); } };
  const hinweise = profile.map((p) => profilPruefen(p, ctx));
  let stufe = 'ok';
  for (const h of hinweise) stufe = schlimmer(stufe, h.stufe);
  const haupt = stufe === 'ok' ? null : hinweise.find((h) => h.stufe === stufe);
  const vorschlag = Object.fromEntries(Object.entries(plan).map(([z, t]) => [z, { zu: t.zu, faktor: t.faktor, grund: t.grund, text: t.text, profile: t.profile }]));
  return { stufe, tausch: anpassen ? vorschlag : {}, vorschlag, hinweise, grund: haupt ? `${PROFIL[haupt.profil].kurz}: ${haupt.kurz}` : '' };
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
  if (!rezept || !aktiv.length) return { stufe: 'ok', tausch: {}, vorschlag: {}, hinweise: [], grund: '' };
  const anpassen = !!profil.anpassen;
  const schluessel = `${rezept.id}|${aktiv.join(',')}|${anpassen ? 1 : 0}`;
  const da = speicher.get(schluessel);
  if (da && da.rezept === rezept) return da.urteil;
  const urteil = auswerten(rezept, aktiv.map((id) => PROFIL[id]), anpassen);
  if (speicher.size > 4000) speicher.clear();
  speicher.set(schluessel, { rezept, urteil });
  return urteil;
}

/** Alle Rezepte nach Stufe: { gesamt, zahlen: { ok, tausch, achtung, nein }, stufen: { ok: [{ rezept, urteil, grund }], … } } */
export function uebersicht(profil, rezepte = REZEPTE) {
  const stufen = { ok: [], tausch: [], achtung: [], nein: [] };
  for (const r of rezepte) {
    const u = bewerten(r, profil);
    stufen[u.stufe].push({ rezept: r, urteil: u, grund: u.grund });
  }
  return { gesamt: rezepte.length, stufen, zahlen: Object.fromEntries(REIHENFOLGE.map((s) => [s, stufen[s].length])) };
}
