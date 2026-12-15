# Krümelwerk – Handbuch

Verbindliche Regeln für alle, die an der App bauen (Leitung und Agenten). Erst lesen, dann schreiben.

## 1. Was Krümelwerk ist

Eine Web-App rund ums Plätzchenbacken: 143 Rezepte aus 32 Ländern und beliebig viele eigene über eine Eingabemaske, auf jede Stückzahl umrechenbar, mit Nährwerten, Gesundheitsprofilen, Einkaufsliste mit Preisen, Backplan, Backwecker, Ofenkamera, Vorlesen, Schritt-für-Schritt-Backmodus mit dem Maskottchen Krümel und einem Bestellservice für die Familie. Sie läuft ohne Installation, ohne Konto und ohne eigenen Server im Browser (Rechner, Android, iOS) und wird über GitHub Pages aus `docs/` ausgeliefert. Es gibt keinen Build-Schritt.

Leitlinien: professionell statt kitschig, barrierefrei (WCAG 2.2 AA als Ziel), datensparsam (alles bleibt im Browser; Dienste außerhalb nur nach ausdrücklicher Zustimmung), ehrlich (Richtpreise heißen Richtpreise, Gesundheitsangaben ersetzen keinen ärztlichen Rat).

## 2. Aufbau

```
docs/
  index.html            Gerüst der App (ein Dokument, Ansichten über #/pfad)
  css/basis.css         Farben, Schriften, Maße (alle als CSS-Variablen; drei Themen: hell, dunkel, kontrast)
  css/bausteine.css     Knöpfe, Karten, Chips, Formulare, Dialoge, Hinweise …
  css/ansichten.css     Kopf, Navigation, einzelne Ansichten
  js/main.js            Start
  js/kern/              speicher.js (Zustand im Browser), dom.js (html``, Dialoge, Meldungen), router.js, …
  js/daten/             zutaten.js, begriffe.js, rezepte/<id>.js, profile.js, preise.js, bildnachweise.js
  js/rechnen/           mengen.js, naehrwerte.js, … (ohne DOM, laufen auch in Node)
  js/ansichten/         je Ansicht ein Modul
  js/teile/             Bausteine mit eigenem Verhalten (Wecker, Krümel, Vorspann …)
tools/                  server.mjs (lokaler Webserver), cdp.mjs (Prüfung im kopflosen Edge), pruefe-daten.mjs, bilder.py, protokoll.mjs
```

Regeln für Code:
- Reines JavaScript als ES-Module, keine Abhängigkeiten zur Laufzeit außer den Dateien in `docs/vendor/`. Kommentare und Texte auf Deutsch mit echten Umlauten.
- HTML entsteht mit `html\`…\`` aus `kern/dom.js` (maskiert eingesetzte Werte). Nie Nutzereingaben ungeprüft in `innerHTML`.
- Farben, Abstände, Radien nur über die Variablen aus `basis.css`; vorhandene Bausteine aus `bausteine.css` benutzen, bevor neue entstehen.
- Barrierefreiheit ist Pflicht: echte Knöpfe und Links, Beschriftungen, sichtbarer Fokus, Bedienung nur mit Tastatur, Zielgröße mindestens 44 px, keine Information nur über Farbe, Bewegung respektiert „weniger Bewegung“.
- Zustand nur über `kern/speicher.js` (`lesen`, `setzen`, `aendern`, `abonnieren`).

## 3. Rezepte

Jedes Rezept ist eine Datei `docs/js/daten/rezepte/<id>.js` mit `export default { … }`. Muster: `vanillekipferl.js` und `zimtsterne.js`. Geprüft wird mit

```
node tools/pruefe-daten.mjs            alle Rezepte
node tools/pruefe-daten.mjs <id> …     einzelne
```

Am Ende muss dort „0 Fehler“ stehen; Hinweise bitte ansehen und beheben, wo sie berechtigt sind.

### Felder

| Feld | Inhalt |
|---|---|
| `id` | wie der Dateiname |
| `name`, `untertitel` | Name des Gebäcks; ein Satzteil, der Appetit macht (ohne Punkt) |
| `aussprache` | nur bei fremdsprachigen Namen: Lautschrift für Deutsche, z. B. `'ku-ra-BJÄ-des'` |
| `land`, `region` | Kürzel aus `LAENDER` in `begriffe.js`; Region frei |
| `kategorie` | Kürzel aus `KATEGORIEN` |
| `schwierigkeit` | 1 einfach · 2 mittel · 3 anspruchsvoll |
| `kinder` | `true`, wenn Kinder gut mithelfen können |
| `geschichte` | 2–3 Sätze Herkunft, sachlich richtig, kein Märchen |
| `ergibt` | `{ stueck, gewicht }` – Stückzahl des Grundrezepts und Gewicht eines fertigen Stücks in Gramm |
| `backverlust` | nur wenn abweichend von 0.10: Anteil, der im Ofen verdampft (Baiser 0.08, Sirupgebäck 0.03) |
| `zeiten` | `{ arbeit, ruhe }` in Minuten fürs Grundrezept: reine Handarbeit ohne Backen; Kühlen/Ruhen/Trocknen zusammen. Zusätzlich `reife` in `lagerung` |
| `ofen` | `{ ober, umluft, gas, schiene, minuten: [von, bis], proBlech, mehrereBleche, braeunung: { stufe 1–5, text } }` – Temperaturen in °C; `gas` als Text (`'2–3'`); `proBlech` = Stück je Blech; `mehrereBleche` = dürfen bei Umluft mehrere Bleche zugleich in den Ofen; Bräunungsstufe 1 = weiß/kaum Farbe, 3 = goldgelb, 5 = dunkelbraun |
| `zutaten` | Gruppen `{ gruppe, posten: [ { z, m, e?, k?, hinweis?, halb?, haftet?, optional? } ] }` |
| `geraete` | Kennungen aus `GERAETE` – alles, was man braucht |
| `schritte` | siehe unten |
| `omasTipps` | 2–4 handfeste Kniffe, wie eine erfahrene Großmutter sie weitergibt (Ich-Form erlaubt) |
| `pannen` | 2–4 `{ problem, loesung }` – was schiefgehen kann und wie man es rettet |
| `lagerung` | `{ ort, tage, reife?, einfrieren }` – `tage` = Haltbarkeit; `reife` = Tage, nach denen es am besten schmeckt (Lebkuchen!) |
| `anpassung` | welche Tausche küchentechnisch funktionieren, je `{ ok: true/false, hinweis }`: `glutenfrei` (Mehl → glutenfreie Mischung, Oblaten → glutenfreie), `milchfrei` (Butter → Backmargarine, Milch → Haferdrink), `zuckerarm` (Zucker/Puderzucker → Erythrit 1:1), `alkoholfrei` (Spirituose → Saft/Wasser), `eifrei`; für die Ernährungsweisen außerdem `nussmehl` (Mehl → gemahlene Mandeln), `vollkorn` (helles Mehl → Dinkelvollkornmehl), `natursuess` (Zucker → Kokosblütenzucker) und `olivenoel` (Butter → Olivenöl). Nur aufführen, was wirklich geprüft gelingt; im Zweifel `ok: false` mit Begründung. Laktosefreie Butter geht immer und braucht keinen Eintrag. Der Hinweis sagt in ganzen Sätzen, was sich an Teig, Form und Backen ändert; soll kühler gebacken werden, steht dort „N Grad kühler“ (Zahl für Ober-/Unterhitze) – daraus rechnet die App die Temperatur für jeden Ofen (siehe 4.11) |
| `hinweise` | optionale Sicherheits- oder Gesundheitshinweise (rohes Ei in ungebackener Glasur, Alkohol, viel Zimt …) |
| `tags` | nur aus: klassiker, ausstecher, ohne-ausstecher, verschenken, schnell, ohne-backen, kinderleicht, festlich, lange-haltbar, resteverwertung, vollkorn |

