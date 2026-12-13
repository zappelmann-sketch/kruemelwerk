// Feste Begriffe der App: Kategorien, Länder, Arbeitsschritte und Geräte. Rezepte verweisen nur auf die Kennungen hier.

export const KATEGORIEN = {
  muerbe: { name: 'Mürbeteig', lang: 'Mürbeteig & Butterplätzchen' },
  nuss: { name: 'Nuss & Marzipan', lang: 'Nuss, Mandel & Marzipan' },
  makronen: { name: 'Makronen', lang: 'Makronen & Eiweißgebäck' },
  lebkuchen: { name: 'Lebkuchen & Gewürz', lang: 'Lebkuchen & Gewürzgebäck' },
  gefuellt: { name: 'Gefüllt', lang: 'Gefüllt & Doppeldecker' },
  blech: { name: 'Vom Blech', lang: 'Schnitten vom Blech' },
  konfekt: { name: 'Konfekt & Feines', lang: 'Konfekt & feines Gebäck' },
};

// sprache: Sprachkürzel für die Aussprache fremdsprachiger Namen (lang-Attribut, Vorlesen)
export const LAENDER = {
  DE: { name: 'Deutschland', sprache: 'de' }, AT: { name: 'Österreich', sprache: 'de' }, CH: { name: 'Schweiz', sprache: 'de' },
  IT: { name: 'Italien', sprache: 'it' }, GR: { name: 'Griechenland', sprache: 'el' }, TR: { name: 'Türkei', sprache: 'tr' },
  LB: { name: 'Libanon', sprache: 'ar' }, SE: { name: 'Schweden', sprache: 'sv' }, FI: { name: 'Finnland', sprache: 'fi' },
  NL: { name: 'Niederlande', sprache: 'nl' }, GB: { name: 'Schottland', sprache: 'en' }, AR: { name: 'Argentinien', sprache: 'es' },
  US: { name: 'USA', sprache: 'en' },
};

export const SCHWIERIGKEIT = { 1: 'einfach', 2: 'mittel', 3: 'anspruchsvoll' };

// Arbeitsschritte: name = Verb für die Schrittliste, icon = Kennung im Icon-Satz
export const SCHRITTE = {
  vorbereiten: { name: 'Vorbereiten', icon: 'schuessel' },
  ruehren: { name: 'Rühren', icon: 'kochloeffel' },
  aufschlagen: { name: 'Aufschlagen', icon: 'schneebesen' },
  kneten: { name: 'Kneten', icon: 'haende' },
  unterheben: { name: 'Unterheben', icon: 'teigschaber' },
  kuehlen: { name: 'Kühlen', icon: 'schneeflocke' },
  ruhen: { name: 'Ruhen lassen', icon: 'sanduhr' },
  ausrollen: { name: 'Ausrollen', icon: 'nudelholz' },
  ausstechen: { name: 'Ausstechen', icon: 'ausstecher' },
  formen: { name: 'Formen', icon: 'haende' },
  spritzen: { name: 'Spritzen', icon: 'spritzbeutel' },
  fuellen: { name: 'Füllen', icon: 'loeffel' },
  bestreichen: { name: 'Bestreichen', icon: 'pinsel' },
  schmelzen: { name: 'Schmelzen', icon: 'wasserbad' },
  kochen: { name: 'Kochen', icon: 'topf' },
  roesten: { name: 'Rösten', icon: 'pfanne' },
  backen: { name: 'Backen', icon: 'ofen' },
  abkuehlen: { name: 'Auskühlen', icon: 'gitter' },
  verzieren: { name: 'Verzieren', icon: 'stern' },
  trocknen: { name: 'Trocknen', icon: 'sanduhr' },
  schneiden: { name: 'Schneiden', icon: 'messer' },
  verpacken: { name: 'Aufbewahren', icon: 'dose' },
};

