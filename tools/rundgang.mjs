#!/usr/bin/env node
// Rundgang: besucht jede Ansicht der App im kopflosen Edge – als Direktaufruf, in mehreren Varianten (Desktop, Handy,
// dunkel, Kontrast, Schrift 160 % mit großen Knöpfen, 320 Pixel) – und prüft dabei:
//   · keine Konsolenfehler, keine fehlenden Dateien
//   · genau eine Hauptüberschrift, ein eigener Seitentitel
//   · kein waagerechtes Scrollen
//   · Barrieren, die sich automatisch finden lassen (axe-core, Regeln für WCAG 2.0–2.2 A und AA)
//
// Aufruf:
//   node tools/rundgang.mjs                              alle Varianten, alle Ansichten
//   node tools/rundgang.mjs --variante handy,dunkel      nur diese Varianten
//   node tools/rundgang.mjs --route plan                 nur Ansichten, deren Adresse so beginnt (ohne „#/“ schreiben:
//                                                        Git Bash unter Windows macht aus „#/plan“ sonst einen Dateipfad);
//                                                        mehrere mit Komma: --route plan,einkauf · Startseite: --route start
//   node tools/rundgang.mjs --bilder C:/pfad/ordner      zusätzlich je Ansicht ein Bild der ganzen Seite ablegen
//   node tools/rundgang.mjs --bericht C:/pfad/datei.json alle Befunde als JSON
//   node tools/rundgang.mjs --ziel 44                    zusätzlich: bedienbare Elemente unter 44 × 44 Pixel melden
//   node tools/rundgang.mjs --ohne-axe                   ohne Barriere-Prüfung (schneller)
//   node tools/rundgang.mjs --profil keto,lowfat,vegan   mit diesem Gesundheitsprofil statt „laktose, diabetes“ (Kennungen aus
//                                                        daten/profile.js) – so kommen Widerspruchs-Kasten, Marken „mit Anpassung“
//                                                        und „unsicher“ und die angepassten Schritte in die Prüfung
//   node tools/rundgang.mjs --basis https://…/kruemelwerk/  die veröffentlichte App prüfen statt der Dateien aus docs/
//   node tools/rundgang.mjs --name a --port 9390         eigene Kennung und eigener Port, wenn mehrere Rundgänge gleichzeitig laufen
//
// axe-core liegt nicht im Projekt (eigene Lizenz, MPL 2.0). Für die Barriere-Prüfung die Datei axe.min.js aus dem
// Paket „axe-core“ nach tools/vendor/ legen; fehlt sie, läuft der Rundgang ohne diesen Teil.
// Ergebnis 0 = alles in Ordnung, 1 = Befunde.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './cdp.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const AXE_DATEI = path.join(HIER, 'vendor', 'axe.min.js');
const { EIGENES_REZEPT, EIGENE_ZUTATEN } = await import('./beispiel-eigenes.mjs');

const ROUTEN = [
  '#/', '#/?profil=anpassen',                                                              // Startseite, auch mit dem Filter „Profil: mit Anpassung“
  '#/rezept/zimtsterne', '#/rezept/zimtsterne?stueck=250', '#/rezept/cantuccini', '#/rezept/zimtsterne/backen',
  '#/rezept/vanillekipferl', '#/rezept/vanillekipferl/backen',                             // ein Rezept mit Freigaben für jede Anpassung
  '#/rezept/chokladbollar', '#/rezept/chokladbollar/backen',                               // ein Rezept ohne Backen
  '#/rezept/baerentatzen',                                                                 // ein Rezept mit KI-Bild statt Foto
  '#/rezept/mandel-eiweiss-makronen', '#/rezept/mandel-eiweiss-makronen/backen',           // eine Sorte für Ernährungsweisen (Erythrit, entöltes Mandelmehl)
  '#/rezept/mein-omas-nusskipferl', '#/rezept/mein-omas-nusskipferl/backen',               // ein eigenes Rezept (siehe beispiel-eigenes.mjs)
  '#/eigene', '#/eigene/neu', '#/eigene/mein-omas-nusskipferl',
  '#/plan', '#/plan?teil=kalender', '#/plan?teil=ablauf',
  '#/einkauf', '#/einkauf/maerkte', '#/einkauf/scanner', '#/einkauf/lieferung',
  '#/ofen', '#/ofen/kamera',
  '#/familie', '#/familie/theke', '#/familie/eingang', '#/familie/ausgang',
  '#/profil', '#/einstellungen', '#/tagebuch',
  '#/hilfe', '#/datenschutz', '#/impressum', '#/barrierefreiheit', '#/bildnachweise', '#/gibtsnicht', '#/gibts/auch/nicht',
];

