// Welche Stimme liest vor? Ohne DOM, damit sich die Regel prüfen lässt.
// Grundsatz: Von sich aus spricht immer eine Stimme des Geräts. Eine Online-Stimme (der Browser schickt den Text dafür
// an seinen Hersteller) kommt nur zum Zug, wenn sie ausdrücklich gewählt und die Zustimmung gegeben wurde.

/** true, wenn der Browser den Text für diese Stimme an einen Server schickt. */
export const istOnline = (stimme) => !!stimme && stimme.localService === false;

/**
 * alle: deutsche Stimmen des Browsers ({ name, lang, localService }), gewaehlterName: Name aus den Einstellungen oder '',
 * onlineErlaubt: Zustimmung zur Gruppe „stimme“.
 * Ergebnis: { stimme } – oder { stimme: Ersatz vom Gerät | null, fragen: true, wunsch: Online-Stimme }, wenn erst gefragt werden muss.
 */
export function stimmeWaehlen(alle, gewaehlterName, onlineErlaubt) {
  const liste = Array.isArray(alle) ? alle : [];
  const lokal = liste.find((s) => !istOnline(s)) || null;
  const gewaehlt = gewaehlterName ? liste.find((s) => s.name === gewaehlterName) || null : null;
  if (gewaehlt && (!istOnline(gewaehlt) || onlineErlaubt)) return { stimme: gewaehlt };
  if (gewaehlt) return { stimme: lokal, fragen: true, wunsch: gewaehlt };      // Online-Stimme gewünscht, Zustimmung fehlt noch
  if (lokal) return { stimme: lokal };
  if (liste.length) return onlineErlaubt ? { stimme: liste[0] } : { stimme: null, fragen: true, wunsch: liste[0] };   // das Gerät hat nur Online-Stimmen
  return { stimme: null };                                                       // der Browser nennt keine deutsche Stimme und nimmt seine eigene Vorgabe
}
