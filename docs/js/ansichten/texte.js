// Textseiten (#/datenschutz, #/impressum, #/barrierefreiheit, #/bildnachweise) und „Seite nicht gefunden“.
// Alle Angaben zum Betreiber, Anbieter und zur Prüfung kommen aus daten/app.js, die Dienste aus kern/extern.js
// und die Fotos aus daten/bildnachweise.js – hier steht nichts doppelt.
import { html, icon, an, $$, ansagen, bewegungErlaubt, stil } from '../kern/dom.js';
import { DIENSTE } from '../kern/extern.js';
import { APP, BETREIBER, ANBIETER, PRUEFUNG } from '../daten/app.js';
import { BILDER } from '../daten/bildnachweise.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { verfuegbar, umschalten, stopp } from '../teile/vorlesen.js';

/** Link zu einer fremden Seite: neuer Tab, sichtbares Symbol, Hinweis für Screenreader. */
export const ext = (url, text) => html`<a class="tx-extern" href="${url}" target="_blank" rel="noopener noreferrer">${text}${icon('aussen')}<span class="nur-vorlesen"> (öffnet in neuem Tab)</span></a>`;

/** Kopf jeder Textseite: Überschrift, Stand, Vorlesen und Drucken. */
export function seitenKopf(titel, einleitung) {
  return html`<header class="tx-kopf">
    <h1 tabindex="-1">${titel}</h1>
    ${einleitung ? html`<p class="tx-einleitung">${einleitung}</p>` : ''}
    <p class="tx-stand">Stand: ${APP.standText}</p>
    <div class="tx-werkzeug nicht-drucken">
      ${verfuegbar() ? html`<button type="button" class="knopf knopf--klein" data-tx="vorlesen" aria-pressed="false">${icon('laut')} Vorlesen</button>` : ''}
      <button type="button" class="knopf knopf--klein" data-tx="drucken">${icon('drucken')} Drucken</button>
    </div>
  </header>`;
}

/** Inhaltsverzeichnis: Knöpfe statt Sprungmarken, weil der Hash-Router „#abschnitt“ als Route läse. */
export function verzeichnis(liste) {
  return html`<nav class="tx-inhalt nicht-drucken" aria-labelledby="tx-inhalt-t">
    <h2 class="tx-inhalt-titel" id="tx-inhalt-t">Inhalt dieser Seite</h2>
    <ol class="tx-inhalt-liste" role="list">${liste.map((a) => html`<li><button type="button" class="tx-sprung" data-ziel="tx-${a.id}">${a.titel}</button></li>`)}</ol>
  </nav>`;
}

/** Ein Abschnitt mit Überschrift (h2), die Sprungziel ist. */
export const abschnitt = (a) => html`<section class="tx-abschnitt" aria-labelledby="tx-${a.id}">
  <h2 id="tx-${a.id}" tabindex="-1">${a.titel}</h2>
  ${a.inhalt}
</section>`;

/** Verdrahtet Inhaltsverzeichnis, Vorlesen und Drucken. Gibt die Aufräum-Funktion zurück. */
export function verdrahten(ort) {
  const lesen = () => $$('h1, h2, h3, p, li, caption, th, td, summary, dt, dd', ort)
    .filter((e) => !e.closest('.nicht-drucken') && !e.querySelector('p, li'))
    .map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const ab = [
    an(ort, 'click', '[data-ziel]', (e, b) => {
      const ziel = document.getElementById(b.dataset.ziel);
      if (!ziel) return;
      ziel.scrollIntoView({ block: 'start', behavior: bewegungErlaubt() ? 'smooth' : 'auto' });
      ziel.focus({ preventScroll: true });
    }),
    an(ort, 'click', '[data-tx="drucken"]', () => window.print()),
    an(ort, 'click', '[data-tx="vorlesen"]', (e, b) => {
      umschalten(lesen(), { knopf: b });
      ansagen(b.getAttribute('aria-pressed') === 'true' ? 'Vorlesen gestartet.' : 'Vorlesen beendet.');
    }),
    () => stopp(),
  ];
  return () => ab.forEach((f) => f());
}

// ───────────────────────── Datenschutz ─────────────────────────

/** Was an wen übertragen wird – je Gruppe aus DIENSTE; unbekannte Gruppen bekommen einen allgemeinen Satz. */
const UEBERTRAGUNG = {
  karte: html`<ul>
    <li><strong>Adresssuche:</strong> der Suchtext, den du eingibst (Ort oder Postleitzahl), geht an Photon. Zusätzlich steckt in der Anfrage eine feste Bezugsmitte in Deutschland, damit Treffer hierzulande vorn stehen – das ist nicht dein Standort.</li>
    <li><strong>Marktsuche:</strong> die Koordinaten des Suchmittelpunkts (dein Standort oder der gefundene Ort) und der gewählte Umkreis gehen an die Overpass-API.</li>
    <li><strong>Ersatzsuche:</strong> Ist Overpass überlastet oder antwortet nicht, gehen dieselben Angaben stattdessen an Photon. Für die Öffnungszeiten fragt die App danach Nominatim – übertragen werden dabei die OpenStreetMap-Kennungen der gefundenen Märkte, nicht dein Standort. Nominatim verlangt eine Herkunftsangabe; deshalb geht dorthin zusätzlich die Internetadresse dieser App, nicht die Seite, die du gerade offen hast.</li>
    <li><strong>Standort:</strong> Wenn du „Meinen Standort verwenden“ tippst, fragt der Browser dich noch einmal. Die App rundet die Koordinaten auf etwa 100 Meter und gibt sie nur für die Marktsuche weiter.</li>
  </ul>`,
  produkte: html`<ul><li>Beim Strichcode geht <strong>nur die Nummer</strong> (EAN) an die beiden Datenbanken. Das Kamerabild bleibt auf deinem Gerät.</li></ul>`,
  sprache: html`<ul><li>Bei Sprachbefehlen wird <strong>die Tonaufnahme</strong> deiner Stimme von deinem Browser an dessen Hersteller geschickt und dort in Text umgewandelt. Die App selbst bekommt nur den erkannten Text.</li></ul>`,
  stimme: html`<ul><li>Bei einer Online-Stimme schickt dein Browser <strong>den Text, den er gerade vorlesen soll</strong>, an seinen Hersteller: Rezepte, Backschritte oder Texte wie diesen. Deine eigenen Einträge gehören nicht dazu.</li></ul>`,
};

