// Eigene Rezepte dieses Geräts. Rezepte und Zutaten liegen im Zustand (eigene.rezepte, eigene.zutaten), die Fotos in der
// IndexedDB des Browsers – nichts davon verlässt das Gerät. Dieses Modul hängt beides in REZEPTE, REZEPT und ZUTATEN ein,
// sobald es geladen ist, und nach jeder Änderung neu; danach kennt jede Ansicht die eigenen Rezepte wie die eingebauten.
// Die Regeln (Aufbereiten, Prüfen, Dateiformat) stehen ohne DOM in rechnen/eigene.js und rechnen/pruefen.js.
import { lesen, setzen, abonnieren, sofortSchreiben, speicherGrund } from './speicher.js';
import { html, roh } from './dom.js';
import { REZEPT, eigeneSetzen } from '../daten/rezepte/index.js';
import { ZUTATEN, eigeneZutatenSetzen } from '../daten/zutaten.js';
import { BILDER } from '../daten/bildnachweise.js';
import {
  rezeptBereiten, zutatFertigen, zutatSaeubern, istEigeneId, neueKennung, eigeneZutatenVon, dateiInhalt, dateiLesen, entwurfKuerzen, zutatGleich,
  zutatenUmbenennen, GRENZEN,
} from '../rechnen/eigene.js';

export { istEigeneId };

// Hat der Browser eine Änderung nicht angenommen (sofortSchreiben() → false), wird sie zurückgenommen und ehrlich gemeldet –
// nichts gilt als gespeichert, was nach dem Neuladen fehlen würde.
const nichtGespeichert = (was) => `${was} ist nicht gespeichert – ${speicherGrund()}.`;
const nameVon = (r) => (r && typeof r.name === 'string' && r.name ? r.name : (r && r.id) || '');
const istObjekt = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

// ── Einhängen ────────────────────────────────────────────────────────────────────────────────────────────────────────
let stand = [];

function einhaengen() {
  const e = lesen('eigene') || {};
  const zutaten = {};
  for (const [id, zt] of Object.entries(e.zutaten || {})) { if (!istEigeneId(id)) continue; let fertig = null; try { fertig = zutatFertigen(zt); } catch { fertig = null; /* unbrauchbarer Eintrag aus einer Sicherung: überspringen */ } if (fertig) zutaten[id] = fertig; }
  eigeneZutatenSetzen(zutaten);
  const neu = [], fertige = [], gesehen = new Set();
  for (const r of Array.isArray(e.rezepte) ? e.rezepte : []) {
    if (!r || !istEigeneId(r.id) || gesehen.has(r.id)) continue;
    gesehen.add(r.id);
    let b;
    try { b = rezeptBereiten(r); } catch (fehler) { b = { rezept: { name: typeof r.name === 'string' ? r.name : '' }, fehler: [{ feld: '', text: `Das Rezept lässt sich nicht lesen (${fehler.message}).` }], hinweise: [] }; }
    neu.push({ id: r.id, name: b.rezept.name || 'Ohne Namen', rezept: b.fehler.length ? null : b.rezept, fehler: b.fehler, hinweise: b.hinweise, geaendert: r.geaendert || '' });
    if (!b.fehler.length) fertige.push(b.rezept);
  }
  stand = neu;
  eigeneSetzen(fertige);
  // Ein anderes Fenster hat ein Rezept mit Foto gespeichert: das Foto nachholen.
  if (fertige.some((r) => r.foto && !urls.has(r.id) && !gesucht.has(r.id))) { for (const r of fertige) gesucht.add(r.id); fotosLaden().catch(() => {}); }
}

/**
 * Übersicht für „Meine Rezepte“: [{ id, name, rezept, fehler, hinweise, geaendert }] in der Reihenfolge des Anlegens.
 * rezept ist das fertige Rezept – oder null, wenn es Fehler hat (dann steht es nicht in REZEPTE und in keiner anderen Ansicht).
 */
export const eigeneListe = () => stand;
/** Das gespeicherte Rezept zum Bearbeiten (Kopie), auch wenn es Fehler hat. */
export const eigenesRoh = (id) => { const r = (lesen('eigene.rezepte') || []).find((x) => x && x.id === id); return r ? JSON.parse(JSON.stringify(r)) : null; };
/** Die eigenen Zutaten des Geräts: [{ id, name, einheit, … gesäubert wie zutatSaeubern() }] nach Namen sortiert; Unbrauchbares fehlt. */
export const eigeneZutaten = () => Object.entries(lesen('eigene.zutaten') || {}).filter(([id]) => istEigeneId(id))
  .map(([id, zt]) => { let s = null; try { s = zutatSaeubern(zt); } catch { s = null; } return s && { id, ...s }; }).filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name, 'de'));

