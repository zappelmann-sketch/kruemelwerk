// Bräunungswächter: Die Kamera schaut durchs Ofenfenster, die App mittelt mehrmals je Sekunde einen kleinen
// Bildausschnitt und meldet sich, wenn die Plätzchen die Farbe aus dem Rezept haben. Kein Bild verlässt das Gerät,
// nichts wird gespeichert. Ohne Kamera zeigt ein Probelauf dasselbe an einer gezeichneten Ofenszene; „Foto prüfen“
// stuft ein fertiges Blech nachträglich ein.
import { html, roh, icon, an, $, melden, ansagen, stil, bewegungErlaubt, entprellen } from '../kern/dom.js';
import { lesen } from '../kern/speicher.js';
import { REZEPT, REZEPTE } from '../daten/rezepte/index.js';
import { backzeitText, dauer } from '../rechnen/mengen.js';
import {
  STUFEN, EMPFINDLICHKEIT, Waechter, mittelwert, stufeAusLab, einordnen, farbeFuerStufe, rgbZuHex, vergleich,
  bedingungen, BLOCKIERT, schwelleFuer, linear, gamma,
} from '../rechnen/braeunung.js';
import * as wecker from '../teile/wecker.js';

let empfindlichkeit = 'normal';          // gilt, solange die App offen ist
let sicherheitsnetz = true;

const HINWEIS = {
  'zu-dunkel': ['Zu dunkel', 'Schalte das Ofenlicht ein oder rück das Gerät näher an die Scheibe.'],
  ueberbelichtet: ['Zu hell oder gespiegelt', 'Im Rahmen ist fast alles weiß. Halte das Gerät etwas schräg, damit sich keine Lampe in der Scheibe spiegelt.'],
  'zu-wenig': ['Kaum Gebäck im Rahmen', 'Leg den Rahmen auf ein paar Plätzchen.'],
  spiegelung: ['Spiegelung im Bild', 'Helle Spiegelpunkte zähle ich nicht mit. Weniger Spiegelung macht die Messung trotzdem genauer.'],
  sprung: ['Das Bild hat sich plötzlich verändert', 'Ich warte kurz ab, ob ein Schatten vorbeizieht oder sich das Licht geändert hat.'],
  schatten: ['Schatten erkannt', 'Etwas ist durchs Bild gezogen. Das zählt nicht als Bräunung.', 'gut'],
  belichtung: ['Licht hat sich verändert', 'Die Kamera hat nachgeregelt oder das Licht ist anders. Ich habe neu abgeglichen.', 'gut'],
  'keine-gebaeckfarbe': ['Ungewöhnliche Farbe', 'Die Farbe im Rahmen passt nicht zu Gebäck. Liegt der Rahmen auf den Plätzchen?'],
  'dunkler-teig': ['Dunkler Teig', 'Dieser Teig ist schon roh dunkel. Die Kamera erkennt die Bräunung hier kaum – verlass dich lieber auf den Backwecker.'],
};
const PROBE_SEK = 36;                   // so lange dauert ein Probelauf in echten Sekunden
const PROBE_RAHMEN = { x: 0.33, y: 0.41, b: 0.34, h: 0.31 };   // Standardrahmen im Probelauf: vier Plätzchen in der Mitte

/** Teige, die schon roh dunkel sind (Lebkuchen, Schokolade, Sirup) – für die Kamera ungeeignet. */
function dunklerTeig(r) {
  if (r.kategorie === 'lebkuchen' && (r.ofen.braeunung?.stufe ?? 3) >= 3) return true;
  return r.zutaten.some((g) => /teig|boden|masse/i.test(g.gruppe || '') && !/überzug|sirup|füllung|tauchen|glasur/i.test(g.gruppe || '')
    && g.posten.some((p) => (['kakao', 'zartbitterschokolade', 'zuckerruebensirup'].includes(p.z) && p.m >= 20) || (p.z === 'honig' && p.m >= 100)));
}
const komma = (n, s = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: s, maximumFractionDigits: s });
const farbeCss = (rgb) => rgbZuHex(rgb);
const minutenText = (m) => (m < 1 ? 'weniger als 1 Minute' : m < 1.5 ? 'etwa 1 Minute' : `etwa ${Math.round(m)} Minuten`);