function dienstHtml([gruppe, d]) {
  return html`<div class="tx-dienst">
    <h3>${d.name}</h3>
    <p>${d.wozu}</p>
    <p class="tx-beschriftung">Anbieter</p>
    <ul>${d.anbieter.map((a) => html`<li><strong>${a.name}</strong> – ${a.zweck}. <span class="leise">Adresse: ${a.ort}</span>${a.datenschutz ? html` · ${ext(a.datenschutz, 'Datenschutzhinweise des Anbieters')}` : ''}</li>`)}</ul>
    <p class="tx-beschriftung">Was übertragen wird</p>
    ${UEBERTRAGUNG[gruppe] || html`<ul><li>Übertragen wird nur, was für diesen Zweck nötig ist (siehe oben).</li></ul>`}
  </div>`;
}

function datenschutz() {
  const b = BETREIBER;
  const abschnitte = [
    { id: 'kurz', kurz: true, titel: 'Das Wichtigste in Kürze', inhalt: html`
      <ul class="tx-haken" role="list">
        <li>${icon('haken')}<span><strong>Kein Konto, keine Cookies, keine Werbung, kein Tracking.</strong> Die App setzt nichts ein, um dich wiederzuerkennen oder dein Verhalten auszuwerten.</span></li>
        <li>${icon('haken')}<span><strong>Alles bleibt in deinem Browser.</strong> Rezepte, Backplan, Einkaufsliste und alles, was du einträgst, liegen nur auf deinem Gerät. Der Betreiber kann nichts davon sehen.</span></li>
        <li>${icon('haken')}<span><strong>Nach draußen geht nur etwas, wenn du es erlaubst.</strong> Märkte suchen, Strichcodes nachschlagen, Sprachbefehle und Online-Stimmen brauchen fremde Dienste. Vorher fragt die App, und du kannst jederzeit widerrufen.</span></li>
        <li>${icon('haken')}<span><strong>Kamera, Standort, Mikrofon und Mitteilungen</strong> nutzt die App erst nach deinem Klick und nach der Rückfrage deines Browsers.</span></li>
      </ul>` },
    { id: 'verantwortlich', titel: 'Wer verantwortlich ist', inhalt: html`
      <p>Verantwortlich für diese Web-App ist ${b.art}, auf GitHub unter dem Namen <strong>${b.name}</strong> (${ext(b.profil, 'Profil auf GitHub')}). Krümelwerk ist ein privates, nicht kommerzielles Projekt.</p>
      <p>Fragen zum Datenschutz erreichst du über die ${ext(b.kontakt, 'Issues des Projekts auf GitHub')}. Bitte schreib dort <strong>keine</strong> persönlichen Angaben hinein, denn Issues sind öffentlich.</p>` },
    { id: 'hosting', titel: 'Abruf der Seite (Hosting)', inhalt: html`
      <p>Die Dateien der App liegen bei <strong>${ANBIETER.name}</strong> (${ANBIETER.firma}). Wenn du die App öffnest, verarbeitet GitHub technisch nötige Zugriffsdaten in Server-Protokollen: deine <strong>IP-Adresse</strong>, den <strong>Zeitpunkt</strong>, die <strong>abgerufene Datei</strong> und die <strong>Browserkennung</strong>. Das dient dazu, die Seite auszuliefern und den Dienst vor Missbrauch zu schützen.</p>
      <p><strong>Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an einer sicheren und stabilen Auslieferung der Seite).</p>
      <p>GitHub sitzt in den USA und ist nach eigenen Angaben unter dem EU-U.S. Data Privacy Framework zertifiziert. Für die Auslieferung setzt GitHub weitere Dienstleister ein, etwa ein Netz von Servern in deiner Nähe. Wie lange die Protokolle aufbewahrt werden, legt GitHub fest. Der Betreiber dieser App hat <strong>keinen Zugriff</strong> auf diese Protokolle und wertet nichts aus. Mehr dazu steht in der ${ext(ANBIETER.datenschutz, 'Datenschutzerklärung von GitHub')}.</p>` },
    { id: 'browser', titel: 'Speicherung in deinem Browser', inhalt: html`
      <p>Krümelwerk legt Daten in deinem Browser ab, damit die App sich an dich erinnert. Das geschieht im <strong>lokalen Speicher</strong> (<code>localStorage</code>) unter dem Namen <code>kruemelwerk.v1</code>. Darin kann liegen:</p>
      <ul>
        <li>deine <strong>Einstellungen</strong> (Thema, Schrift, Ton, Vorlesen, Küche, Einwilligungen für fremde Dienste …)</li>
        <li>dein <strong>Gesundheitsprofil</strong> (siehe unten), <strong>Favoriten</strong> und zuletzt gewählte Stückzahlen</li>
        <li>dein <strong>Backplan</strong> samt Planung der Backtage und dem Stand im Backmodus</li>
        <li>die <strong>Einkaufsliste</strong> mit eigenen Posten, Häkchen, Vorrat und gewähltem Markt</li>
        <li><strong>eigene und gescannte Preise</strong></li>
        <li>deine <strong>eigenen Rezepte und Zutaten</strong> samt einem angefangenen Entwurf</li>
        <li>der <strong>zuletzt gesuchte Ort</strong> (Name und Koordinaten) für die Marktsuche</li>
        <li>deine <strong>Wecker</strong>, dein <strong>Backtagebuch</strong> und deine <strong>Orden</strong></li>
        <li><strong>Familien-Bestellungen</strong> samt den Namen, Adressen und Nachrichten, die du dort eingibst</li>
        <li>Hinweise, die du <strong>schon gesehen</strong> hast, damit sie nicht wiederkommen</li>
        <li>auf Wunsch die <strong>Adresse der Liefer-Demo</strong> (nur wenn du „merken“ wählst)</li>
      </ul>
      <p><strong>Fotos zu eigenen Rezepten</strong> liegen in der Bilddatenbank deines Browsers (<code>IndexedDB</code>, Datenbank <code>kruemelwerk-bilder</code>). Die App verkleinert jedes Foto auf deinem Gerät und zeichnet es dabei neu; Aufnahmeort und andere Zusatzangaben der Kamera gehen dabei verloren. Hochgeladen wird nichts.</p>
      <p>Zusätzlich merkt sich der <strong>Sitzungsspeicher</strong> (<code>sessionStorage</code>, Eintrag <code>kw.vorspann</code>) nur für die Dauer der Sitzung, dass der Vorspann beim Start schon lief. Er verschwindet, wenn du den Tab schließt.</p>
      <p><strong>Cookies setzt die App nicht.</strong> Diese Daten verlassen dein Gerät nicht; der Betreiber kann sie nicht sehen. Sie bleiben dort, bis du sie löschst. Das Speichern ist für die Funktionen, die du nutzen möchtest, unbedingt erforderlich (§ 25 Abs. 2 Nr. 2 TDDDG), deshalb brauchst du dafür keine Einwilligung.</p>
      <h3>Gesundheitsprofil</h3>
      <p>Wenn du im Gesundheitsprofil Unverträglichkeiten, Erkrankungen oder Ernährungsweisen einschaltest, bleiben diese Angaben <strong>ausschließlich im Browser deines Geräts</strong>. Sie werden nicht übertragen, nicht ausgewertet und nicht weitergegeben. Das Profil dient nur dazu, Rezepte auf deinem Gerät zu bewerten.</p>
      <h3>Löschen und sichern</h3>
      <p>Alles löschen: ${html`<a href="#/einstellungen">Einstellungen</a>`} → „Meine Daten“ → „Alles löschen“. Einzelne Bereiche kannst du dort getrennt zurücksetzen. Alternativ löschst du die Websitedaten dieser Seite in den Einstellungen deines Browsers.</p>
      <p>Die <strong>Sicherungsdatei</strong> (Herunterladen und Einspielen unter „Meine Daten“) wird nur auf deinem Gerät erzeugt und gelesen. Sie geht nirgendwohin, solange du sie nicht selbst weitergibst. Dasselbe gilt für eine <strong>Rezeptdatei</strong> (unter „Meine Rezepte“): Sie enthält genau ein eigenes Rezept, seine eigenen Zutaten und das Foto, sonst nichts.</p>` },
    { id: 'dienste', titel: 'Dienste außerhalb der App – nur mit deiner Zustimmung', inhalt: html`
      <p>Für einige Funktionen braucht die App Hilfe von Diensten anderer Anbieter. <strong>Ohne deine Zustimmung geht keine Anfrage hinaus.</strong> Die App fragt, bevor sie zum ersten Mal einen dieser Dienste benutzt. Du kannst jederzeit in den ${html`<a href="#/einstellungen">Einstellungen</a>`} unter „Dienste außerhalb der App“ widerrufen.</p>
      <p><strong>Rechtsgrundlage:</strong> deine Einwilligung, Art. 6 Abs. 1 lit. a DSGVO. Technisch bedingt erfährt jeder dieser Anbieter bei einer Anfrage deine <strong>IP-Adresse</strong>. Die App sendet ohne Cookies und – bis auf die bei Nominatim genannte Herkunftsangabe – ohne Referrer; die Anbieter verarbeiten die Daten nach ihren eigenen Datenschutzbestimmungen.</p>
      <div class="stapel">${Object.entries(DIENSTE).map(dienstHtml)}</div>
      <p class="klein leise">Die Ortssuche und die Märkte-Ansicht zeigen eine selbst gezeichnete Karte. Es werden keine Kartenkacheln von fremden Servern geladen. Nur wenn du einen der Links „In OpenStreetMap ansehen“, „Route in OpenStreetMap“ oder „Route in Google Maps“ anklickst, öffnet sich die Seite von OpenStreetMap oder Google Maps in einem neuen Tab; dort gelten deren Bedingungen. Der Link zu Google Maps enthält nur die Lage des Markts. Von sich aus fragt die App Google nichts.</p>` },
    { id: 'geraete', titel: 'Kamera, Standort, Mikrofon und Mitteilungen', inhalt: html`
      <p>Diese Funktionen starten nie von selbst, sondern erst nach einem Klick von dir und nach der Rückfrage deines Browsers. Du kannst die Erlaubnis jederzeit in den Browser-Einstellungen zurücknehmen.</p>
      <ul>
        <li><strong>Kamera</strong> (Strichcode-Scanner, Bräunungswächter): Die Bilder werden nur in deinem Browser ausgewertet. Sie werden nicht gespeichert und nicht übertragen. Beim Strichcode geht, mit deiner Zustimmung, nur die erkannte Nummer an die Produktdatenbank (siehe oben). Auch ein Foto, das du statt der Kamera auswählst, bleibt auf deinem Gerät.</li>
        <li><strong>Standort:</strong> wird nur für die Marktsuche abgefragt, nur nach Klick und nur, wenn du dem Kartendienst zugestimmt hast.</li>
        <li><strong>Mikrofon:</strong> wird nur für Sprachbefehle benutzt, und nur, wenn du sie eingeschaltet und dem Dienst zugestimmt hast (siehe oben).</li>
        <li><strong>Mitteilungen:</strong> dienen nur dazu, dich an einen abgelaufenen Backwecker zu erinnern, wenn die App im Hintergrund ist. Die Mitteilung entsteht auf deinem Gerät.</li>
        <li><strong>Bildschirm wach halten, Vibration, Teilen und Zwischenablage:</strong> Diese Funktionen laufen lokal auf deinem Gerät. Beim Teilen eines Links oder einer Liste entscheidest du selbst, wohin der Text geht.</li>
      </ul>` },
    { id: 'vorlesen', titel: 'Vorlesen', inhalt: html`
      <p>Das Vorlesen nutzt die <strong>Sprachausgabe deines Browsers</strong>. Stimmen, die auf deinem Gerät liegen, arbeiten ohne jede Übertragung. Manche Browser bieten zusätzlich „Online-Stimmen“ an. Bei ihnen schickt der Browser den vorzulesenden Text (Rezepttexte, keine persönlichen Angaben) an seinen Hersteller.</p>
      <p><strong>Von sich aus liest immer eine Stimme deines Geräts.</strong> Eine Online-Stimme benutzt die App nur, wenn du sie in den ${html`<a href="#/einstellungen">Einstellungen</a>`} auswählst und zustimmst (siehe „Dienste außerhalb der App“). Hat dein Gerät keine deutsche Stimme, die ohne Internet auskommt, fragt die App vor dem ersten Vorlesen.</p>
      <p>Eine Grenze gibt es: Manche Browser nennen der App gar keine Stimmen. Dann entscheidet der Browser allein, welche Stimme spricht, und die App kann nicht erkennen, ob dafür Text übertragen wird.</p>` },
    { id: 'familie', titel: 'Familien-Bestellungen', inhalt: html`
      <p>Eine Bestellung oder Einladung steckt <strong>vollständig im Link oder im QR-Code</strong>, den du selbst weitergibst (Messenger, E-Mail, ausgedruckt …). Es gibt keinen Server der App, der Bestellungen sieht oder speichert. Den QR-Code erzeugt die App auf deinem Gerät.</p>
      <p>Die Angaben stehen in dem Teil der Adresse hinter dem <code>#</code>. Diesen Teil schickt der Browser nicht an den Server.</p>
      <p><strong>Wichtig:</strong> Die Angaben im Link sind nur <em>kodiert</em>, nicht verschlüsselt. Schick Links und QR-Codes daher nur an Menschen, denen du vertraust, und über einen Weg, den du dafür für passend hältst.</p>` },
    { id: 'lieferung', titel: 'Liefer-Demo', inhalt: html`
      <p>Die Liefer-Demo ist eine <strong>reine Demonstration</strong>. Es wird nichts bestellt, nichts bezahlt und nichts übertragen. Es gibt keine Felder für Zahlungsdaten. Die Adresse, die du dort tippst, bleibt im Arbeitsspeicher und wird nur gespeichert, wenn du „merken“ wählst. Dann liegt sie im lokalen Speicher deines Browsers (siehe oben). Die Liste „echter“ Lieferdienste enthält nur Links, die sich erst beim Anklicken öffnen.</p>` },
    { id: 'ressourcen', titel: 'Schriften, Symbole und Bilder', inhalt: html`
      <p>Schriften, Symbole, Skripte und Bilder liegen alle bei der App selbst. Es werden <strong>keine</strong> Schriften, Skripte oder Bilder von fremden Servern geladen. Die Links in den ${html`<a href="#/bildnachweise">Bildnachweisen</a>`} führen zu Wikimedia Commons, zu Flickr und zu den Lizenztexten, aber erst, wenn du sie anklickst.</p>` },
    { id: 'rechte', titel: 'Deine Rechte', inhalt: html`
      <p>Du hast das Recht auf <strong>Auskunft</strong>, <strong>Berichtigung</strong>, <strong>Löschung</strong>, <strong>Einschränkung der Verarbeitung</strong> und <strong>Datenübertragbarkeit</strong> sowie ein <strong>Widerspruchsrecht</strong> (Art. 15 bis 21 DSGVO). Eine erteilte <strong>Einwilligung</strong> kannst du jederzeit mit Wirkung für die Zukunft widerrufen. Du hast außerdem das Recht, dich bei einer <strong>Datenschutz-Aufsichtsbehörde</strong> zu beschweren, zum Beispiel in dem Land, in dem du wohnst.</p>
      <p>Ehrlicherweise gilt: Da die App keine Daten an den Betreiber überträgt, liegen ihm <strong>keine Daten über dich</strong> vor. Löschen und Sichern kannst du alles selbst (siehe „Speicherung in deinem Browser“). Zu den Zugriffsdaten beim Hosting wende dich bitte an GitHub (siehe dort).</p>
      <p>Du musst nirgends Angaben machen, um die App zu benutzen. Es gibt keine automatisierten Entscheidungen über dich und keine Profilbildung.</p>` },
    { id: 'kinder', titel: 'Kinder', inhalt: html`
      <p>Krümelwerk ist für Familien gedacht und sammelt keine Daten über Nutzerinnen und Nutzer, auch nicht über Kinder. Wenn Kinder mitbacken, sollten Erwachsene beim Backen am heißen Ofen dabei sein und entscheiden, ob Kamera, Standort oder Sprachbefehle benutzt werden.</p>` },
    { id: 'aenderungen', titel: 'Änderungen dieser Erklärung', inhalt: html`
      <p>Wenn sich die App ändert, ändert sich auch diese Erklärung. Das Datum steht oben auf der Seite. Aktueller Stand: <strong>${APP.standText}</strong>, Version ${APP.version}.</p>` },
  ];
  return { titel: 'Datenschutzerklärung', einleitung: 'Was die App über dich weiß, was nicht und was nur mit deiner Erlaubnis nach draußen geht.', abschnitte };
}

