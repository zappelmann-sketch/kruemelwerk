// Vorspann: Die Bühne steht schon in index.html und spielt allein über CSS (css/vorspann.css), damit sie mit dem
// ersten Bild erscheint. Dieses Modul räumt sie danach ab und lässt sie mit jedem Tastendruck oder Fingertipp
// überspringen. Ob sie überhaupt läuft, entscheidet js/frueh.js (einmal je Sitzung, nie bei reduzierter Bewegung).
const DAUER = 3300;

export function einrichten() {
  const el = document.getElementById('vorspann');
  const wurzel = document.documentElement;
  let fertig = false;
  const ende = () => {
    if (el) el.remove();
    wurzel.classList.remove('vs-an');
    document.dispatchEvent(new CustomEvent('kw:vorspann-ende'));
  };
  if (!el || !wurzel.classList.contains('vs-an')) { ende(); return; }

  const schluss = (sofort) => {
    if (fertig) return;
    fertig = true;
    window.removeEventListener('pointerdown', ueberspringen, true);
    window.removeEventListener('keydown', ueberspringen, true);
    if (sofort) { el.classList.add('vs--weg'); setTimeout(ende, 380); } else ende();
  };
  const ueberspringen = () => schluss(true);
  window.addEventListener('pointerdown', ueberspringen, true);
  window.addEventListener('keydown', ueberspringen, true);
  setTimeout(() => schluss(false), DAUER);
}