// ── Fotos (IndexedDB) ────────────────────────────────────────────────────────────────────────────────────────────────
const DB = 'kruemelwerk-bilder', LAGER = 'rezepte';
/** Kennung, unter der das Foto des Entwurfs der Eingabemaske liegt. */
export const ENTWURF = 'entwurf';
const urls = new Map();          // Kennung → { gross, klein } (Objekt-URLs der gespeicherten Fotos)
const gesucht = new Set();
let db = null;

function oeffnen() {
  if (!db) {
    db = new Promise((ja, nein) => {
      if (typeof indexedDB === 'undefined') { nein(new Error('Dieser Browser hat keinen Bildspeicher.')); return; }
      const a = indexedDB.open(DB, 1);
      a.onupgradeneeded = () => { if (!a.result.objectStoreNames.contains(LAGER)) a.result.createObjectStore(LAGER); };
      a.onsuccess = () => ja(a.result);
      a.onerror = () => nein(a.error || new Error('Der Bildspeicher lässt sich nicht öffnen.'));
      a.onblocked = () => nein(new Error('Der Bildspeicher ist gerade gesperrt.'));
    });
    db.catch(() => { db = null; });        // beim nächsten Mal neu versuchen
  }
  return db;
}
const auftrag = (modus, fn) => oeffnen().then((d) => new Promise((ja, nein) => {
  const t = d.transaction(LAGER, modus);
  const anfrage = fn(t.objectStore(LAGER));
  t.oncomplete = () => ja(anfrage ? anfrage.result : undefined);
  t.onerror = t.onabort = () => nein(t.error || new Error('Der Bildspeicher hat den Auftrag abgebrochen.'));
}));
const istFoto = (f) => !!f && f.gross instanceof Blob && f.klein instanceof Blob;