### Zutatenzeilen

- `z` ist eine Kennung aus `ZUTATEN` (`docs/js/daten/zutaten.js`). **Die Zutatenliste nicht verändern.** Fehlt eine Zutat wirklich, das Rezept mit vorhandenen Zutaten schreiben und die Lücke im Abschlussbericht nennen.
- `m` ist die Menge in der Grundeinheit der Zutat (g, ml oder Stück) – oder, wenn `e` gesetzt ist, in diesem Küchenmaß: `tl`, `el`, `prise`, `msp`, `pck`, `tr`. Küchenmaße nur für kleine Mengen (Gewürze, Triebmittel, Aromen) und nur, wenn die Zutat das Maß kennt (`mass` in `zutaten.js`).
- Eier immer als `ei`, `eigelb` oder `eiweiss` in Stück (Größe M). Zitronen-/Orangenschale und -saft als `zitronenschale` (g; 1 Zitrone ≈ 5 g), `zitronensaft` (ml; 1 Zitrone ≈ 45 ml), `orangenschale` (1 Orange ≈ 8 g), `orangensaft`.
- Kommt dieselbe Zutat zweimal vor (Teig und Glasur), bekommt jede Zeile ein eigenes `k`, z. B. `puderzucker-teig`.
- `haftet`: Anteil, der wirklich im Gebäck landet (Zucker zum Wälzen 0.6, Mehl zum Ausrollen 0.3, Sirup zum Tränken 0.9). Sonst weglassen.
- `hinweis`: Zustand oder Sorte („zimmerwarm“, „kalt, in Würfeln“, „blanchiert“).
- `halb`: was mit einem angebrochenen Stück zu tun ist, wenn die Vorgabe der Zutat nicht passt – etwa „zerdrücken und abwiegen“ bei
  hart gekochtem Eigelb statt „verquirlen und abwiegen“. `mengeTeile()` und `posten()` reichen den Text durch.
- Die Teigbilanz muss stimmen: Summe aller Zutaten (mal `haftet`) abzüglich Backverlust ≈ `stueck × gewicht` (±10 %).

### Schritte

`{ art, titel, text, nimm?, geraete?, minuten?, timer?, backen?, tipp?, warnung? }`

- `art` aus `SCHRITTE` in `begriffe.js` (bestimmt das Symbol).
- `text`: ganze Sätze in der Du-Form, so genau, dass ein Anfänger danach backen kann: woran erkenne ich, dass es richtig ist (Farbe, Konsistenz, Geräusch)? Ein Schritt = ein Arbeitsgang, höchstens rund 500 Zeichen.
- **Keine festen Mengen im Text**, sondern Platzhalter – sonst stimmt der Text nach dem Umrechnen nicht:
  `{butter}` → „210 g Butter“ (Akkusativ: „100 g braunen Zucker“) · `{mandeln:d}` → Dativ, immer hinter mit/aus/zu/von/nach/bei („mit 50 g gemahlenen Mandeln“, „mit 2 Esslöffeln Wasser“) · `{butter:n}` → Nominativ · `{butter:m}` → nur „210 g“ · `{zucker*0.5}` → die Hälfte · `{stueck}` → Stückzahl · `{n:4}` → eine Anzahl, die mit der Menge wächst · `{n:2|Rolle|Rollen}` → „1 Rolle“/„4 Rollen“ · `{temp}` → Backtemperatur passend zum Ofen des Nutzers · `{temp:160}` → andere Temperatur (als Ober-/Unterhitze angeben) · `{backzeit}` → „10 bis 12 Minuten“ · `{bleche}` → „2 Backbleche“.
  Feste Maße wie „3 cm dick“ oder „60 Minuten kühlen“ bleiben als Zahl stehen.
- `nimm`: Schlüssel der Zutatenzeilen, die in diesem Schritt gebraucht werden (für die Anzeige „Das brauchst du jetzt“).
- `geraete`: was man in diesem Schritt in der Hand hat (muss in der Geräteliste des Rezepts stehen).
- `minuten`: ungefähre Arbeitszeit des Schritts. `timer: { name, minuten }`: wenn hier ein Wecker sinnvoll ist (kühlen, ruhen, rühren). Der Backschritt bekommt `backen: true` statt eines Timers – genau einer je Rezept.
- `tipp`: ein Kniff zu genau diesem Schritt. `warnung`: nur für echte Stolperstellen oder Sicherheit.

### Fachliche Leitplanken

