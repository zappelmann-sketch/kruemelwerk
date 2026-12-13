// Läuft vor dem ersten Zeichnen (kein Modul): setzt Thema, Schrift und Schriftgröße aus den gespeicherten
// Einstellungen, damit beim Laden nichts aufblitzt. Alles Weitere übernimmt js/kern/einstellungen.js.
(function () {
  try {
    var roh = localStorage.getItem('kruemelwerk.v1');
    var e = (roh && JSON.parse(roh).einstellungen) || {};
    var d = document.documentElement;
    var thema = e.thema || 'auto';
    if (thema === 'auto') {
      if (window.matchMedia('(prefers-contrast: more)').matches) thema = 'kontrast';
      else thema = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dunkel' : 'hell';
    }
    d.dataset.thema = thema;
    if (e.schrift === 'lesbar') d.dataset.schrift = 'lesbar';
    if (e.grosseKnoepfe) d.dataset.knoepfe = 'gross';
    if (e.bewegung === 'aus' || e.bewegung === 'an') d.dataset.bewegung = e.bewegung;
    if (e.schriftgroesse) d.style.setProperty('--skala', String(e.schriftgroesse / 100));
    // Vorspann: einmal je Sitzung – nicht bei reduzierter Bewegung, nicht in automatischen Prüfläufen (außer mit ?vorspann=1)
    var ruhig = e.bewegung === 'aus' || (e.bewegung !== 'an' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var erzwungen = /[?&]vorspann=1/.test(location.search);
    if (erzwungen || (e.vorspann !== false && !ruhig && !navigator.webdriver && !sessionStorage.getItem('kw.vorspann'))) {
      d.classList.add('vs-an');
      sessionStorage.setItem('kw.vorspann', '1');
    }
  } catch (err) { /* ohne Speicher gelten die Standardwerte */ }
})();