// ───────────────────────── Impressum ─────────────────────────

const LIZENZEN = [
  { name: 'Lucide-Symbole', lizenz: 'ISC-Lizenz', datei: 'vendor/LUCIDE-LICENSE.txt', quelle: 'https://lucide.dev/' },
  { name: 'QR-Code-Bibliothek „qrcode-generator“ (Kazuhiko Arase)', lizenz: 'MIT-Lizenz', datei: 'vendor/QRCODE-LICENSE.txt', quelle: 'https://github.com/kazuhikoarase/qrcode-generator' },
  { name: 'Schrift Inter', lizenz: 'SIL Open Font License 1.1', datei: 'fonts/Inter-OFL.txt' },
  { name: 'Schrift Fraunces', lizenz: 'SIL Open Font License 1.1', datei: 'fonts/Fraunces-OFL.txt' },
  { name: 'Schrift Atkinson Hyperlegible', lizenz: 'SIL Open Font License 1.1', datei: 'fonts/Atkinson-OFL.txt' },
];

function impressum() {
  const b = BETREIBER;
  const abschnitte = [
    { id: 'angebot', titel: 'Angaben zum Angebot', inhalt: html`
      <p><strong>${APP.name} – ${APP.unterzeile}</strong>, Version ${APP.version}.</p>
      <p>Krümelwerk ist ein <strong>privates, nicht kommerzielles Projekt</strong>: ${APP.anlass}. Es gibt keine Werbung, keine Einnahmen und keinen Verkauf.</p>
      <p>Die App erreichst du unter ${ext(b.seite, b.seite)}, der Quellcode liegt im ${ext(b.repo, 'Projekt auf GitHub')}.</p>` },
    { id: 'verantwortlich', titel: 'Verantwortlich für den Inhalt und Kontakt', inhalt: html`
      <p>Hinter Krümelwerk steht ${b.art}, auf GitHub unter dem Namen <strong>${b.name}</strong> (${ext(b.profil, 'Profil auf GitHub')}).</p>
      <p>Kontakt: über die ${ext(b.kontakt, 'Issues des Projekts auf GitHub')}. Bitte schreib dort keine persönlichen Daten hinein, denn Issues sind öffentlich.</p>` },
    { id: 'hinweise', titel: 'Wichtige Hinweise zum Inhalt', inhalt: html`
      <ul>
        <li><strong>Rezepte</strong> sind nach bestem Wissen zusammengestellt, aber ohne Gewähr.</li>
        <li><strong>Nährwerte, Allergene und Kosten</strong> sind <strong>berechnete Richtwerte</strong>, gerechnet aus den Zutaten. Wenn du eine Allergie hast, lies immer die Zutatenliste auf der Packung. Spuren und Herstellerangaben kennt die App nicht.</li>
        <li><strong>Gesundheitshinweise</strong> sind Informationen und keine medizinische Beratung. Bei Fragen zu Krankheiten, Unverträglichkeiten oder Diabetes sprich mit Ärztin, Arzt oder Ernährungsberatung.</li>
        <li><strong>Preise</strong> sind Richtpreise und können vom Preis im Laden abweichen.</li>
        <li><strong>Händlernamen</strong> werden nur beschreibend genannt. Es besteht keine Verbindung zu den Unternehmen; Marken gehören ihren Inhabern.</li>
        <li><strong>Liefer-Demo und Demo-Ofen</strong> sind Demonstrationen: Nichts wird wirklich bestellt, bezahlt oder an einen Ofen geschickt.</li>
        <li><strong>Externe Links:</strong> Für Inhalte fremder Seiten, auf die diese App verweist, sind allein deren Betreiber verantwortlich. Zum Zeitpunkt der Verlinkung waren keine Rechtsverstöße erkennbar. Wenn dir etwas auffällt, gib bitte Bescheid.</li>
      </ul>` },
    { id: 'entstehung', titel: 'Wie Krümelwerk entstanden ist', inhalt: html`
      <p>Texte, Code und Grafiken sind mit <strong>KI-Unterstützung</strong> entstanden (Claude von Anthropic). Die Fotos der Rezepte stammen von <strong>Wikimedia Commons</strong>, einige von <strong>Flickr</strong>; alle stehen unter freien Lizenzen. Wo die App kein freies Foto hat, zeigt sie ein mit KI erzeugtes Bild (ChatGPT von OpenAI) und kennzeichnet es als „KI-Bild“. Wer die Fotos gemacht hat, steht in den ${html`<a href="#/bildnachweise">Bildnachweisen</a>`}. Maskottchen, Symbole und Logo sind für dieses Projekt entstanden.</p>` },
    { id: 'software', titel: 'Verwendete Software und Schriften', inhalt: html`
      <p>Krümelwerk nutzt freie Bausteine. Die Lizenztexte liegen bei der App:</p>
      <ul class="tx-lizenzen">${LIZENZEN.map((l) => html`<li><strong>${l.name}</strong>, ${l.lizenz}. <a href="${l.datei}" target="_blank" rel="noopener noreferrer">Lizenztext<span class="nur-vorlesen"> zu ${l.name} (öffnet in neuem Tab)</span></a>${l.quelle ? html` · ${ext(l.quelle, 'Quelle')}` : ''}</li>`)}</ul>` },
  ];
  return { titel: 'Impressum', einleitung: 'Wer hinter Krümelwerk steht und was du beim Benutzen wissen solltest.', abschnitte };
}