- Rezepte müssen in einer Haushaltsküche sicher gelingen: bewährte Mengenverhältnisse, keine Experimente. Temperaturen möglichst nicht über 190 °C Ober-/Unterhitze bzw. 170 °C Umluft (Acrylamid: „vergolden statt verkohlen“).
- Roher Teig mit Mehl oder Ei wird nicht genascht; ungebackene Glasur möglichst ohne rohes Eiweiß (Puderzucker mit Zitronensaft), sonst `hinweise` setzen.
- Keine Heilsversprechen, kein „für Diabetiker geeignet“. Fakten zu Gesundheitsthemen stehen in `konzept/recherche/gesundheit.md`.
- Ton: warm, klar, ohne Kitsch und ohne Ausrufezeichen-Gewitter. Keine Emojis in Daten.

## 4. Bauen an der App: Schnittstellen

Wer eine Ansicht oder einen Baustein baut, liest zuerst die beiden Muster `docs/js/ansichten/start.js` und
`docs/js/ansichten/rezept.js` sowie `docs/css/bausteine.css`. So sieht der Rest der App aus, so soll es weitergehen.

### 4.1 Eine Ansicht

Jede Route gehört zu einem Modul in `docs/js/ansichten/`. Die Routen stehen in `kern/router.js` (Liste `ROUTEN`) und sind
bereits eingetragen – ein fehlendes Modul zeigt „Noch im Ofen“.

```js
export async function zeigen(ort, { teile, frage }) {   // ort = <main>, teile = { id } aus #/rezept/:id, frage = { stueck: '100' } aus ?stueck=100
  ort.innerHTML = html`<div class="huelle abschnitt"><h1 tabindex="-1">Titel</h1>…</div>`;
  const ab = [ an(ort, 'click', '[data-tun]', (ereignis, knopf) => { … }), abonnieren('plan', neuZeichnen) ];
  return { titel: 'Titel für den Browser-Tab', aufraeumen: () => ab.forEach((f) => f()) };
}
```

Optional gibt eine Ansicht `zu: <Element>` zurück: Dann scrollt der Router nach dem Wechsel dorthin und setzt den Fokus darauf statt auf die `h1`
(Beispiel: `#/?profil=anpassen` springt gleich zur gefilterten Rezeptliste). Das Element braucht `tabindex="-1"`.

- Genau **eine `<h1 tabindex="-1">`** je Ansicht (der Router setzt nach dem Wechsel den Fokus darauf), darunter `h2`, `h3` ohne Sprünge.
- `aufraeumen` beendet alles, was die Ansicht gestartet hat: Ereignisse am `ort` oder `document`, Intervalle, Kamera-Streams,
  Abos beim Speicher. `an()` und `abonnieren()` geben dafür jeweils eine Abmelde-Funktion zurück.
- Wechsel zu einer anderen Ansicht: normaler Link `<a href="#/einkauf">` oder `gehe('einkauf')` aus `kern/router.js`.
- Keine Inline-Skripte, keine `onclick`-Attribute, kein `eval` (die Seite bekommt eine strenge Content-Security-Policy).
  `style="…"`-Attribute nur für Einzelwerte (Abstand, Breite), nicht für Gestaltung.

### 4.2 `kern/dom.js`

| Funktion | Wozu |
|---|---|
| ``html`<p>${wert}</p>` `` | Vorlage; maskiert jeden eingesetzten Wert, Listen werden aneinandergehängt, `false/null` ergeben nichts. Ergebnis direkt an `innerHTML` zuweisen oder in ein anderes `html` einsetzen. |
| `roh(text)` | fertiges HTML ausnahmsweise unmaskiert einsetzen (nur für selbst erzeugtes HTML) |
| `icon(name, klasse?)` | `<svg class="icon">` aus dem Symbol-Satz; Namen stehen in `kern/icons.js` (`ICON_NAMEN`) |
| `an(wurzel, typ, selektor, fn)` | Ereignis-Delegation, `fn(ereignis, treffer)`; gibt Abmelde-Funktion zurück |
| `$(sel, wurzel?)`, `$$(sel, wurzel?)` | `querySelector` / `querySelectorAll` als Liste |
| `melden(text, { aktion: { text, fn }, dauer })` | Kurzmeldung unten im Bild (wird vorgelesen). Mit `aktion` bleibt sie mindestens 10 s stehen, wartet bei Zeiger oder Fokus, und die nächste Tab-Taste springt auf ihren Knopf (Tab oder Esc führen zurück) |
| `ansagen(text, dringend?)` | nur für Screenreader, ohne sichtbare Meldung |
| `dialog({ titel, inhalt, fuss, breit, beiSchliessen })` | modales Fenster (natives `<dialog>`); Knöpfe mit `data-schliessen="wert"` schließen; gibt `{ el, inhalt, schliessen }` zurück |
| `fragen({ titel, text, ja, nein, gefahr })` | Rückfrage, löst mit `true/false` auf – vor jedem Löschen benutzen |
| `bewegungErlaubt()` | `false`, wenn System oder Einstellung Bewegung reduziert – dann keine Animationen starten |
| `entprellen(fn, ms)` | für Eingabefelder |
| `stil(name)` | lädt `docs/css/<name>.css` einmalig nach; als Erstes in `zeigen()`: `await stil('einkauf')` |

### 4.3 `kern/speicher.js` – der Zustand

Alles liegt in einem Baum in `localStorage['kruemelwerk.v1']`. Zugriff **nur** über `lesen('pfad.zum.wert')`, `setzen(pfad, wert)`,
`aendern(pfad, (alt) => neu)`, `abonnieren(pfad, fn)`; neue Kennungen mit `neueId('x')`. Der Baum (Standardwerte in `STANDARD`):

- `einstellungen` – `thema`, `schrift`, `schriftgroesse`, `grosseKnoepfe`, `bewegung`, `ton`, `lautstaerke`, `weckton`, `ticken`, `haptik`,
  `vorlesen { auto, stimme, tempo, hoehe }`, `sprachbefehle`, `wachhalten`, `ofen` (`ober|umluft|gas`), `grad`, `blecheGleichzeitig`,
  `knetMenge`, `strompreis`, `loeffel`, `kruemel`, `tipps`, `vorspann`, `kuerzel` (Tastenkürzel aus einzelnen Zeichen, abschaltbar nach WCAG 2.1.4),
  `extern { karte, produkte, sprache, stimme }`
