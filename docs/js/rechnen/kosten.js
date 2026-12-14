// Was kostet ein Rezept? Zutaten anteilig (was wirklich im Teig landet), an der Kasse (wenn man alles neu kaufen muss)
// und Strom für den Backofen als ehrliche Schätzung. Ohne DOM – läuft im Browser und in Node (Tests).
import { bleche } from './mengen.js';
import { einkaufsliste, MAX_STUECK } from './einkauf.js';

// Faustwerte für einen Haushaltsbackofen (Energielabel-Messungen liegen je Gerät bei etwa 0,7–1,1 kWh je Stunde Betrieb).
export const STROM = { vorheizen: 0.3, ober: 0.9, umluft: 0.75 };
// Ab diesem Anteil geschätzter Preise am Zutatenwert gilt die Summe als unsicher.
const UNSICHER_AB = 0.25;

/**
 * Strom fürs Backen: einmal Vorheizen plus Backzeit aller Durchgänge.
 * → { kwh, euro, minuten } · bei Gas { kwh: null, euro: null, gas: true } · ohne Ofen { kwh: 0, euro: 0, ohneOfen: true }
 */
export function stromSchaetzen(rezept, stueck, { ofen = 'ober', gleichzeitig = 2, strompreis = 0.36 } = {}) {
  if (!rezept.ofen) return { kwh: 0, euro: 0, minuten: 0, ohneOfen: true };
  const b = bleche(rezept, stueck, { ofen, gleichzeitig });
  if (ofen === 'gas') return { kwh: null, euro: null, minuten: b.minuten, gas: true };
  const kwh = STROM.vorheizen + (ofen === 'umluft' ? STROM.umluft : STROM.ober) * (b.minuten / 60);
  const preis = Number(strompreis) >= 0 ? Number(strompreis) : 0.36;
  return { kwh, euro: kwh * preis, minuten: b.minuten };
}

/**
 * Kosten eines Rezepts für eine Stückzahl.
 * optionen: { profil, markt, eigenePreise, strompreis, ofen, gleichzeitig }
 * → { zutaten (anteilige Verbrauchskosten), kasse (alles neu gekauft, ganze Packungen), strom: { kwh, euro, minuten, gas?, ohneOfen? },
 *     gesamt (zutaten + strom), jeStueck (gesamt / stueck), unsicher (true, wenn viele Preise geschätzt sind), anteilGeschaetzt (0–1), markt }
 */
export function kosten(rezept, stueck, { profil = null, markt = 'aldi', eigenePreise = {}, strompreis = 0.36, ofen = 'ober', gleichzeitig = 2 } = {}) {
  // Dieselbe Obergrenze wie die Einkaufsliste – sonst stammen Zutaten und Strom/Preis je Stück aus verschiedenen Mengen.
  const n = Math.min(MAX_STUECK, Math.max(1, Number(stueck) || rezept.ergibt.stueck));
  const liste = einkaufsliste([{ rezept, stueck: n }], { profil, markt, eigenePreise });
  const strom = stromSchaetzen(rezept, n, { ofen, gleichzeitig, strompreis });
  const zutaten = liste.summen.verbacken;
  const gesamt = zutaten + (strom.euro || 0);
  // Anteil geschätzter Preise am Wert der verbackenen Zutaten
  const geschaetzt = liste.artikel.concat(liste.zuHause).filter((a) => a.guete === 1).reduce((s, a) => s + a.verbacken, 0);
  const anteilGeschaetzt = zutaten > 0 ? geschaetzt / zutaten : 0;
  return {
    zutaten, kasse: liste.summen.kasse, strom, gesamt, jeStueck: gesamt / n,
    unsicher: anteilGeschaetzt > UNSICHER_AB || liste.summen.ohnePreis > 0, anteilGeschaetzt, markt: liste.markt,
  };
}