// ───────────────────────── Barrierefreiheit ─────────────────────────

function barrierefreiheit() {
  const abschnitte = [
    { id: 'ziel', titel: 'Unser Ziel', inhalt: html`
      <p>Krümelwerk soll sich für möglichst viele Menschen gut benutzen lassen, auch mit Tastatur, Screenreader, großer Schrift oder wenig Sehkraft. Das Ziel ist <strong>${PRUEFUNG.ziel}</strong>.</p>
      <p>Das ist unser Anspruch, kein Gütesiegel. Wir sagen dir ehrlich, was geprüft ist und was nicht.</p>` },
    { id: 'pruefung', titel: 'Wie geprüft wurde', inhalt: html`
      <p><strong>Art der Prüfung:</strong> ${PRUEFUNG.art}. Stand der Prüfung: ${PRUEFUNG.datumText}.</p>
      <h3>Werkzeuge</h3>
      <ul>${PRUEFUNG.werkzeuge.map((w) => html`<li>${w}</li>`)}</ul>
      <h3>Umfang</h3>
      <ul>${PRUEFUNG.umfang.map((w) => html`<li>${w}</li>`)}</ul>
      <h3>Nicht geprüft</h3>
      <ul>${PRUEFUNG.nichtGeprueft.map((w) => html`<li>${w}</li>`)}</ul>` },
    { id: 'tut', titel: 'Was die App dafür tut', inhalt: html`
      <ul>
        <li><strong>Tastatur:</strong> Alles lässt sich mit Tab, Enter, Leertaste und Pfeiltasten bedienen. Der Fokus ist immer sichtbar. Ein Sprunglink „Zum Inhalt springen“ führt an der Navigation vorbei. Die Tastenkürzel stehen in der ${html`<a href="#/hilfe">Hilfe</a>`}.</li>
        <li><strong>Struktur:</strong> Kopf, Navigation, Hauptteil und Fuß sind als Bereiche ausgezeichnet. Jede Seite hat genau eine Hauptüberschrift und darunter geordnete Überschriften.</li>
        <li><strong>Screenreader:</strong> Änderungen ohne Seitenwechsel werden angesagt, zum Beispiel „Im Backplan“ oder ein klingelnder Wecker. Dialoge sind echte Dialoge. Knöpfe, die nur ein Symbol zeigen, haben einen Namen.</li>
        <li><strong>Drei Themen:</strong> hell, dunkel und kontrastreich. Im Modus „Auto“ folgt die App deinem Gerät.</li>
        <li><strong>Schrift:</strong> Die Schriftgröße stellst du stufenweise von 90 bis 160 Prozent ein. Für Menschen mit Leseschwäche oder wenig Sehkraft gibt es die gut lesbare Schrift Atkinson Hyperlegible.</li>
        <li><strong>Große Trefferflächen:</strong> Knöpfe, Felder und einzeln stehende Links lassen sich auf mindestens 44 mal 44 Pixeln treffen, und du kannst sie noch vergrößern. Nur Links mitten im Satz sind so hoch wie die Zeile.</li>
        <li><strong>Bewegung:</strong> Die App beachtet die Systemeinstellung „Bewegung reduzieren“ und hat zusätzlich einen eigenen Schalter. Dann entfallen Vorspann, Übergänge und Konfetti.</li>
        <li><strong>Vorlesen:</strong> Rezepte, Backschritte und diese Textseiten lassen sich vorlesen.</li>
        <li><strong>Sprachbefehle:</strong> Im Backmodus kannst du optional mit der Stimme bedienen.</li>
        <li><strong>Nie nur Farbe:</strong> Zustände zeigen immer auch Text oder ein Symbol.</li>
        <li><strong>Bilder:</strong> Die Fotos der Rezepte haben Alternativtexte, rein dekorative Bilder sind für Screenreader versteckt.</li>
      </ul>
      <p>Alle Einstellungen findest du unter ${html`<a href="#/einstellungen">Einstellungen</a>`}.</p>` },
    { id: 'grenzen', titel: 'Bekannte Einschränkungen', inhalt: html`
      <ul>
        <li><strong>Kamera-Funktionen sind visuell.</strong> Beim Strichcode-Scanner kannst du die Nummer stattdessen von Hand eintippen. Statt des Bräunungswächters hilft der Backwecker mit der Zeit aus dem Rezept.</li>
        <li><strong>Die Karte der Märkte ist eine schematische Zeichnung.</strong> Die Liste darunter enthält dieselben Angaben als Text.</li>
        <li><strong>Fotos fremder Urheber:</strong> Die Bilder stammen von Wikimedia Commons und Flickr. Die Alternativtexte haben wir selbst geschrieben.</li>
        <li><strong>Sprachausgabe und Spracherkennung</strong> kommen vom Browser. Wie gut sie klingen oder verstehen, hängt von deinem Gerät und deinem Browser ab.</li>
        <li><strong>Nicht mit Screenreadern auf echten Geräten geprüft.</strong> Es kann Stellen geben, die sich mit einem Screenreader anders anhören als gedacht.</li>
      </ul>` },
    { id: 'rueckmeldung', titel: 'Barriere gefunden? Sag uns Bescheid', inhalt: html`
      <p>Wenn dir etwas nicht zugänglich ist, schreib bitte ein Issue im ${ext(BETREIBER.kontakt, 'Projekt auf GitHub')}. Nenne die Seite, was du benutzen wolltest und womit (Browser, Gerät, Hilfsmittel). Persönliche Angaben brauchen wir dafür nicht.</p>
      <p>Bis eine Barriere behoben ist, hilft dir oft eine Alternative: die ${html`<a href="#/hilfe">Hilfe mit allen Tastenkürzeln</a>`} und die ${html`<a href="#/einstellungen">Einstellungen</a>`}.</p>` },
  ];
  return { titel: 'Erklärung zur Barrierefreiheit', einleitung: 'Was die App für alle tut, was wir geprüft haben und wo es noch hakt.', abschnitte };
}