- `profil { aktiv: ['glutenfrei', …], nurPassende, anpassen }` · `favoriten: ['<rezept>']` · `mengen: { '<rezept>': stueck }`
- `plan: [{ id, rezept, stueck }]` – der Backplan. **Die Einkaufsliste wird aus dem Backplan berechnet**, dazu kommen
  `liste { eigene: [{ id, text, menge }], abgehakt: { '<zutat>': true }, vorrat: { '<zutat>': mengeInGrundeinheit }, markt, laden: { id, name, kette, adresse, lat, lon } }`
- `preise: { '<zutat>': { preis, menge, markt, datum, ean, name } }` – eigene oder gescannte Preise
- `ort: { lat, lon, text }` · `wecker: [...]` (nur über `teile/wecker.js` ändern) · `tagebuch: [...]` · `orden: { '<id>': datum }` · `gesehen: { '<schluessel>': true }`
- `familie { name, theke, eingang: [...], ausgang: [...] }`
- `eigene { rezepte: [<Rohrezept, id „mein-…“>], zutaten: { 'mein-…': <Rohzutat> }, entwurf: null | { … } }` – siehe 4.10

Neue Felder kommen mit Standardwert in `STANDARD` (sonst fehlen sie bei Leuten, die die App schon benutzt haben).

Geschrieben wird entprellt. Wer wissen muss, ob etwas wirklich im Browser steht, ruft nach `setzen` gleich `sofortSchreiben()` → `true|false`; bei
`false` die Änderung zurücknehmen und mit `speicherGrund()` („der Speicher dieses Browsers ist voll“ / „dieser Browser lässt gerade nichts speichern“)
ehrlich melden. `importieren()` tut das selbst: Passt eine Sicherung nicht in den Speicher, bleibt der alte Stand, und es kommt ein Fehler.

Beim Laden und beim Einspielen einer Sicherung wird der Baum **typstreng gemischt und bereinigt** (`mischen`, `bereinigen`): falsche Typen fallen auf
den Standard zurück, Listen behalten nur Einträge mit der richtigen Form, `__proto__` und Verwandte werden nie übernommen. Trotzdem gilt in jeder
Ansicht: Kennungen aus dem Zustand erst prüfen (`REZEPT[id]` ist ohne geerbte Namen, also bei Unbekanntem `undefined`), Zahlen mit
`Number.isFinite` absichern. `exportieren()` lässt laufende Wecker weg; `importieren(text)` wirft bei unpassenden Dateien einen Fehler mit
verständlichem `message`, der so angezeigt werden kann.

### 4.4 Rechnen (`docs/js/rechnen/`, ohne DOM)

- `mengen.js`: `posten(rezept, { stueck, tausch })` → Zutatenzeilen `{ k, z, menge (Grundeinheit g/ml/Stück), gramm, mass, hinweis, optional, getauscht }` ·
  `mengeTeile(zutat, menge, { mass, loeffel, lang, kurz })` → `{ zahl: '2½ TL', name: 'Zimt', zusatz: '≈ 6,5 g' }` · `mengeText` ·
  `textFuellen(text, rezept, { zeilen, stueck, einstellungen })` · `bleche(rezept, stueck, { ofen, gleichzeitig })` → `{ bleche, durchgaenge, minuten }` ·
  `temperatur(rezept, { ofen, grad })` · `temperaturKuehler(rezept, { ofen, grad }, grade)` → abgesenkte Angabe oder `null` (Gasherd) · `backzeitText(rezept)` · `dauer(minuten)` → „1 Std. 20 Min.“ · `geld(1.5)` → „1,50 €“ · `gewicht(g)` · `zahl(n, stellen)`
- `naehrwerte.js`: `naehrwerte(rezept, zeilen, stueck)` → `{ gesamt, jeStueck, je100, teiggewicht, fertiggewicht, stueckgewicht, be, ke, zusatzzucker, laktose }` ·
  `allergene(zeilen)` → `{ enthalten: [{ id, name, durch }], spuren }` · `merkmale(zeilen)`
- `kennzahlen.js`: `kennzahlen(rezept)` → Zahlen der Grundmenge für Listen und Filter (`kcal`, `kh`, `be`, `aktiv`, `ruhe`, `backen`, `gesamt`, `allergene`, `zutaten`)
- `eignung.js`: `bewerten(rezept, profil)` → `{ stufe: 'ok'|'tausch'|'achtung'|'nein', ursprung: 'geeignet'|'anpassen'|'nein', unsicher, tausch, vorschlag, hinweise: [{ profil, stufe, titel, text, kurz, ursprung, unsicher }], grund }`
  (`tausch` = `{ '<zutat>': { zu, faktor, grund, text, … } }`, nur gefüllt bei `profil.anpassen`; `vorschlag` immer) · `marken(urteil)` → Marken für Karten und Rezeptkopf
  („mit Anpassung“, „unsicher“ …) · `uebersicht(profil)` → alle Rezepte nach Stufe, mit `ursprung` und `unsicher` · `widersprueche(profil)` → Auswahl, die sich widerspricht oder
  nichts übrig lässt · `schrittHinweise(rezept, tausch, einstellungen)` → `{ <Schritt>: [Sätze] }` · `ofenAnpassung(rezept, tausch, einstellungen)` → `null` oder
  `{ grad, mehrere, ungefaehr, alt, neu, kurz }` · `ofenZusatz(o)` – Einzelheiten in 4.11
- `ernaehrung.js`: `kennwerte(zeilen, naehr)` → Anteile der Energie (`kh`, `fett`, `eiweiss`), `ges`, `basis`, geschätzter `gi`, `gl` … · `konflikte(aktiv)` · `rufname(id)`
- `ansichten/rezept.js` exportiert `rechnen(rezept, stueck)` (alles für eine Stückzahl inklusive Profil-Tausch, `anpassungen` und `ofenNeu`), `schrittHtml(text, rezept, kontext)`,
  `gewaehlteMenge(rezept)`, `anpassungHtml(texte)`/`anpassungText(texte)` (Kasten „Angepasst für dein Profil“ an einem Schritt), `markenHtml(marken)`, `backTemperatur(rezept, d)`
