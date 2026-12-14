# Verbrauch und rechnerische Kosten

Automatisch aus den Sitzungsprotokollen von Claude Code erzeugt (`node tools/protokoll.mjs`).

Zeitraum: 13.12.2026, 19:16 bis 14.12.2026, 08:13 Uhr

| Wer | Modell | Anfragen | Eingabe | Cache geschrieben | Cache gelesen | Ausgabe | Kosten |
|---|---|---:|---:|---:|---:|---:|---:|
| Leitung | Claude Fable 5.2 | 487 | 998 | 2.239.303 | 111.349.451 | 1.063.339 | 100,64 $ |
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
| **Summe** | | **1.996** | **4.100** | **10.426.545** | **400.807.491** | **3.930.485** | **245,63 $** |

Alle Zahlen sind Token. „Kosten“ ist der Listenpreis der Anthropic-API für genau diesen Verbrauch – gearbeitet wurde in Claude Code,
abgerechnet wird dort über das Abo des Nutzers, nicht nach dieser Tabelle. Der Betrag zeigt, was dieselbe Arbeit über die API gekostet hätte.

Preise je Million Token (US-Dollar, Stand der mit Claude Code gelieferten Preisliste vom 03.11.2026):

| Modell | Eingabe | Ausgabe | Cache lesen | Cache schreiben (5 min) | Cache schreiben (1 h) |
|---|---:|---:|---:|---:|---:|
| Claude Fable 5.2 | 8 | 40 | 0.2 | 10 | 16 |
| Claude Opus 5.5 | 4 | 20 | 0.2 | 5 | 8 |
| Claude Sonnet 5.5 | 2 | 10 | 0.1 | 2.5 | 4 |