// ───────── Probelauf: eine gezeichnete Ofenszene ─────────
function zufall(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const OFENLICHT = [1, 0.9, 0.72];
function getoent(rgb, hell) {
  return `rgb(${rgb.map((c, i) => gamma(linear(c) * OFENLICHT[i] * hell)).join(',')})`;
}

/** Ofenszene für den Probelauf. zeichnen(canvas, jetzt) malt ein Bild; der Zustand bleibt, auch wenn das Canvas wechselt. */
function probeSzene(r) {
  const W = 640, H = 400;
  const T = ((r.ofen.minuten[0] + r.ofen.minuten[1]) / 2) * 60000;
  const ziel = r.ofen.braeunung?.stufe ?? 3;
  const kurveZiel = Math.max(1.6, ziel);
  const ende = 1.5 * T;
  const zeitraffer = ende / (PROBE_SEK * 1000);
  const rnd = zufall(7 + r.id.length * 31);
  const kekse = [];
  for (let reihe = 0; reihe < 3; reihe++) {
    const v = (reihe + 0.5) / 3;
    const y = 158 + v * 196, links = 96 - v * 46, rechts = W - links;
    const rx = 44 + v * 16, ry = rx * (0.5 + v * 0.12);
    for (let s = 0; s < 4; s++) {
      kekse.push({ x: links + ((s + 0.5) / 4) * (rechts - links) + (rnd() - 0.5) * 8, y: y + (rnd() - 0.5) * 6, rx: rx * (0.94 + rnd() * 0.1), ry, versatz: (rnd() - 0.5) * 0.28,
        punkte: Array.from({ length: 5 }, () => [rnd() * 2 - 1, rnd() * 2 - 1, 1 + rnd() * 1.6]) });
    }
  }
  const z = { ms: 0, laeuft: false, schattenSeit: null, letzte: null, zeitraffer, ende, T };
  const stufe = (ms) => Math.min(5, 1 + (kurveZiel - 1) * Math.pow(Math.max(0, ms) / T, 1.4));

  function zeichnen(canvas, jetzt) {
    const ctx = canvas.getContext('2d');
    if (z.laeuft && z.letzte != null) z.ms = Math.min(ende, z.ms + Math.min(120, jetzt - z.letzte) * zeitraffer);
    z.letzte = jetzt;
    const bewegt = bewegungErlaubt();
    const hell = bewegt ? 1 + 0.016 * Math.sin(jetzt / 83) + 0.009 * Math.sin(jetzt / 31) : 1;
    const s = stufe(z.ms);
    // Garraum mit warmem Licht von oben
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#4a3322'); g.addColorStop(1, '#1b120c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const licht = ctx.createRadialGradient(W / 2, 20, 10, W / 2, 60, W * 0.7);
    licht.addColorStop(0, `rgba(255,214,150,${0.42 * hell})`); licht.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = licht; ctx.fillRect(0, 0, W, H);
    // Rost hinter dem Blech
    ctx.strokeStyle = 'rgba(120,98,80,.55)'; ctx.lineWidth = 3;
    for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(60 + i * 65, 120); ctx.lineTo(30 + i * 73, 380); ctx.stroke(); }
    // Blech mit Backpapier
    ctx.beginPath(); ctx.moveTo(86, 136); ctx.lineTo(W - 86, 136); ctx.lineTo(W - 30, 372); ctx.lineTo(30, 372); ctx.closePath();
    ctx.fillStyle = '#6b6f74'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(98, 144); ctx.lineTo(W - 98, 144); ctx.lineTo(W - 44, 362); ctx.lineTo(44, 362); ctx.closePath();
    ctx.fillStyle = getoent(farbeFuerStufe(1.05 + 0.25 * (z.ms / ende)), hell * 0.97); ctx.fill();
    // Plätzchen: Ränder bräunen zuerst, jedes ein wenig anders
    for (const k of kekse) {
      const sk = Math.max(1, s + k.versatz * Math.min(1, (s - 1) / 1.5));
      ctx.save();
      ctx.shadowColor = 'rgba(25,12,4,.5)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 7; ctx.shadowOffsetX = 3;
      const f = ctx.createRadialGradient(k.x - k.rx * 0.2, k.y - k.ry * 0.3, k.rx * 0.1, k.x, k.y, k.rx);
      f.addColorStop(0, getoent(farbeFuerStufe(Math.max(1, sk - 0.2)), hell * 1.08));
      f.addColorStop(0.65, getoent(farbeFuerStufe(sk), hell));
      f.addColorStop(1, getoent(farbeFuerStufe(Math.min(5, sk + 0.55 + (sk - 1) * 0.12)), hell * 0.97));
      ctx.fillStyle = f;
      ctx.beginPath(); ctx.ellipse(k.x, k.y, k.rx, k.ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = getoent(farbeFuerStufe(Math.min(5, sk + 0.8)), hell * 0.9);
      for (const [px, py, pr] of k.punkte) { ctx.beginPath(); ctx.ellipse(k.x + px * k.rx * 0.55, k.y + py * k.ry * 0.5, pr, pr * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    // Ein Schatten zieht vorbei (eine Hand vor der Scheibe) – der Wächter darf darauf nicht hereinfallen
    if (bewegt && z.laeuft && z.ms > 0.42 * T && z.schattenSeit == null) z.schattenSeit = jetzt;
    if (z.schattenSeit != null) {
      const q = (jetzt - z.schattenSeit) / 1300;
      if (q >= 0 && q <= 1) {
        const x = -160 + q * (W + 320);
        const sg = ctx.createRadialGradient(x, H * 0.55, 20, x, H * 0.55, 300);
        sg.addColorStop(0, `rgba(8,4,2,${0.7 * Math.sin(Math.PI * q)})`); sg.addColorStop(1, 'rgba(8,4,2,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
      }
    }
    // Spiegelung in der Scheibe und Türrahmen
    const sp = ctx.createLinearGradient(W * 0.1, 0, W * 0.35, H);
    sp.addColorStop(0, 'rgba(255,255,255,0)'); sp.addColorStop(0.45, 'rgba(255,255,255,.07)'); sp.addColorStop(0.55, 'rgba(255,255,255,0)');
    ctx.fillStyle = sp; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.roundRect ? ctx.roundRect(16, 16, W - 32, H - 32, 26) : ctx.rect(16, 16, W - 32, H - 32);
    ctx.fillStyle = '#0d0907'; ctx.fill('evenodd');
    return s;
  }
  return { z, zeichnen, stufe: () => stufe(z.ms), fertig: () => z.ms >= ende };
}

export async function zeigen(ort, { frage }) {
  await Promise.all([stil('wecker'), stil('ofen')]);
  const mitOfen = REZEPTE.filter((r) => r.ofen);
  const ausPlan = (lesen('plan') || []).map((p) => REZEPT[p.rezept]).find((r) => r && r.ofen);
  const z = {
    rezept: (frage.rezept && REZEPT[frage.rezept]?.ofen ? frage.rezept : (ausPlan || REZEPT.vanillekipferl || mitOfen[0]).id),
    modus: frage.probe != null ? 'probe' : 'live',
    bereich: frage.probe != null ? PROBE_RAHMEN : { x: 0.3, y: 0.3, b: 0.4, h: 0.4 },
    stream: null, video: null, probe: null, foto: null,
    waechter: null, t0: 0, takt: null, raf: null, sperre: null,
    letzteAnsage: 0, letzteHalbe: 0, nahGemeldet: false, alarmId: null, sicherId: null, festgehalten: null,
    letzteStoerung: '', ergebnis: null, merk: {},
  };
  const rz = () => REZEPT[z.rezept];
  const zielStufe = () => rz().ofen.braeunung?.stufe ?? 3;
  const klein = document.createElement('canvas');
  klein.width = 64; klein.height = 48;
  const kctx = klein.getContext('2d', { willReadFrequently: true });

  ort.innerHTML = html`<div class="huelle of of-kamera">
    <nav class="kruemelpfad nicht-drucken" aria-label="Brotkrumen"><a href="#/ofen">${icon('links')} Ofen &amp; Wecker</a></nav>
    <header class="of-kopf">
      <p class="vorzeile">Bräunungswächter</p>
      <h1 tabindex="-1">Die Kamera schaut in den Ofen</h1>
      <p class="of-einleitung">Stell dein Handy, Tablet oder deinen Laptop vor das Ofenfenster. Die App vergleicht die Farbe der Plätzchen mit dem Ziel aus dem Rezept und meldet sich, wenn es so weit ist.</p>
      <div class="hinweis hinweis--ok">${icon('schloss')}<p><strong>Bleibt auf deinem Gerät:</strong> Kein Bild verlässt dein Gerät, nichts wird gespeichert. Die App rechnet nur mit den Farbwerten eines kleinen Ausschnitts – mehrmals je Sekunde, direkt im Browser.</p></div>
    </header>

    <section class="karte karte--polster of-block" aria-labelledby="of-k-rezept-t">
      <h2 id="of-k-rezept-t">Was ist im Ofen?</h2>
      <div class="of-k-ziel">
        <div class="feld"><label for="of-k-rezept">Rezept</label><select id="of-k-rezept" class="auswahl" data-rezept></select></div>
        <div data-ziel></div>
      </div>
    </section>

    <div class="reiter of-k-reiter" role="tablist" aria-label="Wie gemessen wird">
      ${[['live', 'kamera', 'Mit Kamera'], ['probe', 'start', 'Probelauf ohne Kamera'], ['foto', 'bild', 'Foto prüfen']].map(([m, ic, text]) => html`<button type="button" role="tab" id="of-tab-${m}" aria-controls="of-k-panel" data-modus="${m}" aria-selected="${z.modus === m}" tabindex="${z.modus === m ? '0' : '-1'}">${icon(ic)} ${text}</button>`)}
    </div>
    <div class="of-k-panel" id="of-k-panel" role="tabpanel" tabindex="-1" data-panel></div>
    <p class="nur-vorlesen" role="status" data-k-status></p>

    <details class="klappe of-k-grenzen">
      <summary>Was der Wächter kann – und was nicht</summary>
      <div class="klappe-inhalt">
        <ul class="of-liste">
          <li><strong>Ein Hilfsmittel, kein Ersatz fürs Nachsehen.</strong> Lass den Ofen nie unbeaufsichtigt und sieh selbst nach, wenn der Wächter sich meldet.</li>
          <li><strong>Gerät nicht an die heiße Scheibe lehnen.</strong> Stell es mit etwas Abstand auf einen hitzefesten Platz – Akkus vertragen keine Hitze.</li>
          <li><strong>Licht:</strong> Ofenlicht an, und die Küchenlampe so, dass sie sich nicht in der Scheibe spiegelt. Grelle Spiegelpunkte zähle ich nicht mit, große Spiegelungen stören trotzdem.</li>
          <li><strong>Kameras regeln selbst nach:</strong> Belichtung und Weißabgleich ändern sich von allein. Wo das Gerät es erlaubt, halte ich beides fest; sonst erkenne ich Sprünge und gleiche sie aus, so gut es geht.</li>
          <li><strong>Dunkle Teige</strong> wie Lebkuchen, Printen oder Schokoladenteig ändern ihre Farbe kaum. Dafür taugt der Wächter wenig – nimm den Backwecker.</li>
          <li><strong>So rechne ich:</strong> Aus dem Rahmen bilde ich den Mittelwert der dunkleren Hälfte der Bildpunkte (helles Backpapier zählt so kaum, und die Ränder, die zuerst bräunen, zählen voll), rechne ihn in den Lab-Farbraum um (Helligkeit und Farbton) und vergleiche mit fünf Referenzfarben für Gebäck. Beim Einschieben gilt der rohe Teig als Stufe 1 – gemessen wird, wie sich die Farbe seitdem verändert.</li>
          <li><strong>Ein Foto</strong> stufe ich ohne diesen Abgleich ein. Licht und Kamera verfälschen Farben; fotografiere bei Tageslicht und ohne Blitz.</li>
        </ul>
      </div>
    </details>
  </div>`;

  // ───────── Rezept und Ziel ─────────
  function rezeptAuswahl() {
    const plan = [...new Set((lesen('plan') || []).map((p) => p.rezept))].map((id) => REZEPT[id]).filter((r) => r && r.ofen);
    const rest = mitOfen.filter((r) => !plan.includes(r));
    const opt = (r) => html`<option value="${r.id}"${r.id === z.rezept ? roh(' selected') : ''}>${r.name}</option>`;
    $('[data-rezept]', ort).innerHTML = html`${plan.length ? html`<optgroup label="Aus deinem Backplan">${plan.map(opt)}</optgroup>` : ''}<optgroup label="${plan.length ? 'Weitere Rezepte' : 'Alle Rezepte'}">${rest.map(opt)}</optgroup>`;
  }
  function zielZeichnen() {
    const r = rz();
    const s = zielStufe();
    const st = STUFEN[s - 1];
    $('[data-ziel]', ort).innerHTML = html`
      <div class="of-k-zielkarte">
        <span class="of-k-zielfarbe" data-farbe-var="${st.hex}" aria-hidden="true"></span>
        <div><b>Ziel: Stufe ${s} – ${st.lang}</b><p class="leise">${r.ofen.braeunung?.text || ''}</p>
          <p class="klein leise">Backzeit laut Rezept: ${backzeitText(r)}</p></div>
      </div>
      ${dunklerTeig(r) ? html`<div class="hinweis hinweis--achtung" style="margin-top:var(--s3)">${icon('warnung')}<div><p><strong>Dunkler Teig:</strong> ${r.name} ist schon roh dunkel. Die Kamera erkennt die Bräunung hier kaum – verlass dich lieber auf den Backwecker.</p>
        <button type="button" class="knopf knopf--klein" data-tun="backwecker">${icon('wecker')} Backwecker stellen: ${dauer(r.ofen.minuten[0])}</button></div></div>` : ''}`;
    farbenSetzen();
  }
  function farbenSetzen() { for (const el of ort.querySelectorAll('[data-farbe-var]')) el.style.setProperty('--of-farbe', el.dataset.farbeVar); }

  // ───────── Panels ─────────
  function panelZeichnen() {
    for (const t of ort.querySelectorAll('[role="tab"]')) {
      const an_ = t.dataset.modus === z.modus;
      t.setAttribute('aria-selected', String(an_)); t.tabIndex = an_ ? 0 : -1;
    }
    const p = $('[data-panel]', ort);
    p.setAttribute('aria-labelledby', `of-tab-${z.modus}`);
    if (z.modus === 'foto') { p.innerHTML = fotoHtml(); fotoZeichnen(); return; }
    if (z.modus === 'live' && !z.stream) { p.innerHTML = startHtml(); return; }
    p.innerHTML = messHtml();
    buehneEinrichten();
    anzeigeZeichnen();
  }

  function startHtml(fehler = null) {
    return html`<div class="of-k-start">
      ${icon('kamera', 'icon--riesig')}
      <h3>Kamera einschalten</h3>
      <ol class="of-k-anleitung">
        <li>Ofenlicht an. Die Küchenlampe sollte sich nicht in der Scheibe spiegeln.</li>
        <li>Stell das Gerät mit etwas Abstand vor die Scheibe – nicht an die heiße Tür lehnen.</li>
        <li>Leg den Rahmen auf ein paar Plätzchen und tipp auf „Blech ist drin“, sobald das Blech im Ofen ist.</li>
      </ol>
      <button type="button" class="knopf knopf--haupt knopf--gross" data-tun="kamera">${icon('kamera')} Kamera einschalten</button>
      <p class="klein leise">Der Browser fragt gleich, ob die App die Kamera benutzen darf. Das Bild bleibt auf deinem Gerät.</p>
      ${fehler ? html`<div class="hinweis hinweis--nein of-k-fehler" role="alert">${icon('warnung')}<div><p><strong>${fehler.titel}</strong> ${fehler.text}</p>
        <div class="reihe"><button type="button" class="knopf knopf--klein" data-tun="kamera">Noch einmal versuchen</button><button type="button" class="knopf knopf--klein" data-tun="zur-probe">Probelauf ansehen</button><button type="button" class="knopf knopf--klein" data-tun="backwecker">${icon('wecker')} Backwecker stellen</button></div></div></div>` : ''}
    </div>`;
  }

  function messHtml() {
    const probe = z.modus === 'probe';
    const laeuft = !!z.waechter;
    return html`<div class="of-k-mess">
      <div class="of-k-spalte">
        <div class="of-k-buehne" data-buehne>
          ${probe ? html`<canvas class="of-k-szene" width="640" height="400" aria-hidden="true"></canvas><span class="marke marke--achtung of-k-probe-marke">${icon('info')} Probelauf · gezeichnete Szene, Zeitraffer</span>` : html`<video muted playsinline autoplay aria-hidden="true"></video>`}
          <div class="of-k-rahmen" tabindex="0" role="group" aria-roledescription="Messbereich" aria-describedby="of-k-hilfe" data-rahmen><span class="of-k-griff" aria-hidden="true"></span></div>
        </div>
        <p class="klein leise of-k-hilfe" id="of-k-hilfe">${probe ? 'Probelauf: Die Szene ist gezeichnet und läuft im Zeitraffer – so siehst du ohne Kamera, wie der Wächter misst. ' : ''}Zieh den Rahmen auf ein paar Plätzchen, die Ecke ändert die Größe. Mit der Tastatur: Pfeiltasten verschieben, Umschalttaste und Pfeiltasten ändern die Größe.</p>
        <div class="of-k-steuer">
          <div class="of-k-schieben" role="group" aria-labelledby="of-k-schieben-t">
            <span class="feld-name" id="of-k-schieben-t">Messbereich</span>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="-1,0" aria-label="Rahmen nach links">${icon('links')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="0,-1" aria-label="Rahmen nach oben">${icon('pfeil-hoch')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="0,1" aria-label="Rahmen nach unten">${icon('pfeil-runter')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="1,0" aria-label="Rahmen nach rechts">${icon('rechts')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-groesse="-1" aria-label="Rahmen kleiner">${icon('minus')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-groesse="1" aria-label="Rahmen größer">${icon('plus')}</button>
            <button type="button" class="knopf knopf--klein" data-tun="mitte">Zur Mitte</button>
          </div>
          <fieldset class="of-k-empf"><legend class="feld-name">Empfindlichkeit</legend>
            ${Object.entries(EMPFINDLICHKEIT).map(([id, e]) => html`<label class="kasten"><input type="radio" name="of-k-empf" value="${id}" data-empf${empfindlichkeit === id ? roh(' checked') : ''}><span>${e.name}<small>${e.text}</small></span></label>`)}
          </fieldset>
          ${probe ? '' : html`<label class="schalter"><span class="schalter-text"><span>Backwecker als Sicherheitsnetz</span><small>stellt beim Einschieben zusätzlich den Wecker auf ${dauer(rz().ofen.minuten[0])}</small></span><input type="checkbox" role="switch" data-sicherheit${sicherheitsnetz ? roh(' checked') : ''}></label>`}
          ${probe ? '' : html`<p class="klein leise of-k-licht" data-festhalten>${z.festgehalten || 'Belichtung und Weißabgleich halte ich beim Einschieben fest, wenn dein Gerät das erlaubt.'}</p>`}
          <div class="of-k-tun">
            ${laeuft
              ? html`<button type="button" class="knopf knopf--gross" data-tun="messung-aus">${icon('stopp')} Messung beenden</button>`
              : html`<button type="button" class="knopf knopf--haupt knopf--gross" data-tun="blech">${icon(probe ? 'start' : 'blech')} ${probe ? 'Probelauf starten' : 'Blech ist drin'}</button>`}
            ${probe ? '' : html`<button type="button" class="knopf" data-tun="kamera-aus">${icon('kreuz')} Kamera aus</button>`}
          </div>
        </div>
      </div>
      <div class="of-k-anzeige" data-anzeige></div>
    </div>`;
  }

  // ───────── Bühne: Video oder Szene, Rahmen ─────────
  function buehneEinrichten() {
    const b = $('[data-buehne]', ort);
    if (!b) return;
    if (z.modus === 'probe') {
      const c = $('canvas', b);
      b.style.setProperty('--verh', String(c.width / c.height));
      if (!z.probe || z.probe.rezept !== z.rezept) { z.probe = probeSzene(rz()); z.probe.rezept = z.rezept; }
      z.probe.canvas = c;
      szeneLaufen();
    } else {
      const v = $('video', b);
      z.video = v;
      v.srcObject = z.stream;
      const passen = () => { if (v.videoWidth) b.style.setProperty('--verh', String(v.videoWidth / v.videoHeight)); };
      v.addEventListener('loadedmetadata', passen);
      passen();
      v.play().catch(() => {});
    }
    rahmenSetzen(z.bereich, { ansage: false });
    taktLaufen();
  }
  function szeneLaufen() {
    cancelAnimationFrame(z.raf);
    const schleife = (jetzt) => {
      if (!z.probe || !document.contains(z.probe.canvas)) return;
      z.probe.zeichnen(z.probe.canvas, jetzt);
      z.raf = requestAnimationFrame(schleife);
    };
    z.raf = requestAnimationFrame(schleife);
  }
  function rahmenText(b) {
    const mx = b.x + b.b / 2, my = b.y + b.h / 2;
    const w = mx < 0.38 ? 'links' : mx > 0.62 ? 'rechts' : '';
    const s = my < 0.38 ? 'oben' : my > 0.62 ? 'unten' : '';
    const ort_ = [s, w].filter(Boolean).join(' ') || 'Mitte';
    return `Messbereich ${ort_}: ${Math.round(b.b * 100)} Prozent breit, ${Math.round(b.h * 100)} Prozent hoch, ${Math.round(b.x * 100)} Prozent vom linken und ${Math.round(b.y * 100)} Prozent vom oberen Rand`;
  }
  function rahmenSetzen(neu, { ansage = true } = {}) {
    const b = Math.max(0.08, Math.min(1, neu.b)), h = Math.max(0.08, Math.min(1, neu.h));
    z.bereich = { b, h, x: Math.max(0, Math.min(1 - b, neu.x)), y: Math.max(0, Math.min(1 - h, neu.y)) };
    const el = $('[data-rahmen]', ort);
    if (!el) return;
    for (const k of ['x', 'y', 'b', 'h']) el.style.setProperty(`--${k}`, String(z.bereich[k]));
    el.setAttribute('aria-label', rahmenText(z.bereich));
    if (ansage) ansagenGedrosselt(rahmenText(z.bereich));
    if (z.modus === 'foto') fotoMessenSpaeter();
  }
  const ansagenGedrosselt = entprellen((t) => ansagen(t), 500);

  // ───────── Kamera ─────────
  async function kameraAn() {
    // Nur eine Anfrage zur Zeit: Ein zweiter Klick (etwa auf „Noch einmal versuchen“) würde sonst einen zweiten Strom öffnen,
    // den niemand mehr beendet – die Kamera bliebe nach dem Verlassen der Seite an.
    if (z.startet || z.stream) return;
    const p = $('[data-panel]', ort);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      p.innerHTML = startHtml({ titel: 'Keine Kamera verfügbar.', text: 'Dieser Browser gibt hier keine Kamera frei – das geht nur in aktuellen Browsern und über eine sichere Verbindung (https).' });
      return;
    }
    const knopf = $('[data-tun="kamera"]', p);
    if (knopf) { knopf.disabled = true; knopf.innerHTML = html`${icon('sanduhr')} Kamera startet …`; }
    const warten = setTimeout(() => {
      const k = $('[data-tun="kamera"][disabled]', ort);
      if (k) { k.innerHTML = html`${icon('sanduhr')} Wartet auf deine Erlaubnis …`; ansagen('Der Browser wartet auf deine Erlaubnis für die Kamera. Die Abfrage steht meist oben neben der Adresse.'); }
    }, 5000);
    let neu = null;
    z.startet = true;
    try {
      neu = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (fehler) {
      z.startet = false;
      clearTimeout(warten);
      z.stream = null;
      if (z.weg) return;
      const n = fehler && fehler.name;
      const art = /NotAllowed|Security|PermissionDenied/.test(n) ? { titel: 'Die Kamera ist nicht freigegeben.', text: 'Erlaube den Zugriff in den Website-Einstellungen deines Browsers (meist über das Schloss neben der Adresse) und versuch es noch einmal.' }
        : /NotFound|DevicesNotFound|Overconstrained/.test(n) ? { titel: 'Keine Kamera gefunden.', text: 'An diesem Gerät finde ich keine Kamera.' }
          : /NotReadable|TrackStart|Abort/.test(n) ? { titel: 'Die Kamera ist belegt.', text: 'Vielleicht benutzt sie gerade eine andere App oder ein anderer Tab. Schließ sie und versuch es noch einmal.' }
            : { titel: 'Die Kamera ließ sich nicht starten.', text: 'Versuch es noch einmal oder nimm den Probelauf.' };
      if (z.modus === 'live') { p.innerHTML = startHtml(art); $('[data-tun="kamera"]', p)?.focus(); }
      ansagen(`${art.titel} ${art.text}`, true);
      return;
    }
    z.startet = false;
    clearTimeout(warten);
    // Kam die Freigabe erst, nachdem die Seite verlassen oder die Messart gewechselt wurde: sofort wieder aus
    if (z.weg || z.modus !== 'live' || z.stream) { for (const t of neu.getTracks()) t.stop(); return; }
    z.stream = neu;
    for (const t of z.stream.getVideoTracks()) {
      t.addEventListener('ended', () => {
        if (!z.stream || z.stream !== neu || z.weg) return;
        // Ohne Bild misst nichts mehr: Messung beenden, Bildschirm darf wieder ausgehen (der Backwecker läuft weiter)
        messungAus({ still: true });
        kameraAus();
        wach(false);
        if (z.modus === 'live') { $('[data-panel]', ort).innerHTML = startHtml({ titel: 'Die Kamera wurde beendet.', text: 'Vielleicht wurde die Erlaubnis zurückgenommen oder eine andere App hat die Kamera übernommen. Ein laufender Backwecker klingelt trotzdem.' }); }
        ansagen('Die Kamera wurde beendet. Die Messung ist gestoppt.', true);
      });
    }
    wach(true);
    panelZeichnen();
    $('[data-rahmen]', ort)?.focus();
    ansagen('Kamera läuft. Leg den Rahmen auf die Plätzchen und tipp auf „Blech ist drin“, sobald das Blech im Ofen ist.');
  }
  function kameraAus() {
    if (z.modus === 'live') clearInterval(z.takt);     // ohne Bild gibt es nichts zu messen
    if (z.stream) { for (const t of z.stream.getTracks()) { try { t.stop(); } catch { /* schon aus */ } } }
    z.stream = null;
    if (z.video) { try { z.video.srcObject = null; } catch { /* egal */ } }
    z.video = null;
    z.festgehalten = null;
  }
  async function festhalten() {
    const t = z.stream && z.stream.getVideoTracks()[0];
    if (!t || !t.getCapabilities) { z.festgehalten = 'Dein Browser lässt Belichtung und Weißabgleich nicht festhalten – ich gleiche Sprünge selbst aus.'; return; }
    const cap = t.getCapabilities();
    const vor = [];
    if ((cap.exposureMode || []).includes('manual')) vor.push({ exposureMode: 'manual' });
    if ((cap.whiteBalanceMode || []).includes('manual')) vor.push({ whiteBalanceMode: 'manual' });
    if (!vor.length) { z.festgehalten = 'Dieses Gerät lässt Belichtung und Weißabgleich nicht festhalten – ich gleiche Sprünge selbst aus.'; return; }
    try { await t.applyConstraints({ advanced: vor }); z.festgehalten = `${vor.length === 2 ? 'Belichtung und Weißabgleich' : vor[0].exposureMode ? 'Belichtung' : 'Weißabgleich'} festgehalten.`; }
    catch { z.festgehalten = 'Festhalten hat nicht geklappt – ich gleiche Sprünge selbst aus.'; }
  }

  // Bildschirm wachhalten, solange die Kamera läuft oder ein Probelauf misst
  // Die Anfrage ist asynchron: Kommt die Sperre erst an, nachdem die Seite verlassen oder wach(false) gerufen wurde,
  // geben wir sie sofort zurück – sonst bliebe der Bildschirm auf einer ganz anderen Seite dauerhaft an.
  async function wach(an_) {
    z.wachSoll = an_;
    try {
      if (an_ && 'wakeLock' in navigator && document.visibilityState === 'visible' && !z.sperre && !z.wachFragt) {
        z.wachFragt = true;
        let s = null;
        try { s = await navigator.wakeLock.request('screen'); } finally { z.wachFragt = false; }
        if (z.weg || !z.wachSoll) { await s.release(); return; }
        z.sperre = s;
        s.addEventListener('release', () => { if (z.sperre === s) z.sperre = null; });
      } else if (!an_ && z.sperre) { const s = z.sperre; z.sperre = null; await s.release(); }
    } catch { /* der Browser erlaubt es gerade nicht – dann eben ohne */ }
  }
  const sichtbar = () => { if (document.visibilityState === 'visible' && (z.stream || z.waechter)) wach(true); };

  // ───────── Messen ─────────
  function quelle() {
    if (z.modus === 'probe' && z.probe) return { el: z.probe.canvas, w: z.probe.canvas.width, h: z.probe.canvas.height };
    if (z.modus === 'live' && z.video && z.video.videoWidth && z.video.readyState >= 2) return { el: z.video, w: z.video.videoWidth, h: z.video.videoHeight };
    if (z.modus === 'foto' && z.foto) return { el: z.foto, w: z.foto.width, h: z.foto.height };
    return null;
  }
  function messen() {
    const q = quelle();
    if (!q) return null;
    const b = z.bereich;
    try {
      kctx.drawImage(q.el, b.x * q.w, b.y * q.h, Math.max(1, b.b * q.w), Math.max(1, b.h * q.h), 0, 0, klein.width, klein.height);
      return mittelwert(kctx.getImageData(0, 0, klein.width, klein.height).data, { anteil: 0.5 });
    } catch { return null; }
  }
  const backzeit = () => (z.modus === 'probe' ? z.probe.z.ms : Date.now() - z.t0);

  function taktLaufen() {
    clearInterval(z.takt);
    z.takt = setInterval(takt, 250);
  }
  function takt() {
    if (z.modus === 'foto') return;
    const m = messen();
    if (!m) return;
    if (!z.waechter) { vorschau(m); return; }
    const r = z.waechter.schritt(backzeit(), m);
    z.ergebnis = r;
    anzeigen(r);
    if (r.neuErreicht) alarm();
    if (z.modus === 'probe' && z.probe.fertig() && !z.probeEnde) {
      z.probeEnde = true;
      statusSagen(`Probelauf zu Ende: Stufe ${komma(r.stufe)}.`);
    }
  }

  function vorschau(m) {
    const a = $('[data-anzeige]', ort);
    if (!a || !$('[data-vorschau]', a)) anzeigeZeichnen();
    const b = bedingungen(m);
    const f = $('[data-jetzt-farbe]', ort);
    if (f) f.style.setProperty('--of-farbe', farbeCss(m.rgb));
    const zust = $('[data-zustand]', ort);
    const stoer = b.find((x) => BLOCKIERT.has(x));
    const text = stoer ? `${HINWEIS[stoer][0]}: ${HINWEIS[stoer][1]}` : z.modus === 'probe' ? 'Bereit: Die Plätzchen sind roh. Starte den Probelauf.' : 'Bereit: Sobald das Blech drin ist, merke ich mir die Farbe des rohen Teigs.';
    if (zust && zust.dataset.text !== text) { zust.dataset.text = text; zust.dataset.art = stoer ? 'stoerung' : 'bereit'; zust.innerHTML = html`${icon(stoer ? 'warnung' : 'auge')}<span>${text}</span>`; }
    hinweiseZeigen(b.filter((x) => x !== stoer));
  }

  function anzeigeZeichnen() {
    const a = $('[data-anzeige]', ort);
    if (!a) return;
    const s = zielStufe();
    const laeuft = !!z.waechter;
    a.innerHTML = html`
      <h3 class="nur-vorlesen">Anzeige</h3>
      <p class="of-k-zustand" data-zustand data-art="bereit">${icon('auge')}<span>Bereit.</span></p>
      <div class="of-k-jetzt">
        <span class="of-k-farbe" data-jetzt-farbe aria-hidden="true"></span>
        <div>${laeuft
          ? html`<p class="of-k-gross zahl"><small>Stufe</small><span data-stufe>–</span></p><p class="of-k-name" data-stufe-name></p>`
          : html`<p class="of-k-gross" data-vorschau><small>Stufe</small>–</p><p class="of-k-name">Die Messung beginnt, wenn das Blech drin ist.</p>`}</div>
      </div>
      <div class="of-k-skala" role="img" data-skala aria-label="Bräunungsskala von 1 bis 5, Ziel Stufe ${s}">
        <span class="of-k-zeiger" data-zeiger aria-hidden="true"${laeuft ? '' : roh(' hidden')}>jetzt</span>
        <div class="of-k-band" aria-hidden="true">${STUFEN.map((st) => html`<span class="of-k-feld"${st.stufe === s ? roh(' data-ziel') : ''}><i data-farbe-var="${st.hex}"></i><b>${st.stufe}</b>${st.name}</span>`)}</div>
        <span class="of-k-zielmarke" data-zielmarke aria-hidden="true">Ziel</span>
      </div>
      <dl class="of-k-werte">
        <div><dt>Ziel</dt><dd>Stufe ${s} · ${STUFEN[s - 1].name}</dd></div>
        <div><dt>Meldet ab</dt><dd>Stufe ${komma(schwelleFuer(s, empfindlichkeit))}</dd></div>
        <div><dt>Abstand</dt><dd data-abstand>–</dd></div>
        <div><dt>Bis zum Ziel</dt><dd data-rest>–</dd></div>
      </dl>
      <figure class="of-k-verlauf">
        <svg viewBox="0 0 320 170" role="img" aria-labelledby="of-k-verlauf-t" focusable="false" data-verlauf>
          ${STUFEN.map((st, i) => html`<rect class="of-v-band" x="36" width="278" y="${10 + (4 - i) * 30 - 15}" height="30" fill="${st.hex}"/>`)}
          ${STUFEN.map((st, i) => html`<text class="of-v-text" x="28" y="${14 + (4 - i) * 30}" text-anchor="end">${st.stufe}</text>`)}
          <line class="of-v-achse" x1="36" y1="-5" x2="36" y2="145"/><line class="of-v-achse" x1="36" y1="145" x2="314" y2="145"/>
          <text class="of-v-text" x="36" y="162" text-anchor="middle">0</text><text class="of-v-text" x="314" y="162" text-anchor="end" data-v-ende>${rz().ofen.minuten[1]} Min.</text>
          <line class="of-v-ziel" x1="36" x2="314" data-v-ziel/>
          <polyline class="of-v-linie" points="" data-v-linie/>
          <circle class="of-v-punkt" r="4" cx="-10" cy="-10" data-v-punkt/>
        </svg>
        <figcaption class="klein leise" id="of-k-verlauf-t" data-v-text>Verlauf der Bräunung seit dem Einschieben: noch keine Werte.</figcaption>
      </figure>
      <ul class="of-k-hinweise" role="list" data-hinweise></ul>
      ${laeuft && z.sicherId ? html`<p class="klein leise of-k-netz">${icon('wecker')}<span>Sicherheitsnetz: Der Backwecker läuft mit und klingelt auch ohne Kamera.</span></p>` : ''}`;
    farbenSetzen();
    const zielY = stufeY(schwelleFuer(s, empfindlichkeit));
    const zl = $('[data-v-ziel]', a); zl.setAttribute('y1', zielY); zl.setAttribute('y2', zielY);
    $('[data-zielmarke]', a).style.setProperty('--pos', String(posProzent(s)));
  }
  const posProzent = (s) => 10 + (Math.max(1, Math.min(5, s)) - 1) * 20;
  const stufeY = (s) => (10 + (5 - Math.max(1, Math.min(5, s))) * 30).toFixed(1);

  function anzeigen(r) {
    const a = $('[data-anzeige]', ort);
    if (!a || !$('[data-stufe]', a)) { anzeigeZeichnen(); }
    const st = einordnen(r.stufe);
    const setz = (sel, t) => { const el = $(sel, ort); if (el && el.textContent !== t) el.textContent = t; };
    setz('[data-stufe]', komma(r.stufe));
    setz('[data-stufe-name]', `${st.lang}${r.zustand === 'stoerung' ? ' (letzter sicherer Wert)' : ''}`);
    $('[data-jetzt-farbe]', ort)?.style.setProperty('--of-farbe', farbeCss(farbeFuerStufe(r.stufe)));
    const zeiger = $('[data-zeiger]', ort);
    if (zeiger) { zeiger.hidden = false; zeiger.style.setProperty('--pos', String(posProzent(r.stufe))); }
    $('[data-skala]', ort)?.setAttribute('aria-label', `Bräunungsskala von 1 bis 5: jetzt Stufe ${komma(r.stufe)}, ${st.lang}; Ziel Stufe ${r.ziel}`);
    setz('[data-abstand]', r.abstand <= 0 ? 'erreicht' : `${komma(r.abstand)} Stufen`);
    setz('[data-rest]', r.abstand <= 0 ? 'jetzt' : r.rest == null ? 'noch offen' : minutenText(r.rest));
    // Zustand
    const stoer = r.hinweise.find((x) => BLOCKIERT.has(x) || x === 'sprung');
    const zust = $('[data-zustand]', ort);
    const [art, ic, text] = r.zustand === 'erreicht' ? ['erreicht', 'glocke', 'Bräunung erreicht – bitte nachsehen.']
      : stoer ? ['stoerung', 'warnung', `${HINWEIS[stoer][0]}. ${HINWEIS[stoer][1]}`]
        : ['misst', 'auge', `Misst${z.modus === 'probe' ? ' (Probelauf)' : ''}: ${r.trend.proMinute > 0.02 ? `${komma(r.trend.proMinute, 2)} Stufen je Minute` : 'die Farbe ändert sich noch kaum'}.`];
    if (zust && zust.dataset.text !== text) { zust.dataset.text = text; zust.dataset.art = art; zust.innerHTML = html`${icon(ic)}<span>${text}</span>`; }
    // Schatten und Lichtwechsel sind nach einer Messung vorbei – der Hinweis bleibt trotzdem ein paar Sekunden stehen
    const jetzt = Date.now();
    for (const h of r.hinweise) {
      if (h !== 'schatten' && h !== 'belichtung') continue;
      if (!z.merk[h] || jetzt - z.merk[h] > 8000) statusSagen(`${HINWEIS[h][0]}. ${HINWEIS[h][1]}`);
      z.merk[h] = jetzt;
    }
    const gemerkt = Object.keys(z.merk).filter((h) => jetzt - z.merk[h] < 8000);
    hinweiseZeigen([...new Set([...(z.waechter && z.waechter.dunkel ? ['dunkler-teig'] : []), ...r.hinweise.filter((x) => x !== stoer), ...gemerkt])]);
    verlaufZeichnen();
    // Ansagen zu Meilensteinen, nicht bei jeder Messung
    const halbe = Math.floor(r.stufe * 2) / 2;
    if (halbe > z.letzteHalbe && r.zustand !== 'stoerung') {
      z.letzteHalbe = halbe;
      if (Date.now() - z.letzteAnsage > 15000) statusSagen(`Jetzt Stufe ${komma(halbe)}, ${einordnen(halbe).lang}.${r.rest ? ` Noch ${minutenText(r.rest)}.` : ''}`);
    }
    if (!z.nahGemeldet && r.abstand > 0 && r.abstand <= 0.5 && r.zustand === 'misst') { z.nahGemeldet = true; statusSagen(`Gleich so weit: noch ${komma(r.abstand)} Stufen bis zum Ziel.`); }
    if (stoer && stoer !== z.letzteStoerung && BLOCKIERT.has(stoer)) statusSagen(`Störung: ${HINWEIS[stoer][0]}. ${HINWEIS[stoer][1]}`);
    z.letzteStoerung = stoer || '';
  }
  function hinweiseZeigen(liste) {
    const el = $('[data-hinweise]', ort);
    if (!el) return;
    const sig = liste.join('|');
    if (el.dataset.sig === sig) return;
    el.dataset.sig = sig;
    el.innerHTML = html`${liste.filter((h) => HINWEIS[h]).map((h) => html`<li data-art="${HINWEIS[h][2] || 'achtung'}">${icon(HINWEIS[h][2] ? 'haken' : 'info')}<span><strong>${HINWEIS[h][0]}:</strong> ${HINWEIS[h][1]}</span></li>`)}`;
  }
  function verlaufZeichnen() {
    const svg = $('[data-verlauf]', ort);
    if (!svg || !z.waechter) return;
    const v = z.waechter.verlauf;
    if (!v.length) return;
    const letzt = v[v.length - 1];
    const maxMin = Math.max(rz().ofen.minuten[1], Math.ceil(letzt.t / 60000 / 2) * 2);
    const x = (t) => (36 + (t / 60000 / maxMin) * 278).toFixed(1);
    const schritt = Math.max(1, Math.floor(v.length / 160));
    const punkte = v.filter((_, i) => i % schritt === 0 || i === v.length - 1);
    $('[data-v-linie]', svg).setAttribute('points', punkte.map((p) => `${x(p.t)},${stufeY(p.stufe)}`).join(' '));
    const p = $('[data-v-punkt]', svg); p.setAttribute('cx', x(letzt.t)); p.setAttribute('cy', stufeY(letzt.stufe));
    const ende = `${maxMin} Min.`;
    if ($('[data-v-ende]', svg).textContent !== ende) $('[data-v-ende]', svg).textContent = ende;
    const min = letzt.t / 60000;
    const tr = z.ergebnis ? z.ergebnis.trend.proMinute : 0;
    const text = `Verlauf der Bräunung seit dem Einschieben${z.modus === 'probe' ? ' (Probelauf im Zeitraffer)' : ''}: von Stufe ${komma(v[0].stufe)} auf ${komma(letzt.stufe)} in ${min < 1 ? 'weniger als einer Minute' : `${Math.round(min)} Minuten`}${tr > 0.02 ? `, zuletzt plus ${komma(tr, 2)} Stufen je Minute` : ''}. Ziel: Stufe ${zielStufe()}.`;
    const fc = $('[data-v-text]', ort);
    if (fc && Math.round(min * 2) !== Number(fc.dataset.halb)) { fc.dataset.halb = String(Math.round(min * 2)); fc.textContent = text; }
  }
  function statusSagen(text, dringend = false) {
    z.letzteAnsage = Date.now();
    const el = $('[data-k-status]', ort);
    if (el) { el.textContent = ''; setTimeout(() => { el.textContent = text; }, 60); }
    if (dringend) ansagen(text, true);
  }

  async function blechRein(knopf) {
    wecker.tonFreischalten();
    const m = messen();
    if (!m) { melden('Das Bild ist noch nicht bereit – einen Moment.'); return; }
    if (z.modus === 'live') {
      await festhalten();
      if (z.weg || z.modus !== 'live' || !z.stream) return;      // inzwischen Seite verlassen, Messart gewechselt oder Kamera aus
    }
    if (z.modus === 'probe') { z.probe.z.ms = 0; z.probe.z.laeuft = true; z.probe.z.schattenSeit = null; z.probeEnde = false; }
    z.waechter = new Waechter({ ziel: zielStufe(), empfindlichkeit });
    z.t0 = Date.now();
    const s = z.waechter.start(backzeit(), m);
    Object.assign(z, { letzteHalbe: Math.floor(s.stufe * 2) / 2, nahGemeldet: false, letzteStoerung: '', alarmId: null, letzteAnsage: 0, merk: {} });
    const r = rz();
    z.sicherId = null;
    if (z.modus === 'live' && sicherheitsnetz) {
      const name = `${r.name} backen`;
      const da = wecker.liste().find((w) => w.rezept === r.id && w.name === name && w.status !== 'klingelt');
      z.sicherId = da ? da.id : wecker.stellen({ name, minuten: r.ofen.minuten[0], rezept: r.id, art: 'backen', leise: true });
    }
    wach(true);
    panelZeichnen();
    hinweiseZeigen(s.hinweise);
    const teile = [`Messung läuft${z.modus === 'probe' ? ' im Probelauf' : ''}. Ziel: Stufe ${zielStufe()}, ${STUFEN[zielStufe() - 1].lang}.`];
    if (z.sicherId) teile.push(`Der Backwecker läuft mit: ${dauer(r.ofen.minuten[0])}.`);
    if (!s.geeignet && s.hinweise.includes('dunkler-teig')) teile.push(HINWEIS['dunkler-teig'][1]);
    if (s.wartet) teile.push('Das Bild taugt gerade nicht zum Messen. Ich merke mir die Farbe des rohen Teigs, sobald die Plätzchen gut zu sehen sind.');
    statusSagen(teile.join(' '));
    if (z.festgehalten && z.modus === 'live') melden(z.festgehalten);
    ($('[data-tun="messung-aus"]', ort) || knopf)?.focus();
  }
  function messungAus({ still = false } = {}) {
    z.waechter = null; z.ergebnis = null;
    if (z.probe) z.probe.z.laeuft = false;
    if (!z.stream) wach(false);
    if (!still) { panelZeichnen(); statusSagen('Messung beendet.'); $('[data-tun="blech"]', ort)?.focus(); }
  }
  async function alarm() {
    const r = rz();
    const probe = z.modus === 'probe';
    z.alarmId = wecker.stellen({ name: probe ? 'Probelauf: Bräunung erreicht' : 'Bräunung erreicht – bitte nachsehen', minuten: 1 / 60, rezept: r.id, art: 'kamera', leise: true });
    statusSagen(`Bräunung erreicht: Stufe ${komma(z.ergebnis.stufe)}. Bitte nach ${r.name} sehen.`, true);
    try {
      const k = await import('../teile/kruemel.js');
      k.sagen(probe ? 'Im Probelauf ist die Zielfarbe erreicht – so würde ich dich rufen.' : `${r.name}: Die Zielfarbe ist erreicht. Bitte nachsehen.`, { stimmung: 'alarm', leise: true });
    } catch { /* ohne Krümel klingelt trotzdem der Wecker */ }
  }

  // ───────── Rahmen bewegen ─────────
  function ziehen(ev) {
    const rahmen = ev.target.closest('[data-rahmen]');
    if (!rahmen || ev.button > 0) return;
    const box = rahmen.parentElement.getBoundingClientRect();
    const groesse = !!ev.target.closest('.of-k-griff');
    const start = { x: ev.clientX, y: ev.clientY, b: { ...z.bereich } };
    ev.preventDefault();
    try { rahmen.setPointerCapture(ev.pointerId); } catch { /* egal */ }
    const bewegen = (e) => {
      const dx = (e.clientX - start.x) / box.width, dy = (e.clientY - start.y) / box.height;
      rahmenSetzen(groesse ? { ...start.b, b: start.b.b + dx, h: start.b.h + dy } : { ...start.b, x: start.b.x + dx, y: start.b.y + dy }, { ansage: false });
    };
    const ende = () => {
      rahmen.removeEventListener('pointermove', bewegen); rahmen.removeEventListener('pointerup', ende); rahmen.removeEventListener('pointercancel', ende);
      ansagenGedrosselt(rahmenText(z.bereich));
    };
    rahmen.addEventListener('pointermove', bewegen); rahmen.addEventListener('pointerup', ende); rahmen.addEventListener('pointercancel', ende);
  }
  function schieben(dx, dy, groesse = 0) {
    z.bereichGesetzt = true;
    const b = z.bereich;
    if (groesse) rahmenSetzen({ x: b.x - groesse * 0.02, y: b.y - groesse * 0.02, b: b.b + groesse * 0.04, h: b.h + groesse * 0.04 });
    else rahmenSetzen({ ...b, x: b.x + dx * 0.04, y: b.y + dy * 0.04 });
  }
  const taste = (e) => {
    const rahmen = e.target.closest && e.target.closest('[data-rahmen]');
    if (!rahmen) return;
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (k) {
      e.preventDefault();
      z.bereichGesetzt = true;
      const b = z.bereich;
      if (e.shiftKey) rahmenSetzen({ ...b, b: b.b + k[0] * 0.03, h: b.h + k[1] * 0.03 });
      else rahmenSetzen({ ...b, x: b.x + k[0] * 0.02, y: b.y + k[1] * 0.02 });
    } else if (e.key === 'Home') { e.preventDefault(); rahmenSetzen({ ...z.bereich, x: (1 - z.bereich.b) / 2, y: (1 - z.bereich.h) / 2 }); }
  };

  // ───────── Foto prüfen ─────────
  function fotoHtml() {
    return html`<div class="of-k-mess">
      <div class="of-k-spalte">
        <p class="of-einleitung">Fotografiere ein fertiges Blech oder wähle ein Foto – die App nennt die Bräunungsstufe und vergleicht sie mit dem Ziel aus dem Rezept. Das Foto bleibt auf deinem Gerät.</p>
        <div class="of-k-foto-wahl">
          <label class="knopf knopf--haupt of-k-datei">${icon('kamera')} Foto aufnehmen<input type="file" accept="image/*" capture="environment" data-foto></label>
          <label class="knopf of-k-datei">${icon('bild')} Foto wählen<input type="file" accept="image/*" data-foto></label>
        </div>
        ${z.foto ? html`<div class="of-k-buehne" data-buehne><canvas class="of-k-szene" aria-hidden="true" data-foto-bild></canvas>
            <div class="of-k-rahmen" tabindex="0" role="group" aria-roledescription="Messbereich" aria-describedby="of-k-hilfe" data-rahmen><span class="of-k-griff" aria-hidden="true"></span></div></div>
          <p class="klein leise of-k-hilfe" id="of-k-hilfe">Leg den Rahmen auf die Plätzchen. Mit der Tastatur: Pfeiltasten verschieben, Umschalttaste und Pfeiltasten ändern die Größe.</p>
          <div class="of-k-schieben" role="group" aria-label="Messbereich">
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="-1,0" aria-label="Rahmen nach links">${icon('links')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="0,-1" aria-label="Rahmen nach oben">${icon('pfeil-hoch')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="0,1" aria-label="Rahmen nach unten">${icon('pfeil-runter')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-schieben="1,0" aria-label="Rahmen nach rechts">${icon('rechts')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-groesse="-1" aria-label="Rahmen kleiner">${icon('minus')}</button>
            <button type="button" class="knopf knopf--rund knopf--klein" data-groesse="1" aria-label="Rahmen größer">${icon('plus')}</button>
            <button type="button" class="knopf knopf--klein" data-tun="mitte">Zur Mitte</button>
          </div>` : html`<div class="leer">${icon('bild')}<p>Noch kein Foto gewählt.</p></div>`}
      </div>
      <div class="of-k-anzeige" data-foto-ergebnis aria-live="polite"></div>
    </div>`;
  }
  function fotoZeichnen() {
    if (!z.foto) return;
    const c = $('[data-foto-bild]', ort);
    const b = $('[data-buehne]', ort);
    const mass = Math.min(1, 960 / Math.max(z.foto.width, z.foto.height));
    c.width = Math.round(z.foto.width * mass); c.height = Math.round(z.foto.height * mass);
    c.getContext('2d').drawImage(z.foto, 0, 0, c.width, c.height);
    b.style.setProperty('--verh', String(c.width / c.height));
    rahmenSetzen(z.bereich, { ansage: false });
    fotoMessen();
  }
  function fotoMessen() {
    const el = $('[data-foto-ergebnis]', ort);
    if (!el || !z.foto) return;
    const m = messen();
    if (!m) return;
    const r = rz();
    const b = bedingungen(m);
    const stoer = b.find((x) => BLOCKIERT.has(x));
    const { stufe, abstand } = stufeAusLab(m.lab);
    const st = einordnen(stufe);
    const v = vergleich(stufe, zielStufe());
    el.innerHTML = stoer ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<p><strong>${HINWEIS[stoer][0]}:</strong> ${HINWEIS[stoer][1]}</p></div>`
      : html`<div class="of-k-ergebnis">
        <div class="of-k-jetzt"><span class="of-k-farbe" data-farbe-var="${farbeCss(m.rgb)}" aria-hidden="true"></span>
          <div><p class="of-k-gross zahl"><small>Stufe</small>${komma(stufe)}</p><p class="of-k-name">${st.lang}</p></div></div>
        <p class="of-k-urteil">${icon(v.art === 'passt' ? 'haken' : 'info')} ${r.name}: ${v.text}</p>
        <p class="leise">Ziel laut Rezept: Stufe ${zielStufe()}, ${STUFEN[zielStufe() - 1].lang}. ${r.ofen.braeunung?.text || ''}</p>
        ${abstand > 30 ? html`<div class="hinweis hinweis--achtung">${icon('info')}<p><strong>${HINWEIS['keine-gebaeckfarbe'][0]}:</strong> ${HINWEIS['keine-gebaeckfarbe'][1]}</p></div>` : ''}
        ${dunklerTeig(r) ? html`<div class="hinweis hinweis--achtung">${icon('info')}<p>${HINWEIS['dunkler-teig'][1]}</p></div>` : ''}
        <p class="klein leise">Ohne Abgleich auf den rohen Teig: Licht und Kamera verfälschen die Farben etwas. Am genauesten wird es bei Tageslicht ohne Blitz.</p>
      </div>`;
    farbenSetzen();
  }
  const fotoMessenSpaeter = entprellen(fotoMessen, 150);
  async function fotoLaden(datei) {
    if (!datei || !/^image\//.test(datei.type)) { melden('Das ist kein Bild.'); return; }
    try {
      const bild = await createImageBitmap(datei);
      if (z.weg || z.modus !== 'foto') { bild.close(); return; }     // inzwischen weitergeklickt – das Foto wird nicht mehr gebraucht
      if (z.foto && z.foto.close) z.foto.close();
      z.foto = bild;
      z.bereich = { x: 0.3, y: 0.3, b: 0.4, h: 0.4 };
      panelZeichnen();
      $('[data-rahmen]', ort)?.focus();
      ansagen('Foto geladen. Das Ergebnis steht neben dem Bild.');
    } catch { melden('Dieses Foto kann ich nicht öffnen.'); }
  }

  // ───────── Wechsel zwischen den Messarten ─────────
  function modusWechseln(m, { fokus = true } = {}) {
    if (m === z.modus) return;
    messungAus({ still: true });
    if (m !== 'live') kameraAus();
    if (m !== 'probe') { cancelAnimationFrame(z.raf); z.probe = null; }
    clearInterval(z.takt);
    z.bereichGesetzt = false;
    z.bereich = m === 'probe' ? PROBE_RAHMEN : { x: 0.3, y: 0.3, b: 0.4, h: 0.4 };
    z.modus = m;
    wach(false);
    panelZeichnen();
    if (fokus) $(`#of-tab-${m}`, ort)?.focus();
  }

  rezeptAuswahl();
  zielZeichnen();
  panelZeichnen();

  const ab = [
    an(ort, 'click', '[role="tab"]', (e, t) => modusWechseln(t.dataset.modus)),
    an(ort, 'keydown', '[role="tab"]', (e, t) => {
      const reihe = ['live', 'probe', 'foto'];
      const i = reihe.indexOf(t.dataset.modus);
      const neu = e.key === 'ArrowRight' ? reihe[(i + 1) % 3] : e.key === 'ArrowLeft' ? reihe[(i + 2) % 3] : e.key === 'Home' ? reihe[0] : e.key === 'End' ? reihe[2] : null;
      if (neu) { e.preventDefault(); modusWechseln(neu); }
    }),
    an(ort, 'change', '[data-rezept]', (e, f) => {
      z.rezept = f.value;
      messungAus({ still: true });
      if (z.probe) { cancelAnimationFrame(z.raf); z.probe = null; }
      zielZeichnen();
      panelZeichnen();
      ansagen(`${rz().name}: Ziel Stufe ${zielStufe()}, ${STUFEN[zielStufe() - 1].lang}.`);
    }),
    an(ort, 'change', '[data-empf]', (e, f) => {
      empfindlichkeit = f.value;
      if (z.waechter) z.waechter.einstellen(empfindlichkeit);
      anzeigeZeichnen();
      ansagen(`Empfindlichkeit: ${EMPFINDLICHKEIT[empfindlichkeit].name}. Meldet ab Stufe ${komma(schwelleFuer(zielStufe(), empfindlichkeit))}.`);
    }),
    an(ort, 'change', '[data-sicherheit]', (e, f) => { sicherheitsnetz = f.checked; }),
    an(ort, 'change', '[data-foto]', (e, f) => { fotoLaden(f.files && f.files[0]); f.value = ''; }),
    an(ort, 'pointerdown', '[data-rahmen]', (e) => { z.bereichGesetzt = true; ziehen(e); }),
    an(ort, 'keydown', '[data-rahmen]', taste),
    an(ort, 'click', '[data-schieben]', (e, b) => { const [dx, dy] = b.dataset.schieben.split(',').map(Number); schieben(dx, dy); }),
    an(ort, 'click', '[data-groesse]', (e, b) => schieben(0, 0, Number(b.dataset.groesse))),
    an(ort, 'click', '[data-tun]', (e, b) => {
      const tun = b.dataset.tun;
      if (tun === 'kamera') kameraAn();
      else if (tun === 'kamera-aus') { messungAus({ still: true }); kameraAus(); wach(false); panelZeichnen(); ansagen('Kamera ist aus.'); $('[data-tun="kamera"]', ort)?.focus(); }
      else if (tun === 'zur-probe') modusWechseln('probe');
      else if (tun === 'blech') blechRein(b);
      else if (tun === 'messung-aus') messungAus();
      else if (tun === 'mitte') { const x = z.bereich; rahmenSetzen({ ...x, x: (1 - x.b) / 2, y: (1 - x.h) / 2 }); }
      else if (tun === 'backwecker') {
        const r = rz();
        const id = wecker.stellen({ name: `${r.name} backen`, minuten: r.ofen.minuten[0], rezept: r.id, art: 'backen' });
        if (id) ansagen(`Backwecker gestellt: ${dauer(r.ofen.minuten[0])}.`);
      }
    }),
  ];
  document.addEventListener('visibilitychange', sichtbar);

  return {
    titel: 'Bräunungswächter',
    aufraeumen: () => {
      z.weg = true;
      ab.forEach((f) => f());
      document.removeEventListener('visibilitychange', sichtbar);
      clearInterval(z.takt);
      cancelAnimationFrame(z.raf);
      kameraAus();
      z.waechter = null;
      z.probe = null;
      if (z.foto && z.foto.close) z.foto.close();
      z.foto = null;
      wach(false);
    },
  };
}
