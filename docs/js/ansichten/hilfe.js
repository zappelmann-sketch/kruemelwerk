// Hilfe & Tastenkürzel (#/hilfe): fünf Schritte, häufige Fragen, Tabelle der Tastenkürzel.
import { html, icon, stil } from '../kern/dom.js';
import { APP } from '../daten/app.js';
import { REZEPTE } from '../daten/rezepte/index.js';
import { ZIELE } from '../teile/tasten.js';
import { seitenKopf, verzeichnis, abschnitt, verdrahten } from './texte.js';

const k = (...tasten) => html`${tasten.map((t, i) => html`${i ? ' + ' : ''}<kbd>${t}</kbd>`)}`;

const SCHRITTE = [
  { titel: 'Rezept wählen', text: 'Stöbere durch die Rezepte, filtere nach Land, Zeit oder Gesundheitsprofil und öffne eins.', link: '#/', knopf: 'Zu den Rezepten', icon: 'plaetzchen' },
  { titel: 'Stückzahl einstellen', text: 'Auf der Rezeptseite stellst du ein, wie viele Plätzchen es werden sollen. Zutaten, Schritte, Nährwerte und Kosten rechnen sich sofort mit.', link: '#/rezept/zimtsterne', knopf: 'Beispiel: Zimtsterne', icon: 'waage' },
  { titel: 'In den Backplan', text: 'Mit „In den Backplan“ legst du das Rezept ab. Der Backplan verteilt deine Rezepte auf Backtage und zeigt, wie viele Bleche nötig sind.', link: '#/plan', knopf: 'Zum Backplan', icon: 'plan' },
  { titel: 'Einkaufsliste', text: 'Aus dem Backplan entsteht die Einkaufsliste: zusammengezählt, mit Richtpreisen, abhakbar und teilbar. Was du schon zu Hause hast, trägst du als Vorrat ein.', link: '#/einkauf', knopf: 'Zur Einkaufsliste', icon: 'korb' },
  { titel: 'Backmodus mit Wecker', text: 'Der Backmodus führt dich Schritt für Schritt durchs Rezept, liest auf Wunsch vor und stellt Wecker für Teigruhe und Backzeit. Die Wecker laufen auch weiter, wenn du eine andere Seite öffnest.', link: '#/ofen', knopf: 'Ofen & Wecker', icon: 'wecker' },
];