function urlSetzen(id, foto) {
  const alt = urls.get(id);
  if (alt) { URL.revokeObjectURL(alt.gross); URL.revokeObjectURL(alt.klein); }
  if (istFoto(foto)) urls.set(id, { gross: URL.createObjectURL(foto.gross), klein: URL.createObjectURL(foto.klein) }); else urls.delete(id);
  // Bilder, die schon auf der Seite stehen, bekommen das Foto nachgereicht (oder verlieren es).
  const u = urls.get(id);
  for (const img of document.querySelectorAll('img[data-eigenfoto]')) {
    if (img.dataset.eigenfoto !== id) continue;
    if (u) { img.src = img.dataset.klein === '1' ? u.klein : u.gross; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
  }
}

async function fotosLaden() {
  const d = await oeffnen();
  const alle = await new Promise((ja, nein) => {
    const aus = [];
    const t = d.transaction(LAGER, 'readonly');
    const zeiger = t.objectStore(LAGER).openCursor();
    zeiger.onsuccess = () => { const z = zeiger.result; if (z) { aus.push([String(z.key), z.value]); z.continue(); } };
    t.oncomplete = () => ja(aus);
    t.onerror = t.onabort = () => nein(t.error);
  });
  for (const [id, foto] of alle) if (!urls.has(id)) urlSetzen(id, foto);
}

/** Foto zu einer Kennung (eigenes Rezept oder ENTWURF): { gross: Blob, klein: Blob } oder null. */
export const fotoLesen = (id) => auftrag('readonly', (s) => s.get(id)).then((f) => (istFoto(f) ? { gross: f.gross, klein: f.klein } : null));
/** Foto speichern; wirft, wenn der Browser keinen Bildspeicher hat oder er voll ist. */
export async function fotoSchreiben(id, foto) {
  if (!istFoto(foto)) throw new Error('Kein Foto zum Speichern.');
  await auftrag('readwrite', (s) => s.put({ gross: foto.gross, klein: foto.klein, geaendert: Date.now() }, id));
  urlSetzen(id, foto);
}
export async function fotoLoeschen(id) {
  urlSetzen(id, null);
  await auftrag('readwrite', (s) => s.delete(id));
}
/** Adresse eines gespeicherten Fotos für <img src> (leer, wenn es keins gibt). */
export const fotoUrl = (id, klein = true) => { const u = urls.get(id); return u ? (klein ? u.klein : u.gross) : ''; };

/**
 * Verkleinert ein Foto (Datei aus <input type="file"> oder Blob) auf das Format der Rezeptbilder: 4:3, mittig beschnitten,
 * 1200 × 900 und 600 × 450 Pixel, als JPEG. Das Bild wird dabei neu gezeichnet – Aufnahmeort und Kameradaten der Datei gehen nicht mit.
 * → { gross: Blob, klein: Blob }; wirft einen Fehler mit verständlichem Text, wenn die Datei kein lesbares Bild ist.
 */
// Über so vielen Pixeln wird ein Bild nie ganz entpackt (30 000 × 30 000 Pixel wären rund 3,6 GB im Arbeitsspeicher).
const MAX_PIXEL = 40e6;
export async function fotoVerkleinern(datei) {
  if (!(datei instanceof Blob)) throw new Error('Das ist keine Bilddatei.');
  if (datei.size > 40 * 1024 * 1024) throw new Error('Das Foto ist zu groß (mehr als 40 MB).');
  const url = URL.createObjectURL(datei);
  let verkleinert = null;
  try {
    // Das Laden liest nur die Maße; entpackt wird ein Bild erst beim Zeichnen.
    let bild = await new Promise((ja, nein) => {
      const i = new Image();
      i.onload = () => ja(i);
      i.onerror = () => nein(new Error('Diese Datei lässt sich nicht als Bild lesen.'));
      i.src = url;
    });
    let bw = bild.naturalWidth, bh = bild.naturalHeight;
    if (!(bw > 0 && bh > 0)) throw new Error('Diese Datei lässt sich nicht als Bild lesen.');
    if (bw * bh > MAX_PIXEL) {
      // Sehr große Bilder lässt der Browser schon beim Entpacken verkleinern (createImageBitmap mit resizeWidth) – auf gerade so
      // viel, dass der 4:3-Ausschnitt noch 1200 × 900 Pixel füllt. Kann er das nicht, lieber abbrechen als den Tab abstürzen lassen.
      const zuViel = new Error(`Das Foto hat zu viele Pixel (${Math.round(bw * bh / 1e6)} Millionen) – so große Bilder kann dieser Browser nicht sicher verkleinern. Verkleinere es vorher oder nimm ein anderes Foto.`);
      if (typeof createImageBitmap !== 'function') throw zuViel;
      const breite = Math.ceil(bw * Math.max(1200 / bw, 900 / bh));
      try { verkleinert = await createImageBitmap(datei, { resizeWidth: breite, resizeQuality: 'high', imageOrientation: 'from-image' }); } catch { verkleinert = null; }
      // Ein Browser, der resizeWidth übergeht, liefert das ganze Bild – das wird nicht gezeichnet.
      if (!verkleinert || !(verkleinert.width > 0) || verkleinert.width > 2 * breite) throw zuViel;
      bild = verkleinert; bw = verkleinert.width; bh = verkleinert.height;
    }
    const zeichnen = (w, h) => new Promise((ja, nein) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const k = c.getContext('2d');
      if (!k) { nein(new Error('Das Foto ließ sich nicht umrechnen.')); return; }
      const f = Math.max(w / bw, h / bh);
      k.fillStyle = '#fff';                     // durchsichtige Bilder bekommen einen weißen Grund
      k.fillRect(0, 0, w, h);
      k.imageSmoothingQuality = 'high';
      k.drawImage(bild, (bw - w / f) / 2, (bh - h / f) / 2, w / f, h / f, 0, 0, w, h);
      c.toBlob((b) => (b ? ja(b) : nein(new Error('Das Foto ließ sich nicht umrechnen.'))), 'image/jpeg', 0.84);
    });
    return { gross: await zeichnen(1200, 900), klein: await zeichnen(600, 450) };
  } finally {
    URL.revokeObjectURL(url);
    if (verkleinert && typeof verkleinert.close === 'function') verkleinert.close();
  }
}

const alsDataUrl = (blob) => new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(String(l.result)); l.onerror = () => nein(l.error); l.readAsDataURL(blob); });
function ausDataUrl(url) {
  const [kopf, daten] = String(url).split(',');
  const bytes = atob(daten || '');
  const feld = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) feld[i] = bytes.charCodeAt(i);
  return new Blob([feld], { type: (/^data:([^;]+)/.exec(kopf) || [])[1] || 'image/jpeg' });
}

// ── Bilder für die Ansichten ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * Bild eines Rezepts (eingebaut oder eigen): { src, eigen, farbe, alt, urheber, lizenz }.
 * src ist leer, wenn ein eigenes Rezept kein Foto hat oder es noch geladen wird.
 */
export function rezeptBild(id, klein = true) {
  if (istEigeneId(id)) return { src: fotoUrl(id, klein), eigen: true, farbe: '', alt: (REZEPT[id] && REZEPT[id].fotoAlt) || '', urheber: '', lizenz: '' };
  const b = BILDER[id];
  // Ohne Bildnachweis bleibt die Bildfläche mit dem Plätzchen-Zeichen stehen (kein Fehlabruf)
  if (!b) return { src: '', eigen: false, farbe: '', alt: '', urheber: '', lizenz: '' };
  return { src: `bilder/rezepte/${id}${klein ? '-k' : ''}.webp`, eigen: false, farbe: b.farbe || '', alt: b.alt || '', urheber: b.ki ? '' : b.urheber || '', lizenz: b.lizenz || '', symbol: b.symbol || '', ki: !!b.ki };   // ki: mit KI erzeugt, weil es kein freies Foto gab
}
/**
 * Das <img> eines Rezepts für eine Bildfläche, als HTML. Leer, wenn ein eigenes Rezept kein Foto hat – dann bleibt das
 * Plätzchen-Symbol der Bildfläche stehen. optionen: klein (Vorgabe true), alt, vorrang (das große Bild der Rezeptseite).
 */
