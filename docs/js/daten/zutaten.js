// Zutaten-Stammdaten. Aus ihnen berechnet die App Nährwerte, Allergene, Eignung für Gesundheitsprofile
// und die Einkaufsliste – in den Rezepten stehen deshalb nur Kennung und Menge.
//
// Nährwerte je 100 g (auch bei Flüssigkeiten und Stück-Zutaten), gerundete Durchschnittswerte handelsüblicher
// Produkte: [kcal, Fett, davon gesättigt, Kohlenhydrate, davon Zucker, Ballaststoffe, Eiweiß, Salz].
//
// Felder:
//   name      Bezeichnung im Rezept und auf der Einkaufsliste
//   regal     Abteilung im Markt (siehe REGALE)
//   einheit   Grundeinheit der Rezeptmenge: 'g', 'ml' oder 'stk'
//   gJe       Gramm je Grundeinheit (Dichte bei ml, Stückgewicht bei stk); bei 'g' entfällt das Feld
//   mass      Küchenmaße in Grundeinheiten: tl, el, prise, msp (Messerspitze), pck (Päckchen), tr (Tropfen)
//   al        Allergene nach EU-Lebensmittelinformationsverordnung, Anhang II (Kürzel siehe ALLERGENE)
//   nuss      Art der Schalenfrucht (für die Allergenangabe)
//   spur      Allergene, die je nach Hersteller als Zutat oder Spur vorkommen können → Etikett prüfen
//   lak       Laktose in g je 100 g
//   m         Merkmale: tier (tierisch), honig, alkohol, fruktose (fruktosereich), histamin, cumarin (zimthaltig),
//             stueckig (ganze oder stückige Nüsse), zucker (zugesetzter Zucker), polyol (Zuckeralkohol), farbe (Farbstoffe prüfen)
//   w         Einordnung für die Ernährungsweisen (Listen am Dateiende): getreide (Getreide und Stärke daraus), huelse (Hülsenfrüchte),
//             raffiniert (isolierter Zucker oder damit gesüßtes Produkt), auszug (Auszugsmehl, isolierte Stärke, Weißmehlprodukt),
//             verarbeitet (stark verarbeitetes Fertigprodukt, Zusatz- oder Austauschstoff), basis (Nüsse, Samen, Olivenöl, Früchte,
//             Hülsenfrüchte, Vollkorn – die pflanzliche Basis der mediterranen Kost)
//   gi        glykämischer Index der Zutat (Glukose = 100), Schätzwert aus veröffentlichten Tabellen (Liste am Dateiende);
//             fehlt bei Zutaten ohne nennenswerte Kohlenhydrate und überall, wo es keinen belastbaren Wert gibt
//   kauf      wird als Teil eines anderen Artikels gekauft: { id, pro (Grundeinheiten je gekauftem Stück), teil }
//   mehr      Mehrzahl des Namens bei Stück-Zutaten;  stueck: Name eines Stücks ('Ei', 'Schote')
//   halb      was mit einem angebrochenen Stück zu tun ist („verquirlen und abwiegen“)
//   tipp      Einkaufshinweis

const N = (a) => ({ kcal: a[0], fett: a[1], ges: a[2], kh: a[3], zucker: a[4], ballast: a[5], eiweiss: a[6], salz: a[7] ?? 0 });
const z = (name, regal, einheit, naehr, mehr = {}) => ({ name, regal, einheit, naehr: N(naehr), ...mehr });

const FLUESSIG = { tl: 5, el: 15 };
const GEWUERZ = { tl: 2.3, el: 7, prise: 0.3, msp: 0.4 };

export const REGALE = {
  mehl: 'Mehl & Getreide', zucker: 'Zucker & Süßen', back: 'Backzutaten & Deko', schoko: 'Schokolade & Kakao',
  nuss: 'Nüsse & Trockenfrüchte', gewuerz: 'Gewürze', kuehl: 'Kühlregal', eier: 'Eier', aufstrich: 'Honig, Sirup & Konfitüre',
  oel: 'Öl', obst: 'Obst', getraenk: 'Saft & Spirituosen', haus: 'Zu Hause vorhanden',
};

export const ALLERGENE = {
  gluten: 'Glutenhaltiges Getreide', ei: 'Eier', milch: 'Milch (einschließlich Laktose)', nuss: 'Schalenfrüchte', erdnuss: 'Erdnüsse',
  soja: 'Soja', sesam: 'Sesam', sulfit: 'Schwefeldioxid und Sulfite', lupine: 'Lupinen', sellerie: 'Sellerie', senf: 'Senf',
  fisch: 'Fisch', krebs: 'Krebstiere', weich: 'Weichtiere',
};