// ───────────────────────── Bildnachweise ─────────────────────────

const ohneDatei = (t) => String(t || '').replace(/^File:/, '').replace(/\.(jpe?g|png|webp|tiff?)$/i, '');
const urheberKurz = (u) => String(u || '').replace(/ from .*$/, '');

function bildEintrag([id, b]) {
  const stimmung = id.startsWith('stimmung-');
  const rezept = REZEPT[id];
  const bild = `bilder/${stimmung ? 'stimmung' : 'rezepte'}/${id}-k.webp`;
  const name = rezept ? rezept.name : null;
  return html`<li class="tx-bild">
    <span class="tx-bild-vorschau bildflaeche" style="background-color:${b.farbe || 'transparent'}"><img src="${bild}" alt="" width="96" height="72" loading="lazy" decoding="async" data-ersatz></span>
    <div class="tx-bild-text">
      <p class="tx-bild-titel"><strong>${ohneDatei(b.titel)}</strong></p>
      <dl class="tx-bild-daten">
        <div><dt>Urheber</dt><dd>${urheberKurz(b.urheber)}</dd></div>
        <div><dt>Lizenz</dt><dd>${ext(b.lizenzUrl, b.lizenz)}</dd></div>
        <div><dt>Quelle</dt><dd>${ext(b.quelle, /flickr\.com/.test(b.quelle) ? 'Flickr' : 'Wikimedia Commons')}</dd></div>
        <div><dt>Änderung</dt><dd>${b.aenderung}</dd></div>
        <div><dt>Gehört zu</dt><dd>${name ? html`<a href="#/rezept/${id}">${name}</a>` : 'Stimmungsbild'}${b.symbol ? html` – Symbolbild: ${b.symbol}` : ''}</dd></div>
      </dl>
    </div>
  </li>`;
}