export function bildTag(id, { klein = true, alt = '', vorrang = false } = {}) {
  const b = rezeptBild(id, klein);
  if (!b.src && !(b.eigen && REZEPT[id] && REZEPT[id].foto)) return '';
  const [w, h] = klein ? [640, 480] : [1200, 900];
  return html`<img${b.src ? html` src="${b.src}"` : roh(' hidden')}${b.eigen ? html` data-eigenfoto="${id}" data-klein="${klein ? 1 : 0}"` : ''} alt="${alt}" width="${w}" height="${h}" decoding="async"${roh(vorrang ? ' fetchpriority="high"' : ' loading="lazy"')} data-ersatz>`;
}
/** style-Attribut mit der Hintergrundfarbe der Bildfläche (nur eingebaute Rezepte haben eine), als HTML. */
export const bildFarbe = (id) => { const f = !istEigeneId(id) && BILDER[id] && BILDER[id].farbe; return f ? html` style="background-color:${f}"` : ''; };

// ── Speichern, Löschen ───────────────────────────────────────────────────────────────────────────────────────────────
/**
 * Speichert ein eigenes Rezept (neu oder geändert). roh: Rezept aus der Maske; ohne gültige id wird eine aus dem Namen vergeben.
 * foto: undefined = bleibt, wie es ist · null = Foto entfernen · { gross: Blob, klein: Blob } = neues Foto (von fotoVerkleinern)
 * → { id, fehler, hinweise, fotoFehler?, listeVoll?, speicherFehler? } – bei Fehlern ist nichts gespeichert.
 *   fotoFehler: Das Rezept ist gespeichert, das Foto nicht. listeVoll: Es gibt schon GRENZEN.rezepte eigene Rezepte.
 *   speicherFehler: Der Browser hat das Rezept nicht angenommen (voll oder gesperrt) – der alte Stand gilt weiter.
 */
export async function rezeptSpeichern(rohRezept, foto) {
  const liste = lesen('eigene.rezepte') || [];
  const q = rohRezept && typeof rohRezept === 'object' ? rohRezept : {};
  // Kennungen gelöschter Rezepte, die noch im Backtagebuch stehen, bleiben vergeben – sonst hingen die alten Einträge am neuen Rezept.
  const tagebuch = lesen('tagebuch') || [];
  const id = istEigeneId(q.id) ? q.id : neueKennung(q.name, (k) => k in REZEPT || liste.some((r) => r.id === k) || tagebuch.some((t) => t && t.rezept === k));
  const alt = liste.find((r) => r.id === id);
  if (!alt && liste.length >= GRENZEN.rezepte) return { id: '', fehler: [{ feld: '', text: `Mehr als ${GRENZEN.rezepte} eigene Rezepte fasst Krümelwerk nicht.` }], hinweise: [], listeVoll: true };
  const zeit = new Date().toISOString();
  const b = rezeptBereiten({ ...q, id, foto: foto === undefined ? !!(alt && alt.foto) : !!foto, erstellt: (alt && alt.erstellt) || zeit, geaendert: zeit });
  if (b.fehler.length) return { id, fehler: b.fehler, hinweise: b.hinweise };
  // Erst der Zustand, dann das Foto: So hängt nie ein Foto an einem Rezept, das der Browser gar nicht angenommen hat.
  const ersetzen = (rz) => { const jetzt = lesen('eigene.rezepte') || []; return jetzt.some((r) => r.id === id) ? jetzt.map((r) => (r.id === id ? rz : r)) : [...jetzt, rz]; };
  setzen('eigene.rezepte', ersetzen(b.rezept));
  if (!sofortSchreiben()) {
    setzen('eigene.rezepte', liste);
    return { id, fehler: [{ feld: '', text: nichtGespeichert(`„${b.rezept.name}“`) }], hinweise: b.hinweise, speicherFehler: true };
  }
  let fotoFehler = false;
  if (foto) {
    try { await fotoSchreiben(id, foto); } catch (e) {
      console.error(e);
      fotoFehler = true;
      const ohne = { ...b.rezept, foto: false };
      delete ohne.fotoAlt;
      setzen('eigene.rezepte', ersetzen(ohne));
      sofortSchreiben();
    }
  } else if (foto === null) fotoLoeschen(id).catch(() => {});
  return { id, fehler: [], hinweise: b.hinweise, fotoFehler };
}