const VARIANTEN = {
  desktop: { b: 1280, h: 900 },
  handy: { b: 390, h: 844, mobil: true },
  dunkel: { b: 390, h: 844, mobil: true, einstellungen: { thema: 'dunkel' } },
  kontrast: { b: 1280, h: 900, einstellungen: { thema: 'kontrast' } },
  gross: { b: 390, h: 844, mobil: true, einstellungen: { schriftgroesse: 160, grosseKnoepfe: true, schrift: 'lesbar' } },
  schmal: { b: 320, h: 640, mobil: true },
};

// Ein gefüllter Zustand, damit die Ansichten etwas zu zeigen haben (Backplan, Liste, Tagebuch, Profil).
const zustand = (einstellungen = {}, profil = null) => ({
  v: 1,
  einstellungen: { thema: 'hell', vorspann: false, ...einstellungen },
  profil: { aktiv: profil || ['laktose', 'diabetes'], nurPassende: false, anpassen: true },
  favoriten: ['zimtsterne', 'vanillekipferl', EIGENES_REZEPT.id],
  plan: [{ id: 'p1', rezept: 'zimtsterne', stueck: 60 }, { id: 'p2', rezept: 'vanillekipferl', stueck: 100 }, { id: 'p3', rezept: 'cantuccini', stueck: 40 },
    { id: 'p4', rezept: EIGENES_REZEPT.id, stueck: 40 }, { id: 'p5', rezept: 'chokladbollar', stueck: 36 }],
  eigene: { rezepte: [EIGENES_REZEPT], zutaten: EIGENE_ZUTATEN, entwurf: null },
  liste: { eigene: [{ id: 'e1', text: 'Backpapier', menge: '1 Rolle' }], abgehakt: { butter: true, ei: true, 'eigen:e1': true }, vorrat: {}, markt: 'aldi', laden: null },   // Ei steht bei jedem Profil auf der Liste: So wird eine abgehakte Zeile immer mitgeprüft
  tagebuch: [
    { id: 't1', rezept: 'zimtsterne', stueck: 60, datum: '2026-12-06T15:00:00.000Z', notiz: 'Der Guss war etwas zu dünn – nächstes Mal 10 g mehr Puderzucker.', sterne: 4 },
    { id: 't2', rezept: 'vanillekipferl', stueck: 100, datum: '2026-12-12T10:00:00.000Z', notiz: '', sterne: 5 },
    { id: 't3', rezept: EIGENES_REZEPT.id, stueck: 40, datum: '2026-12-13T16:00:00.000Z', notiz: 'Wie bei Oma.', sterne: 5 },
    { id: 't4', rezept: 'mein-geloeschtes-rezept', name: 'Tante Helgas Mohnplätzchen', stueck: 30, datum: '2026-12-10T16:00:00.000Z', notiz: '', sterne: 3 },
  ],
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const AXE_LAUF = `axe.run(document, { runOnly: { type: 'tag', values: ${JSON.stringify(TAGS)} }, rules: { 'target-size': { enabled: true } }, resultTypes: ['violations'] })
  .then((r) => r.violations.map((v) => ({ id: v.id, schwere: v.impact, anzahl: v.nodes.length, hilfe: v.help,
    ziele: v.nodes.slice(0, 4).map((n) => n.target.join(' ')), html: v.nodes[0].html.slice(0, 200),
    grund: ((v.nodes[0].any[0] && v.nodes[0].any[0].message) || (v.nodes[0].all[0] && v.nodes[0].all[0].message) || v.nodes[0].failureSummary || '').slice(0, 260) })))`;

const SEITE = `(() => {
  const d = document.documentElement;
  const zuBreit = d.scrollWidth > innerWidth + 1
    ? [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed'; })
        .slice(0, 4).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).join('.') : '') + ' → ' + Math.round(e.getBoundingClientRect().right))
    : [];
  const main = document.getElementById('inhalt');
  return { titel: document.title, h1: main.querySelectorAll('h1').length, h1Text: (main.querySelector('h1') || {}).textContent || '', breite: d.scrollWidth, fenster: innerWidth,
    hoehe: d.scrollHeight, zuBreit, ansicht: document.body.dataset.ansicht,
    zustand: (() => { try { return JSON.parse(localStorage.getItem('kruemelwerk.v1')).plan.length > 0; } catch (e) { return false; } })() };
})()`;

// Zielgröße: bedienbare Elemente, deren Trefferfläche kleiner als „min“ CSS-Pixel ist. Gemessen wird erst der Kasten
// und, wenn der zu klein ist, per Treffertest rund um die Mitte – so zählen auch vergrößerte Trefferflächen
// (Pseudo-Elemente, über die Karte gespannte Links). Ausgenommen sind Links mitten im Fließtext (Ausnahme nach
// WCAG 2.5.8) und unsichtbare Elemente; bei Kästchen und Auswahlpunkten zählt das Etikett als Ziel.
const ZIEL = (min) => `(() => {
  const min = ${min}, halb = min / 2 - 1;
  const sichtbar = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05; };
  const imText = (e) => {
    if (e.tagName !== 'A' || getComputedStyle(e).display !== 'inline') return false;
    const p = e.parentElement;
    return !!p && [...p.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
  };
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.value || e.placeholder || e.title || '').replace(/\\s+/g, ' ').trim().slice(0, 28);
  const klein = [];
  for (const e of document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [tabindex]:not([tabindex="-1"])')) {
    if (e.disabled || e.closest('[inert], [hidden], [aria-hidden="true"], dialog:not([open])') || !sichtbar(e) || imText(e)) continue;
    const etikett = e.matches('input, [role=switch], [role=checkbox], [role=radio]') ? (e.closest('label') || (e.id && document.querySelector('label[for="' + CSS.escape(e.id) + '"]')) || null) : null;
    let r = e.getBoundingClientRect();
    // Die Größe im Layout zählt: Eine laufende Einblend-Bewegung (scale) verkleinert den gemessenen Kasten nur vorübergehend.
    if (e.offsetWidth > r.width || e.offsetHeight > r.height) r = { width: Math.max(r.width, e.offsetWidth), height: Math.max(r.height, e.offsetHeight) };
    if (etikett) { const lr = etikett.getBoundingClientRect(); if (lr.width * lr.height > r.width * r.height) r = lr; }
    if (r.width >= min - 0.5 && r.height >= min - 0.5) continue;
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const k = e.getBoundingClientRect();
    const cx = k.left + k.width / 2, cy = k.top + k.height / 2;
    const eigen = (t) => !!t && (e.contains(t) || (!!etikett && etikett.contains(t)));
    // Liegt gerade etwas Schwebendes darüber (Krümels Sprechblase, eine Meldung), wird es kurz ausgeblendet und neu gemessen:
    // Es verdeckt die Stelle nur vorübergehend und sagt nichts über die Größe des Ziels.
    const trifft = (x, y) => {
      const weg = [];
      let t = document.elementFromPoint(x, y);
      for (let n = 0; n < 4 && t && !eigen(t); n++) {
        let decke = t;
        while (decke && decke !== document.body && getComputedStyle(decke).position !== 'fixed') decke = decke.parentElement;
        if (!decke || decke === document.body || decke.contains(e)) break;
        weg.push([decke, decke.style.visibility]); decke.style.visibility = 'hidden';
        t = document.elementFromPoint(x, y);
      }
      for (const [d, v] of weg) d.style.visibility = v;
      return eigen(t);
    };
    const hoch = r.height >= min - 0.5 || (trifft(cx, cy - halb) && trifft(cx, cy + halb));
    const breit = r.width >= min - 0.5 || (trifft(cx - halb, cy) && trifft(cx + halb, cy));
    if (!hoch || !breit) {
      klein.push(e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + ' „' + name(e) + '“ ' + Math.round(r.width) + '×' + Math.round(r.height) + (hoch ? '' : ' zu niedrig') + (breit ? '' : ' zu schmal'));
    }
  }
  scrollTo({ top: 0, left: 0, behavior: 'instant' });
  return klein;
})()`;

function schalter() {
  const o = {};
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) continue;
    const k = a[i].slice(2);
    if (k === 'ohne-axe') o[k] = true; else o[k] = a[++i];
  }
  return o;
}

