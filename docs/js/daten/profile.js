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
//
// Zusätzlich bei den Ernährungsweisen (Gruppe `ernaehrung`):
//   weise      true – Urteile heißen dort „passt von Haus aus“ und „passt mit Anpassung“
//   kriterium  wonach Krümelwerk einordnet (ein Satz, steht in der Ansicht unter der Kurzbeschreibung)
//   quelle     worauf sich das Kriterium stützt
//   ziele      Zahlen-Kriterien [{ kennzahl, max | min, fast?, fastTitel?, schaetzung? }] – Kennzahlen aus rechnen/ernaehrung.js (kennwerte()):
//              kh, fett, eiweiss = Anteil an der Energie in %; ges = Anteil gesättigter Fettsäuren am Fett in %;
//              basis = Energieanteil der pflanzlichen Basiszutaten in %; gi = geschätzter glykämischer Index.
//              fast: Bereich zwischen Schwelle und diesem Wert gilt als „mit Vorsicht“ (Proteinquelle, GI-Grenzbereich); fastTitel: wie das heißt
//   zielArten  Tauscharten, mit denen Krümelwerk die Ziele zu erreichen versucht – genommen wird die kleinste Auswahl, die reicht.
//              Passt das Rezept schon ohne Tausch, wird nichts getauscht („von Haus aus geeignet“)
//   ohneTausch Satz, wenn es für diese Ernährungsweise keinen gleichwertigen Ersatz gibt
import { ZUTATEN } from './zutaten.js';

