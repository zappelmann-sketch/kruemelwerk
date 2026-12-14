// Tastatur-Prüfung im kopflosen Edge: Sprunglink, Tastenkürzel (teile/tasten.js), Abschalter, Tab-Taste nach einer
// Meldung mit Knopf (kern/dom.js) und Esc im Dialog. Ergänzt den Rundgang, der nur Seitenaufrufe prüft.
//
//   node tools/tastatur.mjs                      alle Prüfungen
//   node tools/tastatur.mjs --port 9346          anderer Port, falls mehrere Läufe nebeneinander laufen
//
// Ergebnis 0 = alles in Ordnung, 1 = Befunde. Der Edge-Prozess wird beendet und nachgezählt (tools/cdp.mjs).
import { launch } from './cdp.mjs';

const portAb = process.argv.indexOf('--port');
const port = portAb > 0 ? Number(process.argv[portAb + 1]) : 9345;
const befunde = [];
const pruefe = (name, ok, mehr = '') => {
  console.log((ok ? 'ok      ' : 'BEFUND  ') + name + (!ok && mehr !== '' ? ' → ' + mehr : ''));
  if (!ok) befunde.push(name);
};

const b = await launch({ name: 'tastatur', port, width: 1280, height: 900 });
const { page } = b;
const hash = () => page.eval('location.hash');
const aktiv = () => page.eval(`(() => { const a = document.activeElement; return a ? (a.tagName.toLowerCase() + (a.id ? '#' + a.id : '') + ' „' + (a.textContent || a.getAttribute('aria-label') || a.placeholder || '').trim().slice(0, 40) + '“') : ''; })()`);
let nr = 0;
const oeffne = async (route) => {
  await page.goto(`index.html?tastatur=${++nr}${route}`);
  await page.waitFor('window.__ready && window.__kw && window.__kw.bereit', 30000);
  await page.sleep(350);
};
const tippe = async (...tasten) => { for (const t of tasten) { await page.key(t); await page.sleep(120); } await page.sleep(450); };