// Geräte und Hilfsmittel: name, icon, und wofür man es braucht (für die Geräteliste im Rezept)
export const GERAETE = {
  kuechenwaage: { name: 'Küchenwaage', icon: 'waage', wozu: 'Backen ist Chemie – gewogen wird aufs Gramm.' },
  messbecher: { name: 'Messbecher', icon: 'messbecher', wozu: 'Für Flüssigkeiten.' },
  ruehrschuessel: { name: 'Rührschüssel', icon: 'schuessel', wozu: 'Groß genug, damit beim Rühren nichts überschwappt.' },
  'kleine-schuessel': { name: 'Kleine Schüssel', icon: 'schuessel', wozu: 'Zum Trennen von Eiern, für Glasur oder zum Wälzen.' },
  handmixer: { name: 'Handrührgerät', icon: 'handmixer', wozu: 'Mit Rührbesen zum Aufschlagen, mit Knethaken für Teige.' },
  kuechenmaschine: { name: 'Küchenmaschine', icon: 'kuechenmaschine', wozu: 'Nimmt bei großen Mengen das Kneten und Schlagen ab.' },
  schneebesen: { name: 'Schneebesen', icon: 'schneebesen', wozu: 'Zum Verrühren und Glattrühren.' },
  teigschaber: { name: 'Teigschaber', icon: 'teigschaber', wozu: 'Zum Unterheben und restlosen Ausleeren der Schüssel.' },
  kochloeffel: { name: 'Kochlöffel', icon: 'kochloeffel', wozu: 'Zum Rühren im Topf.' },
  sieb: { name: 'Feines Sieb', icon: 'sieb', wozu: 'Für Mehl, Puderzucker und Kakao – verhindert Klümpchen.' },
  nudelholz: { name: 'Nudelholz', icon: 'nudelholz', wozu: 'Zum gleichmäßigen Ausrollen.' },
  teigstaebe: { name: 'Teigstäbe oder zwei Holzleisten', icon: 'lineal', wozu: 'Links und rechts neben den Teig gelegt, wird er überall gleich dick.' },
  ausstecher: { name: 'Ausstechformen', icon: 'ausstecher', wozu: 'Sterne, Herzen, Monde – was die Dose hergibt.' },
  backblech: { name: 'Backblech', icon: 'blech', wozu: 'Am besten zwei, damit eines immer abkühlen kann.' },
  backpapier: { name: 'Backpapier', icon: 'backpapier', wozu: 'Oder eine Dauerbackfolie – spart Fett und Abwasch.' },
  kuchengitter: { name: 'Kuchengitter', icon: 'gitter', wozu: 'Zum Auskühlen, damit nichts schwitzt.' },
  backpinsel: { name: 'Backpinsel', icon: 'pinsel', wozu: 'Zum Bestreichen mit Eigelb, Milch oder Glasur.' },
  spritzbeutel: { name: 'Spritzbeutel mit Sterntülle', icon: 'spritzbeutel', wozu: 'Für Spritzgebäck, Makronen und Verzierungen.' },
  gebaeckpresse: { name: 'Gebäckpresse oder Fleischwolf mit Vorsatz', icon: 'spritzbeutel', wozu: 'Für klassisches Spritzgebäck in Streifen.' },
  topf: { name: 'Kochtopf', icon: 'topf', wozu: 'Zum Erwärmen von Honig, Sirup oder Butter.' },
  wasserbad: { name: 'Topf und Metallschüssel fürs Wasserbad', icon: 'wasserbad', wozu: 'Schokolade schmilzt darin, ohne zu verbrennen.' },
  pfanne: { name: 'Pfanne', icon: 'pfanne', wozu: 'Zum trockenen Rösten von Nüssen.' },
  messer: { name: 'Scharfes Messer', icon: 'messer', wozu: 'Zum Schneiden von Teigrollen, Schnitten und Nüssen.' },
  schneidebrett: { name: 'Schneidebrett', icon: 'brett', wozu: 'Als Unterlage beim Schneiden.' },
  reibe: { name: 'Feine Reibe', icon: 'reibe', wozu: 'Für Zitrusschale und Schokolade.' },
  zitruspresse: { name: 'Zitruspresse', icon: 'zitrone', wozu: 'Für Zitronen- und Orangensaft.' },
  frischhaltefolie: { name: 'Frischhaltefolie oder Bienenwachstuch', icon: 'folie', wozu: 'Damit der Teig beim Kühlen nicht austrocknet.' },
  teigkarte: { name: 'Teigkarte', icon: 'teigkarte', wozu: 'Zum Zusammenschieben, Teilen und Abheben von Teig.' },
  teeloeffel: { name: 'Zwei Teelöffel', icon: 'loeffel', wozu: 'Zum Abstechen kleiner Teighäufchen.' },
  gabel: { name: 'Gabel', icon: 'gabel', wozu: 'Zum Einstechen, Tauchen und Verzieren.' },
  lineal: { name: 'Lineal', icon: 'lineal', wozu: 'Für gleich große Stücke.' },
  model: { name: 'Holzmodel', icon: 'model', wozu: 'Prägt das Bild in den Teig – vorher gut bemehlen.' },
  backform: { name: 'Backform oder Backrahmen (ca. 30 × 20 cm)', icon: 'form', wozu: 'Für Schnitten und Gebäck in Schichten.' },
  thermometer: { name: 'Küchenthermometer', icon: 'thermometer', wozu: 'Für Sirup und zum Temperieren von Kuvertüre.' },
  blitzhacker: { name: 'Blitzhacker oder Mixer', icon: 'mixer', wozu: 'Zum Mahlen von Nüssen, Kandis oder Erythrit.' },
  holzstaebchen: { name: 'Holzstäbchen', icon: 'staebchen', wozu: 'Zum Tauchen, Verzieren und für die Stäbchenprobe.' },
  palette: { name: 'Palette oder breites Messer', icon: 'palette', wozu: 'Zum Glattstreichen und Abheben.' },
  kuechentuch: { name: 'Sauberes Küchentuch', icon: 'tuch', wozu: 'Zum Abdecken, damit nichts austrocknet.' },
  gebaeckdose: { name: 'Blechdose', icon: 'dose', wozu: 'Gut schließend – jede Sorte in ihre eigene Dose.' },
};
