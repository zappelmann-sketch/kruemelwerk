# Verbrauch und rechnerische Kosten

Automatisch aus den Sitzungsprotokollen von Claude Code erzeugt (`node tools/protokoll.mjs`).

Zeitraum: 13.12.2026, 19:16 bis 15.12.2026, 04:36 Uhr

| Wer | Modell | Anfragen | Eingabe | Cache geschrieben | Cache gelesen | Ausgabe | Kosten |
|---|---|---:|---:|---:|---:|---:|---:|
| Leitung | Claude Fable 5.2 | 1.350 | 2.798 | 7.024.759 | 304.405.953 | 2.998.181 | 293,23 $ |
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
| Agent „such-keto“ | Claude Sonnet 5.5 | 10 | 22 | 97.522 | 713.219 | 15.831 | 0,47 $ |
| Agent „such-protein“ | Claude Sonnet 5.5 | 7 | 16 | 96.757 | 448.808 | 15.529 | 0,44 $ |
| Agent „such-paleo“ | Claude Sonnet 5.5 | 6 | 14 | 91.722 | 349.572 | 15.439 | 0,42 $ |
| Agent „such-vegan“ | Claude Sonnet 5.5 | 9 | 20 | 125.303 | 738.602 | 27.193 | 0,66 $ |
| Agent „beleg-keto“ | Claude Sonnet 5.5 | 11 | 22 | 110.601 | 791.567 | 20.295 | 0,56 $ |
| Agent „beleg-protein“ | Claude Sonnet 5.5 | 16 | 32 | 123.983 | 1.324.942 | 30.124 | 0,74 $ |
| Agent „beleg-paleo“ | Claude Sonnet 5.5 | 12 | 24 | 109.114 | 881.791 | 20.889 | 0,57 $ |
| Agent „beleg-misch“ | Claude Sonnet 5.5 | 16 | 32 | 118.084 | 1.431.114 | 31.847 | 0,76 $ |
| Agent „autor-protein“ | Claude Opus 5.5 | 75 | 152 | 339.957 | 16.288.910 | 130.458 | 7,57 $ |
| Agent „autor-paleo“ | Claude Opus 5.5 | 71 | 142 | 313.186 | 14.277.713 | 118.968 | 6,80 $ |
| Agent „autor-keto“ | Claude Opus 5.5 | 61 | 122 | 318.979 | 11.848.171 | 113.684 | 6,24 $ |
| Agent „autor-misch“ | Claude Opus 5.5 | 67 | 134 | 491.900 | 13.987.405 | 142.991 | 8,12 $ |
| Agent „lektor-e“ | Claude Opus 5.5 | 65 | 130 | 308.291 | 13.141.943 | 72.128 | 5,61 $ |
| Agent „lektor-f“ | Claude Opus 5.5 | 74 | 148 | 338.382 | 15.862.220 | 88.830 | 6,64 $ |
| **Summe** | | **4.165** | **8.528** | **25.171.177** | **830.316.139** | **8.744.767** | **585,06 $** |

Alle Zahlen sind Token. „Kosten“ ist der Listenpreis der Anthropic-API für genau diesen Verbrauch – gearbeitet wurde in Claude Code,
abgerechnet wird dort über das Abo des Nutzers, nicht nach dieser Tabelle. Der Betrag zeigt, was dieselbe Arbeit über die API gekostet hätte.

Preise je Million Token (US-Dollar, Stand der mit Claude Code gelieferten Preisliste vom 03.11.2026):

| Modell | Eingabe | Ausgabe | Cache lesen | Cache schreiben (5 min) | Cache schreiben (1 h) |
|---|---:|---:|---:|---:|---:|
| Claude Fable 5.2 | 8 | 40 | 0.2 | 10 | 16 |
| Claude Opus 5.5 | 4 | 20 | 0.2 | 5 | 8 |
| Claude Sonnet 5.5 | 2 | 10 | 0.1 | 2.5 | 4 |

## Zweite KI: ChatGPT für 61 Rezeptbilder

Nicht in der Tabelle oben enthalten. 61 Rezeptbilder hat ChatGPT (OpenAI, Desktop-App mit Codex)
nach Auftragsdateien von Claude erzeugt, in zwei Aufträgen: 19 Bilder (14.12.2026) und 42 Bilder (Nacht zum 15.12.2026).
Für die 19 Sorten des ersten Auftrags gab es kein frei lizenziertes Foto ohne Menschen und Marken; für die 42 Sorten des zweiten wurde auf Wunsch des Nutzers kein Foto mehr gesucht. Die Zahlen stammen aus den Auswertungen,
die ChatGPT selbst aus seinem Sitzungsprotokoll erstellt hat: [ki-nachweis/chatgpt-plaetzchenbilder.md](ki-nachweis/chatgpt-plaetzchenbilder.md) und [ki-nachweis/chatgpt-plaetzchenbilder-2.md](ki-nachweis/chatgpt-plaetzchenbilder-2.md).

| Kennzahl | Erster Auftrag | Zweiter Auftrag | Zusammen |
|---|---:|---:|---:|
| Bilder | 19 | 42 | 61 |
| Arbeitsaufträge des Nutzers | 1 | 1 | 2 |
| Anfragen an die KI | 81 | 158 | 239 |
| davon an das Sprachmodell | 46 | 75 | 121 |
| davon an den Bildgenerator | 35 | 83 | 118 |
| Wiederholte Bilder | 16 | 41 | 57 |
| Werkzeugaufrufe | 104 | 206 | 310 |
| Ausgabe (Token) | 3.767 | 3.807 | 7.574 |
| Eingabe und Ausgabe zusammen (Token) | 3.406.699 | 16.171.810 | 19.578.509 |
| davon aus dem Zwischenspeicher (Token) | 3.263.104 | 15.869.947 | 19.133.051 |
| Rechnerische Kosten des Sprachmodells | 0,64 $ | 2,65 $ | 3,29 $ |

Modell: GPT-6.2 Sol für Steuerung und Bildprüfung, Bilder: in Codex eingebauter Bildgenerator (image_gen). Je Auftrag ein Agent, keine Unteragenten.
Was die Aufrufe des Bildgenerators kosten, lässt sich aus dem Protokoll nicht berechnen; sie fehlen in den rechnerischen Kosten.
