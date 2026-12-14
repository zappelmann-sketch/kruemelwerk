// Ein eigenes Rezept samt eigener Zutat als Beispiel – für den Rundgang (tools/rundgang.mjs) und die Tests.
// Die eigene Zutat hat absichtlich weder bestätigte Allergene noch Nährwerte: So zeigt sich, dass die App dann nichts verspricht.
export const EIGENE_ZUTATEN = {
  'mein-dinkelgriess': { name: 'Dinkelgrieß', einheit: 'g', regal: 'mehl', al: ['gluten'], alBekannt: false, m: [], naehr: null },
};

export const EIGENES_REZEPT = {
  id: 'mein-omas-nusskipferl', name: 'Omas Nusskipferl', untertitel: 'Mürbe Hörnchen nach dem Zettel aus der Blechdose',
  land: 'DE', region: 'Franken', kategorie: 'nuss', schwierigkeit: 2, kinder: true,
  geschichte: 'Das Rezept stand auf einem fleckigen Zettel in Omas Blechdose – hier ist es vor dem Verblassen gerettet.',
  ergibt: { stueck: 40 }, zeiten: { arbeit: 35, ruhe: 60 },
  ofen: { ober: 175, minuten: [10, 12], proBlech: 20, mehrereBleche: true, braeunung: { stufe: 2, text: 'Die Spitzen werden gerade eben goldgelb.' } },
  zutaten: [
    { gruppe: 'Teig', posten: [
      { z: 'weizenmehl-405', m: 250 }, { z: 'butter', m: 200, hinweis: 'kalt' }, { z: 'haselnuesse-gemahlen', m: 100 },
      { z: 'puderzucker', m: 80 }, { z: 'mein-dinkelgriess', m: 30 }, { z: 'salz', m: 1, e: 'prise' },
    ] },
    { gruppe: 'Zum Wälzen', posten: [{ z: 'puderzucker', m: 60, k: 'puderzucker-2', haftet: 0.5 }, { z: 'vanillezucker', m: 2, e: 'pck' }] },
  ],
  geraete: ['ruehrschuessel', 'backblech'],
  schritte: [
    { art: 'kneten', titel: 'Teig kneten', text: 'Verknete {weizenmehl-405}, {butter} in Stücken, {haselnuesse-gemahlen}, {puderzucker}, {mein-dinkelgriess} und {salz} rasch zu einem glatten Teig.', minuten: 10 },
    { art: 'kuehlen', titel: 'Kühlen', text: 'Wickle den Teig ein und stelle ihn eine Stunde kalt.', minuten: 60, timer: { name: 'Teig kühlen', minuten: 60 } },
    { art: 'formen', titel: 'Kipferl formen', text: 'Forme aus dem Teig {stueck} kleine Hörnchen und setze sie auf {bleche}.', minuten: 20 },
    { art: 'backen', titel: 'Backen', text: 'Backe die Kipferl bei {temp} etwa {backzeit}.' },
    { art: 'verzieren', titel: 'Wälzen', text: 'Mische {puderzucker-2} mit {vanillezucker:d} und wälze die noch warmen Kipferl darin.', tipp: 'Zu heiß zerbrechen sie – zwei Minuten warten.' },
  ],
  omasTipps: ['Kalte Hände, kalte Butter: Dann wird der Teig mürbe.'],
  pannen: [{ problem: 'Die Kipferl zerbrechen beim Wälzen.', loesung: 'Kurz auf dem Blech abkühlen lassen, erst dann wälzen.' }],
  lagerung: { ort: 'In der Blechdose, zwischen Lagen Backpapier.', tage: 21 }, tags: ['verschenken'], foto: false,
  erstellt: '2026-12-14T09:00:00.000Z', geaendert: '2026-12-14T09:00:00.000Z',
};