async function variantePruefen(name, v, { routen, axeQuelle, bilder, port, kennung, ziel, basis = '', profil = null }) {
  const befunde = [];
  const b = await launch({ name: `${kennung}-${name}`, port, width: v.b, height: v.h, mobile: !!v.mobil });
  const { page } = b;
  try {
    // Der Beispielzustand wird auf einer Seite ohne App gesetzt (gleiche Herkunft, also derselbe Speicher). Auf der App-Seite
    // selbst könnte ihr erstes Speichern ihn gleich wieder überschreiben.
    await page.goto(basis + 'vendor/QRCODE-LICENSE.txt');
    await page.waitFor("document.readyState === 'complete'", 30000);
    await page.eval(`localStorage.setItem('kruemelwerk.v1', ${JSON.stringify(JSON.stringify(zustand(v.einstellungen, profil)))})`);
    let nr = 0;
    for (const route of routen) {
      const fehlerVorher = page.errors.length, fehltVorher = page.missing.length;
      const probleme = [];
      let info = null, axe = [];
      try {
        // Die wechselnde Frage vor dem # erzwingt ein echtes Neuladen: Jede Ansicht wird als Einstiegsseite geprüft.
        await page.goto(`${basis}index.html?rundgang=${++nr}${route}`);
        await page.waitFor('window.__ready && window.__kw && window.__kw.bereit', 30000);
        await page.sleep(450);
        info = await page.eval(SEITE);
        if (!info.zustand) probleme.push('Der Beispielzustand fehlt (Backplan leer) – die Seite wurde ohne Inhalt geprüft');
        if (info.h1 !== 1) probleme.push(`${info.h1} Hauptüberschriften statt einer`);
        if (!info.titel || info.titel === 'Hinweis · Krümelwerk') {
          if (!/gibts/.test(route)) probleme.push(`Seite nicht gebaut oder Fehlerseite („${info.h1Text}“)`);
        }
        if (info.breite > info.fenster + 1) probleme.push(`waagerechtes Scrollen: ${info.breite} px bei ${info.fenster} px Fenster (${info.zuBreit.join(' · ')})`);
        if (ziel) {
          const klein = await page.eval(ZIEL(ziel));
          if (klein.length) probleme.push(`Zielgröße unter ${ziel} px (${klein.length}×): ${klein.slice(0, 8).join(' · ')}${klein.length > 8 ? ' …' : ''}`);
        }
        if (axeQuelle) {
          await page.eval(axeQuelle + '; 1');
          axe = await page.eval(AXE_LAUF);
          for (const x of axe) probleme.push(`axe ${x.id} (${x.schwere}, ${x.anzahl}×): ${x.hilfe} → ${x.ziele.join(' | ')} :: ${x.grund}`);
        }
        if (bilder) {
          const hoehe = Math.min(Math.max(info.hoehe, v.h), 9000);
          await page.size(v.b, hoehe);
          await page.sleep(250);
          await page.shot(path.join(bilder, `${name}-${route.replace(/^#\/?/, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'start'}.png`));
          await page.size(v.b, v.h);
        }
      } catch (e) { probleme.push('Abbruch: ' + e.message); }
      for (const f of page.errors.slice(fehlerVorher)) probleme.push('Konsole: ' + String(f).slice(0, 300));
      // favicon.ico fragt der Browser nur für die Textseite an, auf der der Beispielzustand gesetzt wird – die App hat ihr eigenes Symbol
      for (const f of page.missing.slice(fehltVorher)) if (!/favicon\.ico$/.test(String(f))) probleme.push('fehlt (404): ' + String(f).replace(page.baseUrl, ''));
      befunde.push({ variante: name, route, titel: info && info.titel, probleme, axe });
      console.log(`${probleme.length ? 'BEFUND' : 'ok    '}  ${name.padEnd(8)} ${route.padEnd(34)} ${info ? info.titel : ''}`);
      for (const p of probleme) console.log('          · ' + p);
    }
  } finally {
    const uebrig = await b.close();
    if (uebrig) befunde.push({ variante: name, route: '(Edge)', probleme: [`${uebrig} Edge-Prozesse nicht beendet`], axe: [] });
  }
  return befunde;
}

