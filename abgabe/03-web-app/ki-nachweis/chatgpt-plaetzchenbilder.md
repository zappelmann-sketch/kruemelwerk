# KI-Nachweis für die Krümelwerk-Plätzchenbilder

Die Auswertung umfasst den Bildauftrag vom **14. Dezember 2026** vom Eingang des Auftrags bis zur Abschlussantwort einschließlich Bildprüfung und Wiederholungen. Die spätere Auswertung der Nutzungsdaten liegt außerhalb dieses Zeitraums.

## Verwendete Modelle

**GPT‑6.2 Sol** (`gpt-6.2-sol`) bearbeitete den Auftrag, steuerte die Werkzeuge und prüfte die Bilder. Die Modellkennung steht im lokalen Codex-Sitzungsprotokoll.

Die Bilder entstanden mit dem integrierten Codex-Bildgenerator (`image_gen`). OpenAI dokumentiert **Images 2.6** als die zu diesem Zeitpunkt in Codex verfügbare Modellfamilie. Die genaue Variante für diese Aufrufe ist im Sitzungsprotokoll nicht ausgewiesen. [OpenAI-Ankündigung zu Images 2.6](https://openai.com/index/introducing-images-2-6/)

## Ermittelte Kennzahlen

| Nr. | Kennzahl | Ergebnis |
|---:|---|---|
| 1 | Eingaben des Nutzers | **1 Arbeitsauftrag mit Anhang**. Einschließlich der zuvor übermittelten Projektanweisungen aus `AGENTS.md` waren es **2 Nutzereingaben** im Protokoll. |
| 2 | Agenten | **1 Hauptagent, 0 Unteragenten**. |
| 3 | Anfragen an die KI | **81** auf der protokollierten Ebene. Davon **46 Modellanfragen** an GPT‑6.2 Sol und **35 Aufrufe des Bildgenerators**. Die Bildaufrufe umfassen **19 Erstversuche und 16 Wiederholungen**. |
| 4 | Werkzeugaufrufe | **45 direkte Aufrufe** durch Codex, davon 7 Ausführungen und 38 Warteaufrufe. Einschließlich der 59 innerhalb dieser Ausführungen aufgerufenen Werkzeuge waren es **104 insgesamt**. Darin enthalten sind die 35 Bildaufrufe, 23 Shell-Aufrufe und 1 Aufruf zur Fortschrittsüberschrift. Die Bildaufrufe erscheinen sowohl hier als auch unter Nr. 3. |
| 5 | Geschriebene Token | **0,003767 Mio. Ausgabe-Token** von GPT‑6.2 Sol, einschließlich 205 Reasoning-Token. Eingabe und Ausgabe zusammen ergaben **3,406699 Mio. Token**, davon **3,263104 Mio.** aus dem Eingabecache. Der Tokenverbrauch des Bildgenerators ist im lokalen Protokoll nicht ausgewiesen. |
| 6 | Rechnerische API-Kosten | **0,6436364 US‑$ für GPT‑6.2 Sol** zum API-Standardtarif. Der Betrag für die **35 Bildgenerierungen** und damit die Gesamtsumme sind aus dem Protokoll nicht belastbar berechenbar. |

## API-Vergleichsrechnung für GPT‑6.2 Sol

| Tokenart | Anzahl | Standardtarif je Mio. Token | Rechnerische Kosten |
|---|---:|---:|---:|
| Eingabe außerhalb des Caches | 139.828 | 2,00 US‑$ | 0,279656 US‑$ |
| Eingabe aus dem Cache | 3.263.104 | 0,10 US‑$ | 0,3263104 US‑$ |
| Ausgabe einschließlich Reasoning | 3.767 | 10,00 US‑$ | 0,03767 US‑$ |
| **Summe** | **3.406.699** | | **0,6436364 US‑$** |

Die Rechnung bewertet den gemessenen Codex-Verbrauch mit öffentlichen API-Listenpreisen. Für die Bildkosten fehlen die Qualitätsstufe und die abrechenbaren Token je Aufruf. Das Projektkostenskript wertet Anthropic-Sitzungen aus. Für diese Auswertung wurden das lokale Codex-Sitzungsprotokoll und die OpenAI-Preisliste herangezogen. [GPT‑6.2 Sol API-Tarif](https://developers.openai.com/api/docs/models/gpt-6.2-sol) · [OpenAI-Bildtarife](https://developers.openai.com/api/docs/pricing#images)
