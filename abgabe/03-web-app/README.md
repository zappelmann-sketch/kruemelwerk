# Abgabe Aufgabe 3 – Web-App, Thema Kochen und Backen an Weihnachten

Contest „Ship It Adventure“, Advent 2026. Abgabe bis Mittwoch, 16.12.2026, 23:59 Uhr. Voting bis Samstag, 19.12.2026, 20:00 Uhr.

Der Abgabe-Post braucht zwingend ein Ergebnis und einen KI-Nachweis. Beides steht hier, dazu freiwillig Werkzeuge und Vorgehen.

## Pflicht 1 – Ergebnis

**Krümelwerk – Die Plätzchen-Werkstatt**: 143 Weihnachtsplätzchen aus 32 Ländern, aufs Gramm genau umgerechnet auf jede Stückzahl von 1 bis 5000 – und eine Eingabemaske für eigene Rezepte, die danach überall in der App mitrechnen. Mit Schritt-für-Schritt-Backmodus, Backwecker, Backplan, Einkaufszettel mit Richtpreisen, Märkten in der Nähe, Barcode-Scanner, Ofenkamera, Gesundheitsprofilen samt zehn Ernährungsweisen (von Keto bis vegan, mit Ersatzzutaten, neu gerechneten Nährwerten und angepassten Schritten), Bestellservice für die Familie und dem Maskottchen Krümel. Läuft im Browser am Rechner, auf dem iPhone und auf Android – ohne Installation, ohne Konto.

- App: https://zappelmann-sketch.github.io/kruemelwerk/
- Quelltext: https://github.com/zappelmann-sketch/kruemelwerk
- Projektseite mit allen Punkten: https://zappelmann-sketch.github.io/kruemelwerk/projekt.html
- Bilder für den Discord-Post liegen direkt in diesem Ordner: [discord-bild-1-app.jpg](discord-bild-1-app.jpg) (Startseite) und [discord-bild-2-ki-nachweis.jpg](discord-bild-2-ki-nachweis.jpg) (KI-Nachweis)
- Weitere Bilder: Ordner [ergebnis](ergebnis/) – Startseite (`01`), Rezept mit Mengenrechner (`02`), Backmodus (`03`), Backplan und Tagesablauf (`04`, `05`), Einkaufszettel und Liefer-Demo (`06`, `07`), Wecker, Ofen und Ofenkamera (`08`, `09`), Gesundheitsprofil (`10`), Familie (`11`), Einstellungen (`12`), die App am Handy (`13`), eigene Rezepte mit Eingabemaske (`14`, `15`), die Sammlung mit 143 Sorten (`16`) und die Ernährungsweisen: ein Rezept mit Anpassung, eine Auswahl, zu der kein Rezept passt, und die Sorten, die von Haus aus zu High Protein passen (`17`, `18`, `19`)

## Pflicht 2 – KI-Nachweis

- KI-Nachweis mit dem ersten Prompt im Wortlaut, den Zahlen der ganzen Arbeit und allen Agenten: https://zappelmann-sketch.github.io/kruemelwerk/nachweis/protokoll.html
- Dasselbe als Bild für den Post: [discord-bild-2-ki-nachweis.jpg](discord-bild-2-ki-nachweis.jpg); die Tabelle der Agenten als Bild: [ki-nachweis/agenten.jpg](ki-nachweis/agenten.jpg)
- Der erste Prompt im Wortlaut: [prompts.md](prompts.md)
- Verbrauch und rechnerische Kosten: [kosten.md](kosten.md)
- Zweite KI: 61 Rezeptbilder stammen von ChatGPT (OpenAI), erzeugt in zwei Aufträgen (19 und 42 Bilder). Dessen eigene Auswertungen mit Modell, Anfragen, Token und Kosten: [ki-nachweis/chatgpt-plaetzchenbilder.md](ki-nachweis/chatgpt-plaetzchenbilder.md) (erster Auftrag) und [ki-nachweis/chatgpt-plaetzchenbilder-2.md](ki-nachweis/chatgpt-plaetzchenbilder-2.md) (zweiter Auftrag); dieselben Zahlen stehen im KI-Nachweis und auf der Projektseite

