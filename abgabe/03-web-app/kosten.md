# Verbrauch und rechnerische Kosten

Automatisch aus den Sitzungsprotokollen von Claude Code erzeugt (`node tools/protokoll.mjs`).

Zeitraum: 13.12.2026, 19:16 bis 14.12.2026, 22:09 Uhr

| Wer | Modell | Anfragen | Eingabe | Cache geschrieben | Cache gelesen | Ausgabe | Kosten |
|---|---|---:|---:|---:|---:|---:|---:|
| Leitung | Claude Fable 5.2 | 1.092 | 2.242 | 5.909.403 | 252.190.695 | 2.524.617 | 245,99 $ |
| Agent „bilder“ | Claude Sonnet 5.5 | 95 | 190 | 191.019 | 12.142.173 | 40.976 | 2,10 $ |
| Agent „preise“ | Claude Sonnet 5.5 | 51 | 102 | 236.222 | 7.719.533 | 64.223 | 2,00 $ |
| Agent „gesundheit“ | Claude Sonnet 5.5 | 12 | 24 | 128.697 | 878.159 | 24.590 | 0,66 $ |
| Agent „dienste“ | Claude Sonnet 5.5 | 29 | 58 | 185.058 | 2.689.649 | 39.776 | 1,13 $ |
| Agent „rezepte-a“ | Claude Opus 5.5 | 37 | 76 | 367.959 | 5.938.850 | 269.854 | 8,42 $ |
| Agent „rezepte-b“ | Claude Opus 5.5 | 28 | 56 | 441.065 | 6.205.006 | 196.892 | 7,38 $ |
| Agent „rezepte-c“ | Claude Opus 5.5 | 30 | 62 | 386.312 | 4.153.975 | 121.625 | 5,20 $ |
| Agent „lektor“ | Claude Sonnet 5.5 | 49 | 98 | 312.092 | 10.692.195 | 99.296 | 2,84 $ |
| Agent „tests“ | Claude Sonnet 5.5 | 18 | 36 | 92.638 | 1.487.106 | 35.732 | 0,74 $ |
| Agent „lektor2“ | Claude Opus 5.5 | 87 | 176 | 347.011 | 18.229.629 | 84.078 | 7,06 $ |
| Agent „einkauf“ | Claude Opus 5.5 | 87 | 174 | 420.501 | 18.331.550 | 161.262 | 8,99 $ |
| Agent „maerkte“ | Claude Opus 5.5 | 85 | 176 | 456.565 | 15.387.127 | 223.117 | 9,82 $ |
| Agent „gesundheit 2“ | Claude Opus 5.5 | 83 | 170 | 435.482 | 15.095.859 | 164.613 | 8,49 $ |
| Agent „ofen“ | Claude Opus 5.5 | 83 | 168 | 395.207 | 19.969.518 | 185.407 | 9,68 $ |
| Agent „familie“ | Claude Opus 5.5 | 77 | 168 | 845.501 | 14.759.583 | 205.743 | 11,29 $ |
| Agent „plan“ | Claude Opus 5.5 | 104 | 222 | 550.791 | 18.668.475 | 243.320 | 11,35 $ |
| Agent „einstellungen“ | Claude Opus 5.5 | 86 | 180 | 445.454 | 16.760.012 | 168.668 | 8,95 $ |
| Agent „texte“ | Claude Sonnet 5.5 | 51 | 102 | 193.099 | 7.178.791 | 52.520 | 1,73 $ |
| Agent „review-a“ | Claude Opus 5.5 | 105 | 216 | 440.551 | 23.500.549 | 124.652 | 9,40 $ |
| Agent „review-b“ | Claude Opus 5.5 | 114 | 234 | 429.340 | 27.905.240 | 129.501 | 10,32 $ |
| Agent „review-c“ | Claude Opus 5.5 | 89 | 188 | 425.362 | 21.724.838 | 113.850 | 8,75 $ |
| Agent „review-d“ | Claude Opus 5.5 | 109 | 226 | 461.316 | 20.040.223 | 117.451 | 8,66 $ |
| Agent „rezepte-d“ | Claude Opus 5.5 | 41 | 82 | 526.438 | 8.755.314 | 166.895 | 7,72 $ |
| Agent „rezepte-e“ | Claude Opus 5.5 | 43 | 88 | 525.458 | 8.952.923 | 128.451 | 6,99 $ |
| Agent „rezepte-f“ | Claude Opus 5.5 | 37 | 74 | 453.437 | 7.267.421 | 150.926 | 6,74 $ |
| Agent „bilder2“ | Claude Sonnet 5.5 | 52 | 104 | 215.432 | 6.491.010 | 47.621 | 1,66 $ |
| Agent „maske“ | Claude Opus 5.5 | 88 | 176 | 819.370 | 15.060.629 | 180.488 | 10,72 $ |
| Agent „rezepte-g“ | Claude Opus 5.5 | 33 | 66 | 480.652 | 6.278.394 | 152.253 | 6,70 $ |
| Agent „rezepte-h“ | Claude Opus 5.5 | 32 | 64 | 495.772 | 6.202.054 | 149.554 | 6,71 $ |
| Agent „rezepte-i“ | Claude Opus 5.5 | 44 | 88 | 476.646 | 8.834.197 | 144.576 | 7,04 $ |
| Agent „bilder3“ | Claude Sonnet 5.5 | 61 | 122 | 164.434 | 7.204.338 | 42.315 | 1,55 $ |
| Agent „review-e“ | Claude Opus 5.5 | 70 | 140 | 402.702 | 14.243.284 | 118.739 | 7,24 $ |
| Agent „fix-e“ | Claude Opus 5.5 | 148 | 298 | 541.110 | 30.794.054 | 199.848 | 12,86 $ |
| Agent „lektor-c“ | Claude Opus 5.5 | 31 | 62 | 269.509 | 4.744.388 | 61.731 | 3,53 $ |
| Agent „lektor-d“ | Claude Opus 5.5 | 44 | 88 | 271.814 | 6.696.661 | 66.971 | 4,04 $ |
| Agent „zeichner“ | Claude Opus 5.5 | 42 | 86 | 386.708 | 9.656.304 | 191.833 | 7,70 $ |
| Agent „tausch-a1“ | Claude Opus 5.5 | 9 | 18 | 165.846 | 799.774 | 57.230 | 2,13 $ |
| Agent „tausch-a2“ | Claude Opus 5.5 | 12 | 24 | 278.473 | 897.298 | 66.814 | 2,91 $ |
| Agent „tausch-a3“ | Claude Opus 5.5 | 10 | 20 | 251.695 | 849.319 | 53.300 | 2,49 $ |
| Agent „tausch-a4“ | Claude Opus 5.5 | 9 | 18 | 249.899 | 638.807 | 55.689 | 2,49 $ |
| **Summe** | | **3.407** | **6.962** | **21.072.040** | **686.014.904** | **7.426.997** | **492,22 $** |