/**
 * Löscht ein eigenes Rezept samt Foto und nimmt es aus Backplan, Lieblingsrezepten und gemerkten Mengen.
 * Das Backtagebuch behält seine Einträge – sie tragen ab jetzt den Namen des Rezepts.
 */
export function rezeptLoeschen(id) {
  const liste = lesen('eigene.rezepte') || [];
  const r = liste.find((x) => x && x.id === id);
  if (!r) return false;
  const tagebuch = lesen('tagebuch') || [];
  if (tagebuch.some((t) => t.rezept === id)) setzen('tagebuch', tagebuch.map((t) => (t.rezept === id ? { ...t, name: typeof r.name === 'string' ? r.name : '' } : t)));
  setzen('eigene.rezepte', liste.filter((x) => x !== r));
  const plan = lesen('plan') || [];
  if (plan.some((p) => p.rezept === id)) setzen('plan', plan.filter((p) => p.rezept !== id));
  const favoriten = lesen('favoriten') || [];
  if (favoriten.includes(id)) setzen('favoriten', favoriten.filter((f) => f !== id));
  for (const pfad of ['mengen', 'backen']) { const o = lesen(pfad) || {}; if (Object.hasOwn(o, id)) { const k = { ...o }; delete k[id]; setzen(pfad, k); } }
  fotoLoeschen(id).catch(() => {});
  // Ein Entwurf, der dieses Rezept bearbeitet, würde es beim Speichern wieder anlegen
  const entwurf = lesen('eigene.entwurf');
  if (entwurf && entwurf.bearbeitet === id) { setzen('eigene.entwurf', null); fotoLoeschen(ENTWURF).catch(() => {}); }
  return true;
}

/** Löscht alle eigenen Rezepte in einem Durchgang (Einstellungen) – einzeln gelöscht würde jedes Mal alles neu berechnet. */
export function alleRezepteLoeschen() {
  const namen = new Map((lesen('eigene.rezepte') || []).filter((r) => r && typeof r.id === 'string').map((r) => [r.id, typeof r.name === 'string' ? r.name : '']));
  if (!namen.size) return 0;
  const tagebuch = lesen('tagebuch') || [];
  if (tagebuch.some((t) => t && namen.has(t.rezept))) setzen('tagebuch', tagebuch.map((t) => (t && namen.has(t.rezept) ? { ...t, name: namen.get(t.rezept) } : t)));
  const plan = lesen('plan') || [];
  if (plan.some((p) => p && namen.has(p.rezept))) setzen('plan', plan.filter((p) => !(p && namen.has(p.rezept))));
  const favoriten = lesen('favoriten') || [];
  if (favoriten.some((f) => namen.has(f))) setzen('favoriten', favoriten.filter((f) => !namen.has(f)));
  for (const pfad of ['mengen', 'backen']) {
    const o = lesen(pfad) || {};
    const rest = Object.fromEntries(Object.entries(o).filter(([id]) => !namen.has(id)));
    if (Object.keys(rest).length !== Object.keys(o).length) setzen(pfad, rest);
  }
  setzen('eigene.rezepte', []);
  return namen.size;
}

/**
 * Kopie eines eigenen Rezepts samt Foto. → Kennung der Kopie oder '' (Rezept unvollständig). Wirft einen Fehler mit
 * verständlichem Text, wenn die Liste voll ist oder der Browser die Kopie nicht annimmt.
 */
export async function rezeptVerdoppeln(id) {
  const r = eigenesRoh(id);
  if (!r) return '';
  let foto = null;
  if (r.foto) { try { foto = await fotoLesen(id); } catch { foto = null; } }
  const erg = await rezeptSpeichern({ ...r, id: '', name: `${String(nameVon(r)).slice(0, GRENZEN.name - 8)} (Kopie)`, erstellt: undefined }, foto);
  if (erg.speicherFehler || erg.listeVoll) throw new Error(erg.fehler[0].text);
  return erg.fehler.length ? '' : erg.id;
}

/**
 * Legt eine eigene Zutat an oder ändert sie (id einer vorhandenen). roh wie zutatFertigen() in rechnen/eigene.js.
 * preis: { preis (Euro), menge (Packung in g, ml oder Stück) } oder null – landet als eigener Preis in der Einkaufsliste.
 * → Kennung der Zutat, oder '' wenn der Name fehlt oder die Liste voll ist. Wirft einen Fehler mit verständlichem Text, wenn
 * sich die Einheit ändern soll, obwohl Rezepte die Zutat schon verwenden, oder wenn der Browser die Zutat nicht annimmt.
 */