- Rezepte: `import { REZEPTE, REZEPT } from '../daten/rezepte/index.js'` (Liste und Nachschlagen per Kennung)
- Weitere Module mit Tests: `einkauf.js` (Liste, `zahlLesen`, `ladenText`, `qrText`), `kosten.js`, `geo.js` (Photon/Overpass auswerten, `overpassFehler`),
  `strichcode.js` (EAN/UPC inklusive `upcE`, Produktdaten auswerten), `backplan.js` (Backtage, Tagesablauf, Ofenreihenfolge; Option `kuehler: { '<rezept>': Grad }` für Sorten, die fürs Gesundheitsprofil kühler backen), `familie.js`
  (Bestell-Links, `eingangUebernehmen`, `planAnpassen`), `orden.js` (`rezeptVon`, `ordenStand`), `braeunung.js` (Bräunungswächter), `stimme.js`
  (`istOnline`, `stimmeWaehlen`). Antworten fremder Dienste gelten als unzuverlässig: Typen prüfen, Texte kürzen, nie ungeprüft anzeigen.

### 4.5 Bausteine mit festem Vertrag

- **Wecker** (`teile/wecker.js`): `stellen({ name, minuten, rezept?, art? })` → Kennung; `liste()` → `[{ id, name, ende (ms), dauer (ms), status: 'laeuft'|'pause'|'klingelt', rest (ms) }]`;
  `pausieren(id)`, `fortsetzen(id)`, `verlaengern(id, minuten)`, `loeschen(id)`, `beiAenderung(fn)` → Abmelde-Funktion. Die Wecker laufen über alle Ansichten
  weiter, überleben das Neuladen und klingeln mit Ton, Vibration und Mitteilung.
- **Vorlesen** (`teile/vorlesen.js`): `sprechen(text | [texte], { sprache, beiEnde })`, `stopp()`, `spricht()`, `umschalten(texte, { knopf })` (Knopf bekommt `aria-pressed`),
  `verfuegbar()`. Stimme, Tempo und Tonhöhe kommen aus den Einstellungen. Von sich aus liest immer eine Stimme des Geräts; eine Online-Stimme
  (der Browser schickt den Text an seinen Hersteller) nur nach `einwilligen('stimme')`.
- **Dienste außerhalb** (`kern/extern.js`): vor jeder Anfrage `if (!(await einwilligen('karte'))) return;` und Daten nur über `holen('karte', url, { zeit })`.
  Gruppen: `karte` (Overpass; bei Ausfall Photon für die Märkte und Nominatim für die Öffnungszeiten), `produkte` (Open Food Facts, Open Prices), `sprache` (Spracherkennung), `stimme` (Online-Stimmen beim Vorlesen).
  Die erlaubten Hosts stehen zusätzlich in der Content-Security-Policy in `index.html` (`connect-src`) – ein neuer Dienst braucht beides.
  Kommt in einer Gruppe ein Anbieter dazu, steigt ihr `stand` in `DIENSTE`: Wer nur dem alten Stand zugestimmt hat, wird neu gefragt (`erlaubt()` prüft das).
  Die Marktsuche (`ansichten/maerkte.js`, `maerkteHolen()`) hat zwei Wege, weil die kostenlose Overpass-API oft voll ist: Overpass bekommt 2,5 s Vorsprung
  (Zeitlimit 7 s); scheitert es vorher oder ist der Vorsprung um, läuft die Ersatzsuche daneben los (`photonMaerkteUrl()` + `nominatimUrl()` aus `rechnen/geo.js`) – wer zuerst liefert, gewinnt. Was sich nicht abrufen ließ, heißt in der App „nicht abrufbar“, nie „nicht eingetragen“. Kein anderes `fetch` zu fremden Servern,
  keine fremden Skripte, Schriften, Bilder oder Kartenkacheln ohne Zustimmung.
- **Krümel** (`teile/kruemel.js`): `sagen(text, { stimmung: 'ruhig'|'jubelt'|'alarm'|'schlaeft', aktion: { text, fn } })` – das Maskottchen meldet sich mit einer Sprechblase.
  Im Backmodus ist Krümel ausgeblendet; dort gehören Hinweise in die Ansicht selbst.
- **Tastenkürzel** (`teile/tasten.js`): `ZIELE` (Buchstabe nach „g“ → Seite; die Hilfe zeigt genau diese Liste), `kuerzelAn()`, `tipptText(ziel)`.
  Jedes weitere Kürzel aus einzelnen Zeichen (auch in Ansichten und Ostereiern) prüft vorher `kuerzelAn()` und `tipptText(e.target)`.
- **App-Angaben** (`daten/app.js`): `APP` (Name, Version, Stand), `BETREIBER`, `ANBIETER`, `PRUEFUNG` – Textseiten, Fußzeile und Einstellungen
  lesen von dort, damit nirgends ein zweites Datum steht.

### 4.6 Gestaltung

- Farben, Abstände, Radien, Schatten **nur** über die Variablen aus `basis.css` (`--tinte`, `--flaeche`, `--tanne`, `--gold-tief`, `--s1…--s8`, `--r-s…--r-xl`, `--ziel` …).
  Jede Ansicht muss in allen drei Themen stimmen (`data-thema="hell|dunkel|kontrast"` am `<html>`): Im dunklen Thema ist `--tanne` Gold – also nie
  `--tanne` als Hintergrund mit fester heller Schrift, sondern `background: var(--tanne); color: var(--auf-tanne)`.
- Erst die Bausteine benutzen: `.huelle`, `.abschnitt`, `.abschnitt-kopf`, `.stapel`, `.reihe`, `.raster`, `.knopf` (`--haupt --gold --leise --gefahr --gross --klein --block --rund`),
  `.karte` (`--polster --tief --gold`), `.marke` (`--ok --achtung --nein --info --gold`), `.chips`/`.chip` (`aria-pressed`), `.feld` + `.eingabe`/`.auswahl`/`.textfeld`,
  `.suche`, `.schalter`, `.kasten`, `.zaehler`, `.regler`, `.hinweis` (`--ok --achtung --nein`), `.zettel`, `.reiter`, `details.klappe`, `.fortschritt`,
  `.tabelle-huelle` + `.tabelle`, `.kennzahlen`/`.kennzahl`, `.leer`, `.nur-vorlesen`, `.leise`, `.klein`, `.vorzeile`, `.zahl`, `.nicht-drucken`.