Alle Zahlen sind Token. „Kosten“ ist der Listenpreis der Anthropic-API für genau diesen Verbrauch – gearbeitet wurde in Claude Code,
abgerechnet wird dort über das Abo des Nutzers, nicht nach dieser Tabelle. Der Betrag zeigt, was dieselbe Arbeit über die API gekostet hätte.

Preise je Million Token (US-Dollar, Stand der mit Claude Code gelieferten Preisliste vom 03.11.2026):

| Modell | Eingabe | Ausgabe | Cache lesen | Cache schreiben (5 min) | Cache schreiben (1 h) |
|---|---:|---:|---:|---:|---:|
| Claude Fable 5.2 | 8 | 40 | 0.2 | 10 | 16 |
| Claude Opus 5.5 | 4 | 20 | 0.2 | 5 | 8 |
| Claude Sonnet 5.5 | 2 | 10 | 0.1 | 2.5 | 4 |

## Zweite KI: ChatGPT für 19 Rezeptbilder

Nicht in der Tabelle oben enthalten. Für 19 Sorten gab es kein frei lizenziertes Foto; die Bilder hat ChatGPT (OpenAI, Desktop-App mit Codex)
nach einer Auftragsdatei von Claude erzeugt. Die Zahlen stammen aus der Auswertung, die ChatGPT selbst aus seinem Sitzungsprotokoll erstellt hat:
[ki-nachweis/chatgpt-plaetzchenbilder.md](ki-nachweis/chatgpt-plaetzchenbilder.md).

| Kennzahl | Wert |
|---|---:|
| Modell | GPT-6.2 Sol, Bilder: in Codex eingebauter Bildgenerator (image_gen) |
| Arbeitsaufträge des Nutzers | 1 |
| Agenten | 1 (keine Unteragenten) |
| Anfragen an die KI | 81 (46 an das Sprachmodell, 35 an den Bildgenerator) |
| Bildaufrufe | 35 (19 Bilder, 16 Wiederholungen) |
| Werkzeugaufrufe | 104 |
| Ausgabe | 3.767 Token |
| Eingabe und Ausgabe zusammen | 3.406.699 Token, davon 3.263.104 aus dem Zwischenspeicher |
| Rechnerische Kosten | 0,64 $ für das Sprachmodell; die 35 Bildaufrufe lassen sich aus dem Protokoll nicht berechnen |
