# KI-Nachweis für die Krümelwerk-Plätzchenbilder – zweiter Auftrag

Der Bildauftrag lief vom **14. Dezember 2026, 22:58 Uhr**, bis zur letzten protokollierten Modellanfrage der Bildprüfung am **15. Dezember 2026, 03:46 Uhr** (MEZ). Die Messung umfasst Recherche, Erzeugung, Wiederholungen und Dateiprüfung. Das Auslesen der Nutzungsdaten, das Schreiben dieses Nachweises und die anschließende Abschlussnachricht liegen hinter dem Messstichtag.

## Verwendete Modelle

**GPT‑6.2 Sol** (`gpt-6.2-sol`) steuerte den Auftrag. Die Kennung stammt aus dem lokalen Codex-Sitzungsprotokoll. Die Bilder entstanden mit dem integrierten Codex-Bildgenerator. OpenAI dokumentiert Images 2.6 als verfügbare Modellfamilie. Die tatsächlich eingesetzte Variante ist im Sitzungsprotokoll nicht ausgewiesen. [OpenAI-Ankündigung zu Images 2.6](https://openai.com/index/introducing-images-2-6/)

## Ermittelte Kennzahlen

| Nr. | Kennzahl | Ergebnis |
|---:|---|---|
| 1 | Eingaben des Nutzers | **1** Arbeitsauftrag mit Anhang. |
| 2 | Agenten | **1 Hauptagent, 0 Unteragenten**. |
| 3 | Anfragen an die KI | **158** auf der beobachtbaren Ebene. **75** GPT‑6.2-Sol-Modellantworten mit Verbrauchseintrag und **83** Aufrufe des Bildgenerators, davon **42 Erstversuche** und **41 Wiederholungen**. |
| 4 | Werkzeugaufrufe | **75 direkte Aufrufe** (6 Ausführungen, 69 Warteaufrufe). Einschließlich der 131 darin ausgeführten Aufrufe waren es **206 insgesamt**. Darin enthalten sind 83 Bildaufrufe, 46 Shell-Aufrufe, 1 Webrecherche und 1 Fortschrittsüberschrift. Die 83 Bildaufrufe erscheinen auch in Zeile 3. |
| 5 | Geschriebene Token | **0,003807 Mio. Ausgabe-Token** (3.807, darunter 181 Reasoning-Token). **16,168003 Mio. Eingabe-Token**, davon **15,869947 Mio.** aus dem Cache (98,16 %). Zusammen **16,171810 Mio. Token**. Tokenverbrauch des Bildgenerators: nicht ausgewiesen. |
| 6 | Rechnerische API-Kosten | **2,6498333 US-$** für GPT‑6.2 Sol zum öffentlichen API-Standardtarif. Bildkosten und Gesamtkosten: nicht ausgewiesen. |

## API-Vergleichsrechnung

| Tokenart | Anzahl | Standardtarif je Mio. Token | Rechnerische Kosten |
|---|---:|---:|---:|
| Eingabe außerhalb des Caches, kurzer Kontext | 259.912 | 2,00 US-$ | 0,5198240 US-$ |
| Eingabe aus dem Cache, kurzer Kontext | 12.382.361 | 0,10 US-$ | 1,2382361 US-$ |
| Ausgabe, kurzer Kontext | 3.085 | 10,00 US-$ | 0,0308500 US-$ |
| Eingabe außerhalb des Caches, langer Kontext | 38.144 | 4,00 US-$ | 0,1525760 US-$ |
| Eingabe aus dem Cache, langer Kontext | 3.487.586 | 0,20 US-$ | 0,6975172 US-$ |
| Ausgabe, langer Kontext | 722 | 15,00 US-$ | 0,0108300 US-$ |
| **Summe** | **16.171.810** | | **2,6498333 US-$** |

Die Rechnung basiert auf den Verbrauchseinträgen von GPT‑6.2 Sol im lokalen Codex-Sitzungsprotokoll. Bei 12 Anfragen mit mehr als 272.000 Eingabe-Token greift der höhere Standardtarif für den gesamten jeweiligen Aufruf. Der Bildgenerator weist keine abrechenbaren Token und keine Qualitätsstufe aus. [GPT‑6.2 Sol API-Tarif](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [OpenAI-Bildtarife](https://developers.openai.com/api/docs/pricing#images)

## Bilddateien

Alle 42 Bildkennungen haben eine Rezeptdatei im Projekt. Die 42 neuen Dateien wurden als unterschiedliche PNGs mit je 1536 × 1024 Pixeln geprüft. Die Motive folgen den Bildprompts des Auftrags. Bei mehreren Motiven fällt der Zuschnittrand trotz Wiederholung zu knapp aus. Einzelne Stückzahlen weichen ab oder sind bei gestapelten und halbierten Stücken nicht eindeutig abzählbar. Das Russisch Brot zeigt lose Gebäckbuchstaben ohne Wort.

| Nr. | Dateiname | Sorte |
|---:|---|---|
| 1 | `sesam-mohn-eiweisstaler.png` | Sesam-Mohn-Eiweißtaler |
| 2 | `mandel-eiweiss-makronen.png` | Mandel-Eiweiß-Makronen |
| 3 | `protein-zimtkugeln.png` | Protein-Zimtkugeln (ohne Backen) |
| 4 | `quark-lebkuchenkugeln.png` | Quark-Lebkuchenkugeln (ohne Backen) |
| 5 | `quark-kokos-baellchen.png` | Quark-Kokos-Bällchen (ohne Backen) |
| 6 | `protein-mandelplaetzchen.png` | Protein-Mandelplätzchen |
| 7 | `protein-haferflocken-cookies.png` | Protein-Haferflocken-Cookies |
| 8 | `schoko-protein-taler.png` | Schoko-Protein-Taler |
| 9 | `quark-zitronen-taler.png` | Quark-Zitronen-Taler |
| 10 | `erdnuss-protein-cookies.png` | Erdnuss-Protein-Cookies |
| 11 | `protein-lebkuchenstangen.png` | Protein-Lebkuchenstangen |
| 12 | `mandel-honig-makronen.png` | Mandel-Honig-Makronen |
| 13 | `kokos-dattel-konfekt.png` | Kokos-Dattel-Konfekt (ohne Backen) |
| 14 | `dattel-walnuss-kugeln.png` | Dattel-Walnuss-Kugeln (ohne Backen) |
| 15 | `lebkuchen-dattelkugeln.png` | Lebkuchen-Dattelkugeln (ohne Backen) |
| 16 | `mandel-ahorn-taler.png` | Mandel-Ahorn-Taler |
| 17 | `haselnuss-kakao-trueffel.png` | Haselnuss-Kakao-Trüffel (ohne Backen) |
| 18 | `feigen-pistazien-konfekt.png` | Feigen-Pistazien-Konfekt (ohne Backen) |
| 19 | `pekannuss-haeufchen.png` | Pekannuss-Häufchen |
| 20 | `aprikosen-mandel-schnitten.png` | Aprikosen-Mandel-Schnitten |
| 21 | `schoko-walnuss-kekse.png` | Schoko-Walnuss-Kekse |
| 22 | `aprikosen-mandel-kugeln.png` | Aprikosen-Mandel-Kugeln (ohne Backen) |
| 23 | `mandel-schneekugeln.png` | Mandel-Schneekugeln |
| 24 | `haselnuss-taler.png` | Haselnuss-Taler |
| 25 | `kakao-trueffelkugeln.png` | Kakao-Trüffelkugeln (ohne Backen) |
| 26 | `walnuss-zimt-kugeln.png` | Walnuss-Zimt-Kugeln |
| 27 | `mohn-mandel-taler.png` | Mohn-Mandel-Taler |
| 28 | `zitronen-mandel-plaetzchen.png` | Zitronen-Mandel-Plätzchen |
| 29 | `lebkuchen-gewuerzbaellchen.png` | Lebkuchen-Gewürzbällchen |
| 30 | `kokos-tannenbaeumchen.png` | Kokos-Frischkäse-Tannenbäumchen (ohne Backen) |
| 31 | `pekan-butterkekse.png` | Pekan-Butterkekse |
| 32 | `kakao-mandel-taler.png` | Kakao-Mandel-Taler |
| 33 | `vollkorn-honigtaler.png` | Vollkorn-Honigtaler |
| 34 | `vollkorn-gewuerzschnitten.png` | Vollkorn-Gewürzschnitten |
| 35 | `vollkorn-fruechtebrot-schnitten.png` | Vollkorn-Früchtebrot-Schnitten |
| 36 | `vollkorn-aprikosenkissen.png` | Vollkorn-Aprikosenkissen |
| 37 | `koulourakia-nistisima.png` | Koulourakia Nistisima (Griechenland) |
| 38 | `tahin-sesam-kekse.png` | Tahin-Sesam-Kekse (Libanon) |
| 39 | `chinesische-erdnusskekse.png` | Chinesische Erdnusskekse (China) |
| 40 | `roscos-de-vino.png` | Roscos de Vino (Spanien, Andalusien) |
| 41 | `russisch-brot.png` | Russisch Brot (Deutschland, Dresden) – Sonderfall |
| 42 | `savoiardi.png` | Savoiardi – Löffelbiskuits (Italien, Piemont) |