## Freiwillig – Werkzeuge

- Claude Code in VS Code, Modell Claude Fable 5.2 als Leitung
- 54 Agenten, nie mehr als vier gleichzeitig: Claude Sonnet 5.5 für Recherche, Bildsuche, Tests und Rechtstexte, Claude Opus 5.5 für Rezepte, Lektorat, Ansichten, die Code-Reviews und die backtechnische Beurteilung der Ersatzzutaten
- ChatGPT (OpenAI, Desktop-App mit Codex; Modell GPT-6.2 Sol und der eingebaute Bildgenerator) für 61 Rezeptbilder
- reines HTML, CSS und JavaScript als ES-Module – kein Framework, kein Build-Schritt; als einzige Bibliothek ein QR-Code-Generator
- Node.js und Microsoft Edge im kopflosen Betrieb für die automatischen Prüfungen, axe-core für die Barriere-Prüfung
- GitHub Pages zum Ausliefern

## Freiwillig – Vorgehen

Ein einziger eingesprochener Prompt hat die Richtung vorgegeben, ein kurzer Nachtrag hat Agenten erlaubt. Die KI hat zuerst recherchieren lassen (frei lizenzierte Fotos ohne Menschen, Richtpreise, Nährwerte und Allergene, Liefer- und Ofendienste), dann als Leitung das Fundament, den Rechenkern und ein Handbuch geschrieben. Drei Agenten haben nach dem Handbuch je zwölf Rezepte geschrieben, zwei Lektorate haben gegengelesen, und ein Prüfer rechnet bei jedem Rezept die Teigbilanz nach. Die Ansichten entstanden parallel bei der Leitung und bei Agenten. Zum Schluss haben vier Agenten den ganzen Code gegengelesen und mehrere Dutzend Fehler behoben; danach lief jede Ansicht im kopflosen Edge durch sechs Varianten (Desktop, Handy, dunkel, Kontrast, Schrift 160 %, 320 Pixel), bis es keinen Befund mehr gab.

Ein zweiter Auftrag kam am Tag danach: eigene Rezepte über eine Eingabemaske und 101 statt 36 Sorten. Sechs Agenten haben 65 weitere Rezepte geschrieben, zwei haben sie gegengelesen, zwei haben Fotos gesucht. Für 19 Sorten gab es kein frei lizenziertes Foto ohne Menschen und Marken. Die KI ließ dafür zuerst Zeichnungen anfertigen; der Nutzer lehnte sie ab, weil er nur realistische Bilder will. Daraufhin schrieb die KI eine Auftragsdatei mit einem Bildprompt je Sorte, und ChatGPT erzeugte die 19 Bilder; in der App sind sie als „KI-Bild“ gekennzeichnet. Die Eingabemaske hat ein Agent nach einem Vertrag der Leitung gebaut; ein Review fand 23 Schwachstellen (vor allem: Die App darf nie „passt“ sagen, wenn ihr Angaben fehlen), die behoben und mit Tests abgesichert sind.

Beim Test am Handy meldete der Nutzer, die Marktsuche zeige nur „Der Kartendienst ist gerade überlastet“. Die kostenlose Overpass-API war voll, und die App kannte keinen zweiten Weg. Jetzt springt eine Ersatzsuche ein, sobald Overpass ausfällt oder länger als 2,5 Sekunden braucht (Photon für die Märkte, Nominatim für die Öffnungszeiten); der Standort wird zuerst genau über GPS bestimmt, sonst grob über WLAN und Funkzelle.