export function zutatSpeichern(rohZutat, id = '', preis = undefined) {
  const sauber = zutatSaeubern(rohZutat);
  if (!sauber) return '';
  const vorher = lesen('eigene.zutaten') || {};
  const alle = { ...vorher };
  if (!istEigeneId(id) || !Object.hasOwn(alle, id)) {
    if (Object.keys(alle).length >= GRENZEN.zutaten) return '';
    id = neueKennung(sauber.name, (k) => Object.hasOwn(ZUTATEN, k) || Object.hasOwn(alle, k));
  } else {
    // In den Rezepten stehen die Mengen in der bisherigen Einheit – aus 200 g würden still 200 Stück oder 200 ml.
    const fest = einheitGesperrt(id);
    if (fest && fest !== sauber.einheit) throw new Error(`Die Einheit lässt sich nicht mehr ändern – „${sauber.name}“ steckt schon in: ${zutatVerwendetIn(id).join(', ')}.`);
  }
  alle[id] = sauber;
  const preiseVorher = lesen('preise') || {};
  setzen('eigene.zutaten', alle);
  if (preis !== undefined) {
    const preise = { ...preiseVorher };
    const p = Number(preis && preis.preis), m = Number(preis && preis.menge);
    if (p > 0 && m > 0 && Number.isFinite(p) && Number.isFinite(m)) preise[id] = { preis: Math.round(p * 100) / 100, menge: m, markt: '', datum: new Date().toISOString().slice(0, 10), name: sauber.name };
    else delete preise[id];
    setzen('preise', preise);
  }
  if (!sofortSchreiben()) {
    setzen('eigene.zutaten', vorher);
    if (preis !== undefined) setzen('preise', preiseVorher);
    throw new Error(nichtGespeichert(`„${sauber.name}“`));
  }
  return id;
}
/** Namen der eigenen Rezepte, die eine eigene Zutat verwenden – solange es welche gibt, lässt sich die Zutat nicht löschen. */
export const zutatVerwendetIn = (id) => (lesen('eigene.rezepte') || []).filter((r) => r && eigeneZutatenVon(r).includes(id)).map(nameVon);
/**
 * Die Einheit ('g' | 'ml' | 'stk') einer eigenen Zutat, die schon in Rezepten steckt – die lässt sich nicht mehr ändern,
 * weil die Mengen dort in ihr stehen. '' wenn die Zutat unbenutzt ist (oder es sie nicht gibt).
 */
export function einheitGesperrt(id) {
  const alle = lesen('eigene.zutaten') || {};
  if (!istEigeneId(id) || !Object.hasOwn(alle, id) || !zutatVerwendetIn(id).length) return '';
  const zt = alle[id];
  let s = null;
  try { s = zutatSaeubern(zt); } catch { s = null; }
  return s ? s.einheit : '';
}
export function zutatLoeschen(id) {
  const alle = lesen('eigene.zutaten') || {};
  if (!Object.hasOwn(alle, id) || zutatVerwendetIn(id).length) return false;
  const rest = { ...alle };
  delete rest[id];
  setzen('eigene.zutaten', rest);
  const preise = lesen('preise') || {};
  if (Object.hasOwn(preise, id)) { const k = { ...preise }; delete k[id]; setzen('preise', k); }
  return true;
}

// ── Austausch als Datei, Sicherung ───────────────────────────────────────────────────────────────────────────────────
/** Ein eigenes Rezept als Datei: { name (Dateiname), inhalt (JSON-Text mit den eigenen Zutaten, die es braucht, und dem Foto) } */
export async function rezeptAlsDatei(id) {
  const r = eigenesRoh(id);
  if (!r) throw new Error('Dieses Rezept gibt es nicht mehr.');
  let foto = null;
  if (r.foto) { try { const f = await fotoLesen(id); if (f) foto = await alsDataUrl(f.gross); } catch { foto = null; } }
  return { name: `kruemelwerk-rezept-${id.slice(5)}.json`, inhalt: dateiInhalt(r, lesen('eigene.zutaten') || {}, foto) };
}

