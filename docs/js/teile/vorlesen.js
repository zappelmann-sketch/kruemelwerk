// Vorlesen mit der Sprachausgabe des Browsers. Stimmen des Geräts arbeiten ohne Übertragung. Manche Browser bieten
// zusätzlich „Online-Stimmen“ an (localService === false): Bei ihnen schickt der Browser den Text an seinen Hersteller.
// Deshalb nimmt die App von sich aus immer eine Stimme des Geräts und benutzt eine Online-Stimme nur nach Zustimmung.
// Lange Texte werden satzweise gesprochen – einige Browser brechen sehr lange Äußerungen sonst mitten im Satz ab.
import { lesen, setzen } from '../kern/speicher.js';
import { melden } from '../kern/dom.js';
import { erlaubt, einwilligen } from '../kern/extern.js';
import { istOnline, stimmeWaehlen } from '../rechnen/stimme.js';

export { istOnline };

const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let lauf = 0, aktiverKnopf = null, wach = null;
let seite = 0;   // zählt die Seitenwechsel: Eine Antwort auf die Frage nach der Online-Stimme gilt nur für die Seite, auf der gefragt wurde
if (typeof document !== 'undefined') document.addEventListener('kw:ansicht', () => { seite++; });

export const verfuegbar = () => !!synth && 'SpeechSynthesisUtterance' in window;
export const spricht = () => !!synth && (synth.speaking || synth.pending);

/** Deutsche Stimmen des Geräts (für die Einstellungen). Manche Browser liefern die Liste erst nach einem Moment. */
export function stimmen(sprache = 'de') {
  if (!synth) return [];
  return synth.getVoices().filter((s) => s.lang.toLowerCase().startsWith(sprache)).sort((a, b) => Number(b.localService) - Number(a.localService) || a.name.localeCompare(b.name));
}
export function stimmenLaden() {
  return new Promise((ok) => {
    if (!synth) return ok([]);
    const da = stimmen();
    if (da.length) return ok(da);
    const fertig = () => { synth.removeEventListener('voiceschanged', fertig); ok(stimmen()); };
    synth.addEventListener('voiceschanged', fertig);
    setTimeout(fertig, 1200);
  });
}