const FRAGEN = [
  { id: 'umrechnen', frage: 'Wie rechnet die App um?', antwort: html`
    <p>In den Rezepten stehen keine festen Mengen, sondern Zutaten mit Mengen für eine Grundmenge. Wenn du die Stückzahl änderst, rechnet die App alle Zutaten, die Mengen in den Schritten, die Zahl der Bleche, die Nährwerte und die Kosten neu. Kleine Mengen erscheinen auf Wunsch in Teelöffeln und Esslöffeln, das stellst du in den ${html`<a href="#/einstellungen">Einstellungen</a>`} unter „Küche“ ein.</p>
    <p>Die App zeigt auch, wie viele Bleche nötig sind und in wie vielen Backdurchgängen sie in deinen Ofen passen. Wie viel Teig deine Küchenmaschine auf einmal schafft und welche Ofenart du hast, stellst du in den Einstellungen unter „Küche“ ein.</p>` },
  { id: 'werte', frage: 'Woher kommen Preise, Nährwerte und Allergene?', antwort: html`
    <p>Alles wird <strong>aus den Zutaten berechnet</strong>. Nährwerte und Allergene stammen aus einer eigenen Tabelle je Zutat, die Preise sind <strong>Richtpreise</strong> je Kette und können im Laden abweichen. Das sind <strong>Richtwerte</strong>. Wenn du eine Allergie hast, lies immer die Zutatenliste auf der Packung, denn Spuren und Herstellerangaben kennt die App nicht.</p>
    <p>Eigene Preise kannst du eintragen oder per Strichcode nachschlagen. Sie gelten dann für deine Liste.</p>` },
  { id: 'eigene', frage: 'Wie lege ich ein eigenes Rezept an?', antwort: html`
    <p>Unter ${html`<a href="#/eigene">Meine Rezepte</a>`} legst du ein eigenes Rezept an: Name, Stückzahl, Zutaten, Schritte, Backangaben und auf Wunsch ein Foto. Danach steht es bei allen anderen Rezepten und kann dasselbe: Stückzahl umrechnen, Backmodus, Backplan, Einkaufsliste, Nährwerte und Gesundheitsprofil. Jedes mitgebrachte Rezept kannst du auch als Vorlage nehmen, mit „Als eigenes Rezept abwandeln“ auf der Rezeptseite.</p>
    <p>Fehlt eine Zutat in der Liste, legst du sie selbst an. <strong>Trag dabei Allergene und Nährwerte vom Etikett ein.</strong> Ohne diese Angaben zählt die Zutat bei den Nährwerten mit null, und das Gesundheitsprofil sagt für das Rezept nie „passt“, sondern rät zur Vorsicht.</p>
    <p>Eigene Rezepte und ihre Fotos liegen nur in diesem Browser. Du kannst jedes Rezept als Datei weitergeben und auf einem anderen Gerät wieder einlesen. In der Sicherung unter „Meine Daten“ sind sie samt Fotos enthalten. In der Familien-Theke stehen sie nicht, weil andere Geräte sie nicht kennen.</p>` },
  { id: 'profil', frage: 'Was macht das Gesundheitsprofil – und was nicht?', antwort: html`
    <p>Im ${html`<a href="#/profil">Gesundheitsprofil</a>`} schaltest du ein, worauf die App achten soll, zum Beispiel Gluten, Laktose, Nüsse oder Zucker. Dann bewertet sie jedes Rezept und schlägt Tauschzutaten vor. Die Angaben bleiben auf deinem Gerät.</p>
    <p>Dazu kommen zehn <strong>Ernährungsweisen</strong> von Keto bis vegan, die du frei kombinieren kannst. Jede hat ein festes Kriterium, das du auf ihrer Karte unter „Wonach Krümelwerk einordnet“ nachlesen kannst. Am Rezept steht, ob es <strong>von Haus aus</strong> passt oder erst <strong>mit Anpassung</strong>: Dann nennt die App Ersatzzutaten mit Mengen, rechnet die Nährwerte neu und sagt, was sich beim Backen ändert. Beruht eine Einordnung auf Schätzwerten, steht „Einordnung unsicher“ dabei. Bleibt zu deiner Auswahl kein Rezept übrig, zum Beispiel bei Keto, Low Fat und vegan zugleich, sagt die App das und bietet an, eine Einstellung auszuschalten. Vertragen sich zwei Einstellungen schlecht, etwa Keto und Low Fat, nennt sie den Grund.</p>
    <p>Das sind <strong>Informationen, keine medizinische Beratung</strong>. Die App behauptet nie, etwas sei für eine Krankheit „geeignet“. Bei ernsten Fragen sprich bitte mit Ärztin, Arzt oder Ernährungsberatung.</p>` },
  { id: 'familie', frage: 'Wie funktioniert die Familien-Bestellung ohne Konto?', antwort: html`
    <p>In der ${html`<a href="#/familie">Familie</a>`} öffnest du eine Theke und verschickst den Einladungslink. Wer bestellen möchte, schickt seine Bestellung als Link zurück, und die Antwort reist ebenfalls als Link. Dieser Link oder QR-Code steckt in einer Nachricht, die du selbst verschickst. Es gibt keinen Server, der sie sieht oder speichert.</p>
    <p>Die Angaben im Link sind nur kodiert, nicht verschlüsselt. Schick sie nur an Menschen, denen du vertraust. Mehr dazu in der ${html`<a href="#/datenschutz">Datenschutzerklärung</a>`}.</p>` },
  { id: 'demo', frage: 'Was ist an Lieferdienst und Ofen-Anbindung echt?', antwort: html`
    <p>Nichts davon bestellt oder steuert wirklich etwas. Die <strong>Liefer-Demo</strong> spielt einen Bestellablauf durch, ohne dass etwas bestellt, bezahlt oder übertragen wird. Es gibt keine Felder für Zahlungsdaten. Der <strong>Demo-Ofen</strong> zeigt, wie sich ein vernetzter Ofen anfühlen könnte, und schaltet keinen echten Ofen. Echt sind die Hinweise auf wirkliche Lieferdienste: Dort öffnen sich deren eigene Seiten.</p>` },
  { id: 'daten', frage: 'Wo liegen meine Daten, wie sichere und lösche ich sie?', antwort: html`
    <p>Alles liegt im Browser auf deinem Gerät, es gibt kein Konto und keinen Server. Auf einem anderen Gerät fängst du neu an, oder du nimmst eine Sicherung mit.</p>
    <p>In den ${html`<a href="#/einstellungen">Einstellungen</a>`} unter „Meine Daten“ lädst du eine <strong>Sicherung</strong> herunter, spielst sie wieder ein, setzt einzelne Bereiche zurück oder wählst „Alles löschen“. Wenn dein Browser nichts speichern darf (zum Beispiel im privaten Fenster), gelten Einstellungen nur, bis du die Seite schließt.</p>
    <p>Einen Offline-Modus gibt es nicht: Zum Laden der App braucht dein Gerät eine Internetverbindung.</p>` },
  { id: 'fragen', frage: 'Warum fragt die App vor Karte, Scanner und Sprachbefehlen nach?', antwort: html`
    <p>Diese Funktionen brauchen Dienste anderer Anbieter. Dorthin geht nur etwas, wenn du es erlaubst. Die App sagt dir vorher, <strong>wer</strong> angefragt wird und <strong>was</strong> übertragen wird. Du kannst die Erlaubnis jederzeit in den Einstellungen unter „Dienste außerhalb der App“ zurücknehmen. Kamera, Standort und Mikrofon fragt zusätzlich dein Browser. Alle Einzelheiten stehen in der ${html`<a href="#/datenschutz">Datenschutzerklärung</a>`}.</p>` },
  { id: 'anpassen', frage: 'Wie stelle ich Schrift, Thema, Bewegung und Vorlesen ein?', antwort: html`
    <p>Alles steht in den ${html`<a href="#/einstellungen">Einstellungen</a>`}. Unter „Darstellung“ wählst du das Thema (hell, dunkel, kontrastreich oder wie dein Gerät), die Schrift, die Schriftgröße von 90 bis 160 Prozent, große Knöpfe und „Wenig Bewegung“. Unter „Vorlesen und Sprache“ stellst du Stimme, Tempo und Tonhöhe ein. Die Vorlese-Knöpfe findest du auf den Rezepten, im Backmodus und auf den Textseiten.</p>
    <p>Mehr zur Barrierefreiheit steht in der ${html`<a href="#/barrierefreiheit">Erklärung zur Barrierefreiheit</a>`}.</p>` },
  { id: 'wecker', frage: 'Der Wecker klingelt nicht, wenn die App im Hintergrund ist. Woran liegt das?', antwort: html`
    <p>Browser dürfen Töne und Mitteilungen im Hintergrund einschränken. Erlaube die Mitteilungen, wenn die App danach fragt, und lass den Tab offen. Im Backmodus hält die App den Bildschirm auf Wunsch an, solange du backst. Verlass dich bei wichtigen Zeiten zusätzlich auf einen zweiten Wecker.</p>` },
];

