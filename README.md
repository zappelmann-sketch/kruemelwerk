# Krümelwerk – Die Plätzchen-Werkstatt

Eine Web-App rund ums Plätzchenbacken an Weihnachten, gebaut für den Community-Contest „Ship It Adventure“ (Advent 2026, Aufgabe 3: Web-App zum Thema Kochen und Backen). Sie läuft im Browser, am Rechner und am Handy, ohne Installation, ohne Anmeldung und ohne Konto.

**[Zur App](https://zappelmann-sketch.github.io/kruemelwerk/)** · [Projektseite mit allen Abgabe-Punkten](https://zappelmann-sketch.github.io/kruemelwerk/projekt.html) · [KI-Nachweis](https://zappelmann-sketch.github.io/kruemelwerk/nachweis/protokoll.html)

![Startseite von Krümelwerk mit Suchfeld, Adventszähler und Rezeptkarten](docs/bilder/projekt/start.webp)

![Die App am Handy: Start, Rezept, Backmodus, Einkaufszettel und Wecker](abgabe/03-web-app/ergebnis/13-am-handy.jpg)

## Worum es geht

Du sagst, wie viele Plätzchen du backen willst – 20, 100 oder 1000 – und Krümelwerk rechnet alles andere aus: Zutaten in Gramm und in Küchenmaßen, Bleche, Zeiten, Nährwerte, Einkaufsliste und Kosten. Die Mengen stehen auch mitten in den Schritt-Texten immer passend zur gewählten Stückzahl, weil kein Rezept einen berechneten Wert enthält.

- **36 Rezepte aus 13 Ländern**: 21 deutsche Klassiker von Zimtsternen bis Elisenlebkuchen, dazu Vanillekipferl und Linzer Augen, Basler Brunsli, Cantuccini, Kourabiedes, Pepparkakor, Alfajores und andere. Jedes Rezept mit Foto, gewogenen Zutaten, Schritt für Schritt, Ruhe- und Kühlzeiten, Lagerung, Verpackung und einem Oma-Trick.
- **Mengenrechner**: jede Stückzahl von 1 bis 5000, mit gerundeten Eiern, Küchenmaßen (Esslöffel, Prise, Päckchen) und Blechzahl.
- **Backmodus**: ein Schritt je Bildschirm, große Schrift, Bildschirm bleibt wach, Wecker je Schritt, Vorlesen und Sprachbefehle („weiter“, „zurück“, „Wecker“).
- **Backwecker**: mehrere Wecker gleichzeitig, mit animierter Uhr, die bimmelt – auch wenn du gerade woanders in der App bist.
- **Backplan**: mehrere Sorten auf einen Tag verteilen, Ofenreihenfolge nach Temperatur, Tagesablauf mit Uhrzeiten, Backkalender für den Advent, Export als Kalenderdatei.
- **Einkaufsliste**: aus dem Backplan zusammengezählt, nach Regalen sortiert, mit Vorrat zum Abhaken, Richtpreisen für acht Handelsketten und Gesamtsumme. Zum Mitnehmen aufs Handy per QR-Code, Teilen, Kopieren oder als Textdatei.
- **Märkte in der Nähe** (Standort oder Adresse), **Barcode-Scanner** mit Produktdaten und **Liefer-Demo** mit Zeitfenster und Bezahlart – nichts wird wirklich bestellt.
- **Ofen und Ofenkamera**: Demo-Ofen mit Vorheizen und Programm; die Kamera des Handys beobachtet die Bräunung und meldet sich, wenn die Plätzchen so weit sind.
- **Gesundheit**: Nährwerte je Stück und je 100 g, Broteinheiten, Allergene nach LMIV, 17 Profile (Diabetes, Zöliakie, Laktose, Nüsse, vegan …) mit Hinweisen und Tauschvorschlägen. Das sind Informationen, keine medizinische Beratung.
- **Familien-Bestellservice**: Die Familie wünscht sich Sorten per Link, die Wünsche landen im Backplan.
- **Backtagebuch** mit Notizen, Bewertungen und Orden.
- **Krümel**, das Maskottchen, führt durch die App, gibt Tipps und kennt ein paar Easter Eggs.

## Barrierefreiheit

Ziel ist WCAG 2.2, Stufe AA. Die App lässt sich vollständig mit der Tastatur bedienen (Kürzel mit `?` anzeigen), hat einen sichtbaren Fokus, Sprunglink, Landmarks und Live-Ansagen. Es gibt drei Themen (hell, dunkel, kontrastreich), Schriftgröße bis 160 %, eine gut lesbare Schrift, größere Knöpfe, reduzierte Bewegung und eine Vorlesefunktion. Trefferflächen sind mindestens 44 × 44 Pixel groß. Geprüft wurde jede Ansicht mit axe-core in sechs Varianten (siehe „Prüfen“); die Erklärung mit den bekannten Grenzen steht in der App unter „Barrierefreiheit“.

## Datenschutz

Alles, was du eingibst, bleibt in deinem Browser (`localStorage`). Es gibt keine Konten, keine Cookies, keine Tracker und keine Werbung. Dienste außerhalb werden erst nach deiner ausdrücklichen Zustimmung gefragt, jeder einzeln: Adresssuche (Photon), Marktsuche (Overpass/OpenStreetMap), Produktdaten (Open Food Facts, Open Prices) und Online-Stimmen des Browsers. Der Standort wird vor der Marktsuche auf etwa 100 Meter gerundet. Die Datenschutzerklärung steht in der App.

## Lokal starten

Die App besteht aus ES-Modulen und braucht deshalb einen Webserver (ein Doppelklick auf `index.html` genügt nicht). Es gibt keinen Build-Schritt.

```
web-starten.bat                       Windows: startet den Server und öffnet die App
node tools/server.mjs --port 8080     alle Systeme
```

## Aufbau

```
docs/                 die App, so wie GitHub Pages sie ausliefert
  index.html          Einstieg, Vorspann       projekt.html   Projektseite zur Abgabe
  js/kern/            Zustand, Vorlagen, Router, Einstellungen, Symbole
  js/daten/           Zutaten, Rezepte (eine Datei je Rezept), Preise, Profile, Bildnachweise
  js/rechnen/         Rechenkern ohne DOM: Mengen, Nährwerte, Eignung, Einkauf, Kosten, Backplan
  js/ansichten/       eine Datei je Seite der App
  js/teile/           Wecker, Krümel, Vorlesen, Tastenkürzel, QR-Code
  css/                Design-Tokens, Bausteine, je Ansicht eine Datei
  nachweis/           KI-Nachweis (erster Prompt, Zahlen der Sitzung)
tools/                Prüfer für die Rezepte, Tests, Rundgang im kopflosen Browser, Protokoll-Erzeuger, Webserver
konzept/handbuch.md   das Handbuch, nach dem Leitung und Agenten gebaut haben
abgabe/03-web-app/    Unterlagen für den Abgabe-Post
```

## Prüfen

```
node tools/pruefe-daten.mjs             alle Rezepte: Felder, Platzhalter, Teigbilanz
node --test "tools/tests/*.test.mjs"    über 770 Tests des Rechenkerns
node tools/rundgang.mjs                 jede Ansicht in sechs Varianten: Konsole, fehlende Dateien, axe (WCAG 2.2 AA), Trefferflächen
node tools/tastatur.mjs                 Sprunglink, Tastenkürzel, Dialoge
```

`rundgang.mjs` und `tastatur.mjs` steuern Microsoft Edge kopflos über das DevTools-Protokoll und brauchen den lokalen Server auf Port 8080.

## So ist es entstanden

Die App wurde mit Claude Code gebaut. Der Nutzer hat mit einem gesprochenen Prompt die Richtung vorgegeben; Claude Fable 5.2 hat als Leitung das Fundament, den Rechenkern und das Handbuch geschrieben und für Recherche, Rezepte, einzelne Ansichten und das Code-Review Agenten eingesetzt (Claude Sonnet 5.5 und Claude Opus 5.5, nie mehr als vier gleichzeitig). Geprüft wurde durchgehend im kopflosen Edge.

- [Der erste Prompt im Wortlaut](abgabe/03-web-app/prompts.md)
- [Verbrauch und rechnerische Kosten](abgabe/03-web-app/kosten.md)
- [KI-Nachweis](https://zappelmann-sketch.github.io/kruemelwerk/nachweis/protokoll.html) mit dem ersten Prompt, den Zahlen der Sitzung und den Agenten (Quelle: `docs/nachweis/protokoll.html`, erzeugt mit `node tools/protokoll.mjs`)

## Abgabe

Alles für den Abgabe-Post steht in [abgabe/03-web-app](abgabe/03-web-app/README.md): Ergebnis, KI-Nachweis, Werkzeuge, Vorgehen und der Text für Discord.

## Lizenzen und Quellen

- Symbole: [Lucide](https://lucide.dev), ISC-Lizenz (`docs/vendor/LUCIDE-LICENSE.txt`), dazu eigene Küchen-Symbole
- QR-Code: qrcode-generator von Kazuhiko Arase, MIT-Lizenz (`docs/vendor/QRCODE-LICENSE.txt`)
- Schriften Fraunces, Inter und Atkinson Hyperlegible: SIL Open Font License 1.1 (`docs/fonts/`)
- Fotos: frei lizenzierte Bilder, überwiegend von Wikimedia Commons; Urheber und Lizenz jedes Bildes stehen in der App unter „Bildnachweise“ und in `docs/js/daten/bildnachweise.js`
- Nur zum Prüfen, nicht Teil der App: axe-core von Deque Systems, Mozilla Public License 2.0 (`tools/vendor/axe.min.js`)
- Preise sind Richtpreise aus eigener Recherche und keine Tagespreise der genannten Händler.