export const ZUTATEN = {
  // ── Mehl & Getreide ──
  'weizenmehl-405': z('Weizenmehl Type 405', 'mehl', 'g', [348, 1.0, 0.2, 72.3, 0.7, 4.0, 10.0], { al: ['gluten'], mass: { el: 10, tl: 3 } }),
  'weizenmehl-550': z('Weizenmehl Type 550', 'mehl', 'g', [343, 1.1, 0.2, 70.8, 0.7, 4.3, 10.9], { al: ['gluten'], mass: { el: 10, tl: 3 } }),
  'dinkelmehl-630': z('Dinkelmehl Type 630', 'mehl', 'g', [348, 1.3, 0.2, 70.0, 0.8, 3.7, 12.0], { al: ['gluten'], mass: { el: 10, tl: 3 } }),
  'roggenmehl-1150': z('Roggenmehl Type 1150', 'mehl', 'g', [325, 1.3, 0.2, 67.8, 1.0, 8.0, 8.3], { al: ['gluten'], mass: { el: 10, tl: 3 } }),
  'glutenfreie-mehlmischung': z('Glutenfreie Mehlmischung (hell)', 'mehl', 'g', [352, 1.5, 0.4, 79.0, 2.5, 3.5, 3.0, 0.3], { mass: { el: 10, tl: 3 }, tipp: 'Mit dem Hinweis „glutenfrei“ (durchgestrichene Ähre) kaufen.' }),
  'speisestaerke': z('Speisestärke', 'mehl', 'g', [351, 0.1, 0, 86.0, 0, 1.0, 0.4], { mass: { el: 10, tl: 3 } }),
  'hartweizengriess': z('Hartweizengrieß', 'mehl', 'g', [344, 1.1, 0.2, 69.0, 0.7, 4.0, 12.0], { al: ['gluten'], mass: { el: 12, tl: 4 } }),
  'haferflocken': z('Haferflocken (zart)', 'mehl', 'g', [372, 7.0, 1.3, 58.7, 0.7, 10.0, 13.5], { al: ['gluten'], mass: { el: 8, tl: 3 }, tipp: 'Bei Zöliakie nur ausdrücklich glutenfreie Haferflocken.' }),
  'dinkelvollkornmehl': z('Dinkelvollkornmehl', 'mehl', 'g', [339, 2.4, 0.4, 61.0, 1.5, 9.4, 14.0, 0.01], { al: ['gluten'], mass: { el: 10, tl: 3 } }),
  'kichererbsenmehl': z('Kichererbsenmehl', 'mehl', 'g', [365, 6.0, 0.7, 50.0, 3.0, 11.0, 21.0, 0.05], { spur: ['gluten'], mass: { el: 9, tl: 3 }, tipp: 'Steht bei den Mehlen, im Bio-Regal oder im indischen und orientalischen Lebensmittelladen (dort als „Besan“).' }),
  'reismehl': z('Reismehl', 'mehl', 'g', [356, 0.8, 0.2, 79.0, 0.2, 1.5, 6.5, 0.01], { spur: ['gluten'], mass: { el: 10, tl: 3 }, tipp: 'Fein gemahlenes weißes Reismehl nehmen, kein Klebreismehl.' }),
  'maisgriess': z('Maisgrieß (Polenta, fein)', 'mehl', 'g', [350, 1.1, 0.2, 75.0, 0.6, 3.5, 8.0, 0.01], { spur: ['gluten'], mass: { el: 12, tl: 4 } }),
  'filoteig': z('Filo- oder Yufkateig', 'kuehl', 'g', [285, 2.0, 0.4, 57.0, 1.5, 2.5, 8.5, 1.0], { al: ['gluten'] }),
  'blaetterteig': z('Blätterteig aus dem Kühlregal (Rolle)', 'kuehl', 'g', [380, 24.0, 12.0, 33.0, 1.5, 1.5, 5.5, 0.9], { al: ['gluten'], spur: ['milch'], tipp: 'Eine Rolle wiegt meist 275 g. Butter-Blätterteig schmeckt feiner, enthält dann aber Milch – das Etikett sagt es.' }),
  'backoblaten-50': z('Backoblaten 50 mm', 'back', 'stk', [345, 1.0, 0.2, 77.0, 0.5, 2.5, 8.0], { gJe: 0.3, al: ['gluten'], stueck: 'Backoblate', stuecke: 'Backoblaten', ganz: true, mehr: 'Backoblaten 50 mm' }),
  'backoblaten-70': z('Backoblaten 70 mm', 'back', 'stk', [345, 1.0, 0.2, 77.0, 0.5, 2.5, 8.0], { gJe: 0.5, al: ['gluten'], stueck: 'Backoblate', stuecke: 'Backoblaten', ganz: true, mehr: 'Backoblaten 70 mm' }),
  'backoblaten-gf': z('Glutenfreie Backoblaten', 'back', 'stk', [350, 0.5, 0.1, 85.0, 0.5, 1.0, 0.5], { gJe: 0.5, stueck: 'glutenfreie Backoblate', stuecke: 'glutenfreie Backoblaten', ganz: true, mehr: 'Glutenfreie Backoblaten', tipp: 'Aus Kartoffel- oder Maisstärke; gibt es im Reformhaus und online.' }),
  'butterkekse': z('Butterkekse', 'back', 'g', [440, 12.0, 7.5, 74.0, 22.0, 2.5, 7.5, 1.0], { al: ['gluten', 'milch'], spur: ['ei', 'nuss'], lak: 2, m: ['zucker', 'tier'] }),
  'cornflakes': z('Cornflakes', 'back', 'g', [378, 0.9, 0.2, 84.0, 8.0, 3.0, 7.0, 1.1], { al: ['gluten'], m: ['zucker'], tipp: 'Die meisten Sorten enthalten Gerstenmalz und damit Gluten; glutenfreie sind ausdrücklich so gekennzeichnet.' }),
  'puddingpulver-vanille': z('Puddingpulver Vanille', 'back', 'g', [350, 0.2, 0.1, 86.0, 0.5, 0.3, 0.3, 0.1], { mass: { pck: 37, el: 10, tl: 3 } }),

  // ── Zucker & Süßen ──
  'zucker': z('Zucker', 'zucker', 'g', [400, 0, 0, 100, 100, 0, 0], { m: ['zucker'], mass: { el: 15, tl: 5, prise: 0.5 } }),
  'puderzucker': z('Puderzucker', 'zucker', 'g', [400, 0, 0, 99.8, 99.8, 0, 0], { m: ['zucker'], mass: { el: 10, tl: 3 } }),
  'brauner-zucker': z('Brauner Zucker (Rohrohrzucker)', 'zucker', 'g', [398, 0, 0, 99.5, 98.5, 0, 0.1], { m: ['zucker'], mass: { el: 15, tl: 5 } }),
  'vanillezucker': z('Vanillezucker', 'zucker', 'g', [400, 0, 0, 99.0, 98.0, 0, 0], { m: ['zucker'], mass: { pck: 8, tl: 4, el: 12 } }),
  'vanilleschote': z('Vanilleschote', 'gewuerz', 'stk', [270, 10.0, 1.5, 32.0, 12.0, 20.0, 4.0], { gJe: 1, stueck: 'Vanilleschote', stuecke: 'Vanilleschoten', mehr: 'Vanilleschoten', tipp: 'Die Schote soll biegsam und leicht ölig sein. Ersatz: 1 TL Vanillepaste je Schote.' }),
  'hagelzucker': z('Hagelzucker', 'zucker', 'g', [400, 0, 0, 100, 100, 0, 0], { m: ['zucker'], mass: { el: 12, tl: 4 } }),
  'kandis': z('Brauner Krümelkandis', 'zucker', 'g', [396, 0, 0, 99.0, 99.0, 0, 0], { m: ['zucker'], mass: { el: 14 } }),
  'honig': z('Blütenhonig', 'aufstrich', 'g', [306, 0, 0, 75.1, 75.1, 0, 0.4], { m: ['zucker', 'honig', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'zuckerruebensirup': z('Zuckerrübensirup', 'aufstrich', 'g', [292, 0.1, 0, 68.0, 66.0, 0, 2.3, 0.03], { m: ['zucker'], mass: { el: 20, tl: 7 } }),
  'ahornsirup': z('Ahornsirup', 'aufstrich', 'g', [265, 0, 0, 67.0, 60.0, 0, 0, 0.02], { m: ['zucker'], mass: { el: 20, tl: 7 } }),
  'kokosbluetenzucker': z('Kokosblütenzucker', 'zucker', 'g', [385, 0.4, 0.3, 93.0, 88.0, 1.0, 1.2, 0.3], { m: ['zucker'], mass: { el: 12, tl: 4 }, tipp: 'Unraffiniert, schmeckt nach Karamell und färbt Teig und Guss braun. Für Puder im Mixer fein mahlen. Vollrohrzucker verhält sich beim Backen genauso.' }),
  'erythrit': z('Erythrit', 'zucker', 'g', [0, 0, 0, 0, 0, 0, 0], { m: ['polyol'], mass: { el: 14, tl: 5 }, tipp: 'Für Mürbeteig und zum Bestäuben vorher im Mixer zu Puder mahlen. Zuckeralkohol: zählt nicht als Kohlenhydrat, kann in großen Mengen abführend wirken.' }),
  'aprikosenkonfituere': z('Aprikosenkonfitüre', 'aufstrich', 'g', [245, 0.1, 0, 59.0, 56.0, 0.9, 0.4], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'himbeerkonfituere': z('Himbeerkonfitüre', 'aufstrich', 'g', [250, 0.2, 0, 60.0, 57.0, 2.0, 0.5, 0.02], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 }, tipp: 'Für Doppeldecker eine Sorte ohne Kerne nehmen oder die Konfitüre durch ein Sieb streichen.' }),
  'johannisbeergelee': z('Rotes Johannisbeergelee', 'aufstrich', 'g', [258, 0, 0, 63.0, 62.0, 0.4, 0.2], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'pflaumenmus': z('Pflaumenmus', 'aufstrich', 'g', [213, 0.3, 0.1, 50.0, 46.0, 2.0, 1.0], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'dulce-de-leche': z('Dulce de Leche (Milchkaramell)', 'aufstrich', 'g', [318, 7.5, 4.8, 55.0, 53.0, 0, 6.5, 0.3], { al: ['milch'], lak: 9, m: ['zucker', 'tier'], mass: { el: 22, tl: 8 }, tipp: 'Ersatz: eine Dose gezuckerte Kondensmilch 2½ Stunden im Wasserbad kochen.' }),
  'kondensmilch-gezuckert': z('Gezuckerte Kondensmilch', 'back', 'g', [325, 8.0, 5.2, 55.5, 55.5, 0, 7.5, 0.3], { al: ['milch'], lak: 10, m: ['zucker', 'tier'], mass: { el: 20, tl: 7 }, tipp: 'Die dicke, süße aus der Dose oder Tube – keine Kaffeesahne und keine ungezuckerte Kondensmilch.' }),
  'agar-agar': z('Agar-Agar', 'back', 'g', [170, 0.3, 0.1, 0.5, 0, 80.0, 2.5, 0.2], { mass: { tl: 2.5 } }),

  // ── Kühlregal: Fett, Milch ──
  'butter': z('Butter', 'kuehl', 'g', [741, 82.0, 55.0, 0.7, 0.7, 0, 0.7, 0.02], { al: ['milch'], lak: 0.6, m: ['tier'], mass: { el: 14, tl: 5 } }),
  'laktosefreie-butter': z('Laktosefreie Butter', 'kuehl', 'g', [741, 82.0, 55.0, 0.7, 0.7, 0, 0.7, 0.02], { al: ['milch'], lak: 0.05, m: ['tier'], mass: { el: 14, tl: 5 } }),
  'butterschmalz': z('Butterschmalz', 'kuehl', 'g', [897, 99.5, 62.0, 0, 0, 0, 0.2], { al: ['milch'], lak: 0.05, m: ['tier'], mass: { el: 12, tl: 4 } }),
  'margarine': z('Pflanzliche Backmargarine (Block)', 'kuehl', 'g', [720, 80.0, 33.0, 0.5, 0.5, 0, 0.1, 0.3], { mass: { el: 14, tl: 5 }, tipp: 'Ein fester Block mit 80 % Fett, kein Streichfett aus dem Becher. Auf „vegan“ achten – manche Sorten enthalten Buttermilch.' }),
  'milch': z('Vollmilch 3,5 %', 'kuehl', 'ml', [64, 3.5, 2.3, 4.7, 4.7, 0, 3.3, 0.11], { gJe: 1.03, al: ['milch'], lak: 4.7, m: ['tier'], mass: FLUESSIG }),
  'haferdrink': z('Haferdrink', 'kuehl', 'ml', [44, 1.3, 0.2, 6.8, 3.8, 0.8, 0.7, 0.1], { gJe: 1.03, al: ['gluten'], mass: FLUESSIG }),
  'sahne': z('Schlagsahne 30 %', 'kuehl', 'g', [292, 30.0, 19.5, 3.3, 3.3, 0, 2.4, 0.08], { al: ['milch'], lak: 3.3, m: ['tier'], mass: { el: 15, tl: 5 } }),
  'quark': z('Magerquark', 'kuehl', 'g', [67, 0.3, 0.2, 4.0, 4.0, 0, 12.0, 0.1], { al: ['milch'], lak: 3.2, m: ['tier'], mass: { el: 20 } }),
  'frischkaese': z('Frischkäse (Doppelrahmstufe)', 'kuehl', 'g', [250, 24.0, 16.0, 3.0, 3.0, 0, 5.5, 0.7], { al: ['milch'], lak: 3, m: ['tier'], mass: { el: 20, tl: 7 } }),
  'schmand': z('Schmand (24 % Fett)', 'kuehl', 'g', [240, 24.0, 16.0, 3.2, 3.2, 0, 2.6, 0.1], { al: ['milch'], lak: 3, m: ['tier'], mass: { el: 20, tl: 7 } }),
  'joghurt': z('Naturjoghurt 3,5 %', 'kuehl', 'g', [66, 3.5, 2.3, 4.4, 4.4, 0, 3.8, 0.13], { al: ['milch'], lak: 3.5, m: ['tier'], mass: { el: 15, tl: 5 } }),

  // ── Eier ──
  'ei': z('Ei (Größe M)', 'eier', 'stk', [143, 10.0, 2.9, 0.6, 0.6, 0, 12.5, 0.36], { gJe: 50, al: ['ei'], m: ['tier'], stueck: 'Ei', stuecke: 'Eier', mehr: 'Eier (Größe M)' }),
  'eigelb': z('Eigelb', 'eier', 'stk', [330, 28.0, 9.0, 0.6, 0.6, 0, 16.0, 0.13], { gJe: 19, al: ['ei'], m: ['tier'], stueck: 'Eigelb', stuecke: 'Eigelb', mehr: 'Eigelb', kauf: { id: 'ei', pro: 1, teil: 'gelb' } }),
  'eiweiss': z('Eiweiß', 'eier', 'stk', [49, 0.2, 0, 0.7, 0.7, 0, 11.0, 0.42], { gJe: 31, al: ['ei'], m: ['tier'], stueck: 'Eiweiß', stuecke: 'Eiweiß', mehr: 'Eiweiß', kauf: { id: 'ei', pro: 1, teil: 'weiss' } }),

  // ── Nüsse & Trockenfrüchte ──
  'mandeln-gemahlen': z('Mandeln, gemahlen', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', mass: { el: 8, tl: 3 } }),
  'mandelmehl-entoelt': z('Mandelmehl, teilentölt', 'nuss', 'g', [385, 12.0, 1.3, 8.0, 6.0, 16.0, 50.0, 0.05], { al: ['nuss'], nuss: 'Mandeln', mass: { el: 8, tl: 3 }, tipp: 'Nicht mit gemahlenen Mandeln verwechseln: Teilentöltes Mandelmehl ist fein wie Mehl, enthält viel weniger Fett und bindet deutlich mehr Flüssigkeit. Die Nährwerte schwanken je nach Hersteller.' }),
  'mandeln-ganz': z('Mandeln, ganz', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['stueckig'] }),
  'mandeln-gehobelt': z('Mandeln, gehobelt', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', mass: { el: 6 } }),
  'mandeln-gehackt': z('Mandeln, gehackt', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['stueckig'], mass: { el: 9 } }),
  'mandeln-gestiftelt': z('Mandeln, gestiftelt', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['stueckig'], mass: { el: 8 } }),
  'haselnuesse-gemahlen': z('Haselnüsse, gemahlen', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', mass: { el: 8, tl: 3 } }),
  'haselnuesse-gehackt': z('Haselnüsse, gehackt', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', m: ['stueckig'], mass: { el: 9 } }),
  'haselnuesse-ganz': z('Haselnusskerne', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', m: ['stueckig'] }),
  'walnuesse': z('Walnusskerne', 'nuss', 'g', [674, 63.0, 6.3, 6.5, 2.8, 6.1, 15.0, 0.01], { al: ['nuss'], nuss: 'Walnüsse', m: ['stueckig', 'histamin'] }),
  'pistazien': z('Pistazienkerne, ungesalzen', 'nuss', 'g', [595, 48.0, 6.0, 14.0, 7.5, 9.5, 20.0, 0.01], { al: ['nuss'], nuss: 'Pistazien', m: ['stueckig'] }),
  'pekannuesse': z('Pekannusskerne', 'nuss', 'g', [705, 72.0, 6.2, 4.3, 4.0, 9.6, 9.2, 0.01], { al: ['nuss'], nuss: 'Pekannüsse', m: ['stueckig'], tipp: 'Ersatz: Walnusskerne – sie schmecken etwas herber.' }),
  'erdnuesse': z('Erdnusskerne, geröstet und ungesalzen', 'nuss', 'g', [600, 49.5, 7.0, 9.5, 4.5, 8.5, 26.0, 0.02], { al: ['erdnuss'], spur: ['nuss'], m: ['stueckig'] }),
  'erdnussbutter': z('Erdnussbutter (cremig)', 'aufstrich', 'g', [610, 50.0, 9.0, 13.0, 7.5, 6.5, 25.0, 1.0], { al: ['erdnuss'], spur: ['nuss'], m: ['zucker'], mass: { el: 18, tl: 6 }, tipp: 'Die klassische, leicht gesüßte Sorte nehmen. Reines Erdnussmus ohne Zusätze macht den Teig bröseliger.' }),
  'pinienkerne': z('Pinienkerne', 'nuss', 'g', [690, 68.0, 4.9, 7.0, 3.6, 3.7, 14.0, 0.01], { spur: ['nuss'], m: ['stueckig'], mass: { el: 10 }, tipp: 'Zählen rechtlich nicht zu den Schalenfrüchten, können aber ebenfalls Allergien auslösen.' }),
  'sesam': z('Sesam, geschält', 'nuss', 'g', [590, 50.0, 7.0, 10.0, 0.5, 11.0, 18.0, 0.03], { al: ['sesam'], mass: { el: 9, tl: 3 } }),
  'tahin': z('Tahin (Sesammus)', 'aufstrich', 'g', [665, 60.0, 9.7, 2.9, 1.0, 9.0, 24.3, 0.02], { al: ['sesam'], mass: { el: 16, tl: 5 }, tipp: 'Vor dem Abmessen gut durchrühren, das Öl setzt sich oben ab. Helles Tahin aus geschältem Sesam schmeckt milder als dunkles.' }),
  'mohn': z('Blaumohn', 'back', 'g', [480, 42.0, 4.5, 4.2, 3.0, 20.5, 20.0, 0.05], { mass: { el: 9, tl: 3 }, tipp: 'Gemahlen oder im Blitzhacker angequetscht entfaltet er sein Aroma. Angebrochenen Mohn bald verbrauchen, er wird schnell ranzig.' }),
  'proteinpulver': z('Proteinpulver (Milcheiweiß, neutral)', 'back', 'g', [385, 5.5, 3.3, 6.0, 5.0, 0, 78.0, 0.6], { al: ['milch'], spur: ['soja'], lak: 5, m: ['tier'], mass: { el: 9, tl: 3 }, tipp: 'Steht bei der Sportnahrung im Drogerie- oder Supermarkt. Zum Backen eignet sich neutrales oder Vanille-Pulver aus Molke und Casein; reines Molkenpulver macht Gebäck schneller trocken. Die Nährwerte schwanken je nach Hersteller – Packung prüfen.' }),
  'kokosraspel': z('Kokosraspel', 'nuss', 'g', [650, 63.0, 56.0, 6.5, 6.5, 15.0, 6.5, 0.05], { mass: { el: 6 } }),
  'marzipanrohmasse': z('Marzipanrohmasse', 'back', 'g', [490, 30.0, 2.5, 42.0, 40.0, 6.0, 11.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['zucker'] }),
  'datteln': z('Datteln, entsteint', 'nuss', 'g', [290, 0.5, 0.1, 66.0, 64.0, 8.5, 2.0, 0.02], { m: ['fruktose'] }),
  'rosinen': z('Sultaninen', 'nuss', 'g', [309, 0.5, 0.2, 70.0, 68.0, 4.5, 2.6, 0.05], { m: ['fruktose'], spur: ['sulfit'], mass: { el: 12 } }),
  'feigen-getrocknet': z('Feigen, getrocknet', 'nuss', 'g', [250, 1.3, 0.2, 55.0, 48.0, 10.0, 3.5, 0.03], { m: ['fruktose'], spur: ['sulfit'] }),
  'aprikosen-getrocknet': z('Aprikosen, getrocknet', 'nuss', 'g', [240, 0.5, 0, 48.0, 41.0, 8.0, 5.0, 0.03], { al: ['sulfit'], m: ['fruktose'], tipp: 'Die leuchtend orangen sind geschwefelt. Ungeschwefelte sind braun und schmecken milder.' }),
  'cranberrys': z('Cranberrys, getrocknet und gesüßt', 'nuss', 'g', [330, 1.0, 0.1, 76.0, 65.0, 5.0, 0.3, 0.02], { m: ['zucker', 'fruktose'], mass: { el: 10 } }),
  'zitronat': z('Zitronat', 'back', 'g', [310, 0.3, 0.1, 76.0, 68.0, 1.5, 0.2, 0.2], { al: ['sulfit'], m: ['zucker', 'fruktose'], mass: { el: 12 } }),
  'orangeat': z('Orangeat', 'back', 'g', [305, 0.3, 0.1, 75.0, 66.0, 2.0, 0.3, 0.1], { al: ['sulfit'], m: ['zucker', 'fruktose'], mass: { el: 12 } }),
  'belegkirschen': z('Belegkirschen', 'back', 'g', [320, 0.1, 0, 79.0, 70.0, 1.0, 0.3, 0.05], { m: ['zucker', 'fruktose', 'farbe'], spur: ['sulfit'] }),

  // ── Schokolade & Kakao ──
  'zartbitterschokolade': z('Zartbitterschokolade (mind. 50 % Kakao)', 'schoko', 'g', [530, 33.0, 20.0, 46.0, 43.0, 8.0, 6.0, 0.02], { al: ['soja'], spur: ['milch', 'nuss'], m: ['histamin', 'zucker'] }),
  'zartbitterkuvertuere': z('Zartbitter-Kuvertüre', 'schoko', 'g', [550, 38.0, 23.0, 40.0, 36.0, 9.5, 6.5, 0.02], { al: ['soja'], spur: ['milch', 'nuss'], m: ['histamin', 'zucker'] }),
  'vollmilchkuvertuere': z('Vollmilch-Kuvertüre', 'schoko', 'g', [556, 36.0, 22.0, 50.0, 49.0, 2.5, 7.0, 0.2], { al: ['milch', 'soja'], spur: ['nuss'], lak: 7, m: ['histamin', 'zucker', 'tier'] }),
  'weisse-kuvertuere': z('Weiße Kuvertüre', 'schoko', 'g', [555, 33.0, 20.0, 57.0, 57.0, 0, 6.5, 0.25], { al: ['milch', 'soja'], spur: ['nuss'], lak: 8, m: ['zucker', 'tier'] }),
  'vollmilchschokolade': z('Vollmilchschokolade', 'schoko', 'g', [535, 30.0, 18.5, 57.0, 56.0, 2.0, 7.0, 0.25], { al: ['milch', 'soja'], spur: ['nuss'], lak: 7, m: ['histamin', 'zucker', 'tier'] }),
  'nougat': z('Nuss-Nougat (schnittfest)', 'schoko', 'g', [520, 31.0, 9.0, 52.0, 50.0, 3.0, 6.0, 0.05], { al: ['nuss', 'soja'], nuss: 'Haselnüsse', spur: ['milch'], m: ['histamin', 'zucker'], tipp: 'Die feste Rohmasse aus dem Backregal, keine Nuss-Nougat-Creme aus dem Glas. Viele Sorten enthalten Milchpulver – das Etikett sagt es.' }),
  'schokostreusel': z('Schokoladenstreusel, zartbitter', 'schoko', 'g', [465, 18.0, 11.0, 68.0, 62.0, 5.0, 4.5, 0.02], { al: ['soja'], spur: ['milch', 'nuss'], m: ['histamin', 'zucker'], mass: { el: 10, tl: 3 } }),
  'kakao': z('Backkakao', 'schoko', 'g', [386, 21.0, 13.0, 11.0, 0.6, 30.0, 20.0, 0.05], { m: ['histamin'], mass: { el: 6, tl: 2 } }),

  // ── Gewürze & Aromen ──
  'zimt': z('Zimt, gemahlen', 'gewuerz', 'g', [265, 1.5, 0.4, 28.0, 2.2, 53.0, 4.0, 0.03], { m: ['cumarin'], mass: { tl: 2.6, el: 8, prise: 0.3, msp: 0.4 }, tipp: 'Ceylon-Zimt enthält kaum Cumarin – für Kinder und bei viel Zimtgebäck die bessere Wahl als Cassia-Zimt.' }),
  'lebkuchengewuerz': z('Lebkuchengewürz', 'gewuerz', 'g', [310, 8.0, 2.5, 40.0, 4.0, 25.0, 7.0, 0.1], { m: ['cumarin'], spur: ['gluten', 'senf', 'sellerie'], mass: { pck: 15, tl: 2.5, el: 7.5 } }),
  'spekulatiusgewuerz': z('Spekulatiusgewürz', 'gewuerz', 'g', [320, 9.0, 3.0, 42.0, 4.0, 24.0, 7.0, 0.1], { m: ['cumarin'], spur: ['gluten', 'senf', 'sellerie'], mass: { pck: 15, tl: 2.5, el: 7.5 } }),
  'anis': z('Anis, ganz', 'gewuerz', 'g', [340, 16.0, 0.6, 35.0, 0, 15.0, 18.0, 0.04], { mass: { tl: 2.2, el: 6.5 } }),
  'kardamom': z('Kardamom, gemahlen', 'gewuerz', 'g', [320, 6.7, 0.7, 40.0, 0, 28.0, 11.0, 0.05], { mass: GEWUERZ }),
  'nelken': z('Nelken, gemahlen', 'gewuerz', 'g', [320, 14.0, 4.0, 31.0, 2.4, 34.0, 6.0, 0.6], { mass: GEWUERZ }),
  'ingwer': z('Ingwer, gemahlen', 'gewuerz', 'g', [335, 4.2, 1.5, 58.0, 3.4, 14.0, 9.0, 0.07], { mass: GEWUERZ }),
  'muskat': z('Muskatnuss, gemahlen', 'gewuerz', 'g', [525, 36.0, 26.0, 28.0, 3.0, 21.0, 6.0, 0.04], { mass: GEWUERZ }),
  'pfeffer-weiss': z('Weißer Pfeffer, gemahlen', 'gewuerz', 'g', [296, 2.1, 0.6, 42.0, 0, 26.0, 10.0, 0.01], { mass: GEWUERZ }),
  'piment': z('Piment, gemahlen', 'gewuerz', 'g', [263, 8.7, 2.6, 50.5, 0, 21.6, 6.1, 0.2], { mass: GEWUERZ }),
  'salz': z('Salz', 'gewuerz', 'g', [0, 0, 0, 0, 0, 0, 0, 100], { mass: { tl: 6, prise: 0.4, msp: 0.6 } }),
  'rosenwasser': z('Rosenwasser', 'back', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 1, mass: FLUESSIG, tipp: 'Steht bei den Backaromen oder im orientalischen Regal; auch in der Apotheke.' }),
  'orangenbluetenwasser': z('Orangenblütenwasser', 'back', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 1, mass: FLUESSIG, tipp: 'Steht im orientalischen Regal oder bei den Backaromen. Sparsam dosieren, es duftet kräftig.' }),
  'bittermandelaroma': z('Bittermandel-Aroma', 'back', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 0.9, mass: { tr: 0.05, pck: 2 } }),

  // ── Triebmittel ──
  'backpulver': z('Backpulver', 'back', 'g', [100, 0, 0, 25.0, 0, 0, 0, 29], { spur: ['gluten'], mass: { pck: 15, tl: 3.5, msp: 0.5 } }),
  'natron': z('Natron', 'back', 'g', [0, 0, 0, 0, 0, 0, 0, 68], { mass: { tl: 4, msp: 0.5, pck: 5 } }),
  'hirschhornsalz': z('Hirschhornsalz', 'back', 'g', [0, 0, 0, 0, 0, 0, 0], { mass: { tl: 3.5, msp: 0.5 }, tipp: 'Nur für flaches Gebäck. Riecht beim Backen stechend nach Ammoniak – das verfliegt vollständig.' }),
  'pottasche': z('Pottasche', 'back', 'g', [0, 0, 0, 0, 0, 0, 0], { mass: { tl: 5, msp: 0.6 } }),
  'trockenhefe': z('Trockenhefe', 'back', 'g', [330, 6.0, 1.0, 20.0, 0, 27.0, 40.0, 0.1], { mass: { pck: 7, tl: 3 }, tipp: 'Ein Päckchen (7 g) ersetzt einen halben Würfel frische Hefe (21 g).' }),
  'zuckerstreusel': z('Bunte Zuckerstreusel', 'back', 'g', [405, 2.0, 1.5, 95.0, 88.0, 0, 0.2, 0.01], { m: ['zucker', 'farbe'], mass: { el: 12, tl: 4 } }),

  // ── Öl ──
  'olivenoel': z('Olivenöl', 'oel', 'ml', [884, 100, 14.5, 0, 0, 0, 0], { gJe: 0.92, mass: FLUESSIG }),
  'sonnenblumenoel': z('Sonnenblumenöl', 'oel', 'ml', [884, 100, 10.5, 0, 0, 0, 0], { gJe: 0.92, mass: FLUESSIG }),
  'kokosoel': z('Kokosöl', 'oel', 'g', [884, 100, 87.0, 0, 0, 0, 0], { mass: { el: 12, tl: 4 }, tipp: 'Unter etwa 24 °C ist es fest wie Butter. Natives Kokosöl schmeckt nach Kokos, mild gedämpftes ist neutral.' }),

  // ── Obst, Saft, Spirituosen ──
  'zitrone': z('Bio-Zitrone', 'obst', 'stk', [27, 0.2, 0, 3.0, 2.5, 0.1, 0.4], { gJe: 50, stueck: 'Bio-Zitrone', stuecke: 'Bio-Zitronen', mehr: 'Bio-Zitronen', m: ['histamin'], tipp: 'Unbehandelt kaufen – die Schale wird mitverwendet.' }),
  'zitronensaft': z('Zitronensaft', 'obst', 'ml', [27, 0.2, 0, 3.0, 2.5, 0.1, 0.4], { gJe: 1.03, mass: FLUESSIG, m: ['histamin'], kauf: { id: 'zitrone', pro: 45, teil: 'saft' } }),
  'zitronenschale': z('Abgeriebene Zitronenschale', 'obst', 'g', [47, 0.3, 0, 5.4, 4.2, 10.6, 1.5], { mass: { tl: 2, el: 6, msp: 0.4 }, m: ['histamin'], kauf: { id: 'zitrone', pro: 5, teil: 'schale' } }),
  'orange': z('Bio-Orange', 'obst', 'stk', [45, 0.2, 0, 9.4, 8.8, 0.2, 0.7], { gJe: 90, stueck: 'Bio-Orange', stuecke: 'Bio-Orangen', mehr: 'Bio-Orangen', m: ['histamin'], tipp: 'Unbehandelt kaufen – die Schale wird mitverwendet.' }),
  'orangensaft': z('Orangensaft (frisch gepresst)', 'obst', 'ml', [45, 0.2, 0, 9.4, 8.8, 0.2, 0.7], { gJe: 1.04, mass: FLUESSIG, m: ['histamin', 'fruktose'], kauf: { id: 'orange', pro: 90, teil: 'saft' } }),
  'orangenschale': z('Abgeriebene Orangenschale', 'obst', 'g', [97, 0.2, 0, 14.4, 10.0, 10.6, 1.5], { mass: { tl: 2, el: 6, msp: 0.4 }, m: ['histamin'], kauf: { id: 'orange', pro: 8, teil: 'schale' } }),
  'apfel': z('Äpfel, säuerlich', 'obst', 'g', [54, 0.2, 0, 11.4, 10.3, 2.0, 0.3], { m: ['fruktose'], tipp: 'Gewogen wird geschält und entkernt; ein mittelgroßer Apfel ergibt etwa 130 g. Gut sind Boskop oder Elstar.' }),
  'ananas': z('Ananas in Stücken (Dose, abgetropft)', 'obst', 'g', [60, 0.1, 0, 14.0, 13.0, 1.0, 0.4, 0.01], { m: ['histamin'], tipp: 'Im eigenen Saft, nicht in Sirup. Eine große Dose (565 g) enthält rund 340 g Frucht.' }),
  'rum': z('Rum (40 % vol.)', 'getraenk', 'ml', [243, 0, 0, 0, 0, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),
  'weinbrand': z('Weinbrand', 'getraenk', 'ml', [237, 0, 0, 0.5, 0.5, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),
  'kirschwasser': z('Kirschwasser', 'getraenk', 'ml', [243, 0, 0, 0, 0, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),
  'weisswein': z('Weißwein, trocken', 'getraenk', 'ml', [82, 0, 0, 2.6, 1.0, 0, 0.1], { gJe: 0.99, al: ['sulfit'], spur: ['milch', 'ei'], m: ['alkohol', 'histamin'], mass: FLUESSIG, tipp: 'Ein einfacher trockener Weißwein genügt. Manche Weine werden mit Milch- oder Hühnereiweiß, Gelatine oder Fischblase geklärt: Wer vegan backt oder Milch und Ei meidet, achtet auf die Angabe „vegan“ auf dem Etikett.' }),
  'eierlikoer': z('Eierlikör', 'getraenk', 'ml', [255, 6.7, 2.0, 25.5, 24.5, 0, 3.7, 0.05], { gJe: 1.1, al: ['ei'], spur: ['milch'], m: ['alkohol', 'zucker', 'tier'], mass: FLUESSIG }),

  // ── Zu Hause vorhanden ──
  'wasser': z('Wasser', 'haus', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 1, mass: FLUESSIG, ohneKauf: true }),
  'kaffee': z('Starker Kaffee, abgekühlt', 'haus', 'ml', [2, 0.1, 0, 0.3, 0, 0, 0.1], { gJe: 1, mass: FLUESSIG, ohneKauf: true, tipp: 'Frisch gebrüht und abgekühlt. Für Kinder gelingt das Rezept auch mit Milch oder Wasser.' }),
};

// Kurznamen für den Fließtext der Arbeitsschritte („280 g Mehl“ statt „280 g Weizenmehl Type 405“)
const KURZ = {
  'weizenmehl-405': 'Mehl', 'weizenmehl-550': 'Mehl', 'dinkelmehl-630': 'Dinkelmehl', 'roggenmehl-1150': 'Roggenmehl', 'glutenfreie-mehlmischung': 'glutenfreie Mehlmischung',
  'hartweizengriess': 'Grieß', 'haferflocken': 'Haferflocken', 'filoteig': 'Filoteig', 'brauner-zucker': 'brauner Zucker', 'kandis': 'Kandis', 'honig': 'Honig',
  'dulce-de-leche': 'Dulce de Leche', 'laktosefreie-butter': 'laktosefreie Butter', 'margarine': 'Margarine', 'milch': 'Milch', 'sahne': 'Sahne', 'quark': 'Quark',
  'mandeln-gemahlen': 'gemahlene Mandeln', 'mandeln-ganz': 'ganze Mandeln', 'mandeln-gehobelt': 'gehobelte Mandeln', 'mandeln-gehackt': 'gehackte Mandeln',
  'haselnuesse-gemahlen': 'gemahlene Haselnüsse', 'haselnuesse-gehackt': 'gehackte Haselnüsse', 'haselnuesse-ganz': 'Haselnusskerne', 'pistazien': 'Pistazien',
  'datteln': 'Datteln', 'zartbitterschokolade': 'Zartbitterschokolade', 'zartbitterkuvertuere': 'Zartbitter-Kuvertüre', 'zimt': 'Zimt', 'anis': 'Anis', 'kardamom': 'Kardamom',
  'nelken': 'gemahlene Nelken', 'ingwer': 'gemahlener Ingwer', 'muskat': 'Muskat', 'pfeffer-weiss': 'weißer Pfeffer', 'zuckerstreusel': 'Zuckerstreusel',
  'zitronenschale': 'Zitronenschale', 'orangenschale': 'Orangenschale', 'orangensaft': 'Orangensaft', 'rum': 'Rum', 'johannisbeergelee': 'Johannisbeergelee',
  'maisgriess': 'Maisgrieß', 'blaetterteig': 'Blätterteig', 'puddingpulver-vanille': 'Vanille-Puddingpulver', 'kondensmilch-gezuckert': 'gezuckerte Kondensmilch',
  'frischkaese': 'Frischkäse', 'schmand': 'Schmand', 'joghurt': 'Joghurt', 'mandeln-gestiftelt': 'Mandelstifte', 'pekannuesse': 'Pekannüsse', 'erdnuesse': 'Erdnüsse',
  'erdnussbutter': 'Erdnussbutter', 'sesam': 'Sesam', 'tahin': 'Tahin', 'proteinpulver': 'Proteinpulver', 'mandelmehl-entoelt': 'entöltes Mandelmehl', 'weisswein': 'Weißwein', 'mohn': 'Mohn', 'feigen-getrocknet': 'getrocknete Feigen', 'aprikosen-getrocknet': 'getrocknete Aprikosen',
  'cranberrys': 'Cranberrys', 'weisse-kuvertuere': 'weiße Kuvertüre', 'nougat': 'Nougat', 'schokostreusel': 'Schokostreusel', 'piment': 'Piment', 'apfel': 'Äpfel',
  'ananas': 'Ananasstücke', 'kaffee': 'kalter Kaffee', 'dinkelvollkornmehl': 'Dinkelvollkornmehl', 'olivenoel': 'Olivenöl',
};
for (const [id, kurz] of Object.entries(KURZ)) ZUTATEN[id].kurz = kurz;
for (const id of ['ei', 'eigelb', 'eiweiss']) ZUTATEN[id].halb = 'verquirlen und abwiegen';

// Einordnung für die Ernährungsweisen (Feld `w`). Als Listen, damit sich die Zuordnung auf einen Blick prüfen lässt.
// Maßstab: Paleo meidet Getreide, Hülsenfrüchte, Milch, raffinierten Zucker und stark Verarbeitetes (Cordain et al. 2005);
// die Vollwert-Ernährung meidet Auszugsmehl, isolierten Zucker und stark Verarbeitetes (Koerber, Männle, Leitzmann);
// `basis` sind die Zutaten, auf denen die mediterrane Kost aufbaut (Willett et al. 1995).
const MEHL_HELL = ['weizenmehl-405', 'weizenmehl-550', 'dinkelmehl-630', 'roggenmehl-1150', 'glutenfreie-mehlmischung', 'speisestaerke', 'hartweizengriess',
  'reismehl', 'maisgriess', 'filoteig', 'blaetterteig', 'backoblaten-50', 'backoblaten-70', 'backoblaten-gf', 'butterkekse', 'cornflakes', 'puddingpulver-vanille'];
const NUESSE = ['mandeln-gemahlen', 'mandeln-ganz', 'mandeln-gehobelt', 'mandeln-gehackt', 'mandeln-gestiftelt', 'haselnuesse-gemahlen', 'haselnuesse-gehackt',
  'haselnuesse-ganz', 'walnuesse', 'pistazien', 'pekannuesse', 'pinienkerne'];
const EINORDNUNG = {
  getreide: [...MEHL_HELL, 'haferflocken', 'dinkelvollkornmehl', 'haferdrink'],
  huelse: ['kichererbsenmehl', 'erdnuesse', 'erdnussbutter'],
  raffiniert: ['zucker', 'puderzucker', 'brauner-zucker', 'vanillezucker', 'hagelzucker', 'kandis', 'aprikosenkonfituere', 'himbeerkonfituere', 'johannisbeergelee',
    'pflaumenmus', 'dulce-de-leche', 'kondensmilch-gezuckert', 'butterkekse', 'cornflakes', 'marzipanrohmasse', 'cranberrys', 'zitronat', 'orangeat', 'belegkirschen',
    'zartbitterschokolade', 'zartbitterkuvertuere', 'vollmilchkuvertuere', 'weisse-kuvertuere', 'vollmilchschokolade', 'nougat', 'schokostreusel', 'zuckerstreusel',
    'erdnussbutter', 'eierlikoer'],
  auszug: MEHL_HELL,
  verarbeitet: ['margarine', 'erythrit', 'puddingpulver-vanille', 'bittermandelaroma', 'zuckerstreusel', 'belegkirschen', 'butterkekse', 'cornflakes', 'blaetterteig',
    'kondensmilch-gezuckert', 'dulce-de-leche', 'nougat', 'glutenfreie-mehlmischung', 'backoblaten-gf', 'eierlikoer', 'proteinpulver'],
  basis: [...NUESSE, 'olivenoel', 'erdnuesse', 'sesam', 'tahin', 'mohn', 'datteln', 'rosinen', 'feigen-getrocknet', 'aprikosen-getrocknet', 'kichererbsenmehl',
    'dinkelvollkornmehl', 'haferflocken', 'apfel', 'ananas', 'zitrone', 'zitronensaft', 'zitronenschale', 'orange', 'orangensaft', 'orangenschale'],
};
for (const [merkmal, ids] of Object.entries(EINORDNUNG)) for (const id of ids) ZUTATEN[id].w = [...(ZUTATEN[id].w || []), merkmal];

// Glykämischer Index je Zutat (Glukose = 100) – gerundete Schätzwerte nach den International Tables of Glycemic Index and Glycemic
// Load Values (Atkinson, Foster-Powell, Brand-Miller: Diabetes Care 2008; Atkinson et al.: Am J Clin Nutr 2021). Für Mehle gilt der
// Wert des daraus gebackenen Brots, für Nüsse ein vorsichtiger Wert (sie enthalten zu wenig Kohlenhydrate für eine Messung).
// Der GI eines Gebäcks lässt sich daraus nur schätzen – rechnen/ernaehrung.js kennzeichnet das Ergebnis deshalb immer als Schätzung.
const GI = {
  'zucker': 65, 'puderzucker': 65, 'brauner-zucker': 65, 'vanillezucker': 65, 'hagelzucker': 65, 'kandis': 65, 'zuckerstreusel': 65, 'zuckerruebensirup': 65,
  'honig': 60, 'ahornsirup': 54, 'kokosbluetenzucker': 54, 'erythrit': 0,
  'aprikosenkonfituere': 51, 'himbeerkonfituere': 51, 'johannisbeergelee': 51, 'pflaumenmus': 51, 'dulce-de-leche': 61, 'kondensmilch-gezuckert': 61,
  'weizenmehl-405': 70, 'weizenmehl-550': 70, 'dinkelmehl-630': 70, 'roggenmehl-1150': 65, 'dinkelvollkornmehl': 65, 'glutenfreie-mehlmischung': 75,
  'speisestaerke': 85, 'hartweizengriess': 60, 'haferflocken': 55, 'kichererbsenmehl': 40, 'reismehl': 85, 'maisgriess': 70, 'filoteig': 70, 'blaetterteig': 60,
  'backoblaten-50': 75, 'backoblaten-70': 75, 'backoblaten-gf': 80, 'butterkekse': 60, 'cornflakes': 81, 'puddingpulver-vanille': 85, 'backpulver': 85,
  'milch': 31, 'haferdrink': 60, 'sahne': 30, 'quark': 30, 'frischkaese': 30, 'schmand': 30, 'joghurt': 35, 'proteinpulver': 30,
  ...Object.fromEntries(NUESSE.map((id) => [id, 15])), 'mandelmehl-entoelt': 15, 'erdnuesse': 14, 'erdnussbutter': 25, 'sesam': 35, 'tahin': 35, 'mohn': 35, 'kokosraspel': 40, 'marzipanrohmasse': 60,
  'datteln': 50, 'rosinen': 64, 'feigen-getrocknet': 61, 'aprikosen-getrocknet': 31, 'cranberrys': 64, 'zitronat': 68, 'orangeat': 68, 'belegkirschen': 68,
  'zartbitterschokolade': 25, 'zartbitterkuvertuere': 25, 'vollmilchkuvertuere': 42, 'weisse-kuvertuere': 44, 'vollmilchschokolade': 42, 'nougat': 45,
  'schokostreusel': 40, 'kakao': 20,
  'zitrone': 20, 'zitronensaft': 20, 'orange': 43, 'orangensaft': 50, 'apfel': 36, 'ananas': 58, 'eierlikoer': 60,
};
for (const [id, wert] of Object.entries(GI)) ZUTATEN[id].gi = wert;

/**
 * Beugung der Namen im Fließtext der Arbeitsschritte: Nominativ → [Akkusativ, Dativ], nur wo die Form abweicht.
 * „Gib 100 g braunen Zucker dazu“ · „Bestreue die Fläche mit 50 g gemahlenen Mandeln“
 */
export const BEUGUNG = {
  'brauner Zucker': ['braunen Zucker', 'braunem Zucker'], 'gemahlener Ingwer': ['gemahlenen Ingwer', 'gemahlenem Ingwer'], 'weißer Pfeffer': ['weißen Pfeffer', 'weißem Pfeffer'],
  'glutenfreie Mehlmischung': [null, 'glutenfreier Mehlmischung'], 'laktosefreie Butter': [null, 'laktosefreier Butter'],
  'gemahlene Mandeln': [null, 'gemahlenen Mandeln'], 'entöltes Mandelmehl': [null, 'entöltem Mandelmehl'], 'ganze Mandeln': [null, 'ganzen Mandeln'], 'gehobelte Mandeln': [null, 'gehobelten Mandeln'], 'gehackte Mandeln': [null, 'gehackten Mandeln'],
  'gemahlene Haselnüsse': [null, 'gemahlenen Haselnüssen'], 'gehackte Haselnüsse': [null, 'gehackten Haselnüssen'], 'Haselnusskerne': [null, 'Haselnusskernen'], 'Walnusskerne': [null, 'Walnusskernen'],
  'gemahlene Nelken': [null, 'gemahlenen Nelken'], 'Zuckerstreusel': [null, 'Zuckerstreuseln'], 'Kokosraspel': [null, 'Kokosraspeln'],
  'Eier': [null, 'Eiern'], 'glutenfreie Backoblate': [null, 'glutenfreier Backoblate'], 'glutenfreie Backoblaten': [null, 'glutenfreien Backoblaten'],
  'gezuckerte Kondensmilch': [null, 'gezuckerter Kondensmilch'], 'Mandelstifte': [null, 'Mandelstiften'], 'Pekannüsse': [null, 'Pekannüssen'], 'Erdnüsse': [null, 'Erdnüssen'],
  'Pinienkerne': [null, 'Pinienkernen'], 'getrocknete Feigen': [null, 'getrockneten Feigen'], 'getrocknete Aprikosen': [null, 'getrockneten Aprikosen'],
  'weiße Kuvertüre': [null, 'weißer Kuvertüre'], 'Schokostreusel': [null, 'Schokostreuseln'], 'Äpfel': [null, 'Äpfeln'], 'Ananasstücke': [null, 'Ananasstücken'],
  'kalter Kaffee': ['kalten Kaffee', 'kaltem Kaffee'], 'Butterkekse': [null, 'Butterkeksen'],
};

/** Namen der Küchenmaße: [Einzahl, Mehrzahl, Kurzform] */
export const MASSE = {
  tl: ['Teelöffel', 'Teelöffel', 'TL'], el: ['Esslöffel', 'Esslöffel', 'EL'], prise: ['Prise', 'Prisen', null],
  msp: ['Messerspitze', 'Messerspitzen', 'Msp.'], pck: ['Päckchen', 'Päckchen', 'Pck.'], tr: ['Tropfen', 'Tropfen', null],
};

/** Menge einer Rezeptzeile in der Grundeinheit der Zutat (g, ml oder Stück). */
export function inGrundeinheit(zutatId, menge, mass) {
  if (!mass) return menge;
  const zt = ZUTATEN[zutatId];
  const faktor = zt && zt.mass && zt.mass[mass];
  if (!faktor) throw new Error(`Zutat ${zutatId} kennt das Maß „${mass}“ nicht`);
  return menge * faktor;
}

// Eigene Zutaten des Geräts (Eingabemaske für eigene Rezepte). Sie tragen eigen: true, und wo Angaben fehlen ohneAngaben
// (Allergene und Merkmale nicht bestätigt) bzw. ohneNaehr (keine Nährwerte) – dann verspricht die App nichts.
const eigeneKennungen = new Set();
/**
 * Hängt die eigenen Zutaten dieses Geräts ein und nimmt die bisherigen heraus (kern/eigene.js ruft das beim Start und nach
 * jeder Änderung auf). eintraege: { 'mein-…': Eintrag in der Form von ZUTATEN } – Stammzutaten lassen sich so nicht überschreiben.
 */
export function eigeneZutatenSetzen(eintraege) {
  for (const id of eigeneKennungen) delete ZUTATEN[id];
  eigeneKennungen.clear();
  for (const [id, zt] of Object.entries(eintraege || {})) {
    if (!zt || typeof zt !== 'object' || !id.startsWith('mein-') || Object.hasOwn(ZUTATEN, id)) continue;
    ZUTATEN[id] = zt;
    eigeneKennungen.add(id);
  }
}

/** Gewicht in Gramm aus einer Menge in Grundeinheit. */
export const inGramm = (zutatId, grundmenge) => grundmenge * (ZUTATEN[zutatId].gJe ?? 1);
