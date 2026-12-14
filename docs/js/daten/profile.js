// Gesundheitsprofile und Tauschregeln – reine Daten ohne Logik. Die Auswertung steht in rechnen/eignung.js.
// Grundlage: konzept/recherche/gesundheit.md (BfR, Verbraucherzentrale, DGE, LMIV, VO (EU) 828/2014 …).
// Krümelwerk gibt Informationen aus den Zutaten, keine medizinische Beratung und nie ein Urteil wie „für Diabetiker geeignet“.
//
// Felder eines Profils:
//   id, name, kurz (knappe Bezeichnung für Titel und Listen), gruppe (siehe GRUPPEN), icon (aus ICON_NAMEN), text (was Krümelwerk dann tut)
//   allergene  Kürzel aus ALLERGENE, die strikt zu meiden sind: Zutat enthält es → „passt nicht“ (außer es gibt einen Tausch), Spur → „mit Vorsicht“
//   vorsicht   Kürzel aus ALLERGENE, die nur einen Hinweis wert sind (für andere Ansichten, z. B. den Scanner)
//   merkmale   { merkmal: Satz } – Zutaten mit diesem Merkmal (ZUTATEN[].m) passen nicht; {z} = Zutaten
//   achtung    { merkmal: Satz } – Zutaten mit diesem Merkmal bekommen „mit Vorsicht“
//   weich      { zutat: { text, nurMit? } } – Zutat mit Allergen ergibt nur „mit Vorsicht“ (z. B. Sojalecithin), bei nurMit nur,
//              wenn das Rezept die Anpassung dieser Art erlaubt
//   info       [{ zutaten: [...], text }] – zusätzlicher Satz, wenn eine dieser Zutaten im Rezept steckt (ändert die Stufe nicht)
//   frei       Satz, wenn das Rezept für dieses Profil nichts Auffälliges enthält (Bestätigung statt Schweigen)
//   immer      Satz, der bei jedem Rezept dazukommt, das nicht „passt nicht“ ist (z. B. Glutenfrei-Zeichen)
//   tausch     Tauscharten (Schlüssel in TAUSCH), die dieses Profil nutzen darf
//   wunsch     { art, merkmal } – tauscht auch ohne Unverträglichkeit, wenn das Rezept es erlaubt (Zucker → Erythrit bei Diabetes)
//   laktose, diabetes, herz, rohesEi: true – besondere Prüfungen in eignung.js
//   cumarin    { kg, achtungBis } – Körpergewicht für die Rechnung; „mit Vorsicht“, wenn die Tagesmenge schon mit so wenigen Stück erreicht ist
import { ZUTATEN } from './zutaten.js';

export const GRUPPEN = [
  { id: 'allergie', name: 'Allergien', text: 'Die kennzeichnungspflichtigen Allergene der EU, aus jeder einzelnen Zutat berechnet.' },
  { id: 'unvertraeglichkeit', name: 'Unverträglichkeiten', text: 'Getauscht wird nur, wo das Rezept es küchentechnisch verträgt.' },
  { id: 'stoffwechsel', name: 'Stoffwechsel', text: 'Zahlen statt Urteil: Kohlenhydrate und Fette je Stück.' },
  { id: 'lebenslage', name: 'Lebenslage', text: 'Alkohol, rohes Ei, Honig, ganze Nüsse und Cumarin im Blick.' },
  { id: 'ernaehrung', name: 'Ernährungsweise', text: 'Was in den Teig darf – und was Krümelwerk dafür einsetzt.' },
];

// Nüsse, Marzipan, Schokolade und Kuvertüre – oft im selben Betrieb wie Erdnüsse verarbeitet
const SCHOKO_NUSS = Object.keys(ZUTATEN).filter((id) => (ZUTATEN[id].al || []).includes('nuss') || (ZUTATEN[id].regal === 'schoko' && id !== 'kakao'));

