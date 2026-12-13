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
  'filoteig': z('Filo- oder Yufkateig', 'kuehl', 'g', [285, 2.0, 0.4, 57.0, 1.5, 2.5, 8.5, 1.0], { al: ['gluten'] }),
  'backoblaten-50': z('Backoblaten 50 mm', 'back', 'stk', [345, 1.0, 0.2, 77.0, 0.5, 2.5, 8.0], { gJe: 0.3, al: ['gluten'], stueck: 'Backoblate', stuecke: 'Backoblaten', ganz: true, mehr: 'Backoblaten 50 mm' }),
  'backoblaten-70': z('Backoblaten 70 mm', 'back', 'stk', [345, 1.0, 0.2, 77.0, 0.5, 2.5, 8.0], { gJe: 0.5, al: ['gluten'], stueck: 'Backoblate', stuecke: 'Backoblaten', ganz: true, mehr: 'Backoblaten 70 mm' }),
  'backoblaten-gf': z('Glutenfreie Backoblaten', 'back', 'stk', [350, 0.5, 0.1, 85.0, 0.5, 1.0, 0.5], { gJe: 0.5, stueck: 'glutenfreie Backoblate', stuecke: 'glutenfreie Backoblaten', ganz: true, mehr: 'Glutenfreie Backoblaten', tipp: 'Aus Kartoffel- oder Maisstärke; gibt es im Reformhaus und online.' }),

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
  'erythrit': z('Erythrit', 'zucker', 'g', [0, 0, 0, 0, 0, 0, 0], { m: ['polyol'], mass: { el: 14, tl: 5 }, tipp: 'Für Mürbeteig und zum Bestäuben vorher im Mixer zu Puder mahlen. Zuckeralkohol: zählt nicht als Kohlenhydrat, kann in großen Mengen abführend wirken.' }),
  'aprikosenkonfituere': z('Aprikosenkonfitüre', 'aufstrich', 'g', [245, 0.1, 0, 59.0, 56.0, 0.9, 0.4], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'johannisbeergelee': z('Rotes Johannisbeergelee', 'aufstrich', 'g', [258, 0, 0, 63.0, 62.0, 0.4, 0.2], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'pflaumenmus': z('Pflaumenmus', 'aufstrich', 'g', [213, 0.3, 0.1, 50.0, 46.0, 2.0, 1.0], { m: ['zucker', 'fruktose'], mass: { el: 20, tl: 7 } }),
  'dulce-de-leche': z('Dulce de Leche (Milchkaramell)', 'aufstrich', 'g', [318, 7.5, 4.8, 55.0, 53.0, 0, 6.5, 0.3], { al: ['milch'], lak: 9, m: ['zucker', 'tier'], mass: { el: 22, tl: 8 }, tipp: 'Ersatz: eine Dose gezuckerte Kondensmilch 2½ Stunden im Wasserbad kochen.' }),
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

  // ── Eier ──
  'ei': z('Ei (Größe M)', 'eier', 'stk', [143, 10.0, 2.9, 0.6, 0.6, 0, 12.5, 0.36], { gJe: 50, al: ['ei'], m: ['tier'], stueck: 'Ei', stuecke: 'Eier', mehr: 'Eier (Größe M)' }),
  'eigelb': z('Eigelb', 'eier', 'stk', [330, 28.0, 9.0, 0.6, 0.6, 0, 16.0, 0.13], { gJe: 19, al: ['ei'], m: ['tier'], stueck: 'Eigelb', stuecke: 'Eigelb', mehr: 'Eigelb', kauf: { id: 'ei', pro: 1, teil: 'gelb' } }),
  'eiweiss': z('Eiweiß', 'eier', 'stk', [49, 0.2, 0, 0.7, 0.7, 0, 11.0, 0.42], { gJe: 31, al: ['ei'], m: ['tier'], stueck: 'Eiweiß', stuecke: 'Eiweiß', mehr: 'Eiweiß', kauf: { id: 'ei', pro: 1, teil: 'weiss' } }),

  // ── Nüsse & Trockenfrüchte ──
  'mandeln-gemahlen': z('Mandeln, gemahlen', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', mass: { el: 8, tl: 3 } }),
  'mandeln-ganz': z('Mandeln, ganz', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['stueckig'] }),
  'mandeln-gehobelt': z('Mandeln, gehobelt', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', mass: { el: 6 } }),
  'mandeln-gehackt': z('Mandeln, gehackt', 'nuss', 'g', [611, 53.0, 4.2, 5.7, 4.5, 11.4, 22.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['stueckig'], mass: { el: 9 } }),
  'haselnuesse-gemahlen': z('Haselnüsse, gemahlen', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', mass: { el: 8, tl: 3 } }),
  'haselnuesse-gehackt': z('Haselnüsse, gehackt', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', m: ['stueckig'], mass: { el: 9 } }),
  'haselnuesse-ganz': z('Haselnusskerne', 'nuss', 'g', [656, 62.0, 4.6, 6.0, 4.2, 8.2, 14.0, 0.01], { al: ['nuss'], nuss: 'Haselnüsse', m: ['stueckig'] }),
  'walnuesse': z('Walnusskerne', 'nuss', 'g', [674, 63.0, 6.3, 6.5, 2.8, 6.1, 15.0, 0.01], { al: ['nuss'], nuss: 'Walnüsse', m: ['stueckig', 'histamin'] }),
  'pistazien': z('Pistazienkerne, ungesalzen', 'nuss', 'g', [595, 48.0, 6.0, 14.0, 7.5, 9.5, 20.0, 0.01], { al: ['nuss'], nuss: 'Pistazien', m: ['stueckig'] }),
  'kokosraspel': z('Kokosraspel', 'nuss', 'g', [650, 63.0, 56.0, 6.5, 6.5, 15.0, 6.5, 0.05], { mass: { el: 6 } }),
  'marzipanrohmasse': z('Marzipanrohmasse', 'back', 'g', [490, 30.0, 2.5, 42.0, 40.0, 6.0, 11.0, 0.02], { al: ['nuss'], nuss: 'Mandeln', m: ['zucker'] }),
  'datteln': z('Datteln, entsteint', 'nuss', 'g', [290, 0.5, 0.1, 66.0, 64.0, 8.5, 2.0, 0.02], { m: ['fruktose'] }),
  'rosinen': z('Sultaninen', 'nuss', 'g', [309, 0.5, 0.2, 70.0, 68.0, 4.5, 2.6, 0.05], { m: ['fruktose'], spur: ['sulfit'], mass: { el: 12 } }),
  'zitronat': z('Zitronat', 'back', 'g', [310, 0.3, 0.1, 76.0, 68.0, 1.5, 0.2, 0.2], { al: ['sulfit'], m: ['zucker', 'fruktose'], mass: { el: 12 } }),
  'orangeat': z('Orangeat', 'back', 'g', [305, 0.3, 0.1, 75.0, 66.0, 2.0, 0.3, 0.1], { al: ['sulfit'], m: ['zucker', 'fruktose'], mass: { el: 12 } }),
  'belegkirschen': z('Belegkirschen', 'back', 'g', [320, 0.1, 0, 79.0, 70.0, 1.0, 0.3, 0.05], { m: ['zucker', 'fruktose', 'farbe'], spur: ['sulfit'] }),

  // ── Schokolade & Kakao ──
  'zartbitterschokolade': z('Zartbitterschokolade (mind. 50 % Kakao)', 'schoko', 'g', [530, 33.0, 20.0, 46.0, 43.0, 8.0, 6.0, 0.02], { al: ['soja'], spur: ['milch', 'nuss'], m: ['histamin', 'zucker'] }),
  'zartbitterkuvertuere': z('Zartbitter-Kuvertüre', 'schoko', 'g', [550, 38.0, 23.0, 40.0, 36.0, 9.5, 6.5, 0.02], { al: ['soja'], spur: ['milch', 'nuss'], m: ['histamin', 'zucker'] }),
  'vollmilchkuvertuere': z('Vollmilch-Kuvertüre', 'schoko', 'g', [556, 36.0, 22.0, 50.0, 49.0, 2.5, 7.0, 0.2], { al: ['milch', 'soja'], spur: ['nuss'], lak: 7, m: ['histamin', 'zucker', 'tier'] }),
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
  'salz': z('Salz', 'gewuerz', 'g', [0, 0, 0, 0, 0, 0, 0, 100], { mass: { tl: 6, prise: 0.4, msp: 0.6 } }),
  'rosenwasser': z('Rosenwasser', 'back', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 1, mass: FLUESSIG, tipp: 'Steht bei den Backaromen oder im orientalischen Regal; auch in der Apotheke.' }),
  'bittermandelaroma': z('Bittermandel-Aroma', 'back', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 0.9, mass: { tr: 0.05, pck: 2 } }),

  // ── Triebmittel ──
  'backpulver': z('Backpulver', 'back', 'g', [100, 0, 0, 25.0, 0, 0, 0, 29], { spur: ['gluten'], mass: { pck: 15, tl: 3.5, msp: 0.5 } }),
  'natron': z('Natron', 'back', 'g', [0, 0, 0, 0, 0, 0, 0, 68], { mass: { tl: 4, msp: 0.5, pck: 5 } }),
  'hirschhornsalz': z('Hirschhornsalz', 'back', 'g', [0, 0, 0, 0, 0, 0, 0], { mass: { tl: 3.5, msp: 0.5 }, tipp: 'Nur für flaches Gebäck. Riecht beim Backen stechend nach Ammoniak – das verfliegt vollständig.' }),
  'pottasche': z('Pottasche', 'back', 'g', [0, 0, 0, 0, 0, 0, 0], { mass: { tl: 5, msp: 0.6 } }),
  'zuckerstreusel': z('Bunte Zuckerstreusel', 'back', 'g', [405, 2.0, 1.5, 95.0, 88.0, 0, 0.2, 0.01], { m: ['zucker', 'farbe'], mass: { el: 12, tl: 4 } }),

  // ── Öl ──
  'olivenoel': z('Olivenöl', 'oel', 'ml', [884, 100, 14.5, 0, 0, 0, 0], { gJe: 0.92, mass: FLUESSIG }),
  'sonnenblumenoel': z('Sonnenblumenöl', 'oel', 'ml', [884, 100, 10.5, 0, 0, 0, 0], { gJe: 0.92, mass: FLUESSIG }),

  // ── Obst, Saft, Spirituosen ──
  'zitrone': z('Bio-Zitrone', 'obst', 'stk', [27, 0.2, 0, 3.0, 2.5, 0.1, 0.4], { gJe: 50, stueck: 'Bio-Zitrone', stuecke: 'Bio-Zitronen', mehr: 'Bio-Zitronen', m: ['histamin'], tipp: 'Unbehandelt kaufen – die Schale wird mitverwendet.' }),
  'zitronensaft': z('Zitronensaft', 'obst', 'ml', [27, 0.2, 0, 3.0, 2.5, 0.1, 0.4], { gJe: 1.03, mass: FLUESSIG, m: ['histamin'], kauf: { id: 'zitrone', pro: 45, teil: 'saft' } }),
  'zitronenschale': z('Abgeriebene Zitronenschale', 'obst', 'g', [47, 0.3, 0, 5.4, 4.2, 10.6, 1.5], { mass: { tl: 2, el: 6, msp: 0.4 }, m: ['histamin'], kauf: { id: 'zitrone', pro: 5, teil: 'schale' } }),
  'orange': z('Bio-Orange', 'obst', 'stk', [45, 0.2, 0, 9.4, 8.8, 0.2, 0.7], { gJe: 90, stueck: 'Bio-Orange', stuecke: 'Bio-Orangen', mehr: 'Bio-Orangen', m: ['histamin'], tipp: 'Unbehandelt kaufen – die Schale wird mitverwendet.' }),
  'orangensaft': z('Orangensaft (frisch gepresst)', 'obst', 'ml', [45, 0.2, 0, 9.4, 8.8, 0.2, 0.7], { gJe: 1.04, mass: FLUESSIG, m: ['histamin', 'fruktose'], kauf: { id: 'orange', pro: 90, teil: 'saft' } }),
  'orangenschale': z('Abgeriebene Orangenschale', 'obst', 'g', [97, 0.2, 0, 14.4, 10.0, 10.6, 1.5], { mass: { tl: 2, el: 6, msp: 0.4 }, m: ['histamin'], kauf: { id: 'orange', pro: 8, teil: 'schale' } }),
  'rum': z('Rum (40 % vol.)', 'getraenk', 'ml', [243, 0, 0, 0, 0, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),
  'weinbrand': z('Weinbrand', 'getraenk', 'ml', [237, 0, 0, 0.5, 0.5, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),
  'kirschwasser': z('Kirschwasser', 'getraenk', 'ml', [243, 0, 0, 0, 0, 0, 0], { gJe: 0.95, m: ['alkohol', 'histamin'], mass: FLUESSIG }),

  // ── Zu Hause vorhanden ──
  'wasser': z('Wasser', 'haus', 'ml', [0, 0, 0, 0, 0, 0, 0], { gJe: 1, mass: FLUESSIG, ohneKauf: true }),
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
};
for (const [id, kurz] of Object.entries(KURZ)) ZUTATEN[id].kurz = kurz;
for (const id of ['ei', 'eigelb', 'eiweiss']) ZUTATEN[id].halb = 'verquirlen und abwiegen';

/**
 * Beugung der Namen im Fließtext der Arbeitsschritte: Nominativ → [Akkusativ, Dativ], nur wo die Form abweicht.
 * „Gib 100 g braunen Zucker dazu“ · „Bestreue die Fläche mit 50 g gemahlenen Mandeln“
 */
export const BEUGUNG = {
  'brauner Zucker': ['braunen Zucker', 'braunem Zucker'], 'gemahlener Ingwer': ['gemahlenen Ingwer', 'gemahlenem Ingwer'], 'weißer Pfeffer': ['weißen Pfeffer', 'weißem Pfeffer'],
  'glutenfreie Mehlmischung': [null, 'glutenfreier Mehlmischung'], 'laktosefreie Butter': [null, 'laktosefreier Butter'],
  'gemahlene Mandeln': [null, 'gemahlenen Mandeln'], 'ganze Mandeln': [null, 'ganzen Mandeln'], 'gehobelte Mandeln': [null, 'gehobelten Mandeln'], 'gehackte Mandeln': [null, 'gehackten Mandeln'],
  'gemahlene Haselnüsse': [null, 'gemahlenen Haselnüssen'], 'gehackte Haselnüsse': [null, 'gehackten Haselnüssen'], 'Haselnusskerne': [null, 'Haselnusskernen'], 'Walnusskerne': [null, 'Walnusskernen'],
  'gemahlene Nelken': [null, 'gemahlenen Nelken'], 'Zuckerstreusel': [null, 'Zuckerstreuseln'], 'Kokosraspel': [null, 'Kokosraspeln'],
  'Eier': [null, 'Eiern'], 'glutenfreie Backoblate': [null, 'glutenfreier Backoblate'], 'glutenfreie Backoblaten': [null, 'glutenfreien Backoblaten'],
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

/** Gewicht in Gramm aus einer Menge in Grundeinheit. */
export const inGramm = (zutatId, grundmenge) => grundmenge * (ZUTATEN[zutatId].gJe ?? 1);