// Was die Stimme sonst falsch liest: Brüche, Abkürzungen, Maßzeichen.
function sprechbar(text) {
  return String(text)
    .replace(/(\d)½/g, '$1 einhalb').replace(/½/g, 'ein halb').replace(/(\d)¼/g, '$1 ein Viertel').replace(/¼/g, 'ein Viertel').replace(/(\d)¾/g, '$1 drei Viertel').replace(/¾/g, 'drei Viertel')
    .replace(/(\d)\s*°C/g, '$1 Grad').replace(/(\d)\s*°F/g, '$1 Grad Fahrenheit')
    .replace(/\bTL\b/g, 'Teelöffel').replace(/\bEL\b/g, 'Esslöffel').replace(/\bPck\./g, 'Päckchen').replace(/\bMsp\./g, 'Messerspitze')
    .replace(/(\d)\s*kg\b/g, '$1 Kilogramm').replace(/(\d)\s*g\b/g, '$1 Gramm').replace(/(\d)\s*ml\b/g, '$1 Milliliter').replace(/(\d)\s*l\b/g, '$1 Liter')
    .replace(/(\d)\s*cm\b/g, '$1 Zentimeter').replace(/(\d)\s*mm\b/g, '$1 Millimeter')
    .replace(/\bMin\./g, 'Minuten').replace(/\bStd\./g, 'Stunden').replace(/\bca\./g, 'circa').replace(/\bz\. B\./g, 'zum Beispiel')
    .replace(/≈/g, 'etwa').replace(/[·•]/g, ',').replace(/\s+–\s+/g, ', ').replace(/Ober-\/Unterhitze/g, 'Ober- und Unterhitze').replace(/(\d)–(\d)/g, '$1 bis $2');
}
const saetze = (text) => sprechbar(text).match(/[^.!?:]+[.!?:]+["“”»]?|[^.!?:]+$/g) || [];

function knopfZustand(an_) {
  if (aktiverKnopf && document.contains(aktiverKnopf)) aktiverKnopf.setAttribute('aria-pressed', String(an_));
  if (!an_) aktiverKnopf = null;
}

export function stopp() {
  lauf++;
  if (synth) synth.cancel();
  clearInterval(wach); wach = null;
  knopfZustand(false);
}

/**
 * Liest einen Text oder eine Liste von Texten vor. Ein laufender Vortrag wird abgelöst.
 * { sprache: 'de-DE', beiEnde(), beiTeil(index) – index des Textes, der gerade beginnt, knopf – bekommt aria-pressed }
 * Rückgabe: true, wenn der Vortrag begonnen hat (false auch dann, wenn erst noch nach der Online-Stimme gefragt wird).
 */
export function sprechen(texte, { sprache = 'de-DE', beiEnde = null, beiTeil = null, knopf = null, stimme: fest = undefined } = {}) {
  if (!verfuegbar()) return false;
  stopp();
  const e = lesen('einstellungen.vorlesen') || {};
  let stimme = null;
  if (fest !== undefined) stimme = fest;
  else if (sprache.startsWith('de')) {
    const wahl = stimmeWaehlen(stimmen('de'), e.stimme, erlaubt('stimme'));
    if (wahl.fragen) {
      const gefragt = { lauf, seite };
      einwilligen('stimme').then((ja) => {
        if (gefragt.lauf !== lauf || gefragt.seite !== seite) return;   // inzwischen gestoppt, neu gestartet oder weitergeblättert
        if (ja) { sprechen(texte, { sprache, beiEnde, beiTeil, knopf, stimme: wahl.wunsch }); return; }
        if (!wahl.stimme) { melden('Ohne Zustimmung bleibe ich still: Dieses Gerät hat keine deutsche Stimme, die ohne Internet auskommt.'); return; }
        setzen('einstellungen.vorlesen', { ...(lesen('einstellungen.vorlesen') || {}), stimme: '' });
        melden('In Ordnung – ich lese mit einer Stimme deines Geräts vor.');
        sprechen(texte, { sprache, beiEnde, beiTeil, knopf, stimme: wahl.stimme });
      });
      return false;
    }
    stimme = wahl.stimme;
  }
  const nr = ++lauf;
  aktiverKnopf = knopf;
  knopfZustand(true);
  const schlange = [];
  [].concat(texte).forEach((t, i) => saetze(t).forEach((s, j) => { if (s.trim()) schlange.push({ text: s.trim(), teil: i, erster: j === 0 }); }));
  const weiter = () => {
    if (nr !== lauf) return;
    const s = schlange.shift();
    if (!s) { clearInterval(wach); wach = null; knopfZustand(false); if (beiEnde) beiEnde(); return; }
    if (s.erster && beiTeil) beiTeil(s.teil);
    const u = new SpeechSynthesisUtterance(s.text);
    u.lang = stimme ? stimme.lang : sprache;
    if (stimme) u.voice = stimme;
    u.rate = Math.min(2, Math.max(0.5, e.tempo || 1)); u.pitch = Math.min(2, Math.max(0, e.hoehe ?? 1));
    u.onend = weiter;
    u.onerror = (f) => { if (f.error !== 'interrupted' && f.error !== 'canceled') weiter(); };
    synth.speak(u);
  };
  // Vorgelesen wird Satz für Satz: So bleibt jeder Abschnitt kurz genug, dass kein Browser den Vortrag von sich aus abbricht.
  weiter();
  return true;
}

/** Für einen Vorlese-Knopf: startet den Vortrag oder hält ihn an; der Knopf bekommt aria-pressed. */
export function umschalten(texte, { knopf = null, sprache = 'de-DE', beiTeil = null } = {}) {
  if (!verfuegbar()) { melden('Dieser Browser bringt keine Sprachausgabe mit.'); return; }
  if (knopf && aktiverKnopf === knopf && spricht()) { stopp(); return; }
  sprechen(texte, { sprache, beiTeil, knopf });
}

// Beim Verlassen der Seite verstummen – sonst spricht der Browser im nächsten Tab weiter.
window.addEventListener('pagehide', () => { if (synth) synth.cancel(); });