// Gruppen der Ansicht: { id, name, text (ein Satz unter der Überschrift), fuss? (fester Satz unter den Schaltern) }
export const GRUPPEN = [
  { id: 'allergie', name: 'Allergien', text: 'Die kennzeichnungspflichtigen Allergene der EU, aus jeder einzelnen Zutat berechnet.' },
  { id: 'unvertraeglichkeit', name: 'Unverträglichkeiten', text: 'Getauscht wird nur, wo das Rezept es küchentechnisch verträgt.' },
  { id: 'stoffwechsel', name: 'Stoffwechsel', text: 'Zahlen statt Urteil: Kohlenhydrate und Fette je Stück.' },
  { id: 'lebenslage', name: 'Lebenslage', text: 'Alkohol, rohes Ei, Honig, ganze Nüsse und Cumarin im Blick.' },
  {
    id: 'ernaehrung', name: 'Ernährungsweisen', text: 'Zehn Ernährungsweisen, frei kombinierbar. Krümelwerk ordnet jedes Rezept nach festen, nachlesbaren Kriterien ein, schlägt Ersatzzutaten vor und sagt dazu, wenn eine Einordnung nur geschätzt ist.',
    fuss: 'Die Einordnung beschreibt das Gebäck, nicht dich: Ob eine Ernährungsweise zu dir oder zu einer Erkrankung passt, klärst du mit deiner Ärztin, deinem Arzt oder einer Ernährungsfachkraft.',
  },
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
    }, {
      zutaten: ['mandeln-gemahlen', 'haselnuesse-gemahlen', 'mohn', 'speisestaerke', 'kokosbluetenzucker'],
      text: 'Kreuzkontamination: {z} – von Natur aus glutenfrei, aber oft dort gemahlen und abgefüllt, wo auch Weizen verarbeitet wird. Nur mit dem Hinweis „glutenfrei“ kaufen.',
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

  {
    id: 'alkoholfrei', name: 'Ohne Alkohol', kurz: 'Ohne Alkohol', gruppe: 'lebenslage', icon: 'wein',
    frei: 'Kein Alkohol in den Zutaten.',
    text: 'Rum, Weinbrand und Kirschwasser werden durch Saft oder Wasser ersetzt, wo das Rezept es verträgt.',
    merkmale: { alkohol: 'Enthält Alkohol: {z}. Er verfliegt beim Backen nicht vollständig.' },
    tausch: ['alkoholfrei'],
  },

  // ── Ernährungsweisen ──
  {
    id: 'keto', name: 'Ketogen (Keto)', kurz: 'Keto', gruppe: 'ernaehrung', icon: 'spiegelei', weise: true,
    text: 'Sehr wenig Kohlenhydrate, viel Fett. Krümelwerk rechnet nach, ob gemahlene Mandeln statt Mehl und Erythrit statt Zucker ein Rezept dorthin bringen.',
    kriterium: 'Höchstens 10 % der Energie aus verwertbaren Kohlenhydraten.',
    quelle: 'Übliche Abgrenzung der sehr kohlenhydratarmen, ketogenen Kost: 20 bis 50 g Kohlenhydrate am Tag oder weniger als 10 % der Energie (Feinman und andere, Nutrition 2015).',
    ziele: [{ kennzahl: 'kh', max: 10 }], zielArten: ['zuckerarm', 'nussmehl'],
  },
  {
    id: 'lowcarb', name: 'Low Carb', kurz: 'Low Carb', gruppe: 'ernaehrung', icon: 'kornlos', weise: true,
    text: 'Deutlich weniger Kohlenhydrate als üblich. Wo das Rezept es verträgt, ersetzt Krümelwerk Zucker durch Erythrit und Mehl durch gemahlene Mandeln.',
    kriterium: 'Höchstens 26 % der Energie aus verwertbaren Kohlenhydraten.',
    quelle: 'Abgrenzung der kohlenhydratarmen Kost: weniger als 130 g Kohlenhydrate am Tag oder weniger als 26 % der Energie (Feinman und andere, Nutrition 2015).',
    ziele: [{ kennzahl: 'kh', max: 26 }], zielArten: ['zuckerarm', 'nussmehl'],
  },
  {
    id: 'lowfat', name: 'Low Fat', kurz: 'Low Fat', gruppe: 'ernaehrung', icon: 'feder', weise: true,
    text: 'Wenig Fett. Krümelwerk zeigt, welches Gebäck von Haus aus fettarm ist – etwa Lebkuchen, Springerle und Baiser. Butter lässt sich in Plätzchen nicht gleichwertig ersetzen.',
    kriterium: 'Höchstens 30 % der Energie aus Fett.',
    quelle: 'Obergrenze der Fettzufuhr nach WHO und FAO (2003) und übliche Abgrenzung fettarmer Kost in Studien. Die Angabe „fettarm“ erlaubt die Verordnung (EG) Nr. 1924/2006 erst bei höchstens 3 g Fett je 100 g.',
    ziele: [{ kennzahl: 'fett', max: 30 }], zielArten: [],
    ohneTausch: 'Butter, Nüsse und Schokolade geben dem Gebäck Mürbe und Halt. Ein fettarmer Ersatz macht ein anderes Gebäck daraus – deshalb schlägt Krümelwerk hier keinen Tausch vor.',
  },
  {
    id: 'highprotein', name: 'High Protein', kurz: 'High Protein', gruppe: 'ernaehrung', icon: 'hantel', weise: true,
    text: 'Viel Eiweiß. Die meisten Plätzchen bestehen vor allem aus Fett und Zucker – Krümelwerk zeigt die Sorten, die mit Eiklar, Quark oder Proteinpulver viel Eiweiß mitbringen, und welche wenigstens als Proteinquelle gelten.',
    kriterium: 'Mindestens 20 % der Energie aus Eiweiß („hoher Proteingehalt“). Ab 12 % gilt ein Lebensmittel als Proteinquelle – das zeigt Krümelwerk als „mit Vorsicht“.',
    quelle: 'Nährwertbezogene Angaben nach der Verordnung (EG) Nr. 1924/2006: „Proteinquelle“ ab 12 %, „hoher Proteingehalt“ ab 20 % des Brennwerts.',
    ziele: [{ kennzahl: 'eiweiss', min: 20, fast: 12, fastTitel: 'nur Proteinquelle' }], zielArten: ['zuckerarm', 'nussmehl'],
  },
  {
    id: 'vegetarisch', name: 'Vegetarisch', kurz: 'Vegetarisch', gruppe: 'ernaehrung', icon: 'salat', weise: true,
    frei: 'Alle Zutaten sind vegetarisch.',
    text: 'Prüft auf Zutaten von getöteten Tieren wie Gelatine und auf Farbstoffe aus Läusen, die in Belegkirschen und Streuseln stecken können.',
    kriterium: 'Keine Zutat von getöteten Tieren. Milch, Eier und Honig bleiben.',
    quelle: 'Begriffe „vegan“ und „vegetarisch“ nach dem Beschluss der Verbraucherschutzministerkonferenz (2016) und ISO 23662:2021.',
    merkmale: { gelatine: 'Enthält Gelatine: {z}.' },
    achtung: { farbe: '{z} können Karmin (E 120) oder Schellack (E 904) enthalten – beides stammt von Läusen. Auf die Zutatenliste achten.' },
  },
  {
    id: 'vegan', name: 'Vegan', kurz: 'Vegan', gruppe: 'ernaehrung', icon: 'blatt', weise: true,
    frei: 'Alle Zutaten sind pflanzlich.',
    text: 'Butter wird zu Backmargarine, Milch zu Haferdrink, Ei zu Milchersatz oder Wasser – sofern das Rezept es verträgt. Honig, Sahne und Quark lassen sich nicht ersetzen.',
    kriterium: 'Keine Zutat tierischen Ursprungs – auch keine Milch, kein Ei und kein Honig.',
    quelle: 'Begriffe „vegan“ und „vegetarisch“ nach dem Beschluss der Verbraucherschutzministerkonferenz (2016) und ISO 23662:2021.',
    allergene: ['milch', 'ei'], tausch: ['milchfrei', 'eifrei'],
    merkmale: { tier: 'Nicht vegan: {z}.', honig: 'Honig ist nicht vegan: {z}.' },
    achtung: { farbe: '{z} können Karmin (E 120) oder Schellack (E 904) enthalten – beides stammt von Läusen. Auf „vegan“ achten.' },
  },
  {
    id: 'paleo', name: 'Paleo', kurz: 'Paleo', gruppe: 'ernaehrung', icon: 'knochen', weise: true,
    frei: 'Keine Zutat aus Getreide, Hülsenfrüchten oder Milch und kein raffinierter Zucker.',
    text: 'Backen ohne Getreide, Hülsenfrüchte, Milchprodukte und raffinierten Zucker. Krümelwerk setzt gemahlene Mandeln, Kokosöl und Kokosblütenzucker ein, wo das Rezept es verträgt.',
    kriterium: 'Keine Zutat aus Getreide, Hülsenfrüchten oder Milch, kein raffinierter Zucker, nichts stark Verarbeitetes. Nüsse, Samen, Eier, Früchte, Honig und Kokosblütenzucker bleiben.',
    quelle: 'Lebensmittelauswahl der Paleo-Ernährung nach Cordain und anderen (American Journal of Clinical Nutrition 2005) und Eaton und Konner (New England Journal of Medicine 1985).',
    allergene: ['milch'], tausch: ['nussmehl', 'natursuess', 'milchfrei'],
    merkmale: {
      getreide: 'Getreide oder Stärke daraus: {z}.', huelse: 'Hülsenfrucht: {z}.',
      raffiniert: 'Raffinierter Zucker oder damit gesüßt: {z}.', verarbeitet: 'Stark verarbeitet: {z}.',
    },
    achtung: { alkohol: 'Alkohol ({z}) gehört streng genommen nicht zur Paleo-Kost.' },
    info: [
      { zutaten: ['backpulver'], text: 'Backpulver enthält etwas Stärke. Wer es genau nimmt, nimmt Natron mit einem Spritzer Zitronensaft.' },
      { zutaten: ['honig', 'kokosbluetenzucker', 'ahornsirup', 'zuckerruebensirup'], text: 'Süßes bleibt Zucker: {z} – Paleo sieht davon nur kleine Mengen vor.' },
    ],
  },
  {
    id: 'mediterran', name: 'Mediterran', kurz: 'Mediterran', gruppe: 'ernaehrung', icon: 'traube', weise: true,
    text: 'Olivenöl und Nüsse statt Butter, dazu Früchte und Vollkorn. Krümelwerk prüft, woher Fett und Energie kommen, und tauscht Butter gegen Olivenöl und helles Mehl gegen Vollkornmehl, wo der Teig es verträgt.',
    kriterium: 'Höchstens ein Drittel des Fetts sind gesättigte Fettsäuren, und mindestens ein Drittel der Energie stammt aus Nüssen, Samen, Olivenöl, Früchten, Hülsenfrüchten oder Vollkorn.',
    quelle: 'Merkmale der mediterranen Kost: Olivenöl als Hauptfett, reichlich Nüsse, Früchte und Vollkorn, wenig Butter und Sahne (Willett und andere 1995; Trichopoulou und andere 2003; Fragebogen der PREDIMED-Studie). Die beiden Schwellen sind Krümelwerks Übersetzung dieses Musters auf ein einzelnes Gebäck.',
    ziele: [{ kennzahl: 'ges', max: 33.3 }, { kennzahl: 'basis', min: 33.3 }], zielArten: ['olivenoel', 'vollkorn'],
    immer: 'Süßes Gebäck ist in der mediterranen Kost ein seltenes Extra, kein Alltagsessen.',
  },
  {
    id: 'lowgi', name: 'Low GI (niedriger glykämischer Index)', kurz: 'Low GI', gruppe: 'ernaehrung', icon: 'tacho', weise: true,
    text: 'Der glykämische Index beschreibt, wie stark die Kohlenhydrate eines Lebensmittels den Blutzucker ansteigen lassen. Für Gebäck lässt er sich aus den Zutaten nur schätzen – Krümelwerk kennzeichnet deshalb jede Einordnung als Schätzung.',
    kriterium: 'Geschätzter glykämischer Index bis 50: passt. Von 50 bis 60: nicht sicher einzuordnen. Darüber: passt nicht. Als niedrig gilt ein gemessener Wert bis 55.',
    quelle: 'Klassen nach ISO 26642:2010 (niedrig bis 55, mittel 56 bis 69, hoch ab 70). Schätzung als nach Kohlenhydraten gewichtetes Mittel der Zutaten (FAO und WHO 1998) mit Werten aus den International Tables of Glycemic Index and Glycemic Load Values (Atkinson und andere 2008 und 2021).',
    ziele: [{ kennzahl: 'gi', max: 50, fast: 60, schaetzung: true, fastTitel: 'nicht sicher einzuordnen' }], zielArten: ['zuckerarm', 'nussmehl'],
    immer: 'Der Wert ist eine Schätzung: Fett, Eiweiß, Backgrad und Portion verändern die Wirkung, und sie ist von Mensch zu Mensch verschieden. Gemessen wird der glykämische Index nur im Labor.',
  },
  {
    id: 'vollwert', name: 'Vollwertorientierte Ernährung', kurz: 'Vollwert', gruppe: 'ernaehrung', icon: 'keim', weise: true,
    frei: 'Kein Auszugsmehl, kein raffinierter Zucker und nichts stark Verarbeitetes in den Zutaten.',
    text: 'Möglichst naturbelassene Zutaten: Vollkorn statt Auszugsmehl, kein isolierter Zucker, keine Fertigprodukte. Krümelwerk tauscht helles Mehl gegen Dinkelvollkornmehl und Zucker gegen Kokosblüten- oder Vollrohrzucker.',
    kriterium: 'Kein Auszugsmehl und keine isolierte Stärke, kein raffinierter Zucker, keine stark verarbeiteten Zutaten. Butter, Eier, Nüsse, Honig und Trockenfrüchte bleiben.',
    quelle: 'Grundsätze der Vollwert-Ernährung nach von Koerber, Männle und Leitzmann (Gießener Konzeption): Lebensmittel so wenig verarbeitet wie möglich; Auszugsmehle und isolierte Zucker stehen dort in der untersten Wertstufe.',
    tausch: ['vollkorn', 'natursuess'],
    merkmale: { auszug: 'Auszugsmehl oder isolierte Stärke: {z}.', raffiniert: 'Raffinierter Zucker oder damit gesüßt: {z}.', verarbeitet: 'Stark verarbeitet: {z}.' },
    info: [{ zutaten: ['honig', 'kokosbluetenzucker', 'ahornsirup', 'zuckerruebensirup'], text: 'Süßes bleibt Zucker: {z} – auch die Vollwert-Küche süßt sparsam.' }],
  },
];