try {
  await oeffne('#/');
  await page.eval(`localStorage.setItem('kruemelwerk.v1', JSON.stringify({ v: 1, einstellungen: { thema: 'hell', vorspann: false } }))`);

  // 1 · Sprunglink: Die erste Tab-Taste landet auf „Zum Inhalt springen“, Enter führt in den Hauptteil.
  await oeffne('#/');
  await page.key('Tab'); await page.sleep(200);
  const erster = await aktiv();
  pruefe('Erste Tab-Taste erreicht den Sprunglink', /inhalt/i.test(erster), erster);
  await page.key('Enter'); await page.sleep(300);
  pruefe('Sprunglink setzt den Fokus in den Hauptteil', await page.eval(`!!document.activeElement && !!document.activeElement.closest('#inhalt')`), await aktiv());

  // 2 · Kürzel aus einzelnen Zeichen
  await oeffne('#/');
  await tippe('?');
  pruefe('„?“ öffnet die Hilfe', (await hash()) === '#/hilfe', await hash());
  await tippe('g', 'p');
  pruefe('„g“, dann „p“ öffnet den Backplan', (await hash()).startsWith('#/plan'), await hash());
  await tippe('g', 'e');
  pruefe('„g“, dann „e“ öffnet den Einkauf', (await hash()).startsWith('#/einkauf'), await hash());
  await tippe('g', 's');
  pruefe('„g“, dann „s“ öffnet die Einstellungen', (await hash()).startsWith('#/einstellungen'), await hash());
  await tippe('g', 'r');
  pruefe('„g“, dann „r“ führt zu den Rezepten', ['#/', '', '#'].includes(await hash()), await hash());
  await tippe('/');
  pruefe('„/“ setzt den Fokus ins Suchfeld', await page.eval(`!!document.activeElement && document.activeElement.matches('input[type="search"]')`), await aktiv());

  // 3 · Im Eingabefeld bleiben die Kürzel still
  await tippe('?');
  pruefe('„?“ im Suchfeld wird getippt und wechselt die Seite nicht', ['#/', '', '#'].includes((await hash()).split('?')[0]) && (await page.eval('document.activeElement.value || ""')).includes('?'), `${await hash()} · Feld: ${await page.eval('document.activeElement.value')}`);

  // 4 · Abschalter in den Einstellungen
  await page.eval(`(() => { const z = JSON.parse(localStorage.getItem('kruemelwerk.v1')); z.einstellungen.kuerzel = false; localStorage.setItem('kruemelwerk.v1', JSON.stringify(z)); })()`);
  await oeffne('#/');
  await tippe('?');
  pruefe('Mit abgeschalteten Kürzeln tut „?“ nichts', ['#/', '', '#'].includes(await hash()), await hash());
  await tippe('g', 'p');
  pruefe('Mit abgeschalteten Kürzeln tut „g“, „p“ nichts', ['#/', '', '#'].includes(await hash()), await hash());
  await page.eval(`(() => { const z = JSON.parse(localStorage.getItem('kruemelwerk.v1')); z.einstellungen.kuerzel = true; localStorage.setItem('kruemelwerk.v1', JSON.stringify(z)); })()`);

  // 5 · Meldung mit Knopf: Tab springt hin, Tab führt zurück, der Knopf löst aus
  await oeffne('#/hilfe');
  await page.eval(`import('./js/kern/dom.js').then((m) => { window.__probe = 0; document.querySelector('#inhalt button, #inhalt a').focus(); window.__vorher = document.activeElement; m.melden('Probe gelöscht.', { aktion: { text: 'Rückgängig', fn: () => { window.__probe += 1; } } }); return 1; })`);
  await page.sleep(200);
  await page.key('Tab'); await page.sleep(200);
  pruefe('Tab nach einer Meldung springt auf deren Knopf', await page.eval(`!!document.activeElement && document.activeElement.textContent.trim() === 'Rückgängig'`), await aktiv());
  await page.key('Tab'); await page.sleep(200);
  pruefe('Noch einmal Tab führt an die alte Stelle zurück', await page.eval('document.activeElement === window.__vorher'), await aktiv());
  await page.key('Tab'); await page.sleep(200);
  pruefe('Danach wandert Tab normal weiter (kein Zurückspringen zur Meldung)', await page.eval(`!!document.activeElement && document.activeElement.textContent.trim() !== 'Rückgängig' && document.activeElement !== window.__vorher`), await aktiv());
  await page.eval(`import('./js/kern/dom.js').then((m) => { document.querySelector('#inhalt button, #inhalt a').focus(); window.__vorher = document.activeElement; m.melden('Noch eine Probe.', { aktion: { text: 'Zurückholen', fn: () => { window.__probe += 1; } } }); return 1; })`);
  await page.sleep(200);
  await page.key('Tab'); await page.sleep(150);
  await page.key('Enter'); await page.sleep(250);
  pruefe('Enter auf dem Knopf löst die Aktion aus und schließt die Meldung', await page.eval(`window.__probe === 1 && ![...document.querySelectorAll('#meldungen .meldung')].some((m) => m.textContent.includes('Noch eine Probe'))`), `Zähler ${await page.eval('window.__probe')}`);
  pruefe('Nach der Aktion liegt der Fokus wieder an der alten Stelle', await page.eval('document.activeElement === window.__vorher'), await aktiv());

  // 6 · Dialog: Kürzel schweigen, Esc schließt, Fokus kehrt zurück
  await oeffne('#/hilfe');
  await page.eval(`import('./js/kern/dom.js').then((m) => { const k = document.querySelector('#inhalt button'); k.focus(); window.__vorher = k; m.dialog({ titel: 'Probe', inhalt: 'Nur ein Test.' }); return 1; })`);
  await page.sleep(300);
  pruefe('Der Dialog ist offen und hält den Fokus', await page.eval(`!!document.querySelector('dialog[open]') && !!document.activeElement.closest('dialog[open]')`), await aktiv());
  await tippe('g', 'p');
  pruefe('Im Dialog bleiben die Kürzel still', (await hash()) === '#/hilfe', await hash());
  await page.key('Escape'); await page.sleep(400);
  pruefe('Esc schließt den Dialog', await page.eval(`!document.querySelector('dialog[open]')`));
  pruefe('Nach dem Schließen liegt der Fokus wieder auf dem Auslöser', await page.eval('document.activeElement === window.__vorher'), await aktiv());

  for (const f of page.errors) pruefe('Keine Fehler in der Konsole', false, String(f).slice(0, 300));
} catch (e) {
  pruefe('Prüflauf ohne Abbruch', false, e.message);
} finally {
  const uebrig = await b.close();
  if (uebrig) befunde.push('Edge-Prozesse nicht beendet');
}
console.log(`\nTastatur: ${befunde.length} Befunde`);
process.exit(befunde.length ? 1 : 0);