export const PROFILE = [
  // ── Allergien ──
  {
    id: 'milcheiweiss', name: 'Milcheiweiß-Allergie', kurz: 'Ohne Milcheiweiß', gruppe: 'allergie', icon: 'milch',
    frei: 'Keine Zutat enthält Milch.',
    text: 'Butter, Milch und Vollmilch-Kuvertüre werden getauscht, wo das Rezept es verträgt. Laktosefreie Produkte helfen hier nicht – sie enthalten Milcheiweiß.',
    allergene: ['milch'], tausch: ['milchfrei'],
  },
  {
    id: 'ei', name: 'Hühnerei-Allergie', kurz: 'Ohne Ei', gruppe: 'allergie', icon: 'ei',
    frei: 'Keine Zutat enthält Ei.',
    text: 'Ei, Eigelb und Eiweiß werden durch Milch, Wasser oder Quark ersetzt, wenn das Rezept ohne Ei gelingt. Auch durchgebackenes Ei gilt nicht pauschal als verträglich.',
    allergene: ['ei'], tausch: ['eifrei'],
  },
  {
    id: 'nuss', name: 'Schalenfrüchte (Nüsse)', kurz: 'Ohne Nüsse', gruppe: 'allergie', icon: 'nuss',
    frei: 'Keine Zutat enthält Schalenfrüchte.',
    text: 'Mandeln, Haselnüsse, Walnüsse, Pistazien und Marzipan lassen sich in Plätzchen nicht gleichwertig ersetzen – solche Rezepte passen nicht.',
    allergene: ['nuss'],
    info: [{ zutaten: ['kokosraspel'], text: 'Kokos zählt rechtlich nicht zu den Schalenfrüchten; ob du es verträgst, klärst du am besten ärztlich.' }],
  },
  {
    id: 'erdnuss', name: 'Erdnuss-Allergie', kurz: 'Ohne Erdnuss', gruppe: 'allergie', icon: 'schild',
    frei: 'Keine Zutat enthält Erdnüsse.',
    text: 'Prüft jede Zutat auf Erdnüsse und Spuren davon. Erdnüsse sind Hülsenfrüchte und ein eigenes Allergen.',
    allergene: ['erdnuss'],
    info: [{ zutaten: SCHOKO_NUSS, text: 'Nüsse, Marzipan und Schokolade werden oft dort verarbeitet, wo auch Erdnüsse verarbeitet werden – achte auf den Spurenhinweis auf dem Etikett.' }],
  },
  {
    id: 'soja', name: 'Soja-Allergie', kurz: 'Ohne Soja', gruppe: 'allergie', icon: 'schild',
    frei: 'Keine Zutat enthält Soja.',
    text: 'Zeigt, wo Soja steckt – in Schokolade meist als Sojalecithin (E 322). Das vertragen viele, aber nicht alle; Schokolade ohne Soja gibt es.',
    allergene: ['soja'],
    weich: Object.fromEntries(['zartbitterschokolade', 'zartbitterkuvertuere', 'vollmilchkuvertuere'].map((id) => [id, {
      text: 'In Schokolade und Kuvertüre steckt Soja meist nur als Sojalecithin (E 322). Viele mit Sojaallergie vertragen das, sicher ist es nicht – nimm eine Sorte ohne Soja in der Zutatenliste.',
    }])),
  },
  {
    id: 'sesam', name: 'Sesam-Allergie', kurz: 'Ohne Sesam', gruppe: 'allergie', icon: 'schild',
    frei: 'Keine Zutat enthält Sesam.',
    text: 'Prüft jede Zutat auf Sesam und Spuren davon.',
    allergene: ['sesam'],
  },

  // ── Unverträglichkeiten ──
  {
    id: 'glutenfrei', name: 'Zöliakie · glutenfrei', kurz: 'Glutenfrei', gruppe: 'unvertraeglichkeit', icon: 'korn',
    frei: 'Keine Zutat enthält Gluten.',
    text: 'Weizen-, Dinkel- und Roggenmehl werden gegen eine glutenfreie Mehlmischung getauscht, Backoblaten gegen glutenfreie – wenn das Rezept es verträgt. Zutaten, die Gluten als Spur enthalten können, werden markiert.',
    allergene: ['gluten'], tausch: ['glutenfrei'],
    weich: {
      haferflocken: { nurMit: 'glutenfrei', text: 'Haferflocken nur ausdrücklich glutenfrei kaufen (gewöhnlicher Hafer ist meist mit Weizen verunreinigt). Ob du Hafer verträgst, klärst du bitte ärztlich.' },
    },
    info: [{
      zutaten: ['puderzucker', 'marzipanrohmasse', 'zartbitterschokolade', 'zartbitterkuvertuere', 'vollmilchkuvertuere', 'zuckerstreusel'],
      text: 'Weizenstärke oder Gerstenmalz können auch hier stecken: {z} – auf das Glutenfrei-Zeichen achten.',
    }],
    immer: 'Glutenfrei heißt höchstens 20 mg Gluten je Kilogramm – kauf Zutaten mit dem Glutenfrei-Zeichen (durchgestrichene Ähre) und back mit sauberen Geräten und frischem Backpapier.',
  },
  {
    id: 'laktose', name: 'Laktoseintoleranz', kurz: 'Laktosearm', gruppe: 'unvertraeglichkeit', icon: 'tropfen',
    text: 'Butter wird gegen laktosefreie Butter getauscht, Milch gegen Haferdrink, wo das Rezept es erlaubt. Was an Laktose bleibt, steht in Gramm je Stück da.',
    vorsicht: ['milch'], tausch: ['laktosefrei', 'milchfrei'], laktose: true,
  },
  {
    id: 'fruktose', name: 'Fruktosemalabsorption', kurz: 'Fruktosearm', gruppe: 'unvertraeglichkeit', icon: 'zitrone',
    frei: 'Keine der Zutaten ist besonders fruchtzuckerreich.',
    text: 'Markiert fruchtzuckerreiche Zutaten wie Honig, Trockenfrüchte und Konfitüre sowie Zuckeralkohole. Bei erblicher Fruktoseintoleranz gelten allein die ärztlichen Vorgaben.',
    achtung: {
      fruktose: 'Fruchtzuckerreich: {z}. Wie viel davon vertragen wird, ist sehr verschieden.',
      polyol: 'Zuckeralkohol: {z} – er kann die Beschwerden verstärken.',
    },
  },
  {
    id: 'histamin', name: 'Histaminintoleranz', kurz: 'Histaminarm', gruppe: 'unvertraeglichkeit', icon: 'funkeln',
    frei: 'Keine der Zutaten, die häufig als schlecht verträglich gelten.',
    text: 'Markiert Zutaten, die oft als schlecht verträglich gelten – Kakao, Zitrusschale, Walnüsse, Alkohol. Die Verträglichkeit ist sehr verschieden, deshalb gibt es nur Hinweise, keinen Ausschluss.',
    achtung: { histamin: 'Gilt häufig als schlecht verträglich: {z}. Die Listen beruhen auf Erfahrungen, nicht auf Studien – probier vorsichtig aus, was dir bekommt.' },
  },

  // ── Stoffwechsel ──
  {
    id: 'diabetes', name: 'Diabetes', kurz: 'Kohlenhydrate', gruppe: 'stoffwechsel', icon: 'herzpuls',
    text: 'Zeigt Kohlenhydrate je Stück als BE und KE und den zugesetzten Zucker. Wo das Rezept es verträgt, wird Zucker gegen Erythrit getauscht.',
    wunsch: { art: 'zuckerarm', merkmal: 'zucker' }, tausch: ['zuckerarm'], diabetes: true,
  },
  {
    id: 'herz', name: 'Herz & Cholesterin', kurz: 'Gesättigte Fette', gruppe: 'stoffwechsel', icon: 'herz',
    text: 'Zeigt die gesättigten Fettsäuren je Stück im Vergleich zur Obergrenze, die die Deutsche Gesellschaft für Ernährung nennt.',
    herz: true,
  },

  // ── Lebenslage ──
  {
    id: 'schwanger', name: 'Schwangerschaft & Stillzeit', kurz: 'Schwangerschaft', gruppe: 'lebenslage', icon: 'person',
    frei: 'Kein Alkohol in den Zutaten.',
    text: 'Ersetzt Alkohol, wo es geht, warnt vor rohem Ei in ungebackenen Glasuren und rechnet Cumarin aus Zimt nach.',
    merkmale: { alkohol: 'Enthält Alkohol: {z}. Er verfliegt beim Backen nicht vollständig.' },
    tausch: ['alkoholfrei'], rohesEi: true, cumarin: { kg: 60, achtungBis: 6 },
  },
  {
    id: 'kleinkind', name: 'Backen für Kleinkinder', kurz: 'Für Kleinkinder', gruppe: 'lebenslage', icon: 'kind',
    frei: 'Kein Alkohol, kein Honig und keine ganzen Nüsse in den Zutaten.',
    text: 'Ersetzt Alkohol, warnt vor ganzen Nüssen und Honig und rechnet aus, nach wie vielen Stück Zimtgebäck ein Kind mit 15 kg die tolerierbare Tagesmenge Cumarin erreicht.',
    merkmale: { alkohol: 'Enthält Alkohol: {z}. Er verfliegt beim Backen nicht vollständig – Kinder sollen gar keinen bekommen.' },
    achtung: {
      stueckig: 'Ganze oder gehackte Nüsse ({z}) können bei Kindern unter vier Jahren in die Atemwege gelangen – für die Kleinsten weglassen oder fein mahlen.',
      honig: 'Honig ist für Babys unter einem Jahr nicht geeignet, auch nicht gebacken.',
    },
    tausch: ['alkoholfrei'], rohesEi: true, cumarin: { kg: 15, achtungBis: 6 },
  },

  // ── Ernährungsweise ──
  {
    id: 'vegan', name: 'Vegan', kurz: 'Vegan', gruppe: 'ernaehrung', icon: 'blatt',
    frei: 'Alle Zutaten sind pflanzlich.',
    text: 'Butter wird zu Backmargarine, Milch zu Haferdrink, Ei zu Milchersatz oder Wasser – sofern das Rezept es verträgt. Honig, Sahne und Quark lassen sich nicht ersetzen.',
    allergene: ['milch', 'ei'], tausch: ['milchfrei', 'eifrei'],
    merkmale: { tier: 'Nicht vegan: {z}.', honig: 'Honig ist nicht vegan: {z}.' },
    achtung: { farbe: '{z} können Karmin (E 120) oder Schellack (E 904) enthalten – beides stammt von Läusen. Auf „vegan“ achten.' },
  },
  {
    id: 'vegetarisch', name: 'Vegetarisch', kurz: 'Vegetarisch', gruppe: 'ernaehrung', icon: 'topf',
    frei: 'Alle Zutaten sind vegetarisch.',
    text: 'Prüft auf Zutaten von getöteten Tieren wie Gelatine und auf Farbstoffe aus Läusen, die in Belegkirschen und Streuseln stecken können.',
    merkmale: { gelatine: 'Enthält Gelatine: {z}.' },
    achtung: { farbe: '{z} können Karmin (E 120) oder Schellack (E 904) enthalten – beides stammt von Läusen. Auf die Zutatenliste achten.' },
  },
  {
    id: 'alkoholfrei', name: 'Ohne Alkohol', kurz: 'Ohne Alkohol', gruppe: 'ernaehrung', icon: 'wein',
    frei: 'Kein Alkohol in den Zutaten.',
    text: 'Rum, Weinbrand und Kirschwasser werden durch Saft oder Wasser ersetzt, wo das Rezept es verträgt.',
    merkmale: { alkohol: 'Enthält Alkohol: {z}. Er verfliegt beim Backen nicht vollständig.' },
    tausch: ['alkoholfrei'],
  },
];