- Eigene Styles einer Ansicht stehen in **einer eigenen Datei** `docs/css/<bereich>.css` (z. B. `einkauf.css`), mit einem Präfix je Bereich (`.ek-…`),
  mobil zuerst, Umbrüche mit `min-width` in `rem`. Die Ansicht lädt sie selbst mit `await stil('<bereich>')` – nichts in `index.html` eintragen. `basis.css`, `bausteine.css` und `ansichten.css` ändert nur die Leitung.
- Mobil ab 320 px Breite ohne waagerechtes Scrollen; unten liegt die Navigationsleiste (`--leiste-h`), oben der Kopf (`--kopf-h`).
- Animationen kurz und ruhig (`var(--dauer)`, `var(--kurve)`); alles Bewegte hinter `@media (prefers-reduced-motion: no-preference)` **und** nicht bei
  `[data-bewegung="aus"]` (siehe `basis.css`), in JavaScript vorher `bewegungErlaubt()` fragen.
- Tonfall: du, freundlich, knapp, konkret. Keine Emojis in der Oberfläche (sie sehen je Gerät anders aus) – dafür `icon()`.
- Zahlen deutsch formatieren (`zahl()`, `geld()`, `dauer()`), Einheiten mit Leerzeichen („250 g“).

### 4.7 Barrierefreiheit – Prüfliste für jede Ansicht

1. Alles mit Tab erreichbar, Reihenfolge wie im Bild, Fokus immer sichtbar; Enter/Leertaste lösen aus; Esc schließt Dialoge.
2. Echte Elemente: `<button type="button">` für Aktionen, `<a href>` für Wege, `<label>` für jedes Feld, `<fieldset><legend>` für Gruppen.
3. Symbol-Knöpfe haben `aria-label`; Zustände über `aria-pressed`, `aria-expanded`, `aria-current`, `aria-invalid` + Fehlermeldung als Text.
4. Änderungen ohne Seitenwechsel werden angesagt (`ansagen()` oder `role="status"`), dringende wie ein klingelnder Wecker mit `ansagen(text, true)`.
5. Antippbare Flächen mindestens 44 × 44 px (`min-height: var(--ziel)`), Abstand dazwischen. `.knopf--klein` sieht kleiner aus, hat aber über ein
   Pseudo-Element dieselbe Trefferfläche; Links, die allein in einer Zeile stehen, brauchen die Höhe selbst (nur Links mitten im Satz sind ausgenommen).
6. Nichts nur über Farbe: immer zusätzlich Text oder Symbol. Kontrast Text ≥ 4,5 : 1, Bedienelemente ≥ 3 : 1 – in allen drei Themen.
7. Bilder: `alt` beschreibt, was zu sehen ist; rein schmückende bekommen `alt=""`. Keine Texte in Bildern.
8. Zeitbegrenzungen vermeiden; Kamera, Mikrofon und Standort erst nach einem Klick anfragen und erklären, wozu.
9. Funktioniert bei 200 % Zoom und mit großer Schrift (`--skala` bis 1.6, also 160 %) ohne abgeschnittene Texte und ohne waagerechtes Scrollen.
   Weil `rem` der eingestellten Schriftgröße folgt, eignen sich Container-Abfragen in `rem` (`@container (max-width: 20rem)`) für „zu eng für nebeneinander“.
10. Nichts sperren, was den Fokus trägt: statt `disabled` lieber `aria-disabled="true"` und den Klick abfangen, nach dem Neuzeichnen den Fokus wieder setzen.

### 4.8 Prüfen

```
node tools/cdp.mjs --name <deinname> --port <eigener Port 9340–9399> --size 1280x900 --url "index.html#/einkauf" --do sleep=800 --do shot=<scratchpad>/einkauf.png
node tools/cdp.mjs --name <deinname> --port <port> --size 390x844 --mobile --url "index.html#/einkauf" --do "eval=document.querySelector('[data-tun=neu]').click()" --do sleep=300 --do shot=<datei>
```

```
node tools/rundgang.mjs --route plan,einkauf --variante desktop,handy,dunkel,kontrast,gross,schmal --ziel 44 --name <deinname> --port <port>
node tools/tastatur.mjs --name <deinname> --port <port>
```

`rundgang.mjs` ruft jede Ansicht als Einstiegsseite auf und prüft Konsole, fehlende Dateien, genau eine `h1`, waagerechtes Scrollen, axe-core
(WCAG 2.2 AA; liegt lokal in `tools/vendor/axe.min.js`) und mit `--ziel 44` die Trefferflächen. Routen **ohne** „#/“ angeben – Git Bash macht aus
„#/plan“ sonst einen Dateipfad. Mit `--profil keto,lowfat,vegan` läuft er mit diesem Gesundheitsprofil statt „laktose, diabetes“ (Widerspruchs-Kasten,
Marken, angepasste Schritte). `tastatur.mjs` prüft Sprunglink, Tastenkürzel, Tab zur Meldung, Dialoge und die Eingabemaske für eigene Rezepte
(Tab-Reihenfolge, Zutatenwahl mit Esc, Fehlerliste mit Sprunglinks).

`cdp.mjs` liefert `docs/` selbst aus, startet Edge kopflos mit eigenem Profil, meldet Konsolenfehler und fehlende Dateien und zählt am Ende die
Edge-Prozesse nach. Nur Microsoft Edge verwenden – **kein Firefox**, keinen anderen Browser. Bildschirmfotos und Hilfsdateien gehören in den Scratchpad,
nicht ins Projekt. Jede Ansicht in Desktop (1280 × 900) und Handy (390 × 844, `--mobile`) ansehen, dazu einmal dunkel
(`--do "eval=document.documentElement.dataset.thema='dunkel'"`). Zustand für einen Test vorbereiten: `--do "eval=localStorage.setItem('kruemelwerk.v1', JSON.stringify({ plan: [{ id: 'p1', rezept: 'zimtsterne', stueck: 100 }] }))" --do "goto=index.html#/einkauf"`.

### 4.9 Arbeitsregeln für Agenten

1. **Nur die eigenen Dateien** aus dem Auftrag anlegen und ändern. Tabu sind: `docs/index.html`, `docs/js/main.js`, `docs/js/kern/*`, `basis.css`,
   `bausteine.css`, `ansichten.css`, `docs/js/daten/zutaten.js`, `begriffe.js`, `preise.js`, die Rezeptdateien und alles, was einem anderen Auftrag gehört.
   Was dort fehlt (ein Symbol, ein Feld im Zustand, ein Baustein, eine Zutat), **nicht selbst nachtragen**, sondern im Abschlussbericht nennen und bis dahin
   mit dem Vorhandenen auskommen (Symbol: ein vorhandenes aus `ICON_NAMEN` nehmen).