async function main() {
  const o = schalter();
  const varianten = (o.variante ? o.variante.split(',') : Object.keys(VARIANTEN)).filter((n) => VARIANTEN[n]);
  let routen = ROUTEN;
  if (o.route) {
    // „plan“, „/plan“ und „#/plan“ meinen dasselbe; ein von der Shell zum Dateipfad verbogenes „#/plan“ wird zurückgebogen
    const wuensche = o.route.split(',').map((w) => w.replace(/^#?[A-Za-z]:[\\/].*[\\/]Git[\\/]/, '').replace(/^#?\/?/, '').trim());
    routen = ROUTEN.filter((r) => wuensche.some((w) => (w === 'start' ? r === '#/' : w !== '' && r.slice(2).startsWith(w))));
    if (!routen.length) { console.error(`Keine Ansicht passt zu --route ${o.route}. Beispiele: --route plan · --route einkauf,ofen · --route start`); process.exit(2); }
  }
  let axeQuelle = null;
  if (!o['ohne-axe']) {
    if (fs.existsSync(AXE_DATEI)) axeQuelle = fs.readFileSync(AXE_DATEI, 'utf8');
    else console.log('Hinweis: tools/vendor/axe.min.js fehlt – der Rundgang läuft ohne Barriere-Prüfung.');
  }
  if (o.bilder) fs.mkdirSync(o.bilder, { recursive: true });
  const notbremse = setTimeout(() => { console.error('Notbremse: Der Rundgang dauert zu lange.'); process.exit(3); }, Number(o.max) || 900000);
  const alle = [];
  // --basis https://…/kruemelwerk/ prüft die veröffentlichte App statt der Dateien aus docs/
  const basis = o.basis ? String(o.basis).replace(/\/?$/, '/') : '';
  if (basis) console.log(`Geprüft wird ${basis}`);
  const profil = o.profil ? String(o.profil).split(',').map((x) => x.trim()).filter(Boolean) : null;
  if (profil) console.log(`Gesundheitsprofil: ${profil.join(', ')}`);
  let port = Number(o.port) || 9380;
  for (const name of varianten) alle.push(...await variantePruefen(name, VARIANTEN[name], { routen, axeQuelle, bilder: o.bilder, port: port++, kennung: o.name || 'rundgang', ziel: Number(o.ziel) || 0, basis, profil }));
  clearTimeout(notbremse);
  const mit = alle.filter((b) => b.probleme.length);
  if (o.bericht) { fs.mkdirSync(path.dirname(path.resolve(o.bericht)), { recursive: true }); fs.writeFileSync(o.bericht, JSON.stringify(alle, null, 1)); }
  const regeln = {};
  for (const b of alle) for (const x of b.axe || []) regeln[x.id] = (regeln[x.id] || 0) + x.anzahl;
  console.log(`\nRundgang: ${alle.length} Seitenaufrufe in ${varianten.length} Varianten, ${mit.length} mit Befund` + (axeQuelle ? '' : ' (ohne axe)'));
  if (Object.keys(regeln).length) console.log('axe-Regeln mit Treffern: ' + Object.entries(regeln).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(' · '));
  process.exit(mit.length ? 1 : 0);
}

main().catch((e) => { console.error('Rundgang abgebrochen:', e); process.exit(2); });