// Für Sorten ohne frei lizenziertes Foto gibt es ein mit KI erzeugtes Bild – offen gekennzeichnet.
function kiEintrag([id, b]) {
  const rezept = REZEPT[id];
  return html`<li class="tx-bild">
    <span class="tx-bild-vorschau bildflaeche" style="background-color:${b.farbe || 'transparent'}"><img src="bilder/rezepte/${id}-k.webp" alt="" width="96" height="72" loading="lazy" decoding="async" data-ersatz></span>
    <div class="tx-bild-text">
      <p class="tx-bild-titel"><strong>${rezept ? rezept.name : id}</strong></p>
      <dl class="tx-bild-daten">
        <div><dt>Art</dt><dd>Mit KI erzeugtes Bild, kein Foto</dd></div>
        <div><dt>Erzeugt mit</dt><dd>${b.urheber}</dd></div>
        <div><dt>Änderung</dt><dd>${b.aenderung}</dd></div>
        <div><dt>Gehört zu</dt><dd>${rezept ? html`<a href="#/rezept/${id}">${rezept.name}</a>` : '–'}</dd></div>
      </dl>
    </div>
  </li>`;
}

function bildnachweise() {
  const alle = Object.entries(BILDER);
  const rezepte = alle.filter(([id, b]) => !id.startsWith('stimmung-') && !b.ki);
  const kiBilder = alle.filter(([, b]) => b.ki);
  const stimmung = alle.filter(([id]) => id.startsWith('stimmung-'));
  const abschnitte = [
    { id: 'rezeptfotos', titel: `Fotos der Rezepte (${rezepte.length})`, inhalt: html`<ul class="tx-bilder" role="list">${rezepte.map(bildEintrag)}</ul>` },
    kiBilder.length && { id: 'ki-bilder', titel: `Mit KI erzeugte Bilder (${kiBilder.length})`, inhalt: html`<p>Für diese Sorten hat die App kein frei lizenziertes Foto: Für einen Teil fand sich keines ohne Menschen und ohne Marken, für die zuletzt ergänzten Sorten wurde keines mehr gesucht. Ihre Bilder sind mit KI erzeugt: Sie zeigen, wie das Gebäck nach dem Rezept aussehen soll, sind aber keine Fotos. In der App tragen sie das Kennzeichen „KI-Bild“.</p><ul class="tx-bilder" role="list">${kiBilder.map(kiEintrag)}</ul>` },
    stimmung.length && { id: 'stimmungsbilder', titel: `Stimmungsbilder (${stimmung.length})`, inhalt: html`<ul class="tx-bilder" role="list">${stimmung.map(bildEintrag)}</ul>` },
    { id: 'eigene', titel: 'Eigene Grafiken', inhalt: html`<p>Maskottchen Krümel, die Symbole und das Logo sind für dieses Projekt entstanden. Die Lucide-Symbole stehen unter ISC-Lizenz (mehr im ${html`<a href="#/impressum">Impressum</a>`}).</p>` },
  ].filter(Boolean);
  return {
    titel: 'Bildnachweise',
    einleitung: html`Danke an alle Fotografinnen und Fotografen, die ihre Bilder frei zur Verfügung stellen. Alle Fotos stehen unter freien Lizenzen, keines zeigt Menschen. ${Object.values(BILDER).some((b) => b.ki) ? 'Wo die App kein solches Foto hat, zeigt sie ein mit KI erzeugtes Bild und kennzeichnet es.' : 'Für einige Sorten gab es kein solches Foto; sie zeigen das Plätzchen-Zeichen statt eines Bildes.'} Die Bilder wurden zugeschnitten und verkleinert; die bearbeiteten Fassungen stehen unter derselben Lizenz wie das jeweilige Original.`,
    abschnitte,
    ohneVerzeichnis: true,
    ohneNummer: true,
  };
}

