// Orden fürs Backtagebuch: eine Sammelkarte, kein Spielautomat. Hier stehen nur Name, Text und Symbol –
// wann ein Orden erreicht ist, rechnet docs/js/rechnen/orden.js aus dem Zustand aus (nichts wird doppelt gespeichert).
//   stufe: 1 = kommt fast von allein, 2 = braucht ein paar Backtage, 3 = Meisterstück
//   geheim: vor dem Erreichen nur „???“ und der Wink

export const ORDEN = [
  { id: 'erstes-blech', name: 'Erstes Blech', text: 'Das erste Gebäck steht im Backtagebuch.', icon: 'blech', stufe: 1 },
  { id: 'tellerbunt', name: 'Tellerbunt', text: 'Fünf verschiedene Sorten gebacken – der Plätzchenteller wird bunt.', icon: 'plaetzchen', stufe: 2 },
  { id: 'weltreise', name: 'Weltreise', text: 'Gebäck aus fünf Ländern gebacken.', icon: 'globus', stufe: 2 },
  { id: 'lebkuchen-geduld', name: 'Lebkuchen-Geduld', text: 'Etwas gebacken, das mindestens drei Tage in der Dose reifen muss – Lebkuchen, Printen, Springerle und Co.', icon: 'sanduhr', stufe: 1 },
  { id: 'fruehaufsteher', name: 'Frühaufsteher', text: 'Schon vor dem 1. Advent gebacken.', icon: 'sonne', stufe: 1 },
  { id: 'hundertschaft', name: 'Hundertschaft', text: 'An einem einzigen Tag 100 Stück gebacken.', icon: 'ofen', stufe: 2 },
  { id: 'ofenwarm', name: 'Ofenwarm', text: 'An fünf verschiedenen Tagen gebacken – ganz ohne Eile.', icon: 'kalender', stufe: 2 },
  { id: 'tausendsassa', name: 'Tausendsassa', text: 'Insgesamt 1.000 Stück gebacken.', icon: 'funkeln', stufe: 3 },
  { id: 'feinschmecker', name: 'Feinschmecker', text: 'Fünf Einträge im Tagebuch mit Sternen bewertet.', icon: 'stern', stufe: 1 },
  { id: 'omas-notizbuch', name: 'Omas Notizbuch', text: 'Zu drei Einträgen eine Notiz geschrieben – fürs nächste Mal.', icon: 'notiz', stufe: 1 },
  { id: 'herzenssache', name: 'Herzenssache', text: 'Drei Lieblingsrezepte mit dem Herz gemerkt.', icon: 'herz', stufe: 1 },
  { id: 'gut-geplant', name: 'Gut geplant', text: 'Drei Sorten auf einmal im Backplan.', icon: 'plan', stufe: 1 },
  { id: 'an-alle-gedacht', name: 'An alle gedacht', text: 'Im Gesundheitsprofil eingestellt, worauf Krümelwerk achten soll – damit alle mitnaschen können.', icon: 'herzpuls', stufe: 1 },
  { id: 'familienbaeckerei', name: 'Familienbäckerei', text: 'Eine Plätzchen-Bestellung aus der Familie angenommen.', icon: 'familie', stufe: 2 },
  { id: 'kitzelmeister', name: 'Kitzelmeister', text: 'Krümel so lange angetippt, bis er kichern musste.', icon: 'hand', stufe: 1, geheim: true, wink: 'Krümel ist an einer Stelle empfindlich. Wer ihn oft genug hintereinander antippt …' },
  { id: 'puderzucker-schnee', name: 'Puderzucker-Schnee', text: 'Puderzucker über die ganze Werkstatt rieseln lassen.', icon: 'schneeflocke', stufe: 1, geheim: true, wink: 'Ein Gewürz mit vier Buchstaben, einfach so getippt – oder dreimal schnell aufs Zeichen oben links. Klappt nur, wenn Bewegung erlaubt ist.' },
];

/** Orden zu einer Kennung. */
export const ORDEN_NACH_ID = Object.fromEntries(ORDEN.map((o) => [o.id, o]));