2. Kein `git commit`, kein `git add`, keine Installation von Paketen, keine neuen Abhängigkeiten. Keine Dateien außerhalb des Projekts außer im
   eigenen Scratchpad-Unterordner (steht im Auftrag) – dorthin gehören Bildschirmfotos, Probeskripte, Notizen.
3. Rechenlogik ohne DOM gehört nach `docs/js/rechnen/` und bekommt Tests in `tools/tests/<name>.test.mjs` (Muster: `mengen.test.mjs`;
   Aufruf `node --test "tools/tests/*.test.mjs"`). Vor dem Abschluss müssen alle Tests und `node tools/pruefe-daten.mjs` grün sein.
4. Jede Ansicht im kopflosen Edge ansehen (Abschnitt 4.8): Desktop, Handy, dunkles Thema, einmal nur mit der Tastatur gedacht. Es darf **kein
   Konsolenfehler** aus dem eigenen Code kommen. Meldet `cdp.mjs` fehlende Dateien anderer Bereiche (noch nicht gebaute Bausteine), ist das in Ordnung.
5. Datenschutz: keine echten Namen, Adressen, Benutzernamen oder Pfade des Rechners in Dateien. Anfragen an fremde Dienste nur über `kern/extern.js`,
   in Tests gar nicht (Antworten nachbilden).
6. Ehrlich bleiben: Demo heißt Demo, Richtpreis heißt Richtpreis; nichts behaupten, was die App nicht tut.
7. **Abschlussbericht** (kurz, als Antwort): angelegte/geänderte Dateien · was geprüft wurde und mit welchem Ergebnis · was die Leitung nachtragen muss
   (Symbole, Felder in `STANDARD`, Verknüpfungen aus anderen Ansichten) · bekannte Schwächen und offene Punkte.

### 4.10 Eigene Rezepte

Routen: `#/eigene` (Übersicht mit Rezepten, eigenen Zutaten, Entwurf und „Rezept aus Datei einlesen“), `#/eigene/neu` (leer oder der laufende Entwurf),
`#/eigene/neu?vorlage=<id>` (ein eingebautes Rezept als Vorlage), `#/eigene/<id>` (bearbeiten). Eigene Kennungen beginnen mit `mein-` (`istEigeneId`).
`kern/eigene.js` hängt die fehlerfreien eigenen Rezepte hinter `REZEPTE`/`REZEPT` und die eigenen Zutaten in `ZUTATEN` – andere Ansichten behandeln sie
wie eingebaute. Nur Links für andere Geräte (Backplan-QR) lassen sie weg und sagen das, denn dort gibt es sie nicht.

- **Entwurf** (`eigene.entwurf`): `{ bearbeitet: '' | '<mein-id>', rezept, foto: 'bleibt'|'neu'|'weg', zeit }`; `rezept` hat die Form von `leeresRezept()`
  plus `mitOfen`, Zahlen stehen als Zahl oder als getippter Text. Alles, was aus Speicher, Datei oder Sicherung in die Maske kommt, läuft erst durch
  `entwurfKuerzen(roh)`: nur bekannte Felder, Texte auf `GRENZEN` gekürzt, falsche Typen verworfen – die Maske darf an keinem Rohwert abstürzen.
- **`rechnen/eigene.js`** (ohne DOM, mit Tests): `rezeptBereiten(roh)` → `{ rezept, fehler, hinweise }` (= `rezeptFertigen` + `rezeptPruefen(r, { streng: false })`
  aus `rechnen/pruefen.js`) · `zutatFertigen`, `zutatSaeubern` · `leeresRezept()`, `alsVorlage(rezept)`, `entwurfKuerzen` · `neueKennung(name, vergeben)` ·
  `eigeneZutatenVon(rezept)` · `zutatGleich(a, b)` · `zutatenUmbenennen(rezept, { alt: neu })` (Zeilenschlüssel `k` bleibt) · `dateiInhalt`/`dateiLesen`
  (Austauschformat `{ app: 'kruemelwerk', art: 'rezept', v: 1, rezept, zutaten, foto }`; Allergene aus einer Datei gelten nie als bestätigt) · `GRENZEN`.
- **`kern/eigene.js`**: `rezeptSpeichern(roh, foto?)` → `{ id, fehler, hinweise, speicherFehler?, listeVoll?, fotoFehler? }` · `rezeptLoeschen(id)` ·
  `rezeptVerdoppeln(id)` (wirft mit Text) · `zutatSpeichern(roh, id?, preis?)` → Kennung oder `''` (wirft bei vollem Speicher und gesperrter Einheit) ·
  `einheitGesperrt(id)` → Einheit, wenn die Zutat schon in einem Rezept steckt, sonst `''` · `zutatVerwendetIn(id)`, `zutatLoeschen(id)` ·
  `rezeptAusDatei(text)` → wie `rezeptSpeichern` plus `name`, `neueZutaten` und bei unvollständigem Rezept `roh`, `zutaten`, `foto` (legt dann nichts an) ·
  `entwurfAusDatei(erg)` macht daraus den Entwurf (wirft, wenn der Speicher nicht mitspielt) · `rezeptAlsDatei(id)`, `rezeptTeilen(id)` ·
  `eigeneListe()`, `eigenesRoh(id)`, `eigeneZutaten()`.
- **Fotos** liegen nicht im Zustand, sondern in IndexedDB (`kruemelwerk-bilder`, Lager `rezepte`, der Entwurf unter `ENTWURF`): `fotoVerkleinern(datei)` →
  `{ gross, klein }` (1200 × 900 und 600 × 450, JPEG ohne Kameradaten; über 40 Mio. Pixel nur per `createImageBitmap` mit `resizeWidth`, sonst ein
  verständlicher Fehler) · `fotoSchreiben`, `fotoLesen`, `fotoLoeschen`, `bildTag(id)`. Fotos erst schreiben, wenn der Zustand sicher steht.
  `fotosFuerSicherung({ klein })` → `{ fotos, fehlen }`: Die Sicherung nimmt große Fotos, wenn sie zu lang wird kleine, notfalls keine – und sagt, was drin ist.
