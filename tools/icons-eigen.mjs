// Selbst gezeichnete Back-Symbole im Stil von Lucide: 24er-Raster, nur Linien, runde Enden.
// Eingebunden von tools/icons.mjs (danach `node tools/icons.mjs` ausführen). Zart gefüllte Flächen tragen ihre
// Füllung als Attribut (fill="currentColor" fill-opacity=".16"), weil Stilregeln der Seite in <use>-Kopien nicht greifen.
const ZART = 'fill="currentColor" fill-opacity=".16"';
const VOLL = 'fill="currentColor" stroke="none"';

export default {
  // ── Schüsseln, Töpfe, Formen ──
  schuessel: '<path d="M12 20a9 9 0 0 0 9-9H3a9 9 0 0 0 9 9Z"/><path d="M8 20h8"/><path d="m14.5 11 4.5-7.5"/>',
  wasserbad: '<path d="M9.5 2.5V5"/><path d="M14.5 2.5V5"/><path d="M3 8.5h18"/><path d="M5 8.5c0 3.3 3.1 6 7 6s7-2.7 7-6"/><path d="M6 12.5V19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-6.5"/>',
  pfanne: '<ellipse cx="9.5" cy="12.5" rx="7" ry="4"/><path d="M2.5 12.5v2c0 2.2 3.1 4 7 4s7-1.8 7-4v-2"/><path d="M16.2 11.3 22 7"/>',
  form: '<path d="M2 8h20"/><path d="m4 8 1.4 7.4a2 2 0 0 0 2 1.6h9.2a2 2 0 0 0 2-1.6L20 8"/>',
  blech: `<path d="M5.5 7h13L22 17H2Z"/><circle ${VOLL} cx="9" cy="10.5" r="1.1"/><circle ${VOLL} cx="14.5" cy="10.5" r="1.1"/><circle ${VOLL} cx="11.5" cy="14" r="1.2"/>`,
  gitter: '<rect x="2.5" y="6" width="19" height="10" rx="2"/><path d="M7.25 6v10"/><path d="M12 6v10"/><path d="M16.75 6v10"/><path d="M5 16v3"/><path d="M19 16v3"/>',
  dose: '<ellipse cx="12" cy="6.5" rx="8.5" ry="3.5"/><path d="M3.5 6.5v3c0 1.9 3.8 3.5 8.5 3.5s8.5-1.6 8.5-3.5v-3"/><path d="M4.5 12v5.5c0 1.9 3.4 3.5 7.5 3.5s7.5-1.6 7.5-3.5V12"/>',

  // ── Messen ──
  waage: '<path d="M4 3.5c0 2 3 3 8 3s8-1 8-3"/><path d="M12 6.5V10"/><rect x="4" y="10" width="16" height="11" rx="2"/><circle cx="12" cy="15.5" r="3.2"/><path d="m12 15.5 1.5-1.5"/>',
  messbecher: '<path d="M5 4h11v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6Z"/><path d="M16 8h2a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><path d="M6 10h3"/><path d="M6 13.5h4"/><path d="M6 17h3"/>',

  // ── Rühren und Schlagen ──
  kochloeffel: '<ellipse cx="16.5" cy="7.5" rx="3.3" ry="4.7" transform="rotate(45 16.5 7.5)"/><path d="M13.2 10.8 3.5 20.5"/>',
  loeffel: '<ellipse cx="12" cy="7" rx="3.4" ry="4.5"/><path d="M12 11.5V21"/>',
  gabel: '<path d="M8 3v6a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V3"/><path d="M12 3v18"/>',
  schneebesen: '<path d="M12 2v7"/><path d="M12 9c-4 3-5 6-5 8.5a5 5 0 0 0 10 0c0-2.5-1-5.5-5-8.5Z"/><path d="M12 9c-1.5 3-2 6-2 9a2 2 0 0 0 4 0c0-3-.5-6-2-9Z"/>',
  teigschaber: '<path d="M8 12V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4v5Z"/><path d="M12.5 12v9"/>',
  handmixer: '<path d="M3 9a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M8 8.5h8"/><path d="M9 12v4"/><ellipse cx="9" cy="18.5" rx="1.8" ry="2.5"/><path d="M15 12v4"/><ellipse cx="15" cy="18.5" rx="1.8" ry="2.5"/>',
  kuechenmaschine: '<path d="M4 21V6a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v1.5A1.5 1.5 0 0 1 18.5 9H9v12Z"/><path d="M15 9v3"/><path d="M11 14h9c0 3.5-1.5 6-4.5 6S11 17.5 11 14Z"/><path d="M9 21h11"/>',
  mixer: '<path d="M6 3h12"/><path d="M7 3l1.5 11h7L17 3"/><path d="M16.6 6H18a1.5 1.5 0 0 1 1.5 1.5v2A1.5 1.5 0 0 1 18 11h-2.1"/><path d="M8.5 14h7l1.4 5.4A1.3 1.3 0 0 1 15.6 21H8.4a1.3 1.3 0 0 1-1.3-1.6Z"/><path d="M12 17.5h.01"/>',
  sieb: '<path d="M2 8h20"/><path d="M3.5 8c0 3.6 2.5 6 5.5 6s5.5-2.4 5.5-6"/><path d="M6.5 17.5h.01"/><path d="M9 20.5h.01"/><path d="M11.5 17.5h.01"/>',

  // ── Teig bearbeiten ──
  nudelholz: '<g transform="rotate(-45 12 12)"><rect x="4" y="8.5" width="16" height="7" rx="2"/><path d="M4 12H-.5"/><path d="M20 12h4.5"/></g>',
  ausstecher: `<circle cx="12" cy="12" r="9.5"/><path ${ZART} d="m12 7.3 1.23 3.3 3.53.15-2.76 2.2.94 3.4L12 14.4l-2.94 1.95.94-3.4-2.76-2.2 3.53-.15Z"/>`,
  spritzbeutel: '<g transform="rotate(35 12 12)"><path d="M6.5 4.5c1.8-1.6 3.7 1.4 5.5 0s3.7-1.6 5.5 0L14 15h-4Z"/><path d="m10 15 1 4.5h2l1-4.5"/><path d="M12 22.3h.01"/></g>',
  teigkarte: '<path d="M3.5 19v-8a7 7 0 0 1 7-7h3a7 7 0 0 1 7 7v8Z"/><path d="M9.5 9.5h5"/>',
  model: `<rect x="4" y="2.5" width="16" height="19" rx="2"/><path ${ZART} d="M12 17s-4.2-2.7-4.2-5.7a2.3 2.3 0 0 1 4.2-1.3 2.3 2.3 0 0 1 4.2 1.3c0 3-4.2 5.7-4.2 5.7Z"/><path d="M12 5.5h.01"/>`,
  palette: '<g transform="rotate(-45 12 12)"><rect x="-1" y="10" width="15" height="4" rx="2"/><path d="M14 12h3"/><rect x="17" y="10.25" width="8" height="3.5" rx="1.75"/></g>',
  staebchen: `<circle ${ZART} cx="17" cy="7" r="4"/><path d="M14.2 9.8 3.5 20.5"/>`,

  // ── Schneiden ──
  messer: '<path d="M14 7.5 3.5 20.5c5.5 0 10-3 13.5-10Z"/><path d="m15.5 9 5-5.5"/>',
  brett: '<rect x="2" y="6" width="15" height="12" rx="2"/><path d="M17 9.5h3A1.5 1.5 0 0 1 21.5 11v2a1.5 1.5 0 0 1-1.5 1.5h-3"/><path d="M6 14.5 10.5 10"/><path d="m9.5 15 3-3"/>',
  reibe: '<path d="M9 6V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V6"/><path d="M7 6h10l1.5 15h-13Z"/><path d="M10 10.5h.01"/><path d="M14 10.5h.01"/><path d="M12 13.5h.01"/><path d="M10 16.5h.01"/><path d="M14 16.5h.01"/>',

  // ── Abdecken und Backen ──
  backpapier: '<rect x="2.5" y="3" width="19" height="6" rx="3"/><path d="M5 9v12h11l3-3V9"/><path d="M16 21v-3h3"/>',
  folie: `<rect x="2.5" y="12.5" width="19" height="7.5" rx="1.5"/><path ${ZART} d="M5 12.5v-7c2-1.5 4.5 1.5 7 0s5-1.5 7 0v7"/>`,
  tuch: '<rect x="5" y="5" width="14" height="16" rx="1.5"/><path d="M10.5 5V4a1.5 1.5 0 0 1 3 0v1"/><path d="M5 14.5h14"/><path d="M5 17.5h14"/>',
  ofen: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 8.5h18"/><path d="M7 5.75h.01"/><path d="M11 5.75h.01"/><rect x="7" y="11.5" width="10" height="6" rx="1"/>',
};
