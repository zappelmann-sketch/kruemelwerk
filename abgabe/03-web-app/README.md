# Abgabe Aufgabe 3 – Web-App, Thema Kochen und Backen an Weihnachten

Contest „Ship It Adventure“, Advent 2026. Abgabe bis Mittwoch, 16.12.2026, 23:59 Uhr. Voting bis Samstag, 19.12.2026, 20:00 Uhr.

Der Abgabe-Post braucht zwingend ein Ergebnis und einen KI-Nachweis. Beides steht hier, dazu freiwillig Werkzeuge und Vorgehen.

## Pflicht 1 – Ergebnis

**Krümelwerk – Die Plätzchen-Werkstatt**: 36 Weihnachtsplätzchen aus 13 Ländern, aufs Gramm genau umgerechnet auf jede Stückzahl von 1 bis 5000. Mit Schritt-für-Schritt-Backmodus, Backwecker, Backplan, Einkaufszettel mit Richtpreisen, Märkten in der Nähe, Barcode-Scanner, Ofenkamera, Gesundheitsprofilen, Bestellservice für die Familie und dem Maskottchen Krümel. Läuft im Browser am Rechner, auf dem iPhone und auf Android – ohne Installation, ohne Konto.

- App: https://zappelmann-sketch.github.io/kruemelwerk/
- Quelltext: https://github.com/zappelmann-sketch/kruemelwerk
- Projektseite mit allen Punkten: https://zappelmann-sketch.github.io/kruemelwerk/projekt.html
- Bilder für den Discord-Post liegen direkt in diesem Ordner: [discord-bild-1-app.jpg](discord-bild-1-app.jpg) (Startseite) und [discord-bild-2-ki-nachweis.jpg](discord-bild-2-ki-nachweis.jpg) (KI-Nachweis)
- Weitere Bilder: Ordner [ergebnis](ergebnis/) – Startseite (`01`), Rezept mit Mengenrechner (`02`), Backmodus (`03`), Backplan und Tagesablauf (`04`, `05`), Einkaufszettel und Liefer-Demo (`06`, `07`), Wecker, Ofen und Ofenkamera (`08`, `09`), Gesundheitsprofil (`10`), Familie (`11`), Einstellungen (`12`) und die App am Handy (`13`)

## Pflicht 2 – KI-Nachweis

- KI-Nachweis mit dem ersten Prompt im Wortlaut, den Zahlen der ganzen Arbeit und allen Agenten: https://zappelmann-sketch.github.io/kruemelwerk/nachweis/protokoll.html
- Dasselbe als Bild für den Post: [discord-bild-2-ki-nachweis.jpg](discord-bild-2-ki-nachweis.jpg); die Tabelle der Agenten als Bild: [ki-nachweis/agenten.jpg](ki-nachweis/agenten.jpg)
- Der erste Prompt im Wortlaut: [prompts.md](prompts.md)
- Verbrauch und rechnerische Kosten: [kosten.md](kosten.md)

## Freiwillig – Werkzeuge

- Claude Code in VS Code, Modell Claude Fable 5.2 als Leitung
- 22 Agenten, nie mehr als vier gleichzeitig: Claude Sonnet 5.5 für Recherche, Lektorat, Tests und Rechtstexte, Claude Opus 5.5 für Rezepte, Ansichten und das Code-Review
- reines HTML, CSS und JavaScript als ES-Module – kein Framework, kein Build-Schritt; als einzige Bibliothek ein QR-Code-Generator
- Node.js und Microsoft Edge im kopflosen Betrieb für die automatischen Prüfungen, axe-core für die Barriere-Prüfung
- GitHub Pages zum Ausliefern

## Freiwillig – Vorgehen

Ein einziger eingesprochener Prompt hat die Richtung vorgegeben, ein kurzer Nachtrag hat Agenten erlaubt. Die KI hat zuerst recherchieren lassen (frei lizenzierte Fotos ohne Menschen, Richtpreise, Nährwerte und Allergene, Liefer- und Ofendienste), dann als Leitung das Fundament, den Rechenkern und ein Handbuch geschrieben. Drei Agenten haben nach dem Handbuch je zwölf Rezepte geschrieben, zwei Lektorate haben gegengelesen, und ein Prüfer rechnet bei jedem Rezept die Teigbilanz nach. Die Ansichten entstanden parallel bei der Leitung und bei Agenten. Zum Schluss haben vier Agenten den ganzen Code gegengelesen und mehrere Dutzend Fehler behoben; danach lief jede Ansicht im kopflosen Edge durch sechs Varianten (Desktop, Handy, dunkel, Kontrast, Schrift 160 %, 320 Pixel), bis es keinen Befund mehr gab.

Der Nutzer hatte ein Budget je Fünf-Stunden-Fenster vorgegeben. Die KI hat ihren Verbrauch selbst gemessen, rechtzeitig pausiert und sich per Wecker für das nächste Fenster selbst geweckt.

Stand der Prüfung: 773 Tests des Rechenkerns grün, 36 Rezepte ohne Fehler im Prüfer, 168 Seitenaufrufe ohne Befund (mit axe-core, WCAG 2.2 AA), Tastaturprüfung ohne Befund. Nicht automatisch prüfbar sind Kamera, Standort, Vorlesen, Ton und Sprachbefehle – die brauchen ein echtes Gerät.

## Vor dem Posten prüfen

1. Das Repo ist öffentlich und GitHub Pages ist eingeschaltet (Quelle: Branch `main`, Ordner `/docs`).
2. Der App-Link öffnet sich am Handy und am Rechner.
3. Der Post enthält den App-Link (Ergebnis) und den Link zum KI-Nachweis oder das Nachweis-Bild.

Der fertige Text für Discord steht in [discord-post.md](discord-post.md).