/** Nachschlagen per Kennung */
export const PROFIL = Object.fromEntries(PROFILE.map((p) => [p.id, p]));

/**
 * Tauschregeln je Art. Die Arten entsprechen dem Feld `anpassung` der Rezepte (Handbuch, Abschnitt 3): Ein Tausch gilt nur,
 * wenn das Rezept `anpassung.<art>.ok === true` setzt – außer bei Arten mit `immer` (laktosefreie Butter geht immer).
 * Je Zutat eine Liste möglicher Ersatzzutaten { zu, faktor, wort?, grund }:
 *   faktor  Menge des Ersatzes in seiner Grundeinheit je Grundeinheit des Originals (1 Ei = 45 ml Milch → 45)
 *   wort    Nennt der Anpassungshinweis des Rezepts dieses Wort, wird dieser Ersatz bevorzugt (Reihenfolge wie im Hinweis)
 * Genommen wird der erste Ersatz, der zu allen eingeschalteten Profilen passt.
 */
export const TAUSCH = {
  laktosefrei: {
    name: 'Laktosefrei backen', immer: true, regeln: {
      butter: [{ zu: 'laktosefreie-butter', faktor: 1, grund: 'Laktosefreie Butter backt genau wie Butter – der Milchzucker ist darin schon gespalten.' }],
    },
  },
  milchfrei: {
    name: 'Ohne Milch backen', regeln: {
      butter: [{ zu: 'margarine', faktor: 1, wort: 'Backmargarine', grund: 'Backmargarine aus dem Block hat wie Butter rund 80 % Fett und ersetzt sie 1 : 1.' }],
      butterschmalz: [
        { zu: 'margarine', faktor: 1, wort: 'Backmargarine', grund: 'Geschmolzene Backmargarine ersetzt Butterschmalz 1 : 1.' },
        { zu: 'sonnenblumenoel', faktor: 1.08, wort: 'Öl', grund: 'Neutrales Öl ist wie Butterschmalz fast reines Fett (1 g Butterschmalz ≈ 1,1 ml Öl).' },
      ],
      milch: [
        { zu: 'haferdrink', faktor: 1, wort: 'Haferdrink', grund: 'Haferdrink ersetzt Milch 1 : 1.' },
        { zu: 'wasser', faktor: 1, wort: 'Wasser', grund: 'In den kleinen Mengen eines Plätzchenteigs tut es auch Wasser.' },
      ],
      vollmilchkuvertuere: [{ zu: 'zartbitterkuvertuere', faktor: 1, grund: 'Zartbitter-Kuvertüre enthält keine Milch als Zutat – auf den Hinweis „vegan“ achten, sonst sind Milchspuren möglich.' }],
    },
  },
  glutenfrei: {
    name: 'Glutenfrei backen', regeln: {
      ...Object.fromEntries(['weizenmehl-405', 'weizenmehl-550', 'dinkelmehl-630', 'roggenmehl-1150'].map((id) => [id,
        [{ zu: 'glutenfreie-mehlmischung', faktor: 1, grund: 'Eine helle glutenfreie Mehlmischung ersetzt Mehl 1 : 1; der Teig wird brüchiger.' }]])),
      'backoblaten-50': [{ zu: 'backoblaten-gf', faktor: 1, grund: 'Glutenfreie Backoblaten aus Kartoffel- oder Maisstärke, Stück für Stück.' }],
      'backoblaten-70': [{ zu: 'backoblaten-gf', faktor: 1, grund: 'Glutenfreie Backoblaten aus Kartoffel- oder Maisstärke, Stück für Stück.' }],
    },
  },
  zuckerarm: {
    name: 'Mit weniger Zucker backen', regeln: Object.fromEntries(['zucker', 'puderzucker', 'brauner-zucker'].map((id) => [id,
      [{ zu: 'erythrit', faktor: 1, grund: 'Erythrit ersetzt Zucker 1 : 1 (fein gemahlen statt Puderzucker); er süßt etwas schwächer und bräunt kaum.' }]])),
  },
  alkoholfrei: {
    name: 'Ohne Alkohol backen', regeln: {
      rum: [
        { zu: 'orangensaft', faktor: 1, wort: 'Orangensaft', grund: 'Orangensaft statt Rum, in gleicher Menge.' },
        { zu: 'wasser', faktor: 1, wort: 'Wasser', grund: 'Wasser statt Rum, in gleicher Menge.' },
      ],
      weinbrand: [
        { zu: 'orangensaft', faktor: 1, wort: 'Orangensaft', grund: 'Orangensaft statt Weinbrand, in gleicher Menge.' },
        { zu: 'milch', faktor: 1, wort: 'Milch', grund: 'Milch statt Weinbrand, in gleicher Menge.' },
        { zu: 'wasser', faktor: 1, wort: 'Wasser', grund: 'Wasser statt Weinbrand, in gleicher Menge.' },
      ],
      kirschwasser: [
        { zu: 'wasser', faktor: 1, wort: 'Wasser', grund: 'Wasser statt Kirschwasser, in gleicher Menge.' },
        { zu: 'orangensaft', faktor: 1, wort: 'Orangensaft', grund: 'Orangensaft statt Kirschwasser, in gleicher Menge.' },
      ],
    },
  },
  eifrei: {
    name: 'Ohne Ei backen', regeln: {
      ei: [
        { zu: 'milch', faktor: 45, wort: 'Milch', grund: 'Je Ei etwa 3 Esslöffel (45 ml) Milch.' },
        { zu: 'haferdrink', faktor: 45, wort: 'Haferdrink', grund: 'Je Ei etwa 3 Esslöffel (45 ml) Haferdrink.' },
        { zu: 'wasser', faktor: 45, wort: 'Wasser', grund: 'Je Ei etwa 3 Esslöffel (45 ml) Wasser.' },
        { zu: 'quark', faktor: 40, wort: 'Quark', grund: 'Je Ei etwa 2 Esslöffel (40 g) Quark.' },
      ],
      eigelb: [
        { zu: 'milch', faktor: 15, wort: 'Milch', grund: 'Je Eigelb etwa 1 Esslöffel (15 ml) Milch.' },
        { zu: 'haferdrink', faktor: 15, wort: 'Haferdrink', grund: 'Je Eigelb etwa 1 Esslöffel (15 ml) Haferdrink.' },
        { zu: 'wasser', faktor: 15, wort: 'Wasser', grund: 'Je Eigelb etwa 1 Esslöffel (15 ml) Wasser.' },
        { zu: 'orangensaft', faktor: 15, wort: 'Orangensaft', grund: 'Je Eigelb etwa 1 Esslöffel (15 ml) Orangensaft.' },
      ],
      eiweiss: [
        { zu: 'wasser', faktor: 15, wort: 'Wasser', grund: 'Je Eiweiß etwa 1 Esslöffel (15 ml) Wasser.' },
        { zu: 'milch', faktor: 15, wort: 'Milch', grund: 'Je Eiweiß etwa 1 Esslöffel (15 ml) Milch.' },
        { zu: 'haferdrink', faktor: 15, wort: 'Haferdrink', grund: 'Je Eiweiß etwa 1 Esslöffel (15 ml) Haferdrink.' },
      ],
    },
  },
};

