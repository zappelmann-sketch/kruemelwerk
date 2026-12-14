// Ansichten über die Adresse hinter dem # (z. B. #/rezept/zimtsterne). Jede Ansicht ist ein Modul mit
//   export async function zeigen(ort, { teile, frage }) → { titel, aufraeumen?, zu? }   (zu: Element, zu dem nach dem Wechsel gescrollt wird)
// Der Router lädt das Modul erst, wenn es gebraucht wird, setzt Seitentitel und Fokus und merkt sich die Scrollposition.
import { html, ansagen, bewegungErlaubt } from './dom.js';

const ROUTEN = [
  { muster: '', lade: () => import('../ansichten/start.js'), nav: 'rezepte' },
  { muster: 'rezept/:id', lade: () => import('../ansichten/rezept.js'), nav: 'rezepte' },
  { muster: 'rezept/:id/backen', lade: () => import('../ansichten/backmodus.js'), nav: 'rezepte' },
  { muster: 'plan', lade: () => import('../ansichten/plan.js'), nav: 'plan' },
  { muster: 'einkauf', lade: () => import('../ansichten/einkauf.js'), nav: 'einkauf' },
  { muster: 'einkauf/maerkte', lade: () => import('../ansichten/maerkte.js'), nav: 'einkauf' },
  { muster: 'einkauf/scanner', lade: () => import('../ansichten/scanner.js'), nav: 'einkauf' },
  { muster: 'einkauf/lieferung', lade: () => import('../ansichten/lieferung.js'), nav: 'einkauf' },
  { muster: 'ofen', lade: () => import('../ansichten/ofen.js'), nav: 'ofen' },
  { muster: 'ofen/kamera', lade: () => import('../ansichten/kamera.js'), nav: 'ofen' },
  { muster: 'familie', lade: () => import('../ansichten/familie.js'), nav: 'familie' },
  { muster: 'familie/:teil', lade: () => import('../ansichten/familie.js'), nav: 'familie' },
  { muster: 'profil', lade: () => import('../ansichten/profil.js'), nav: '' },
  { muster: 'einstellungen', lade: () => import('../ansichten/einstellungen.js'), nav: '' },
  { muster: 'tagebuch', lade: () => import('../ansichten/tagebuch.js'), nav: '' },
  { muster: 'eigene', lade: () => import('../ansichten/eigene.js'), nav: 'rezepte' },
  { muster: 'eigene/:id', lade: () => import('../ansichten/eigene.js'), nav: 'rezepte' },
  { muster: 'hilfe', lade: () => import('../ansichten/hilfe.js'), nav: '' },
  { muster: ':seite', lade: () => import('../ansichten/texte.js'), nav: '' },      // datenschutz, impressum, barrierefreiheit, bildnachweise
];

let aktuell = null;          // { aufraeumen }
let laufNr = 0;
const scroll = new Map();
let letzteAdresse = null;
let fertigNr = 0;            // laufNr der zuletzt fertig gezeichneten Ansicht
let klickZeit = -1e9;        // wann zuletzt ein Link der App angeklickt oder gehe() gerufen wurde
let perVerlauf = false;