const T_UEBERALL = [
  [k('Tab'), 'Zum nächsten Bedienelement'],
  [k('Umschalt', 'Tab'), 'Zum vorherigen Bedienelement'],
  [html`${k('Enter')} oder ${k('Leertaste')}`, 'Knopf oder Link auslösen, Schalter umlegen'],
  [k('Esc'), 'Dialog schließen, Krümels Sprechblase schließen'],
  [k('Tab'), 'Nach einer Meldung mit Knopf (zum Beispiel „Rückgängig“): springt direkt auf diesen Knopf – noch einmal Tab oder Esc führt zurück'],
];
// Kürzel aus einzelnen Zeichen – in den Einstellungen abschaltbar. Die Ziele nach „g“ kommen aus teile/tasten.js.
const T_ZEICHEN = [
  [k('?'), 'Diese Hilfe öffnen'],
  [k('/'), 'Zur Suche springen (Rezeptsuche, in den Einstellungen deren Suche)'],
  ...Object.entries(ZIELE).map(([taste, ziel]) => [html`${k('g')}, danach ${k(taste)}`, ziel.name]),
];
const T_BEREICHE = [
  ['Backmodus', [
    [html`${k('←')} und ${k('→')}`, 'Einen Schritt zurück oder weiter'],
    [k('V'), 'Den Schritt vorlesen (abschaltbar)'],
    [k('W'), 'Einen Wecker für den Schritt stellen (abschaltbar)'],
  ]],
  ['Reiter (Backplan, Bräunungswächter)', [
    [html`${k('←')} und ${k('→')}`, 'Zum vorherigen oder nächsten Reiter'],
    [k('Pos1'), 'Zum ersten Reiter'],
    [k('Ende'), 'Zum letzten Reiter'],
  ]],
  ['Karte der Märkte', [
    [html`${k('←')} ${k('→')} ${k('↑')} ${k('↓')}`, 'Zum vorherigen oder nächsten Markt'],
    [html`${k('Pos1')} und ${k('Ende')}`, 'Zum ersten oder letzten Markt'],
    [html`${k('Enter')} oder ${k('Leertaste')}`, 'Zum Eintrag des Marktes in der Liste springen'],
  ]],
  ['Rahmen im Bräunungswächter', [
    [html`${k('←')} ${k('→')} ${k('↑')} ${k('↓')}`, 'Rahmen verschieben'],
    [html`${k('Umschalt')} + ${k('←')} ${k('→')} ${k('↑')} ${k('↓')}`, 'Rahmen breiter, schmaler, höher oder niedriger machen'],
    [k('Pos1'), 'Rahmen in die Mitte setzen'],
  ]],
  ['Vorspann beim Start', [
    [html`<span>Eine beliebige Taste</span>`, 'Vorspann überspringen'],
  ]],
];