/** Richtwerte für die Rechnungen – mit Quelle (siehe konzept/recherche/gesundheit.md). */
export const RICHTWERTE = {
  be: 12,                 // g Kohlenhydrate je Broteinheit
  ke: 10,                 // g Kohlenhydrate je Kohlenhydrateinheit
  beAchtung: 1,           // ab 1 BE je Stück: „mit Vorsicht“ – ein Stück zählt dann schon als ganze Einheit
  zuckerTag: 25,          // g freier Zucker am Tag als Orientierung (≈ 5 % der Energie bei 2000 kcal; TK)
  gesTag: 22,             // g gesättigte Fettsäuren am Tag höchstens (DGE: ≤ 10 % der Energie bei 2000 kcal)
  gesAchtung: 2.2,        // ab einem Zehntel davon je Stück: „mit Vorsicht“
  laktosefrei: 0.1,       // g Laktose je 100 g – darunter gilt ein Lebensmittel als laktosefrei
  milchGlas: 9.4,         // g Laktose in einem Glas Vollmilch (200 ml × 4,7 g/100 ml)
  cassia: 3,              // mg Cumarin je g Cassia-Zimt (Mittelwert 3000 mg/kg, BfR)
  tdi: 0.1,               // mg Cumarin je kg Körpergewicht und Tag (tolerierbare Tagesmenge, BfR)
  zimtInMischung: 0.5,    // Annahme: Lebkuchen- und Spekulatiusgewürz bestehen etwa zur Hälfte aus Zimt
};