function zerlegen() {
  const roh = location.hash.replace(/^#\/?/, '');
  const [pfad, frageText = ''] = roh.split('?');
  const frage = Object.fromEntries(new URLSearchParams(frageText));
  return { pfad: pfad.replace(/\/+$/, ''), frage };
}

// Eine Adresse mit kaputter Prozent-Kodierung (#/rezept/%E0%A4%A) passt auf keine Ansicht, statt einen Fehler zu werfen.
const entziffern = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

function finden(pfad) {
  const stuecke = pfad ? pfad.split('/') : [];
  for (const r of ROUTEN) {
    const m = r.muster ? r.muster.split('/') : [];
    if (m.length !== stuecke.length) continue;
    const teile = {};
    let passt = true;
    for (let i = 0; i < m.length; i++) {
      if (m[i].startsWith(':')) { const wert = entziffern(stuecke[i]); if (wert === null) { passt = false; break; } teile[m[i].slice(1)] = wert; }
      else if (m[i] !== stuecke[i]) { passt = false; break; }
    }
    if (passt) return { route: r, teile };
  }
  return null;
}

const imOfen = (titel, text) => html`<div class="huelle abschnitt"><div class="leer">
  <svg class="icon" aria-hidden="true"><use href="#i-plaetzchen"/></svg><h1 tabindex="-1">${titel}</h1><p>${text}</p>
  <a class="knopf knopf--haupt" href="#/">Zu den Rezepten</a></div></div>`;

async function wechseln() {
  const nr = ++laufNr;
  // Ein Klick auf einen Link löst wie der Zurück-Knopf „popstate“ aus – unterscheiden lässt sich beides nur über den Klick davor.
  const perKlick = performance.now() - klickZeit < 1500;
  klickZeit = -1e9;
  const ort = document.getElementById('inhalt');
  const { pfad, frage } = zerlegen();
  if (letzteAdresse != null) scroll.set(letzteAdresse, window.scrollY);
  const adresse = location.hash;
  const treffer = finden(pfad);
  let ergebnis = null;
  if (aktuell && aktuell.aufraeumen) { try { aktuell.aufraeumen(); } catch (e) { console.error(e); } }
  aktuell = null;
  // Kennung der Ansicht für Gestaltung und Krümel: erster Teil des Musters; die Textseiten (:seite) heißen gemeinsam „text“
  const kopf = treffer ? treffer.route.muster.split('/')[0] : null;
  document.body.dataset.ansicht = kopf === null ? 'fehlt' : kopf.startsWith(':') ? 'text' : kopf || 'start';
  try {
    if (!treffer) throw Object.assign(new Error('unbekannt'), { unbekannt: true });
    const modul = await treffer.route.lade();
    if (nr !== laufNr) return;
    const zeichnen = async () => { ergebnis = await modul.zeigen(ort, { teile: treffer.teile, frage }); };
    if (document.startViewTransition && bewegungErlaubt() && letzteAdresse != null) {
      // Folgt der nächste Wechsel sehr schnell, bricht der Browser den laufenden Übergang ab – das ist kein Fehler
      const wechsel = document.startViewTransition(zeichnen);
      wechsel.ready.catch(() => {}); wechsel.finished.catch(() => {});
      await wechsel.updateCallbackDone;
    } else await zeichnen();
  } catch (e) {
    if (nr !== laufNr) return;
    if (e && e.unbekannt) ort.innerHTML = imOfen('Diese Seite gibt es nicht', 'Die Adresse führt ins Leere – vielleicht ein Tippfehler.');
    else if (e && /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(String(e.message))) ort.innerHTML = imOfen('Noch im Ofen', 'Dieser Teil der App wird gerade gebacken und ist gleich fertig.');
    else { console.error(e); ort.innerHTML = imOfen('Da ist etwas angebrannt', 'Beim Anzeigen dieser Seite ist ein Fehler aufgetreten. Bitte lade die Seite neu.'); }
    ergebnis = { titel: 'Hinweis' };
  }
  if (nr !== laufNr) {
    // Inzwischen wurde weitergeblättert: Die verspätete Ansicht räumt sofort wieder auf. War die neuere schon gezeichnet,
    // hat die verspätete sie überschrieben – dann wird die aktuelle Adresse noch einmal gezeichnet.
    if (ergebnis && ergebnis.aufraeumen) { try { ergebnis.aufraeumen(); } catch (e) { console.error(e); } }
    if (fertigNr > nr) wechseln();
    return;
  }
  fertigNr = nr;
  aktuell = ergebnis || {};
  const titel = (ergebnis && ergebnis.titel) || 'Krümelwerk';
  document.title = titel === 'Krümelwerk' ? 'Krümelwerk – Die Plätzchen-Werkstatt' : `${titel} · Krümelwerk`;
  for (const a of document.querySelectorAll('.hauptnav a')) {
    if (treffer && a.dataset.nav === treffer.route.nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  // Scrollposition: beim Zurück- und Vorblättern wiederherstellen, sonst nach oben – auch nach einem Klick auf einen Link.
  // Fokus auf die Überschrift, damit Screenreader wissen, wo sie sind.
  // Nennt die Ansicht ein Ziel (`zu`: ein Element, z. B. die gefilterte Rezeptliste), geht es dorthin statt an den Seitenanfang.
  const zurueck = perVerlauf && !perKlick && scroll.has(adresse);
  const sprung = !zurueck && ergebnis && ergebnis.zu instanceof Element ? ergebnis.zu : null;
  window.scrollTo(0, zurueck ? scroll.get(adresse) : 0);
  if (sprung) sprung.scrollIntoView({ block: 'start' });
  if (letzteAdresse != null) {
    const h = sprung || ort.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    ansagen(`Seite ${titel}`);
  }
  letzteAdresse = adresse;
  perVerlauf = false;
  window.__ready = true;
  document.dispatchEvent(new CustomEvent('kw:ansicht', { detail: { pfad, teile: treffer ? treffer.teile : {} } }));
}

export function starten() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('popstate', () => { perVerlauf = true; });
  window.addEventListener('click', (e) => {
    const a = !e.defaultPrevented && e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (a && (a.getAttribute('href') || '').startsWith('#')) klickZeit = performance.now();
  });
  window.addEventListener('hashchange', wechseln);
  return wechseln();
}

/** Zu einer Ansicht gehen: gehe('rezept/zimtsterne') */
export function gehe(pfad, { ersetzen = false } = {}) {
  const ziel = '#/' + pfad.replace(/^#?\/?/, '');
  klickZeit = performance.now();
  if (ersetzen) { history.replaceState(null, '', ziel); wechseln(); } else if (location.hash === ziel) wechseln(); else location.hash = ziel;
}
export const neuZeichnen = () => wechseln();
export const adresse = zerlegen;
