// Erzeugt von tools/erzeugen.mjs – nicht von Hand ändern.
import ALLE from './alle.js';

/** Alle Rezepte in der Reihenfolge der Übersicht – dahinter die eigenen Rezepte dieses Geräts (siehe eigeneSetzen). */
export const REZEPTE = [...ALLE];
/** Rezept zu einer Kennung. Ohne geerbte Namen: REZEPT['constructor'] ist undefined, auch wenn eine Sicherung so etwas enthält. */
export const REZEPT = Object.assign(Object.create(null), Object.fromEntries(REZEPTE.map((r) => [r.id, r])));
/** So viele Rezepte bringt die App mit. */
export const EINGEBAUT = REZEPTE.length;

/**
 * Hängt die eigenen Rezepte dieses Geräts hinter die eingebauten und nimmt die bisherigen heraus (kern/eigene.js ruft das
 * beim Start und nach jeder Änderung auf). Eingebaute Rezepte lassen sich so nicht überschreiben.
 */
export function eigeneSetzen(liste) {
  for (const r of REZEPTE.splice(EINGEBAUT)) delete REZEPT[r.id];
  for (const r of liste || []) {
    if (!r || typeof r.id !== 'string' || !r.id.startsWith('mein-') || r.id in REZEPT) continue;
    REZEPTE.push(r);
    REZEPT[r.id] = r;
  }
}