/** Lädt einen Text als Datei herunter. */
export function herunterladen(name, inhalt, typ = 'application/json') {
  const url = URL.createObjectURL(new Blob([inhalt], { type: typ }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Gibt ein eigenes Rezept weiter: über das Teilen-Menü des Geräts, wenn es Dateien annimmt, sonst als heruntergeladene Datei.
 * → 'geteilt' | 'datei' | 'abgebrochen'
 */
export async function rezeptTeilen(id) {
  const { name, inhalt } = await rezeptAlsDatei(id);
  try {
    const datei = new File([inhalt], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [datei] })) {
      await navigator.share({ files: [datei], title: 'Rezept aus Krümelwerk' });
      return 'geteilt';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'abgebrochen';      // alles andere: als Datei speichern
  }
  herunterladen(name, inhalt);
  return 'datei';
}

/**
 * Liest eine Rezeptdatei ein und speichert das Rezept als eigenes. Vorhandene Rezepte werden nie überschrieben: Gibt es die
 * Kennung schon, entsteht ein weiteres Rezept. Eigene Zutaten aus der Datei kommen dazu, vorhandene bleiben unverändert. Steht
 * hier unter derselben Kennung eine andere Zutat (Einheit, Nährwerte, Allergene, Merkmale weichen ab), bekommt die aus der Datei
 * eine neue Kennung und den Zusatz „(eingelesen)“ – sonst rechnete das Rezept mit der falschen Zutat.
 * Das Foto wird neu gezeichnet, nie unbesehen übernommen.
 * → { id, name, fehler, hinweise, neueZutaten: [Namen], roh, zutaten, foto }
 *   Bei Fehlern ist nichts verändert. Hilft ein Entwurf weiter (das Rezept ist nur unvollständig), ist roh der gekürzte Entwurf
 *   für die Maske, zutaten sind die neuen Zutaten und foto das Foto dazu – entwurfAusDatei() legt alles an. Sonst ist roh null.
 * Wirft einen Fehler mit verständlichem Text, wenn die Datei kein Krümelwerk-Rezept ist (auch dann ist nichts verändert).
 */
export async function rezeptAusDatei(inhalt) {
  const d = dateiLesen(inhalt);
  const vorher = lesen('eigene.zutaten') || {};
  let erg, q, foto = null;
  const dazu = {}, neueZutaten = [];
  try {
    const alle = { ...vorher }, umbenannt = {};
    const vergeben = (k) => Object.hasOwn(ZUTATEN, k) || Object.hasOwn(alle, k) || Object.hasOwn(d.zutaten, k) || Object.values(umbenannt).includes(k);
    for (const [id, zt] of Object.entries(d.zutaten)) {
      const da = Object.hasOwn(alle, id);
      if (da && zutatGleich(alle[id], zt)) continue;                       // dieselbe Zutat gibt es hier schon
      let ziel = id, neu = zt;
      if (da || Object.hasOwn(ZUTATEN, id)) {
        ziel = neueKennung(zt.name, vergeben);
        umbenannt[id] = ziel;
        neu = { ...zt, name: `${zt.name.slice(0, GRENZEN.zutatName - 13)} (eingelesen)` };
      }
      if (Object.keys(alle).length >= GRENZEN.zutaten) continue;          // dann bleibt die Zutat unbekannt – das meldet die Prüfung
      alle[ziel] = neu; dazu[ziel] = neu;
      neueZutaten.push(neu.name);
    }
    if (d.foto) { try { foto = await fotoVerkleinern(ausDataUrl(d.foto)); } catch { foto = null; } }
    const liste = lesen('eigene.rezepte') || [];
    q = { ...zutatenUmbenennen(d.rezept, umbenannt), erstellt: undefined };
    if (!istEigeneId(q.id) || liste.some((r) => r.id === q.id)) q.id = '';
    // Gleicher Name wie ein vorhandenes Rezept: kenntlich machen, damit in der Liste nicht zwei gleiche Einträge stehen
    if (typeof q.name === 'string' && liste.some((r) => r && r.name === q.name)) q.name = `${q.name.slice(0, GRENZEN.name - 13)} (eingelesen)`;
    // Die neuen Zutaten müssen eingehängt sein, bevor das Rezept geprüft wird; rezeptSpeichern() schreibt sie mit dem Rezept.
    if (neueZutaten.length) setzen('eigene.zutaten', alle);
    erg = await rezeptSpeichern(q, foto);
  } catch (e) {
    console.error(e);
    if (lesen('eigene.zutaten') !== vorher) setzen('eigene.zutaten', vorher);
    throw new Error('Beim Einlesen ist etwas schiefgegangen.');
  }
  const name = typeof d.rezept.name === 'string' ? d.rezept.name.slice(0, GRENZEN.name) : '';
  if (!erg.fehler.length) return { ...erg, name, neueZutaten, roh: null, zutaten: {}, foto: null };
  // Nicht gespeichert: Die neuen Zutaten gehen wieder heraus – entwurfAusDatei() legt sie an, wenn ein Entwurf entsteht.
  if (neueZutaten.length) setzen('eigene.zutaten', vorher);
  const entwurf = !erg.listeVoll && !erg.speicherFehler;
  return { ...erg, name, neueZutaten: [], roh: entwurf ? entwurfKuerzen(q) : null, zutaten: entwurf ? dazu : {}, foto: entwurf ? foto : null };
}

/**
 * Legt ein unvollständiges Rezept aus einer Datei (Ergebnis von rezeptAusDatei() mit roh) als Entwurf der Eingabemaske an,
 * samt den neuen Zutaten und dem Foto. Ein bisheriger Entwurf wird ersetzt. Wirft einen Fehler mit verständlichem Text, wenn
 * der Browser den Entwurf nicht annimmt – dann ist nichts verändert. → { fotoFehler } (true: der Entwurf steht, das Foto nicht)
 */
export async function entwurfAusDatei(erg) {
  const vorher = { zutaten: lesen('eigene.zutaten') || {}, entwurf: lesen('eigene.entwurf') };
  const dazu = Object.entries(istObjekt(erg.zutaten) ? erg.zutaten : {}).filter(([id, zt]) => istEigeneId(id) && !Object.hasOwn(vorher.zutaten, id) && zutatSaeubern(zt));
  if (dazu.length) setzen('eigene.zutaten', { ...vorher.zutaten, ...Object.fromEntries(dazu) });
  setzen('eigene.entwurf', { bearbeitet: '', rezept: entwurfKuerzen(erg.roh), foto: erg.foto ? 'neu' : 'bleibt', zeit: new Date().toISOString() });
  if (!sofortSchreiben()) {
    setzen('eigene.entwurf', vorher.entwurf);
    if (dazu.length) setzen('eigene.zutaten', vorher.zutaten);
    throw new Error(nichtGespeichert(`Der Entwurf für „${typeof erg.name === 'string' && erg.name ? erg.name : 'das Rezept'}“`));
  }
  let fotoFehler = false;
  if (erg.foto) {
    try { await fotoSchreiben(ENTWURF, erg.foto); } catch {
      fotoFehler = true;
      setzen('eigene.entwurf', { ...lesen('eigene.entwurf'), foto: 'bleibt' });
      sofortSchreiben();
    }
  }
  // Ein Foto eines früheren Entwurfs gehört nicht zu diesem
  if (!erg.foto || fotoFehler) fotoLoeschen(ENTWURF).catch(() => {});
  return { fotoFehler };
}

/**
 * Fotos aller eigenen Rezepte als Data-URLs – für die Sicherung in den Einstellungen. klein: die 600 × 450 Pixel großen statt der großen.
 * → { fotos: { Kennung: 'data:image/jpeg;base64,…' }, fehlen: [Namen der Rezepte, deren Foto sich nicht lesen ließ] }
 */
export async function fotosFuerSicherung({ klein = false } = {}) {
  const fotos = {}, fehlen = [];
  for (const r of lesen('eigene.rezepte') || []) {
    if (!r || !r.foto) continue;
    try {
      const f = await fotoLesen(r.id);
      if (f) fotos[r.id] = await alsDataUrl(klein ? f.klein : f.gross); else fehlen.push(nameVon(r));
    } catch { fehlen.push(nameVon(r)); }
  }
  return { fotos, fehlen };
}
/** Fotos aus einer Sicherung zurückholen ({ Kennung: Data-URL }); jedes wird neu gezeichnet. → Anzahl der übernommenen Fotos */
export async function fotosAusSicherung(fotos) {
  let n = 0;
  if (!fotos || typeof fotos !== 'object') return n;
  const kennt = new Set((lesen('eigene.rezepte') || []).map((r) => r && r.id));
  for (const [id, url] of Object.entries(fotos).slice(0, GRENZEN.rezepte)) {
    if (!istEigeneId(id) || !kennt.has(id) || typeof url !== 'string' || !/^data:image\/(?:jpeg|png|webp);base64,/.test(url)) continue;
    try { await fotoSchreiben(id, await fotoVerkleinern(ausDataUrl(url))); n++; } catch { /* weiter mit dem nächsten */ }
  }
  return n;
}
/** Alle gespeicherten Fotos löschen (Einstellungen → alles löschen). */
export async function fotosAlleLoeschen() {
  for (const id of [...urls.keys()]) urlSetzen(id, null);
  gesucht.clear();
  await auftrag('readwrite', (s) => s.clear());
}

// ── Start ────────────────────────────────────────────────────────────────────────────────────────────────────────────
einhaengen();
abonnieren('eigene.rezepte', einhaengen);
abonnieren('eigene.zutaten', einhaengen);

let fotosBereit = null;
/**
 * Lädt die Fotos der eigenen Rezepte (einmal). Der Start der App wartet höchstens kurz darauf – kommen sie später,
 * werden sie in die schon gezeichneten Bilder eingesetzt.
 */
export function einrichten() {
  if (!fotosBereit) {
    const noetig = (lesen('eigene.rezepte') || []).some((r) => r && r.foto) || !!lesen('eigene.entwurf');
    const laden = noetig ? fotosLaden().catch((e) => console.warn('Fotos eigener Rezepte ließen sich nicht laden:', e)) : Promise.resolve();
    fotosBereit = Promise.race([laden, new Promise((fertig) => setTimeout(fertig, 700))]);
  }
  return fotosBereit;
}