/** Stellen, auf deren Angaben die Profile beruhen (für die Quellenliste in der Ansicht). */
export const QUELLEN = [
  'Bundesinstitut für Risikobewertung (BfR): Cumarin in Zimt, Salmonellen und rohes Mehl, Honig und Säuglingsbotulismus, Nüsse bei Kleinkindern, Diabetiker-Lebensmittel',
  'Verbraucherzentrale: glutenfreie und laktosefreie Lebensmittel, Süßungsmittel, Alkohol in Lebensmitteln, Allergenkennzeichnung',
  'Deutsche Gesellschaft für Ernährung (DGE): Leitlinie Fett',
  'Verordnung (EU) Nr. 1169/2011 (Lebensmittelinformation), Anhang II, und Durchführungsverordnung (EU) Nr. 828/2014 (glutenfrei)',
  'Bayerisches Landesamt für Gesundheit und Lebensmittelsicherheit (LGL): Milcheiweiß, Alkohol in Backwaren',
  'Techniker Krankenkasse und Apotheken Umschau: Ernährung bei Diabetes, BE und KE',
  'MSD Manual und gesundheit.gv.at: Fruktoseintoleranz',
  'AOK und Schweizerische Interessengemeinschaft Histamin-Intoleranz (SIGHI): Histaminintoleranz',
];
