// Start der App: Symbole einsetzen, Einstellungen anwenden, Navigation und Dauerläufer (Wecker, Krümel) starten.
import { SPRITE } from './kern/icons.js';
import { MARKE } from './teile/marke.js';
import { einrichten } from './kern/einstellungen.js';
import { starten } from './kern/router.js';
import { lesen, abonnieren } from './kern/speicher.js';
import { APP } from './daten/app.js';

document.body.insertAdjacentHTML('afterbegin', SPRITE + MARKE);
einrichten();

// Fehlt ein Foto, bleibt die Ersatzfläche mit dem Plätzchen-Symbol stehen.
document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement && 'ersatz' in e.target.dataset) e.target.hidden = true; }, true);

// Stand und Version in der Fußzeile – eine Quelle für alle Stellen (daten/app.js)
const stand = document.getElementById('fuss-stand');
if (stand) stand.textContent = `Version ${APP.version} · Stand ${APP.standText}`;

// Zahlen an der Navigation: Rezepte im Backplan, offene Posten, laufende Wecker, neue Bestellungen
function zahl(id, n, text) {
  const el = document.getElementById(id);
  if (!el) return;
  el.hidden = !n;
  el.textContent = n ? String(n) : '';
  if (n) el.setAttribute('aria-label', text); else el.removeAttribute('aria-label');
}
function zahlenZeigen() {
  const plan = lesen('plan').length;
  zahl('nav-plan', plan, `${plan} Rezepte im Backplan`);
  const wecker = lesen('wecker').filter((w) => w.status === 'laeuft' || w.status === 'klingelt').length;
  zahl('nav-ofen', wecker, `${wecker} Wecker laufen`);
  const neu = (lesen('familie.eingang') || []).filter((b) => b.status === 'neu').length;
  zahl('nav-familie', neu, `${neu} neue Bestellungen`);
  const profil = lesen('profil.aktiv').length;
  const knopf = document.getElementById('kopf-profil');
  if (knopf) { knopf.classList.toggle('ist-aktiv', profil > 0); knopf.setAttribute('aria-label', profil ? `Gesundheitsprofil (${profil} aktiv)` : 'Gesundheitsprofil'); }
}
for (const pfad of ['plan', 'wecker', 'familie', 'profil']) abonnieren(pfad, zahlenZeigen);
zahlenZeigen();

// Teile, die auf jeder Seite leben. Jedes ist für sich geschützt: Fällt eines aus, läuft der Rest weiter.
const teil = (lade, name) => lade().then((m) => m.einrichten()).catch((e) => console.error(`Teil „${name}“ konnte nicht starten:`, e));

// Eigene Rezepte dieses Geräts hängen sich in die Rezeptliste ein, bevor die erste Ansicht rechnet. Das Modul wird nur
// geladen, wenn es welche gibt – oder sobald ein anderes Fenster das erste anlegt.
const hatEigene = () => { const e = lesen('eigene') || {}; return (e.rezepte || []).length > 0 || Object.keys(e.zutaten || {}).length > 0; };
let eigeneGeladen = null;
const eigeneLaden = () => (eigeneGeladen ||= import('./kern/eigene.js').then((m) => m.einrichten()).catch((e) => console.error('Eigene Rezepte konnten nicht geladen werden:', e)));
abonnieren('eigene', () => { if (!eigeneGeladen && hatEigene()) eigeneLaden(); });

const erste = (hatEigene() ? eigeneLaden() : Promise.resolve()).then(() => starten());
erste.then(async () => {
  await teil(() => import('./teile/wecker.js'), 'Wecker');
  await teil(() => import('./teile/kruemel.js'), 'Krümel');
  await teil(() => import('./teile/extras.js'), 'Extras');
  await teil(() => import('./teile/tasten.js'), 'Tastenkürzel');
  window.__kw = Object.assign(window.__kw || {}, { bereit: true });
});
teil(() => import('./teile/vorspann.js'), 'Vorspann');