// Die Rollen stehen ausdrücklich im Markup: Bei schmaler Spalte stapelt texte.css die Zellen (display: block), und manche
// Browser vergessen dann, dass es eine Tabelle ist. So bleibt sie für Screenreader eine.
const zeilen = (liste) => liste.map(([taste, wirkung]) => html`<tr role="row"><th scope="row" role="rowheader">${taste}</th><td role="cell">${wirkung}</td></tr>`);
const tabelle = (titel, liste) => html`<div class="tabelle-huelle tx-tabelle"><table class="tabelle" role="table">
  <caption>${titel}</caption>
  <thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Taste</th><th scope="col" role="columnheader">Wirkung</th></tr></thead>
  <tbody role="rowgroup">${zeilen(liste)}</tbody>
</table></div>`;

export async function zeigen(ort) {
  await stil('texte');
  const abschnitte = [
    { id: 'schritte', titel: 'In fünf Schritten zum Plätzchen', inhalt: html`
      <ol class="tx-schritte" role="list">${SCHRITTE.map((s, i) => html`<li class="tx-schritt">
        <span class="tx-schritt-nr" aria-hidden="true">${i + 1}</span>
        <div class="tx-schritt-text">
          <h3>${s.titel}</h3>
          <p>${s.text}</p>
          <a class="knopf knopf--klein nicht-drucken" href="${s.link}">${icon(s.icon)} ${s.knopf}</a>
        </div>
      </li>`)}</ol>
      <p class="klein leise">Aktuell warten ${REZEPTE.length} Rezepte auf dich.</p>` },
    { id: 'fragen', titel: 'Häufige Fragen', inhalt: html`<div class="stapel stapel--eng tx-fragen">${FRAGEN.map((f) => html`<details class="klappe" id="tx-f-${f.id}">
      <summary>${f.frage}</summary>
      <div class="klappe-inhalt tx-antwort">${f.antwort}</div>
    </details>`)}</div>` },
    { id: 'kuerzel', titel: 'Tastenkürzel', inhalt: html`
      <p>Die App lässt sich komplett mit der Tastatur bedienen. Kürzel aus einzelnen Zeichen gelten nur, wenn du gerade nicht in einem Eingabefeld schreibst und kein Dialog offen ist. Du kannst sie in den ${html`<a href="#/einstellungen">Einstellungen</a>`} mit dem Schalter „Tastenkürzel“ abschalten, falls sie einem Hilfsmittel wie einer Sprachsteuerung in die Quere kommen – das gilt auch für <kbd>V</kbd> und <kbd>W</kbd> im Backmodus. Tab, Enter, Esc und die Pfeiltasten funktionieren immer.</p>
      ${tabelle('Überall in der App', T_UEBERALL)}
      ${tabelle('Schnell wechseln (abschaltbar)', T_ZEICHEN)}
      ${T_BEREICHE.map(([titel, liste]) => tabelle(titel, liste))}` },
    { id: 'kleinigkeiten', titel: 'Kleine Überraschungen', inhalt: html`
      <p>In Krümelwerk stecken ein paar versteckte Kleinigkeiten, die niemandem im Weg stehen. Wir verraten nicht, wo. Wer gern stöbert, wird sie finden.</p>` },
    { id: 'weiter', titel: 'Mehr erfahren', inhalt: html`
      <ul class="tx-weiter">
        <li><a href="#/barrierefreiheit">Erklärung zur Barrierefreiheit</a></li>
        <li><a href="#/datenschutz">Datenschutzerklärung</a></li>
        <li><a href="#/einstellungen">Einstellungen</a></li>
        <li><a href="#/impressum">Impressum</a></li>
      </ul>` },
  ];
  ort.innerHTML = html`<div class="huelle abschnitt tx">
    <article class="tx-seite">
      ${seitenKopf('Hilfe & Tastenkürzel', `So benutzt du ${APP.name}: der kurze Weg vom Rezept zum Blech, Antworten auf häufige Fragen und alle Tastenkürzel.`)}
      ${verzeichnis(abschnitte)}
      <div class="tx-text">${abschnitte.map(abschnitt)}</div>
    </article>
  </div>`;
  return { titel: 'Hilfe & Tastenkürzel', aufraeumen: verdrahten(ort) };
}