/** Nachschlagen per Kennung */
export const PROFIL = Object.fromEntries(PROFILE.map((p) => [p.id, p]));

/**
 * Tauschregeln je Art. Die Arten entsprechen dem Feld `anpassung` der Rezepte (Handbuch, Abschnitt 3): Ein Tausch gilt nur,
 * wenn das Rezept `anpassung.<art>.ok === true` setzt – außer bei Arten mit `immer` (laktosefreie Butter geht immer).
 * Je Zutat eine Liste möglicher Ersatzzutaten { zu, faktor, wort?, grund, merk? }:
 *   faktor  Menge des Ersatzes in seiner Grundeinheit je Grundeinheit des Originals (1 Ei = 45 ml Milch → 45)
 *   wort    Nennt der Anpassungshinweis des Rezepts dieses Wort, wird dieser Ersatz bevorzugt (Reihenfolge wie im Hinweis)
 *   merk    Satz, der bei diesem Tausch immer dazukommt – auch wenn sonst der Anpassungshinweis des Rezepts spricht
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
      butter: [
        { zu: 'margarine', faktor: 1, wort: 'Backmargarine', grund: 'Backmargarine aus dem Block hat wie Butter rund 80 % Fett und ersetzt sie 1 : 1.' },
        { zu: 'kokosoel', faktor: 0.82, wort: 'Kokosöl', grund: 'Kokosöl ist kühl so fest wie Butter und ersetzt sie fast Gramm für Gramm: 82 g je 100 g Butter, weil Butter auch Wasser enthält. Der Teig wird in der Hand schneller weich – zwischendurch kühlen.' },
      ],
      butterschmalz: [
        { zu: 'margarine', faktor: 1, wort: 'Backmargarine', grund: 'Geschmolzene Backmargarine ersetzt Butterschmalz 1 : 1.' },
        { zu: 'sonnenblumenoel', faktor: 1.08, wort: 'Öl', grund: 'Neutrales Öl ist wie Butterschmalz fast reines Fett (1 g Butterschmalz ≈ 1,1 ml Öl).' },
        { zu: 'kokosoel', faktor: 1, wort: 'Kokosöl', grund: 'Kokosöl ist wie Butterschmalz fast reines Fett und ersetzt es Gramm für Gramm.' },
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
    name: 'Mit weniger Zucker backen',
    ofen: 'Mit Erythrit bräunt das Gebäck kaum: Geh nach der Backzeit, nicht nach der Farbe.',
    regeln: Object.fromEntries(['zucker', 'puderzucker', 'brauner-zucker'].map((id) => [id,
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
      weisswein: [
        { zu: 'orangensaft', faktor: 1, wort: 'Orangensaft', grund: 'Orangensaft statt Weißwein, in gleicher Menge.' },
        { zu: 'wasser', faktor: 1, wort: 'Wasser', grund: 'Wasser statt Weißwein, in gleicher Menge.' },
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
  // ── Tauscharten der Ernährungsweisen (`weise: true`). `ofen`: Hinweis, der beim Backschritt erscheint, wenn diese Art getauscht
  //    wurde. Ein „gelingt hier nicht“ dieser Arten zeigt die Rezeptseite nur, wenn eine eingeschaltete Ernährungsweise sie braucht. ──
  nussmehl: {
    name: 'Mit Mandeln statt Mehl backen', weise: true,
    ofen: 'Teig aus gemahlenen Mandeln bräunt schneller: Stell den Ofen etwa 10 °C niedriger ein, schau zwei Minuten früher nach und lass das Gebäck auf dem Blech fest werden, bevor du es umsetzt.',
    regeln: Object.fromEntries(['weizenmehl-405', 'weizenmehl-550', 'dinkelmehl-630'].map((id) => [id,
      [{ zu: 'mandeln-gemahlen', faktor: 1, grund: 'Fein gemahlene, blanchierte Mandeln ersetzen das Mehl Gramm für Gramm. Ohne Kleber und Stärke hält der Teig schlechter zusammen und läuft breiter: gut kühlen und etwas dicker formen.' }]])),
  },
  vollkorn: {
    name: 'Mit Vollkornmehl backen', weise: true,
    ofen: 'Vollkornteig ist von Anfang an dunkler: Geh nach der Backzeit und dem Duft, nicht nach der Farbe.',
    regeln: Object.fromEntries(['weizenmehl-405', 'weizenmehl-550', 'dinkelmehl-630', 'roggenmehl-1150'].map((id) => [id,
      [{ zu: 'dinkelvollkornmehl', faktor: 1, grund: 'Fein gemahlenes Dinkelvollkornmehl ersetzt helles Mehl Gramm für Gramm. Die Kleie bindet mehr Wasser: je 100 g Mehl einen Esslöffel Flüssigkeit mehr zugeben und den Teig eine halbe Stunde länger ruhen lassen.' }]])),
  },
  natursuess: {
    name: 'Ohne raffinierten Zucker backen', weise: true,
    ofen: 'Kokosblütenzucker bräunt früher als weißer Zucker: Schau drei Minuten vor dem Ende der Backzeit nach – das Gebäck ist von Anfang an dunkler, die Farbe sagt wenig.',
    regeln: {
      ...Object.fromEntries(['zucker', 'brauner-zucker', 'hagelzucker', 'kandis'].map((id) => [id,
        [{ zu: 'kokosbluetenzucker', faktor: 1, grund: 'Kokosblütenzucker ersetzt Zucker Gramm für Gramm (Vollrohrzucker geht ebenso). Er schmeckt nach Karamell, färbt alles braun und löst sich langsamer.' }]])),
      vanillezucker: [{
        zu: 'kokosbluetenzucker', faktor: 1, grund: 'Kokosblütenzucker ersetzt Vanillezucker Gramm für Gramm.',
        merk: 'Mit dem Vanillezucker fällt auch die Vanille weg: Gib eine Messerspitze gemahlene Vanille oder etwas Mark aus der Schote dazu.',
      }],
      puderzucker: [{ zu: 'kokosbluetenzucker', faktor: 1, grund: 'Kokosblütenzucker im Mixer zu feinem Puder mahlen, dann ersetzt er Puderzucker Gramm für Gramm. Guss und Mantel werden karamellbraun.' }],
    },
  },
  olivenoel: {
    name: 'Mit Olivenöl statt Butter backen', weise: true,
    regeln: {
      butter: [{ zu: 'olivenoel', faktor: 0.85, grund: 'Mildes Olivenöl ersetzt Butter: 85 ml Öl je 100 g Butter. Öl bleibt flüssig – der Teig wird weicher und braucht mehr Zeit im Kühlschrank.' }],
      butterschmalz: [{ zu: 'olivenoel', faktor: 1.08, grund: 'Mildes Olivenöl ersetzt Butterschmalz: beides ist fast reines Fett (1 g Butterschmalz ≈ 1,1 ml Öl).' }],
    },
  },
};

/**
 * Kombinationen, die sich widersprechen, doppeln oder reiben. Jede Regel gilt für jedes Paar aus `a` und `b`.
 * art: 'widerspruch' (schließt sich aus) · 'spannung' (geht, lässt aber kaum Rezepte übrig) · 'doppelt' (ein Schalter genügt) ·
 *      'hinweis' (zu beachten). Ausgewertet in rechnen/ernaehrung.js (konflikte()).
 * Zurzeit trägt keine Regel die Art 'widerspruch': Seit es sehr eiweißreiche Sorten gibt, erfüllen einzelne Rezepte auch Keto und
 * Low Fat zugleich. Eine Regel darf nur behaupten, was die Sammlung hält – bleibt wirklich nichts übrig, meldet das die Probe an
 * den Rezepten (widersprueche() in rechnen/eignung.js, Art 'leer').
 */