// ───────────────────────── Ansicht ─────────────────────────

const SEITEN = { datenschutz, impressum, barrierefreiheit, bildnachweise };

function nichtGefunden(kennung) {
  return html`<div class="huelle abschnitt tx"><div class="leer tx-leer">
    ${icon('lupe')}
    <h1 tabindex="-1">Seite nicht gefunden</h1>
    <p>Unter „${kennung || ''}“ liegt bei uns nichts. Vielleicht ist die Adresse veraltet oder verrutscht. Die Plätzchen sind trotzdem noch da.</p>
    <div class="reihe"><a class="knopf knopf--haupt" href="#/">${icon('plaetzchen')} Zur Startseite</a><a class="knopf" href="#/hilfe">${icon('frage')} Zur Hilfe</a></div>
  </div></div>`;
}

export async function zeigen(ort, { teile = {} } = {}) {
  await stil('texte');
  const kennung = teile.seite;
  const seite = Object.prototype.hasOwnProperty.call(SEITEN, kennung) ? SEITEN[kennung]() : null;
  if (!seite) {
    ort.innerHTML = nichtGefunden(kennung);
    return { titel: 'Seite nicht gefunden' };
  }
  let nr = 0;
  const liste = seite.abschnitte.map((a) => (a.kurz || seite.ohneNummer ? a : { ...a, titel: `${++nr}. ${a.titel}` }));
  ort.innerHTML = html`<div class="huelle abschnitt tx">
    <article class="tx-seite">
      ${seitenKopf(seite.titel, seite.einleitung)}
      ${seite.ohneVerzeichnis ? '' : verzeichnis(liste)}
      <div class="tx-text">${liste.map(abschnitt)}</div>
      <p class="tx-fuss nicht-drucken"><a href="#/">${icon('links')} Zurück zu den Rezepten</a></p>
    </article>
  </div>`;
  return { titel: seite.titel, aufraeumen: verdrahten(ort) };
}
