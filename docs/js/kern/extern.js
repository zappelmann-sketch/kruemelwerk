// Dienste außerhalb der App. Ohne ausdrückliche Zustimmung geht keine Anfrage an fremde Server –
// jede Ansicht, die einen Dienst braucht, ruft zuerst einwilligen('<gruppe>') und holt Daten nur über holen().
import { html, dialog } from './dom.js';
import { lesen, setzen } from './speicher.js';

export const DIENSTE = {
  karte: {
    name: 'Märkte in der Nähe',
    stand: 2,       // 2: Nominatim dazugekommen, Photon sucht ersatzweise auch Märkte – wer nur Stand 1 zugestimmt hat, wird neu gefragt
    wozu: 'Um Supermärkte in deiner Umgebung zu finden, schickt die App deinen Standort oder die eingegebene Adresse an Kartendienste rund um OpenStreetMap.',
    anbieter: [
      { name: 'Overpass-API (FOSSGIS e. V., Deutschland)', zweck: 'sucht Supermärkte aus OpenStreetMap im Umkreis', ort: 'overpass-api.de', datenschutz: 'https://www.fossgis.de/datenschutzerklärung/' },
      { name: 'Photon (komoot GmbH, Deutschland)', zweck: 'wandelt eine Adresse in Koordinaten um und sucht die Märkte, wenn Overpass überlastet ist', ort: 'photon.komoot.io', datenschutz: 'https://www.komoot.com/privacy' },
      { name: 'Nominatim (OpenStreetMap Foundation, Großbritannien)', zweck: 'liefert in diesem Fall die Öffnungszeiten der gefundenen Märkte', ort: 'nominatim.openstreetmap.org', datenschutz: 'https://osmfoundation.org/wiki/Privacy_Policy' },
    ],
  },
  produkte: {
    name: 'Produkte & Preise per Barcode',
    wozu: 'Um zu einem gescannten Strichcode Name, Packungsgröße und gemeldete Ladenpreise zu zeigen, fragt die App die Datenbanken von Open Food Facts ab. Übertragen wird nur die Strichcode-Nummer.',
    anbieter: [
      { name: 'Open Food Facts (Frankreich)', zweck: 'Produktdaten zum Strichcode', ort: 'world.openfoodfacts.org', datenschutz: 'https://world.openfoodfacts.org/privacy' },
      { name: 'Open Prices (Open Food Facts)', zweck: 'von Freiwilligen gemeldete Ladenpreise', ort: 'prices.openfoodfacts.org', datenschutz: 'https://world.openfoodfacts.org/privacy' },
    ],
  },
  sprache: {
    name: 'Sprachbefehle',
    wozu: 'Für „Weiter“, „Zurück“ oder „Wecker stellen“ per Stimme nutzt die App die Spracherkennung deines Browsers. Je nach Browser wird die Aufnahme dafür an dessen Hersteller übertragen (bei Edge an Microsoft, bei Chrome an Google, bei Safari an Apple).',
    anbieter: [{ name: 'Spracherkennung des Browsers', zweck: 'wandelt gesprochene Befehle in Text um', ort: 'Hersteller deines Browsers' }],
  },
  stimme: {
    name: 'Online-Stimme beim Vorlesen',
    wozu: 'Manche Stimmen entstehen nicht auf deinem Gerät, sondern auf Servern des Browser-Herstellers. Dafür schickt dein Browser den Text, den er vorlesen soll, dorthin – Rezepte und Schritte, keine persönlichen Angaben. Stimmen deines Geräts brauchen das nicht.',
    anbieter: [{ name: 'Sprachausgabe des Browsers', zweck: 'erzeugt die Stimme aus dem vorzulesenden Text', ort: 'Hersteller deines Browsers, zum Beispiel Microsoft oder Google' }],
  },
};

// Eine Zustimmung gilt für die Anbieter, die beim Zustimmen genannt wurden. Kommt einer dazu, steigt „stand“ der Gruppe –
// dann fragt die App neu, statt eine alte Zustimmung stillschweigend auszuweiten.
const standVon = (gruppe) => (DIENSTE[gruppe] && DIENSTE[gruppe].stand) || 1;
const schonEinmal = (gruppe) => lesen('einstellungen.extern')[gruppe] === true;
export const erlaubt = (gruppe) => {
  const e = lesen('einstellungen.extern');
  const gemerkt = e.stand && typeof e.stand === 'object' ? Number(e.stand[gruppe]) || 1 : 1;
  return e[gruppe] === true && gemerkt >= standVon(gruppe);
};
export function erlauben(gruppe, ja) {
  const e = lesen('einstellungen.extern');
  const stand = { ...(e.stand && typeof e.stand === 'object' ? e.stand : {}), [gruppe]: standVon(gruppe) };
  setzen('einstellungen.extern', { ...e, [gruppe]: !!ja, stand });
}

/** Fragt einmal nach, wenn die Zustimmung fehlt. Löst mit true (erlaubt) oder false auf. */
export function einwilligen(gruppe) {
  if (erlaubt(gruppe)) return Promise.resolve(true);
  const d = DIENSTE[gruppe];
  const geaendert = schonEinmal(gruppe);       // früher zugestimmt, aber zu einer kürzeren Liste von Anbietern
  return new Promise((fertig) => {
    dialog({
      titel: `${d.name}: Darf die App nach draußen?`,
      inhalt: html`${geaendert ? html`<p><strong>Die Liste der Anbieter hat sich geändert.</strong> Deshalb fragt die App noch einmal, statt deine frühere Zustimmung einfach auszuweiten.</p>` : ''}<p>${d.wozu}</p>
        <ul class="stapel stapel--eng" style="padding-left:1.1rem">${d.anbieter.map((a) => html`<li><strong>${a.name}</strong> – ${a.zweck} <span class="leise klein">(${a.ort})</span></li>`)}</ul>
        <p class="klein leise">Dabei erfährt der Anbieter technisch bedingt deine IP-Adresse. Die App selbst speichert nichts auf einem Server. Du kannst die Zustimmung jederzeit in den Einstellungen zurücknehmen. Mehr dazu in der <a href="#/datenschutz" data-schliessen="">Datenschutzerklärung</a>.</p>`,
      fuss: html`<button type="button" class="knopf" data-schliessen="">Nein, danke</button><button type="button" class="knopf knopf--haupt" data-schliessen="ja" autofocus>Einverstanden</button>`,
      beiSchliessen: (r) => { if (r === 'ja') erlauben(gruppe, true); fertig(r === 'ja'); },
    });
  });
}

/**
 * Holt JSON von einem fremden Dienst – nur mit Zustimmung, mit Zeitlimit, ohne Cookies und ohne Referrer
 * (Ausnahme: Wer referrerPolicy mitgibt, etwa für Nominatim, das eine Herkunftsangabe verlangt).
 * Wirft bei fehlender Zustimmung, Zeitüberschreitung oder Fehlerstatus (fehler.status).
 */
export async function holen(gruppe, url, { zeit = 9000, ...optionen } = {}) {
  if (!erlaubt(gruppe)) throw Object.assign(new Error('Keine Zustimmung für ' + gruppe), { ohneZustimmung: true });
  const stopp = new AbortController();
  const uhr = setTimeout(() => stopp.abort(), zeit);
  try {
    const antwort = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: stopp.signal, ...optionen });
    if (!antwort.ok) throw Object.assign(new Error(`Dienst antwortet mit ${antwort.status}`), { status: antwort.status });
    return await antwort.json();
  } finally { clearTimeout(uhr); }
}