const KOHLENHYDRATARM = ['keto', 'lowcarb', 'lowgi', 'highprotein'];
export const KONFLIKTE = [
  { a: ['keto'], b: ['lowfat'], art: 'spannung', text: 'Keto lebt von viel Fett, Low Fat begrenzt es auf 30 % der Energie. Beides zugleich gelingt nur, wenn der größte Teil der Energie aus Eiweiß kommt – das schaffen nur ganz wenige, sehr eiweißreiche Sorten.' },
  { a: ['lowcarb'], b: ['lowfat'], art: 'spannung', text: 'Wenig Kohlenhydrate und wenig Fett zugleich: Dann muss ein großer Teil der Energie aus Eiweiß kommen. Das schaffen nur wenige, sehr eiweißreiche Sorten.' },
  { a: ['keto'], b: ['lowcarb'], art: 'doppelt', text: 'Keto ist die strengere Form von Low Carb. Was zu Keto passt, passt auch zu Low Carb – ein Schalter genügt.' },
  { a: ['vegan'], b: ['vegetarisch'], art: 'doppelt', text: 'Vegan schließt vegetarisch ein – der Schalter „Vegetarisch“ ändert dann nichts mehr.' },
  { a: ['paleo'], b: ['vollwert'], art: 'spannung', text: 'Paleo verzichtet auf Getreide, die Vollwert-Küche setzt auf Vollkorn. Gemeinsam bleiben nur Rezepte ganz ohne Mehl.' },
  { a: ['paleo'], b: ['mediterran'], art: 'spannung', text: 'Die mediterrane Kost baut auf Getreide und Hülsenfrüchte, Paleo schließt beides aus. Gemeinsam bleibt vor allem Nussgebäck.' },
  { a: ['paleo'], b: ['vegan'], art: 'spannung', text: 'Paleo ohne Ei: Dem Teig aus gemahlenen Mandeln fehlt dann die Bindung. Es bleiben nur sehr wenige Rezepte.' },
  { a: ['paleo', 'vollwert'], b: ['keto', 'lowcarb', 'lowgi'], art: 'spannung', text: 'Paleo und Vollwert lassen den Zuckeraustauschstoff Erythrit nicht zu, und Honig oder Kokosblütenzucker sind Zucker. Wenig Kohlenhydrate erreicht dann fast nur ungesüßtes Gebäck.' },
  { a: ['lowfat'], b: ['mediterran', 'paleo'], art: 'spannung', text: 'Mediterranes Gebäck und Paleo-Gebäck leben von Nüssen und Öl – beides ist fettreich. Low Fat schließt gerade dieses Gebäck aus.' },
  { a: ['highprotein'], b: ['vegan'], art: 'spannung', text: 'Ohne Ei und Quark fehlen dem Gebäck die eiweißreichen Zutaten. High Protein wird vegan noch seltener erreicht.' },
  { a: ['nuss'], b: [...KOHLENHYDRATARM, 'paleo'], art: 'spannung', text: 'Der Mehlersatz dieser Ernährungsweisen sind gemahlene Mandeln – bei einer Nussallergie entfällt er. Es bleiben nur Rezepte, die ohne diesen Tausch passen.' },
  { a: ['glutenfrei'], b: ['vollwert'], art: 'spannung', text: 'Das Vollkornmehl der Vollwert-Küche ist hier Dinkel und enthält Gluten, glutenfreie Mehlmischungen bestehen aus isolierter Stärke. Gemeinsam bleiben nur Rezepte ohne Mehl.' },
  { a: ['glutenfrei'], b: [...KOHLENHYDRATARM, 'paleo'], art: 'hinweis', text: 'Zöliakie: Gemahlene Mandeln und andere Ersatzmehle werden oft dort gemahlen und abgefüllt, wo auch Weizen verarbeitet wird. Kauf sie nur mit dem Hinweis „glutenfrei“ – Krümelwerk erinnert bei jedem Rezept daran.' },
  { a: ['fruktose'], b: KOHLENHYDRATARM, art: 'spannung', text: 'Erythrit ist ein Zuckeralkohol und kann bei Fruktosemalabsorption Beschwerden verstärken. Krümelwerk tauscht den Zucker dann nicht – übrig bleibt, was ohne diesen Tausch passt.' },
  { a: ['fruktose'], b: ['paleo', 'vollwert'], art: 'spannung', text: 'Honig und Trockenfrüchte, auf die Paleo und Vollwert setzen, sind fruchtzuckerreich. Solche Rezepte bekommen „mit Vorsicht“.' },
  { a: ['diabetes'], b: ['keto', 'lowcarb', 'lowgi'], art: 'hinweis', text: 'Krümelwerk zeigt Zahlen, kein Urteil: Ob wenig Kohlenhydrate oder der glykämische Index für deine Behandlung eine Rolle spielen, besprichst du mit deinem Diabetesteam.' },
];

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
  // Ernährungsweisen
  knapp: 0.1,             // so nah an der Schwelle (Anteil der Schwelle) gilt eine Einordnung nach Zahlen als unsicher
  giOffen: 0.1,           // ab diesem Anteil von Kohlenhydraten aus Zutaten ohne GI-Wert gilt die GI-Schätzung als unsicher
  eigenOffen: 0.05,       // ab diesem Energieanteil eigener Zutaten gelten GI-Schätzung und Herkunft der Energie als unsicher
  giNiedrig: 55,          // gemessener GI bis 55 gilt als niedrig (ISO 26642:2010)
  khEgal: 1,              // unter 1 g verwertbaren Kohlenhydraten je Stück spielt der GI praktisch keine Rolle
  fettarm100: 3,          // g Fett je 100 g – Schwelle der Angabe „fettarm“ (VO (EG) Nr. 1924/2006)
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
  'Feinman und andere (Nutrition 2015): Abgrenzung von kohlenhydratarmer und ketogener Kost',
  'Verordnung (EG) Nr. 1924/2006 über nährwert- und gesundheitsbezogene Angaben: „fettarm“, „Proteinquelle“, „hoher Proteingehalt“',
  'WHO und FAO (2003): Diet, Nutrition and the Prevention of Chronic Diseases – Anteil des Fetts an der Energie',
  'ISO 26642:2010, FAO und WHO (1998) und International Tables of Glycemic Index and Glycemic Load Values (Atkinson und andere 2008, 2021): glykämischer Index',
  'Willett und andere (1995), Trichopoulou und andere (2003) und die PREDIMED-Studie: Merkmale der mediterranen Kost',
  'Cordain und andere (2005), Eaton und Konner (1985): Lebensmittelauswahl der Paleo-Ernährung',
  'von Koerber, Männle und Leitzmann: Vollwert-Ernährung (Gießener Konzeption)',
  'Verbraucherschutzministerkonferenz (2016) und ISO 23662:2021: Begriffe „vegan“ und „vegetarisch“',
  'Deutsche Zöliakie-Gesellschaft (DZG): Verunreinigung von Natur aus glutenfreier Lebensmittel bei Vermahlung und Abfüllung',
];