Ein dritter Auftrag kam als ausformulierte Anforderung: das Gesundheitsprofil um zehn Ernährungsweisen erweitern (Keto, Low Carb, Low Fat, High Protein, vegetarisch, vegan, Paleo, mediterran, Low GI, Vollwert) – mit Mehrfachauswahl, automatischer Einordnung aller Rezepte, Ersatzzutaten samt Mengen und Schritten, neu gerechneten Nährwerten und der Erkennung widersprüchlicher Kombinationen. Die KI hat zuerst die vorhandene Regel-Engine gelesen und die Ernährungsweisen als weitere Profile hineingebaut, statt etwas Zweites danebenzustellen. Jede Ernährungsweise hat ein festes, in der App nachlesbares Kriterium mit Grundlage (zum Beispiel Keto: höchstens 10 % der Energie aus verwertbaren Kohlenhydraten). Vier Agenten haben für alle 101 Rezepte beurteilt, welcher Ersatz backtechnisch trägt – gemahlene Mandeln statt Mehl, Vollkornmehl, Kokosblütenzucker, Olivenöl – und was sich dann an Teig, Form und Ofen ändert; wo es nicht trägt, bleibt das Rezept bei „passt nicht“. Die App unterscheidet „passt von Haus aus“ von „passt mit Anpassung“, kennzeichnet Schätzungen (der glykämische Index eines Gebäcks lässt sich nur schätzen) als unsicher, behauptet nichts über Erkrankungen und weist bei Zöliakie auf Kreuzkontamination hin. Verlangt ein Tausch eine niedrigere Backtemperatur, steht dieselbe Zahl im Rezept, im Backmodus, im Tagesablauf und am Demo-Ofen. Ein Übersetzungssystem gibt es in der App nicht – sie ist durchgehend deutsch –, deshalb gab es dort nichts zu integrieren.

Ein vierter Auftrag kam noch am selben Abend: Zu jeder Ernährungsweise sollen mindestens zehn Rezepte von Haus aus passen – für Keto, High Protein, Paleo und Vollwert gab es kein einziges, insgesamt fehlten 66 Plätze. Vier Agenten haben Sorten vorgeschlagen; weil sie dabei keine Webseite wirklich abgerufen hatten, hat eine zweite Runde zu jeder Sorte veröffentlichte Rezepte abgerufen und Mengen, Temperatur und Backzeit abgeglichen. Vier Agenten haben die 42 Rezepte geschrieben, zwei haben sie gegengelesen. 34 Rezepte stützen sich auf eine abgerufene Quelle, 8 sind eigene Ausarbeitungen – beides steht je Rezept in [ki-nachweis/rezeptquellen.md](ki-nachweis/rezeptquellen.md). Ob ein Rezept eine Ernährungsweise erfüllt, rechnet weiter allein die App aus Zutaten und Nährwerten; ein Test hält fest, dass jede Ernährungsweise mindestens zehn sicher passende Rezepte hat. Seit es sehr eiweißreiche Sorten gibt, erfüllen einzelne Plätzchen sogar Keto und Low Fat zugleich – die App nennt diese Kombination deshalb nicht mehr „Widerspruch“, sondern „verträgt sich schlecht“. Die 42 Bilder hat wieder ChatGPT nach einer Auftragsdatei erzeugt. Keines der neuen Rezepte wurde probegebacken.

Der Nutzer hatte ein Budget je Fünf-Stunden-Fenster vorgegeben. Die KI hat ihren Verbrauch selbst gemessen, rechtzeitig pausiert und sich per Wecker für das nächste Fenster selbst geweckt.

Stand der Prüfung: 1.877 Tests des Rechenkerns grün, 143 Rezepte ohne Fehler im Prüfer, 246 Seitenaufrufe ohne Befund (41 Adressen in sechs Darstellungen, mit axe-core, WCAG 2.2 AA), dazu ein zweiter Durchgang mit eingeschalteten Ernährungsweisen – er fand einen alten Kontrastfehler bei abgehakten Zeilen auf dem Einkaufszettel, der behoben ist –, Tastaturprüfung ohne Befund, die Marktsuche in 17 Fällen mit nachgestelltem Standort und gezielt gestörten Diensten ohne Befund. Nicht automatisch prüfbar sind Kamera, der Standort eines echten Geräts, Vorlesen, Ton und Sprachbefehle – die brauchen ein echtes Gerät.

## Vor dem Posten prüfen

1. Das Repo ist öffentlich und GitHub Pages ist eingeschaltet (Quelle: Branch `main`, Ordner `/docs`).
2. Der App-Link öffnet sich am Handy und am Rechner.
3. Der Post enthält den App-Link (Ergebnis) und den Link zum KI-Nachweis oder das Nachweis-Bild.

Der fertige Text für Discord steht in [discord-post.md](discord-post.md).