- **Ehrlich speichern:** Rezept, Zutat und Entwurf werden nach `setzen` mit `sofortSchreiben()` festgeschrieben; klappt das nicht, gilt der alte Stand, und
  die Meldung sagt es („… ist nicht gespeichert – der Speicher dieses Browsers ist voll.“). Für den laufend gesicherten Entwurf genügt ein Hinweis.
- **Ehrlich rechnen:** Eigene Zutaten ohne bestätigte Allergene tragen `ohneAngaben`, ohne Nährwerte `ohneNaehr`. Dann nennt die Rezeptseite die Lücke,
  die Nährwerte gelten als zu niedrig, und `bewerten()` meldet beim Gesundheitsprofil „Angaben fehlen“ – nie „passt“.
- **Rezept-Bündel:** Die App lädt die eingebauten Rezepte aus `docs/js/daten/rezepte/alle.js`, das `node tools/erzeugen.mjs` aus den Einzeldateien `<id>.js`
  schreibt. Quelle bleiben die Einzeldateien; `alle.js` und `index.js` nie von Hand ändern.
- `textFuellen(text, rezept, kontext, markiere)` ruft `markiere(s, 'n')` für `{n:…}`: Diese Wörter stammen aus dem Text selbst und sind in schon maskiertem
  Text nicht noch einmal zu maskieren. Die gesperrten Einheiten im Zutaten-Dialog sind `disabled` (Ausnahme zu 4.7 Punkt 10: Der Fokus liegt auf der
  gewählten Einheit, der Grund steht mit Schloss daneben und hängt per `aria-describedby` an jeder Einheit).

### 4.11 Ernährungsweisen

Zehn Ernährungsweisen (Keto, Low Carb, Low Fat, High Protein, Vegetarisch, Vegan, Paleo, Mediterran, Low GI, Vollwert) sind Profile der Gruppe
`ernaehrung` in `daten/profile.js` – sie laufen durch dieselbe Regel-Engine wie Allergien und Unverträglichkeiten und lassen sich mit ihnen frei
kombinieren. Die Felder (`weise`, `kriterium`, `quelle`, `ziele`, `zielArten`, `ohneTausch`) erklärt der Dateikopf.

- **Einordnung nur aus Daten:** Merkmale der Zutaten (`ZUTATEN[].m`, `.w`, geschätzter `gi`) und Kennwerte des ganzen Rezepts (`kennwerte()`:
  Anteile an der Energie). Jede Ernährungsweise nennt ihr Kriterium und dessen Grundlage in der Ansicht. Schwellen stehen in `RICHTWERTE`.
- **Drei Auskünfte je Rezept:** `ursprung` (`geeignet` = passt, wie es im Rezept steht · `anpassen` = passt erst mit Tausch · `nein`), `stufe` und
  `unsicher`. Unsicher ist eine Einordnung, wenn sie auf einer Schätzung beruht (GI), knapp an der Schwelle liegt oder Angaben fehlen (eigene
  Zutaten) – dann heißt die Marke „unsicher“, nie „passt“.
- **Tausch:** Für Zahlen-Kriterien sucht `bewerten()` die kleinste Auswahl an Tauscharten (`zielArten`), mit der das Rezept das Kriterium erfüllt,
  und rechnet Nährwerte und Kennwerte mit den getauschten Zutaten neu. Getauscht wird nur, was das Rezept freigibt (`anpassung.<art>.ok`) und
  was zu allen eingeschalteten Profilen passt (bei Nussallergie keine Mandeln, bei Paleo kein Erythrit). Eigene Rezepte haben keine Freigaben –
  dort bleibt es beim Vorschlag „nicht erprobt“.
- **Zubereitung:** `schrittHinweise()` legt den Hinweis des Rezepts an den ersten Schritt mit der getauschten Zutat und wiederholt seine Sätze zum
  Ofen beim Backschritt. Nennen sie „N Grad kühler“, liefert `ofenAnpassung()` die Temperatur für den Ofen des Nutzers (größte Absenkung, nie die
  Summe; am Gasherd „eine halbe Stufe“). Sie steht auch beim Schritt, der den Ofen vorheizt (`{temp}`), im Rezeptkopf, im Backmodus, im
  Tagesablauf des Backplans und am Demo-Ofen – überall dieselbe Zahl. Die Schritt-Texte selbst bleiben beim Original und hängen
  „Getauscht: Statt … nimmst du …“ an.
- **Widersprüche:** `KONFLIKTE` (Regeln wie Keto × Low Fat, doppelte Schalter, Hinweise wie Zöliakie × Mandelmehl) und zusätzlich die Probe, ob
  überhaupt noch ein Rezept übrig bleibt (Art `leer`). Die Ansicht bietet an, einen der Schalter auszuschalten. **Eine Regel behauptet nur, was
  die Sammlung hält:** Seit es sehr eiweißreiche Sorten gibt, erfüllen einzelne Rezepte Keto und Low Fat zugleich – die Regel ist deshalb eine
  `spannung` („verträgt sich schlecht“), kein `widerspruch`. Ein Test prüft, dass zu keiner Regel der Art `widerspruch` ein Rezept passt.
- **Grenzen der Aussage:** Die Einordnung beschreibt das Gebäck, nicht den Menschen. Keine Sätze wie „geeignet bei …“, „gesünder“, „hilft beim
  Abnehmen“; der Test `ernaehrung.test.mjs` sucht in allen erzeugten Texten nach solchen Wörtern. Bei Zöliakie nennt die App bei gemahlenen
  Nüssen, Stärke, Mohn, Kokosblütenzucker und Hafer die mögliche Kreuzkontamination – auch wenn die Zutat erst durch einen Tausch ins Rezept kommt.
  Der Scanner prüft nur Allergene und sagt das, sobald ein Profil mehr verlangt.
- **Neue Ernährungsweise oder Tauschart:** Profil bzw. `TAUSCH`-Eintrag in `daten/profile.js`, bei einer neuen Art zusätzlich `ANPASSUNGEN` in
  `rechnen/pruefen.js` und die Freigaben je Rezept (`anpassung`), dann `node tools/erzeugen.mjs`, `node tools/pruefe-daten.mjs` und die Tests.
