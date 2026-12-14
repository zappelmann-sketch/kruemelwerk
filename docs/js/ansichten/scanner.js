// Strichcode-Scanner: Kamera (BarcodeDetector des Browsers oder eigener Leser aus rechnen/strichcode.js), Nummer von Hand,
// Foto wählen. Erkannt wird zuerst ohne Netz über die Beispielprodukte in PREISE, mit Zustimmung dann über Open Food Facts
// (Produkt, Allergene) und Open Prices (gemeldete Ladenpreise). Gespeichert wird der eigene Preis je Zutat.
import { html, roh, icon, an, $, melden, ansagen, fragen, stil, entprellen } from '../kern/dom.js';
import { lesen, aendern, neueId } from '../kern/speicher.js';
import { einwilligen, erlaubt, holen } from '../kern/extern.js';
import { PREISE, KETTEN } from '../daten/preise.js';
import { ZUTATEN } from '../daten/zutaten.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { posten, geld, zahl } from '../rechnen/mengen.js';
import { zahlLesen } from '../rechnen/einkauf.js';     // „1,29“, „1.29“, „1.000“ (tausend), „1.000,50“ → Zahl; leer → NaN
import {
  lesen as bildLesen, muster, gueltig, normalisieren, nurZiffern, upcE, zutatZumCode, zutatVorschlaege,
  produktAuswerten, preiseAuswerten, grundpreis, ALLERGEN_KURZ,
} from '../rechnen/strichcode.js';

// Der Wagen gilt für diese Sitzung (bis die Seite neu geladen wird)
const wagen = [];
let beispiel = false;

// ───────── Beispiel: echte Strichcodes aus der Preisliste, erfundene Antworten, kein Netz ─────────
const ort = (name, stadt = 'Plätzchenhausen') => ({ osm_name: name, osm_address_city: stadt });
const P = (code, product, preise = []) => ({ code, antwort: product ? { code, status: 1, product: { brands: 'Beispielmarke', ...product } } : { code, status: 0 }, preise: { items: preise.map(([price, date, o]) => ({ price, currency: 'EUR', date, location: o })) } });
const BEISPIELE = [
  { titel: 'Butter', ...P('4061458229326', { product_name: 'Deutsche Markenbutter, mildgesäuert', quantity: '250 g', product_quantity: 250, product_quantity_unit: 'g', categories_tags: ['en:dairies', 'en:fats', 'en:animal-fats', 'en:milkfat', 'en:butters', 'en:mildly-soured-butters'], allergens_tags: ['en:milk'], traces_tags: [], nutriscore_grade: 'e' },
    [[0.99, '2026-12-11', ort('Beispielmarkt Nord')], [1.19, '2026-12-03', ort('Beispielmarkt am See', 'Zimtstedt')], [1.39, '2026-11-21', ort('Beispielmarkt Süd')]]) },
  { titel: 'Weizenmehl', ...P('4061458040846', { product_name: 'Weizenmehl Type 405', quantity: '1 kg', product_quantity: 1000, product_quantity_unit: 'g', categories_tags: ['en:plant-based-foods', 'en:cereals-and-potatoes', 'en:cereals-and-their-products', 'en:flours', 'en:cereal-flours', 'en:wheat-flours'], allergens_tags: ['en:gluten'], nutriscore_grade: 'a' },
    [[0.59, '2026-12-09', ort('Beispielmarkt Nord')], [0.65, '2026-11-28', ort('Beispielmarkt am See', 'Zimtstedt')]]) },
  { titel: 'Marzipan', ...P('4311501408506', { product_name: 'Marzipan-Rohmasse', quantity: '200 g', product_quantity: 200, product_quantity_unit: 'g', categories_tags: ['en:snacks', 'en:sweet-snacks', 'en:confectioneries', 'en:marzipan'], allergens_tags: ['en:nuts'], traces_tags: ['en:peanuts', 'en:milk'], nutriscore_grade: 'd' },
    [[1.89, '2026-12-10', ort('Beispielmarkt Süd')]]) },
  { titel: 'Zartbitterschokolade', ...P('4000411016221', { product_name: 'Zartbitterschokolade 70 %', quantity: '100 g', product_quantity: 100, product_quantity_unit: 'g', categories_tags: ['en:snacks', 'en:sweet-snacks', 'en:cocoa-and-its-products', 'en:chocolates', 'en:dark-chocolates'], allergens_tags: ['en:soybeans'], traces_tags: ['en:milk', 'en:nuts'], nutriscore_grade: 'e' },
    [[0.99, '2026-12-12', ort('Beispielmarkt Nord')], [1.09, '2026-12-01', ort('Beispielmarkt am See', 'Zimtstedt')]]) },
  { titel: 'Haselnüsse (EAN-8)', ...P('20003401', { product_name: 'Haselnusskerne, ganz', quantity: '200 g', product_quantity: 200, product_quantity_unit: 'g', categories_tags: ['en:plant-based-foods', 'en:nuts', 'en:hazelnuts', 'en:shelled-hazelnuts'], allergens_tags: ['en:nuts'], traces_tags: ['en:peanuts'], nutriscore_grade: 'a' },
    [[3.49, '2026-12-08', ort('Beispielmarkt Süd')]]) },
  { titel: 'Rohrzucker (nur Datenbank)', ...P('4099999000012', { product_name: 'Bio-Rohrohrzucker', quantity: '500 g', product_quantity: 500, product_quantity_unit: 'g', categories_tags: ['en:sweeteners', 'en:sugars', 'en:cane-sugars'], allergens_tags: [], nutriscore_grade: 'e' }) },
  { titel: 'Ladeneigene Nummer', ...P('2112345000008', null) },
];
const BEISPIEL = new Map(BEISPIELE.map((b) => [b.code, b]));

// Ohne daten/profile.js (oder bei älterem Stand) gelten diese Zuordnungen – gleiche Kennungen wie dort.
const PROFILE_ERSATZ = {
  glutenfrei: { name: 'Glutenfrei', allergene: ['gluten'] }, milcheiweiss: { name: 'Milcheiweiß-Allergie', allergene: ['milch'] },
  ei: { name: 'Hühnerei-Allergie', allergene: ['ei'] }, nuss: { name: 'Schalenfrüchte (Nüsse)', allergene: ['nuss'] },
  erdnuss: { name: 'Erdnuss-Allergie', allergene: ['erdnuss'] }, soja: { name: 'Soja-Allergie', allergene: ['soja'] },
  sesam: { name: 'Sesam-Allergie', allergene: ['sesam'] }, vegan: { name: 'Vegan', allergene: ['milch', 'ei'] },
  laktose: { name: 'Laktoseintoleranz', allergene: [], vorsicht: ['milch'] },
};

const OFF_URL = (code) => `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=code,product_name,product_name_de,generic_name_de,brands,quantity,product_quantity,product_quantity_unit,categories_tags,allergens_tags,traces_tags,labels_tags,nutriscore_grade`;
const PREISE_URL = (code) => `https://prices.openfoodfacts.org/api/v1/prices?product_code=${code}&order_by=-date&size=5`;

const komma = (n, stellen = 2) => zahl(n, stellen);
const eingabe = (n, stellen) => (stellen ? n.toFixed(stellen) : String(Math.round(n * 1000) / 1000)).replace('.', ',');
const EINHEIT_LANG = { g: 'g', ml: 'ml', stk: 'Stück' };
function packung(menge, e) {
  if (e === 'stk') return `${zahl(menge)} Stück`;
  if (menge >= 1000) return `${komma(menge / 1000, 3)} ${e === 'g' ? 'kg' : 'l'}`;
  return `${zahl(menge)} ${e}`;
}
// Fund des BarcodeDetectors → Code der App. UPC-E wird ausgeschrieben (seine Prüfziffer gilt für die lange Form).
const codeAusFund = (x) => (x && x.format === 'upc_e' ? upcE(x.rawValue) : normalisieren(x && x.rawValue));
const jeEinheit = (e) => (e === 'stk' ? 'Stück' : e === 'ml' ? 'l' : 'kg');
const datumText = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : ''; };
const liste = (ids) => { const n = ids.map((a) => ALLERGEN_KURZ[a] || a); return n.length > 1 ? `${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}` : n[0]; };

/** Strichcode als SVG (für die Ergebnis-Karte und das Beispiel). */
function strichbild(code) {
  let bits;
  try { bits = muster(code); } catch { return ''; }
  const rand = 9, breite = bits.length + rand * 2, acht = code.length === 8;
  const wache = new Set(acht ? [0, 2, 32, 34, 64, 66] : [0, 2, 46, 48, 92, 94]);
  const stuecke = [];
  for (let i = 0; i < bits.length; i++) {
    if (!bits[i]) continue;
    let j = i; while (j + 1 < bits.length && bits[j + 1]) j++;
    const lang = [...Array(j - i + 1)].some((_, k) => wache.has(i + k));
    stuecke.push(`<rect x="${i + rand}" y="2" width="${j - i + 1}" height="${lang ? 44 : 39}"/>`);
    i = j;
  }
  const text = acht ? `${code.slice(0, 4)}  ${code.slice(4)}` : `${code[0]}  ${code.slice(1, 7)}  ${code.slice(7)}`;
  return html`<svg class="mk-strichbild" viewBox="0 0 ${breite} 54" role="img" aria-label="Strichcode ${code.split('').join(' ')}">
    <rect class="mk-strich-grund" width="${breite}" height="54" rx="3"></rect><g class="mk-strich-balken">${roh(stuecke.join(''))}</g>
    <text class="mk-strich-text" x="${breite / 2}" y="51.5">${text}</text></svg>`;
}

export async function zeigen(ort_) {
  await stil('maerkte');
  const ortEl = ort_;
  const $o = (sel) => $(sel, ortEl);
  let ergebnis = null;       // { code, quelle, zutat, produkt, preise, laedt, fehler, unbekannt, fragen, beispiel, gespeichert, vorschlaege }
  let weg = false, profile = null, aufListe = new Set();
  const kamera = { nr: 0, strom: null, spur: null, geraete: [], laeuft: false, timer: 0, lampe: false, lampeGeht: false, detektor: undefined, leinwand: null };
  const kameraGeht = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext;

  ortEl.innerHTML = html`<div class="huelle abschnitt mk">
    <nav class="kruemelpfad nicht-drucken" aria-label="Brotkrumen"><a href="#/einkauf">${icon('links')} Einkaufsliste</a></nav>
    <header class="mk-kopf">
      <p class="vorzeile">Einkauf</p>
      <h1 tabindex="-1">Strichcode-Scanner</h1>
      <p class="mk-einleitung">Scanne Backzutaten im Laden: Krümelwerk erkennt die Zutat, zeigt die Allergene laut Datenbank, vergleicht mit dem Richtpreis und merkt sich deinen Preis für die Einkaufsliste.</p>
    </header>
    <div id="mk-beispiel"></div>
    <div class="mk-scan-raster">
      <section class="karte karte--polster mk-scan" aria-labelledby="mk-scan-titel">
        <h2 id="mk-scan-titel" class="mk-titel-klein">Strichcode erfassen</h2>
        <div class="mk-sucher" id="mk-sucher"></div>
        <div class="mk-kamera-tun" id="mk-kamera-tun"></div>
        <p class="mk-scan-status" id="mk-scan-status" role="status"></p>
        <div class="mk-trenner" aria-hidden="true"><span>oder</span></div>
        <form class="mk-nummer" data-nummer novalidate>
          <label class="feld-name" for="mk-nr">Nummer unter dem Strichcode</label>
          <div class="mk-suche-zeile">
            <input class="eingabe mk-nr-feld" id="mk-nr" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="20" placeholder="z. B. 4006381333931" aria-describedby="mk-nr-hilfe mk-nr-fehler">
            <button type="submit" class="knopf">${icon('lupe')} Nachschlagen</button>
          </div>
          <p class="feld-hilfe" id="mk-nr-hilfe">8 oder 13 Ziffern; die letzte ist eine Prüfziffer, die Tippfehler erkennt.</p>
          <p class="feld-fehler" id="mk-nr-fehler" hidden></p>
        </form>
        <div class="mk-foto">
          <button type="button" class="knopf knopf--leise" data-tun="foto">${icon('bild')} Foto wählen</button>
          <span class="klein leise">Ein Foto vom Strichcode, gerade und scharf. Es bleibt auf deinem Gerät.</span>
          <input type="file" id="mk-foto" accept="image/*" hidden>
        </div>
      </section>
      <section class="mk-erg" aria-labelledby="mk-erg-titel" id="mk-erg"></section>
    </div>
    <section class="mk-wagen" aria-labelledby="mk-wagen-titel" id="mk-wagen"></section>
    <p class="klein leise mk-quelle">Produktdaten: Open Food Facts (ODbL) · Ladenpreise: Open Prices, gemeldet von Freiwilligen · Richtpreise: Krümelwerk, Stand Dezember 2026</p>
  </div>`;

  // ───────── Zeichnen ─────────
  function zeichneBeispiel() {
    $o('#mk-beispiel').innerHTML = beispiel ? html`<div class="hinweis hinweis--achtung mk-band">${icon('info')}<div>
      <p><strong>Beispiel:</strong> Die Knöpfe stehen für echte Strichcodes aus der Preisliste. Die Antworten der Datenbanken sind fest eingebaut und erfunden – es geht keine Anfrage ins Netz, die Kamera bleibt aus.</p>
      <div class="chips mk-beispielcodes" role="group" aria-label="Beispiel-Strichcodes">${BEISPIELE.map((b) => html`<button type="button" class="chip" data-code="${b.code}">${icon('barcode')} ${b.titel}</button>`)}</div>
      <button type="button" class="knopf knopf--klein" data-tun="beispiel-ende">${icon('kreuz')} Beispiel beenden</button></div></div>` : '';
  }

  function zeichneSucher() {
    const el = $o('#mk-sucher');
    if (kamera.strom) {
      el.innerHTML = html`<div class="mk-video-huelle"><video id="mk-video" playsinline muted autoplay aria-label="Kamerabild für den Strichcode"></video>
        <div class="mk-zielrahmen" aria-hidden="true"><i></i><i></i><i></i><i></i><span class="mk-scanlinie"></span></div></div>`;
      return;
    }
    const text = beispiel ? 'Im Beispiel bleibt die Kamera aus. Tipp oben auf einen Beispiel-Strichcode – oder gib eine der Nummern unten von Hand ein.'
      : kameraGeht ? 'Die Kamera startet erst, wenn du tippst. Das Bild bleibt auf deinem Gerät – nachgeschlagen wird nur die erkannte Nummer, und das nur mit deiner Zustimmung.'
        : 'Die Kamera steht hier nicht zur Verfügung (dafür braucht es einen Browser mit Kamerazugriff über https). Tipp die Nummer ab oder wähle ein Foto.';
    el.innerHTML = html`<div class="mk-sucher-ruhe">
      ${strichbild('4006381333931')}
      <p>${text}</p>
      ${kameraGeht && !beispiel ? html`<button type="button" class="knopf knopf--haupt knopf--gross" data-tun="kamera">${icon('kamera')} Kamera starten</button>` : ''}
      ${beispiel ? '' : html`<button type="button" class="knopf knopf--leise" data-tun="beispiel">${icon('barcode')} Ohne Kamera ausprobieren: Beispiel</button>`}
    </div>`;
  }

  function zeichneKameraTun() {
    const el = $o('#mk-kamera-tun');
    if (!kamera.strom) { el.innerHTML = ''; return; }
    el.innerHTML = html`
      ${kamera.lampeGeht ? html`<button type="button" class="knopf knopf--klein" data-tun="lampe" aria-pressed="${String(kamera.lampe)}">${icon('lampe')} Lampe</button>` : ''}
      ${kamera.geraete.length > 1 ? html`<button type="button" class="knopf knopf--klein" data-tun="wechseln">${icon('verlauf')} Kamera wechseln</button>` : ''}
      <button type="button" class="knopf knopf--klein knopf--gefahr" data-tun="stopp">${icon('stopp')} Kamera aus</button>`;
  }

  function scanStatus(text) { const el = $o('#mk-scan-status'); if (el) el.textContent = text || ''; }
  function scanFehler(titel, text) {
    const el = $o('#mk-scan-status');
    if (el) el.innerHTML = html`<span class="hinweis hinweis--nein mk-meldung">${icon('warnung')}<span><strong>${titel}</strong> ${text}</span></span>`;
  }

  function zeichneErgebnis({ fokus = false } = {}) {
    const el = $o('#mk-erg');
    if (!ergebnis) {
      el.innerHTML = html`<h2 id="mk-erg-titel" class="nur-vorlesen" tabindex="-1">Ergebnis</h2><div class="karte mk-erg-leer"><div class="leer">${icon('barcode')}<h3>Noch nichts gescannt</h3>
        <p>Scanne eine Packung, tipp die Nummer ab oder wähle ein Foto. ${beispiel ? 'Oder tipp oben auf einen Beispiel-Strichcode.' : ''}</p>
        ${beispiel ? '' : html`<button type="button" class="knopf" data-tun="beispiel">${icon('barcode')} Beispiel ansehen</button>`}</div></div>`;
      return;
    }
    const e = ergebnis, p = e.produkt;
    const z = e.gewaehlt;
    const zt = z ? ZUTATEN[z] : null;
    const titel = (p && p.name) || (zt ? zt.name : 'Unbekanntes Produkt');
    const unter = [p && p.marke, p && p.mengeText].filter(Boolean).join(' · ');
    el.innerHTML = html`<article class="karte karte--polster mk-erg-karte" aria-labelledby="mk-erg-titel">
      <div class="mk-erg-kopf">
        <div class="mk-erg-strich">${strichbild(e.code)}</div>
        <div class="mk-erg-name">
          <p class="vorzeile">${e.code.length === 8 ? 'EAN-8' : 'EAN-13'} · ${{ kamera: 'gescannt', foto: 'aus dem Foto', hand: 'eingetippt', beispiel: 'Beispiel' }[e.quelle] || ''}</p>
          <h2 id="mk-erg-titel" tabindex="-1">${titel}</h2>
          ${unter ? html`<p class="mk-erg-unter">${unter}</p>` : ''}
          <div class="mk-erg-marken">
            ${e.beispiel ? html`<span class="marke marke--gold">${icon('info')} Beispielantwort, erfunden</span>` : ''}
            ${p && p.nutriscore ? html`<span class="marke mk-nutri" title="Nutri-Score laut Open Food Facts">Nutri-Score ${p.nutriscore}</span>` : ''}
            ${z && aufListe.has(z) ? html`<span class="marke marke--info">${icon('liste')} Steht auf deiner Einkaufsliste</span>` : ''}
          </div>
        </div>
      </div>
      ${e.gespeichert ? html`<div class="hinweis hinweis--ok mk-meldung">${icon('haken')}<div><p><strong>${e.nurWagen ? 'Im Wagen.' : 'Gespeichert.'}</strong> ${e.gespeichert}</p>
        <div class="reihe reihe--eng"><button type="button" class="knopf knopf--haupt knopf--klein" data-tun="weiter">${icon('barcode')} Nächsten Artikel scannen</button><a class="knopf knopf--klein" href="#/einkauf">${icon('liste')} Zur Einkaufsliste</a></div></div></div>` : ''}
      ${statusHtml()}
      ${p ? allergenHtml(p) : ''}
      ${preisHtml()}
      ${formHtml()}
    </article>`;
    if (fokus) $o('#mk-erg-titel').focus();
  }

  function statusHtml() {
    const e = ergebnis;
    const teile = [];
    if (e.zutatAusCode) teile.push(html`<div class="hinweis hinweis--ok mk-meldung">${icon('haken')}<div><p><strong>Erkannt ohne Netz:</strong> ${ZUTATEN[e.zutatAusCode].name}. Der Strichcode steht in Krümelwerks Preisliste.</p></div></div>`);
    if (e.laedt) teile.push(html`<p class="mk-laedt">${icon('sanduhr')} Frage Open Food Facts und Open Prices …</p>`);
    else if (e.fragen) teile.push(html`<div class="hinweis mk-meldung">${icon('globus')}<div><p><strong>Mehr zum Produkt?</strong> Open Food Facts kennt Name, Packungsgröße und Allergene, Open Prices die zuletzt gemeldeten Ladenpreise. Übertragen wird nur die Nummer.</p>
      <button type="button" class="knopf knopf--klein" data-tun="nachschlagen">${icon('lupe')} Produktdaten abrufen</button></div></div>`);
    else if (e.fehler) teile.push(html`<div class="hinweis hinweis--nein mk-meldung">${icon('warnung')}<div><p><strong>${e.fehler.titel}</strong> ${e.fehler.text}</p>
      <button type="button" class="knopf knopf--klein" data-tun="nachschlagen">${icon('verlauf')} Erneut versuchen</button></div></div>`);
    else if (e.unbekannt) teile.push(html`<div class="hinweis hinweis--achtung mk-meldung">${icon('info')}<div><p><strong>Open Food Facts kennt diesen Strichcode noch nicht.</strong> ${e.code.length === 13 && e.code[0] === '2' ? 'Nummern, die mit 2 beginnen, vergibt meist der Markt selbst (Waage, Theke) – dazu gibt es keine Produktdaten.' : 'Wähle unten einfach die passende Zutat.'}</p></div></div>`);
    else if (e.ohneNetz) teile.push(html`<p class="klein leise">Im Beispiel gibt es Produktdaten nur für die Beispiel-Strichcodes.</p>`);
    return html`${teile}`;
  }

  function profilTreffer(p) {
    const aktiv = (lesen('profil') || {}).aktiv || [];
    const tabelle = profile || PROFILE_ERSATZ;
    const aus = [];
    // Die Datenbank liefert nur Allergene. Fragt ein Profil nach mehr (Zucker, Fett, Getreide, Alkohol, Tierisches – also auch jede
    // Ernährungsweise), kann der Scanner das nicht beurteilen: Er sagt es dazu, statt „nichts widerspricht“ zu melden.
    const offen = [];
    let geprueft = false;
    for (const id of aktiv) {
      const pr = tabelle[id] || PROFILE_ERSATZ[id];
      if (!pr) continue;
      const name = pr.kurz || pr.name;
      if ((pr.allergene || []).length || (pr.vorsicht || []).length) geprueft = true;
      if (pr.weise || pr.ziele || pr.merkmale || pr.achtung || pr.diabetes || pr.herz) offen.push(`„${id === 'diabetes' ? 'Diabetes' : name}“`);
      const streng = (pr.allergene || []).filter((a) => p.allergene.includes(a));
      const vorsicht = (pr.vorsicht || []).filter((a) => p.allergene.includes(a) && !streng.includes(a));
      const spuren = (pr.allergene || []).filter((a) => p.spuren.includes(a));
      if (streng.length) aus.push({ stufe: 'nein', text: html`<strong>Enthält laut Datenbank ${liste(streng)}</strong> – das passt nicht zu deinem Profil „${name}“.` });
      if (vorsicht.length) {
        if (vorsicht.includes('milch') && p.laktosefrei) aus.push({ stufe: 'ok', text: html`<strong>Laut Datenbank laktosefrei</strong> – passt zu „${name}“.` });
        else aus.push({ stufe: 'achtung', text: html`<strong>Enthält laut Datenbank ${liste(vorsicht)}.</strong> Für „${name}“ lohnt der Blick aufs Etikett${vorsicht.includes('milch') ? ' – steht „laktosefrei“ darauf?' : '.'}` });
      }
      if (spuren.length) aus.push({ stufe: 'achtung', text: html`<strong>Kann Spuren von ${liste(spuren)} enthalten</strong> (Profil „${name}“).` });
    }
    if (geprueft && !aus.length) aus.push({ stufe: 'ok', text: html`<strong>Laut Datenbank kein Allergen, das deinem Gesundheitsprofil widerspricht.</strong>` });
    if (offen.length) aus.push({ stufe: 'info', text: html`<strong>Der Scanner prüft nur Allergene.</strong> Ob das Produkt zu ${liste(offen)} passt, sagt er nicht – dafür zählen Zutatenliste und Nährwerte auf der Packung.` });
    return aus;
  }

  function allergenHtml(p) {
    const treffer = profilTreffer(p);
    const aktiv = ((lesen('profil') || {}).aktiv || []).length > 0;
    const sym = { nein: 'kreuz', achtung: 'warnung', ok: 'haken', info: 'info' };
    return html`<div class="mk-block">
      <h3 class="mk-block-titel">${icon('herzpuls')} Allergene laut Datenbank</h3>
      ${treffer.length ? html`<div class="stapel stapel--eng">${treffer.map((t) => html`<div class="hinweis ${t.stufe === 'info' ? '' : `hinweis--${t.stufe}`} mk-profil">${icon(sym[t.stufe])}<p>${t.text}</p></div>`)}</div>` : ''}
      ${p.allergene.length || p.spuren.length || p.allergeneFremd.length ? html`<ul class="mk-allergene" role="list">
          ${p.allergene.map((a) => html`<li><span class="marke marke--achtung">${icon('warnung')} enthält ${ALLERGEN_KURZ[a]}</span></li>`)}
          ${p.allergeneFremd.map((a) => html`<li><span class="marke">enthält ${a}</span></li>`)}
          ${p.spuren.map((a) => html`<li><span class="marke">Spuren: ${ALLERGEN_KURZ[a]}</span></li>`)}
        </ul>` : html`<p class="mk-block-text">Die Datenbank nennt für dieses Produkt keine Allergene.</p>`}
      <p class="klein leise mk-block-text">Die Angaben pflegen Freiwillige bei Open Food Facts; sie können fehlen oder veraltet sein. Maßgeblich ist immer das Etikett auf der Packung.${aktiv ? '' : html` Im <a href="#/profil">Gesundheitsprofil</a> stellst du ein, worauf die App achten soll.`}</p>
    </div>`;
  }

  function preisHtml() {
    const e = ergebnis, z = e.gewaehlt;
    const r = z && PREISE[z], ein = z ? ZUTATEN[z].einheit : 'g';
    const eigen = z ? (lesen('preise') || {})[z] : null;
    const zeilen = [];
    if (r) zeilen.push(html`<li><span class="mk-preis-art">Richtpreis</span><span><b>${geld(r.preis)}</b> je ${packung(r.menge, ein)} <span class="leise">(${geld(grundpreis(r.preis, r.menge, ein))} je ${jeEinheit(ein)}, Stand Dezember 2026)</span></span></li>`);
    if (eigen && Number(eigen.preis) > 0 && Number(eigen.menge) > 0) zeilen.push(html`<li><span class="mk-preis-art">Dein Preis</span><span><b>${geld(Number(eigen.preis))}</b> je ${packung(Number(eigen.menge), ein)} <span class="leise">(gespeichert ${datumText(typeof eigen.datum === 'string' ? eigen.datum : '')}${eigen.markt && KETTEN[eigen.markt] ? `, ${KETTEN[eigen.markt].name}` : ''})</span></span></li>`);
    const gemeldet = (e.preise || []).slice(0, 3);
    if (!zeilen.length && !gemeldet.length) return '';
    return html`<div class="mk-block">
      <h3 class="mk-block-titel">${icon('euro')} Preise</h3>
      ${zeilen.length ? html`<ul class="mk-preise" role="list">${zeilen}</ul>` : ''}
      ${gemeldet.length ? html`<p class="mk-block-text klein"><strong>Zuletzt gemeldet bei Open Prices${e.beispiel ? ' (erfunden)' : ''}:</strong></p>
        <ul class="mk-gemeldet" role="list">${gemeldet.map((x) => html`<li><b>${x.waehrung === 'EUR' ? geld(x.preis) : `${komma(x.preis)} ${x.waehrung}`}</b>${x.je ? ` je ${x.je}` : ''} <span class="leise">· ${datumText(x.datum)}${x.ort ? ` · ${x.ort}` : ''}</span></li>`)}</ul>` : ''}
    </div>`;
  }

  function zutatOptionen(gewaehlt) {
    const name = (id) => ZUTATEN[id].name;
    const kaufbar = Object.keys(ZUTATEN).filter((id) => !ZUTATEN[id].kauf && ZUTATEN[id].regal !== 'haus');
    const vorn = [...new Set([...(ergebnis.vorschlaege || []).map((v) => v.id)])].filter((id) => ZUTATEN[id]);
    const liste_ = kaufbar.filter((id) => aufListe.has(id)).sort((a, b) => name(a).localeCompare(name(b), 'de'));
    const rest = kaufbar.filter((id) => !aufListe.has(id)).sort((a, b) => name(a).localeCompare(name(b), 'de'));
    const opt = (id) => html`<option value="${id}"${id === gewaehlt ? html` selected` : ''}>${name(id)}</option>`;
    return html`<option value=""${gewaehlt ? '' : html` selected`}>Bitte wählen …</option>
      ${vorn.length ? html`<optgroup label="Vorschläge zum Produkt">${vorn.map(opt)}</optgroup>` : ''}
      ${liste_.length ? html`<optgroup label="Auf deiner Einkaufsliste">${liste_.filter((id) => !vorn.includes(id)).map(opt)}</optgroup>` : ''}
      <optgroup label="Alle Zutaten">${rest.filter((id) => !vorn.includes(id)).map(opt)}</optgroup>`;
  }

  function vorbelegung(z) {
    const e = ergebnis, p = e.produkt, ein = z ? ZUTATEN[z].einheit : 'g', r = z && PREISE[z];
    let menge = null;
    if (p && p.menge) {
      if (p.menge.einheit === ein) menge = p.menge.wert;
      else if (p.menge.einheit === 'ml' && ein === 'g') menge = Math.round(p.menge.wert * (ZUTATEN[z].gJe || 1));
      else if (p.menge.einheit === 'g' && ein === 'ml') menge = Math.round(p.menge.wert / (ZUTATEN[z].gJe || 1));
    }
    if (!menge && r) menge = r.menge;
    const neu = (e.preise || []).find((x) => x.waehrung === 'EUR' && !x.je);
    const preis = neu ? neu.preis : r ? r.preis : null;
    return { menge, preis, ein };
  }

  function formHtml() {
    const e = ergebnis, z = e.gewaehlt;
    const v = vorbelegung(z);
    const laden = (lesen('liste') || {}).laden;
    const markt = (laden && laden.kette) || (lesen('liste') || {}).markt || '';
    const hilfe = e.zutatAusCode ? 'Aus der Preisliste erkannt.' : e.vorschlaege && e.vorschlaege.length ? 'Vorschlag aus den Produktkategorien – bitte prüfen.' : 'Welche Zutat ist das? Zutaten deiner Einkaufsliste stehen oben.';
    return html`<form class="mk-block mk-form" data-speichern novalidate>
      <h3 class="mk-block-titel">${icon('stift')} Preis merken</h3>
      <div class="feld">
        <label for="mk-zutat">Zutat</label>
        <select class="auswahl" id="mk-zutat" aria-describedby="mk-zutat-hilfe">${zutatOptionen(z)}</select>
        <p class="feld-hilfe" id="mk-zutat-hilfe">${hilfe}</p>
      </div>
      <div class="mk-form-zeile">
        <div class="feld"><label for="mk-preis">Preis in Euro</label>
          <input class="eingabe" id="mk-preis" inputmode="decimal" autocomplete="off" value="${v.preis != null ? eingabe(v.preis, 2) : ''}" aria-describedby="mk-preis-fehler"></div>
        <div class="feld"><label for="mk-menge">Packung in <span id="mk-einheit">${EINHEIT_LANG[v.ein]}</span></label>
          <input class="eingabe" id="mk-menge" inputmode="decimal" autocomplete="off" value="${v.menge != null ? eingabe(v.menge, 0) : ''}" aria-describedby="mk-menge-fehler"></div>
        <div class="feld"><label for="mk-markt">Markt</label>
          <select class="auswahl" id="mk-markt">${Object.entries(KETTEN).map(([id, k]) => html`<option value="${id}"${id === markt ? html` selected` : ''}>${k.name}</option>`)}<option value=""${KETTEN[markt] ? '' : html` selected`}>anderer Markt</option></select></div>
      </div>
      <p class="feld-fehler" id="mk-preis-fehler" hidden></p>
      <p class="feld-fehler" id="mk-menge-fehler" hidden></p>
      <p class="mk-vergleich" id="mk-vergleich" aria-live="polite">${vergleichHtml(z, v.preis, v.menge)}</p>
      ${z && aufListe.has(z) ? html`<label class="kasten"><input type="checkbox" id="mk-abhaken" checked><span>Auf der Einkaufsliste als gekauft abhaken</span></label>` : ''}
      <div class="reihe reihe--eng mk-form-tun">
        <button type="submit" class="knopf knopf--haupt">${icon('haken')} Preis speichern</button>
        <button type="button" class="knopf" data-tun="nur-wagen">${icon('korb')} Nur in den Wagen</button>
        <button type="button" class="knopf knopf--leise" data-tun="weiter">${icon('barcode')} Nächster Artikel</button>
      </div>
      <p class="klein leise">Gespeicherte Preise nutzt die Einkaufsliste statt des Richtpreises – nur hier im Browser.</p>
    </form>`;
  }

  function vergleichHtml(z, preis, menge) {
    if (!z) return '';
    const r = PREISE[z], ein = ZUTATEN[z].einheit;
    if (!r) return html`<span class="leise">Für diese Zutat gibt es keinen Richtpreis zum Vergleichen.</span>`;
    const mein = grundpreis(preis, menge, ein), richt = grundpreis(r.preis, r.menge, ein);
    if (!mein) return '';
    const diff = (mein - richt) / richt, je = jeEinheit(ein);
    const basis = `${geld(mein)} je ${je}, Richtpreis ${geld(richt)} je ${je}`;
    if (Math.abs(diff) < 0.03) return html`<span class="marke marke--ok">${icon('haken')} etwa Richtpreis</span> <span>${basis}</span>`;
    return diff > 0 ? html`<span class="marke marke--achtung">${Math.round(diff * 100)} % über Richtpreis</span> <span>${basis}</span>`
      : html`<span class="marke marke--ok">${Math.round(-diff * 100)} % unter Richtpreis</span> <span>${basis}</span>`;
  }

  function zeichneWagen() {
    const el = $o('#mk-wagen');
    const summe = wagen.reduce((s, w) => s + w.preis, 0);
    el.innerHTML = html`<div class="abschnitt-kopf"><h2 id="mk-wagen-titel">${icon('korb')} Dein Wagen</h2>
      ${wagen.length ? html`<p class="mk-wagen-summe" role="status">${wagen.length === 1 ? '1 Artikel' : `${wagen.length} Artikel`} · <b>${geld(summe)}</b></p>` : ''}</div>
      ${wagen.length ? html`<ul class="mk-wagen-liste" role="list">${wagen.map((w) => html`<li class="mk-wagen-posten">
          <span class="mk-wagen-name"><b>${w.name}</b><small>${ZUTATEN[w.zutat].name} · ${packung(w.menge, w.einheit)}</small></span>
          <span class="mk-wagen-preis zahl">${geld(w.preis)}</span>
          <button type="button" class="knopf knopf--rund knopf--leise" data-raus="${w.id}" aria-label="${w.name} aus dem Wagen nehmen">${icon('kreuz')}</button></li>`)}</ul>
        <div class="mk-wagen-fuss"><span class="klein leise">Summe der eingetragenen Preise. Der Wagen gilt, solange die App offen ist.</span>
          <button type="button" class="knopf knopf--klein knopf--leise" data-tun="leeren">${icon('muell')} Wagen leeren</button></div>`
        : html`<p class="leise mk-wagen-leer">Noch leer. Gescannte Artikel mit Preis landen hier – so siehst du schon vor der Kasse, was zusammenkommt.</p>`}`;
  }

  // ───────── Ablauf ─────────
  async function listeBerechnen() {
    const plan = lesen('plan') || [];
    const ids = new Set();
    try {
      const m = await import('../rechnen/einkauf.js');
      for (const a of m.einkaufsliste(plan, { profil: lesen('profil') }).artikel) ids.add(a.id);
    } catch {
      for (const p of plan) {
        const r = REZEPT[p.rezept];
        if (!r) continue;
        for (const zl of posten(r, { stueck: p.stueck })) ids.add((ZUTATEN[zl.z] && ZUTATEN[zl.z].kauf && ZUTATEN[zl.z].kauf.id) || zl.z);
      }
    }
    aufListe = ids;
  }

  function fehlerText(err) {
    if (err && err.name === 'AbortError') return { titel: 'Die Datenbank antwortet gerade nicht rechtzeitig.', text: 'Versuch es gleich noch einmal – oder wähle die Zutat einfach selbst.' };
    if (err && [429, 502, 503, 504].includes(err.status)) return { titel: 'Die Datenbank ist gerade überlastet.', text: 'Warte einen Moment und versuch es dann erneut.' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { titel: 'Keine Internetverbindung.', text: 'Ohne Netz geht es trotzdem: Wähle die Zutat und trag den Preis ein.' };
    return { titel: 'Die Datenbank ist nicht erreichbar.', text: 'Versuch es später noch einmal – oder wähle die Zutat selbst.' };
  }

  function vorschlagSetzen() {
    const e = ergebnis;
    e.vorschlaege = e.produkt ? zutatVorschlaege(e.produkt).filter((v) => ZUTATEN[v.id] && !ZUTATEN[v.id].kauf) : [];
    if (!e.gewaehlt) e.gewaehlt = e.zutatAusCode || (e.vorschlaege[0] && e.vorschlaege[0].id) || '';
  }

  async function nachschlagen() {
    const e = ergebnis;
    if (!e) return;
    if (e.beispiel || beispiel) return;
    const ja = await einwilligen('produkte');
    if (ergebnis !== e || weg) return;
    if (!ja) { e.fragen = true; zeichneErgebnis(); return; }
    Object.assign(e, { laedt: true, fragen: false, fehler: null });
    zeichneErgebnis();
    ansagen('Produktdaten werden abgerufen.');
    const [prod, pr] = await Promise.allSettled([holen('produkte', OFF_URL(e.code), { zeit: 10000 }), holen('produkte', PREISE_URL(e.code), { zeit: 10000 })]);
    if (ergebnis !== e || weg) return;
    e.laedt = false;
    if (prod.status === 'fulfilled') { e.produkt = produktAuswerten(prod.value); e.unbekannt = !e.produkt; }
    else if (prod.reason && prod.reason.status === 404) e.unbekannt = true;
    else if (prod.reason && prod.reason.ohneZustimmung) e.fragen = true;   // Zustimmung inzwischen zurückgenommen (etwa in einem zweiten Fenster)
    else e.fehler = fehlerText(prod.reason);
    if (pr.status === 'fulfilled') e.preise = preiseAuswerten(pr.value);
    vorschlagSetzen();
    zeichneErgebnis();
    ansagen(e.produkt ? `Gefunden: ${e.produkt.name || 'Produkt ohne Namen'}.` : e.unbekannt ? 'Dieses Produkt ist in der Datenbank nicht bekannt.' : e.fehler ? e.fehler.titel : '');
  }

  async function verarbeiten(code, quelle) {
    const zutatAusCode = zutatZumCode(code);
    ergebnis = { code, quelle, zutatAusCode, gewaehlt: zutatAusCode || '', produkt: null, preise: [], vorschlaege: [] };
    await listeBerechnen();
    if (weg) return;
    const b = beispiel && BEISPIEL.get(code);
    if (b) {
      Object.assign(ergebnis, { beispiel: true, produkt: produktAuswerten(b.antwort), preise: preiseAuswerten(b.preise) });
      ergebnis.unbekannt = !ergebnis.produkt;
      vorschlagSetzen();
    } else if (beispiel) ergebnis.ohneNetz = true;
    else if (!erlaubt('produkte')) ergebnis.fragen = true;
    zeichneErgebnis({ fokus: true });
    const name = ergebnis.produkt && ergebnis.produkt.name ? ergebnis.produkt.name : zutatAusCode ? ZUTATEN[zutatAusCode].name : '';
    ansagen(`Strichcode ${code} erkannt${name ? `: ${name}` : ''}.`);
    if (!beispiel && erlaubt('produkte')) nachschlagen();
  }

  function treffer(code, quelle) {
    if (quelle === 'kamera' && lesen('einstellungen.haptik') !== false && navigator.vibrate) navigator.vibrate(60);
    kameraStoppen();
    scanStatus(`Erkannt: ${code}`);
    verarbeiten(code, quelle);
  }

  // ───────── Kamera ─────────
  async function detektorHolen() {
    if (kamera.detektor !== undefined) return kamera.detektor;
    kamera.detektor = null;
    if (!('BarcodeDetector' in window)) return null;
    try {
      const formate = await window.BarcodeDetector.getSupportedFormats();
      const wunsch = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter((f) => formate.includes(f));
      if (wunsch.length) kamera.detektor = new window.BarcodeDetector({ formats: wunsch });
    } catch { kamera.detektor = null; }
    return kamera.detektor;
  }

  function kameraStoppen() {
    kamera.nr++;               // ein noch laufender Start (Rechte-Abfrage) weiß so, dass er nicht mehr gewollt ist
    kamera.laeuft = false;
    clearTimeout(kamera.timer);
    if (kamera.strom) for (const t of kamera.strom.getTracks()) t.stop();
    const v = $o('#mk-video');
    if (v) v.srcObject = null;
    const war = !!kamera.strom;
    kamera.strom = null; kamera.spur = null; kamera.lampe = false;
    if (war && !weg) { zeichneSucher(); zeichneKameraTun(); }
  }

  function kameraFehler(err) {
    const n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') scanFehler('Kein Zugriff auf die Kamera.', 'Du kannst ihn in den Browser-Einstellungen erlauben – oder die Nummer abtippen bzw. ein Foto wählen.');
    else if (n === 'NotFoundError' || n === 'OverconstrainedError') scanFehler('Keine Kamera gefunden.', 'Tipp die Nummer ab oder wähle ein Foto.');
    else if (n === 'NotReadableError') scanFehler('Die Kamera ist gerade belegt.', 'Eine andere App nutzt sie. Schließ sie und versuch es noch einmal.');
    else scanFehler('Die Kamera ließ sich nicht starten.', 'Tipp die Nummer ab oder wähle ein Foto.');
  }

  async function kameraStarten(geraetId) {
    if (!kameraGeht) return;
    kameraStoppen();
    const nr = kamera.nr;
    // Gilt dieser Start noch? Nicht, wenn inzwischen gestoppt, neu gestartet (Doppeltipp, Kamera wechseln), ins Beispiel
    // gewechselt, die Ansicht verlassen oder der Tab in den Hintergrund gelegt wurde.
    const veraltet = () => weg || nr !== kamera.nr || beispiel || document.visibilityState === 'hidden';
    scanStatus('Kamera wird gestartet …');
    try {
      const video = { ...(geraetId ? { deviceId: { exact: geraetId } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 1280 }, height: { ideal: 720 } };
      let strom;
      try { strom = await navigator.mediaDevices.getUserMedia({ video, audio: false }); } catch (err) {
        if (err && err.name === 'OverconstrainedError' && !veraltet()) strom = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); else throw err;
      }
      if (veraltet()) { for (const t of strom.getTracks()) t.stop(); if (nr === kamera.nr && !weg) scanStatus(''); return; }
      kamera.strom = strom; kamera.spur = strom.getVideoTracks()[0];
      zeichneSucher();
      zeichneKameraTun();        // „Kamera aus“ sofort anbieten, nicht erst nach der Geräteliste
      const v = $o('#mk-video');
      v.srcObject = strom;
      await v.play().catch(() => {});
      try { kamera.geraete = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch { kamera.geraete = []; }
      if (veraltet()) return;
      const faehig = kamera.spur && kamera.spur.getCapabilities ? kamera.spur.getCapabilities() : {};
      kamera.lampeGeht = !!faehig.torch;
      zeichneKameraTun();
      await detektorHolen();
      if (veraltet() || !kamera.strom) return;
      scanStatus(kamera.detektor ? 'Halte den Strichcode in den Rahmen.' : 'Halte den Strichcode gerade in den Rahmen, so groß, dass er ihn fast füllt.');
      kamera.laeuft = true;
      schleife();
    } catch (err) { if (nr !== kamera.nr || weg) return; kameraStoppen(); kameraFehler(err); }
  }

  function bildAusVideo(v) {
    const s = Math.min(1, 800 / v.videoWidth);
    const c = kamera.leinwand || (kamera.leinwand = document.createElement('canvas'));
    c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * 0.6 * s);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(v, 0, v.videoHeight * 0.2, v.videoWidth, v.videoHeight * 0.6, 0, 0, c.width, c.height);   // nur das Band um den Zielrahmen
    return ctx.getImageData(0, 0, c.width, c.height);
  }

  function schleife() {
    if (!kamera.laeuft) return;
    kamera.timer = setTimeout(async () => {
      const v = $o('#mk-video');
      if (!kamera.laeuft || !v) return;
      let code = null;
      if (v.readyState >= 2 && v.videoWidth) {
        try {
          if (kamera.detektor) {
            const r = await kamera.detektor.detect(v);
            code = r.map(codeAusFund).find((c) => c && gueltig(c)) || null;
          } else {
            const b = bildAusVideo(v);
            const r = bildLesen(b.data, b.width, b.height, { linien: 10 });
            code = r ? r.code : null;
          }
        } catch { /* dieses Bild überspringen */ }
      }
      if (!kamera.laeuft) return;
      if (code) treffer(code, 'kamera'); else schleife();
    }, kamera.detektor ? 120 : 180);
  }

  async function lampeSchalten(knopf) {
    if (!kamera.spur) return;
    try {
      await kamera.spur.applyConstraints({ advanced: [{ torch: !kamera.lampe }] });
      kamera.lampe = !kamera.lampe;
      knopf.setAttribute('aria-pressed', String(kamera.lampe));
      ansagen(kamera.lampe ? 'Lampe an.' : 'Lampe aus.');
    } catch { melden('Die Lampe lässt sich bei dieser Kamera nicht schalten.'); }
  }

  function kameraWechseln() {
    if (kamera.geraete.length < 2 || !kamera.spur) return;
    const jetzt = (kamera.spur.getSettings && kamera.spur.getSettings().deviceId) || '';
    const i = kamera.geraete.findIndex((d) => d.deviceId === jetzt);
    kameraStarten(kamera.geraete[(i + 1) % kamera.geraete.length].deviceId);
  }

  async function fotoLesen(datei) {
    if (!datei) return;
    scanStatus('Foto wird untersucht …');
    try {
      const bild = await createImageBitmap(datei);
      let code = null;
      const det = await detektorHolen();
      if (det) {
        const r = await det.detect(bild).catch(() => []);
        code = r.map(codeAusFund).find((c) => c && gueltig(c)) || null;
      }
      for (const max of [1400, 900, 560]) {
        if (code) break;
        const s = Math.min(1, max / Math.max(bild.width, bild.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bild.width * s)); c.height = Math.max(1, Math.round(bild.height * s));
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(bild, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height);
        const r = bildLesen(d.data, c.width, c.height, { linien: 24 });
        if (r) code = r.code;
        if (s === 1) break;
      }
      if (bild.close) bild.close();
      if (weg) return;
      if (code) treffer(code, 'foto');
      else scanFehler('Auf dem Foto habe ich keinen Strichcode gefunden.', 'Am besten klappt es, wenn er groß, scharf und gerade im Bild ist. Oder tipp die Nummer darunter ab.');
    } catch { scanFehler('Das Foto ließ sich nicht öffnen.', 'Versuch ein anderes Bild oder tipp die Nummer ab.'); }
  }

  function nummerPruefen(text) {
    const t = String(text || '').trim();
    const z = nurZiffern(t);
    if (!z) return { fehler: 'Bitte gib die Ziffern unter dem Strichcode ein.' };
    if (/[^\d\s-]/.test(t)) return { fehler: 'Bitte nur Ziffern eingeben – Leerzeichen sind erlaubt.' };
    if (![8, 12, 13].includes(z.length)) return { fehler: `Das sind ${z.length} Ziffern. Ein Strichcode hat 8 oder 13 Ziffern (aus den USA auch 12).` };
    if (!gueltig(z)) {
      if (z.length === 8 && upcE(z)) return { code: upcE(z) };      // kurzer amerikanischer Code (UPC-E)
      return { fehler: 'Die letzte Ziffer (Prüfziffer) passt nicht zu den anderen – vermutlich ein Tippfehler. Vergleich die Nummer noch einmal mit der Packung.' };
    }
    return { code: normalisieren(z) };
  }

  function formFehler(id, text) {
    const f = $o(`#mk-${id}`), m = $o(`#mk-${id}-fehler`);
    if (!f || !m) return;
    if (text) { f.setAttribute('aria-invalid', 'true'); m.textContent = text; m.hidden = false; } else { f.removeAttribute('aria-invalid'); m.hidden = true; }
  }

  function speichern(nurWagen) {
    const z = $o('#mk-zutat').value;
    const preis = zahlLesen($o('#mk-preis').value), menge = zahlLesen($o('#mk-menge').value);
    const markt = $o('#mk-markt').value;
    let fehlt = false;
    if (!z) { $o('#mk-zutat').setAttribute('aria-invalid', 'true'); $o('#mk-zutat-hilfe').textContent = 'Bitte wähle, welche Zutat das ist.'; fehlt = true; }
    formFehler('preis', !(preis > 0 && preis < 1000) ? 'Bitte gib den Preis in Euro ein, zum Beispiel 1,29.' : '');
    formFehler('menge', !(menge > 0 && menge < 100000) ? `Bitte gib die Packungsgröße in ${EINHEIT_LANG[z ? ZUTATEN[z].einheit : 'g']} ein, zum Beispiel 250.` : '');
    if (fehlt || !(preis > 0 && preis < 1000) || !(menge > 0 && menge < 100000)) {
      const erstes = ortEl.querySelector('.mk-form [aria-invalid="true"]');
      if (erstes) erstes.focus();
      ansagen('Bitte die markierten Felder prüfen.', true);
      return;
    }
    const e = ergebnis, p = e.produkt;
    const zutatName = ZUTATEN[z].name;
    const name = [p && p.marke, p && p.name].filter(Boolean).join(' ') || zutatName;
    const ein = ZUTATEN[z].einheit;
    let text;
    if (!nurWagen) {
      aendern('preise', (alt) => ({ ...(alt || {}), [z]: { preis, menge, markt, datum: new Date().toISOString().slice(0, 10), ean: e.code, name } }));
      const abhaken = $o('#mk-abhaken') && $o('#mk-abhaken').checked;
      if (abhaken) aendern('liste.abgehakt', (a) => ({ ...(a || {}), [z]: true }));
      text = `${geld(preis)} je ${packung(menge, ein)} für ${zutatName}${abhaken ? ', auf der Liste abgehakt' : ''}. Die Einkaufsliste rechnet jetzt damit.`;
    } else text = `${name} liegt im Wagen (${geld(preis)}).`;
    wagen.push({ id: neueId('w'), ean: e.code, name, zutat: z, preis, menge, einheit: ein });
    e.gewaehlt = z;
    e.gespeichert = text;
    e.nurWagen = nurWagen;
    zeichneWagen();
    zeichneErgebnis();
    const weiter = ortEl.querySelector('.mk-erg-karte [data-tun="weiter"]');
    if (weiter) weiter.focus();
    ansagen(nurWagen ? text : `Gespeichert: ${text}`);
  }

  function weiterScannen() {
    const vorher = ergebnis && ergebnis.quelle;
    ergebnis = null;
    zeichneErgebnis();
    scanStatus('');
    if (beispiel) { const c = $o('[data-code]'); if (c) c.focus(); }
    else if (vorher === 'kamera' && kameraGeht) { kameraStarten(); $o('#mk-scan-titel').scrollIntoView({ block: 'start' }); }
    else { const f = $o('#mk-nr'); f.value = ''; f.focus(); }
  }

  // ───────── Start ─────────
  import('../daten/profile.js').then((m) => { profile = m.PROFIL || null; }).catch(() => { profile = null; });
  zeichneBeispiel(); zeichneSucher(); zeichneKameraTun(); zeichneErgebnis(); zeichneWagen();

  const nichtSichtbar = () => { if (document.visibilityState === 'hidden' && kamera.strom) { kameraStoppen(); scanStatus('Kamera pausiert. Tipp auf „Kamera starten“, um weiterzumachen.'); } };
  document.addEventListener('visibilitychange', nichtSichtbar);
  const vergleichNeu = entprellen(() => {
    const z = $o('#mk-zutat') && $o('#mk-zutat').value;
    const el = $o('#mk-vergleich');
    if (el) el.innerHTML = vergleichHtml(z, zahlLesen($o('#mk-preis').value), zahlLesen($o('#mk-menge').value));
  }, 250);

  const ab = [
    an(ortEl, 'click', '[data-tun]', async (ev, b) => {
      const tun = b.dataset.tun;
      if (tun === 'kamera') kameraStarten();
      else if (tun === 'stopp') { kameraStoppen(); scanStatus('Kamera aus.'); $o('[data-tun="kamera"]') && $o('[data-tun="kamera"]').focus(); }
      else if (tun === 'lampe') lampeSchalten(b);
      else if (tun === 'wechseln') kameraWechseln();
      else if (tun === 'foto') $o('#mk-foto').click();
      else if (tun === 'beispiel') { kameraStoppen(); beispiel = true; zeichneBeispiel(); zeichneSucher(); if (!ergebnis) zeichneErgebnis(); const c = $o('[data-code]'); if (c) c.focus(); ansagen('Beispiel: Wähle einen Beispiel-Strichcode.'); }
      else if (tun === 'beispiel-ende') { beispiel = false; if (ergebnis && ergebnis.beispiel) ergebnis = null; zeichneBeispiel(); zeichneSucher(); zeichneErgebnis(); $o('h1').focus(); ansagen('Beispiel beendet.'); }
      else if (tun === 'nachschlagen') nachschlagen();
      else if (tun === 'nur-wagen') speichern(true);
      else if (tun === 'weiter') weiterScannen();
      else if (tun === 'leeren') {
        if (!(await fragen({ titel: 'Wagen leeren?', text: 'Alle Artikel verschwinden aus dem Wagen. Gespeicherte Preise bleiben erhalten.', ja: 'Leeren', gefahr: true }))) return;
        wagen.length = 0; zeichneWagen(); $o('#mk-wagen-titel').focus(); melden('Der Wagen ist leer.');
      }
    }),
    an(ortEl, 'click', '[data-code]', (ev, b) => { scanStatus(''); verarbeiten(b.dataset.code, 'beispiel'); }),
    an(ortEl, 'click', '[data-raus]', (ev, b) => {
      const i = wagen.findIndex((w) => w.id === b.dataset.raus);
      if (i < 0) return;
      const [w] = wagen.splice(i, 1);
      zeichneWagen();
      const naechster = ortEl.querySelector('[data-raus]') || $o('#mk-wagen-titel');
      naechster.focus();
      melden(`${w.name} aus dem Wagen genommen.`, { aktion: { text: 'Rückgängig', fn: () => { wagen.splice(Math.min(i, wagen.length), 0, w); zeichneWagen(); } } });
    }),
    an(ortEl, 'submit', '[data-nummer]', (ev) => {
      ev.preventDefault();
      const feld = $o('#mk-nr'), fehler = $o('#mk-nr-fehler');
      const r = nummerPruefen(feld.value);
      if (r.fehler) { feld.setAttribute('aria-invalid', 'true'); fehler.textContent = r.fehler; fehler.hidden = false; feld.focus(); return; }
      feld.removeAttribute('aria-invalid'); fehler.hidden = true;
      kameraStoppen();
      verarbeiten(r.code, beispiel && BEISPIEL.has(r.code) ? 'beispiel' : 'hand');
    }),
    an(ortEl, 'input', '#mk-nr', (ev, f) => { if (f.getAttribute('aria-invalid') === 'true') { f.removeAttribute('aria-invalid'); $o('#mk-nr-fehler').hidden = true; } }),
    an(ortEl, 'change', '#mk-foto', (ev, f) => { const d = f.files && f.files[0]; f.value = ''; if (d) { kameraStoppen(); fotoLesen(d); } }),
    an(ortEl, 'submit', '[data-speichern]', (ev) => { ev.preventDefault(); speichern(false); }),
    an(ortEl, 'change', '#mk-zutat', (ev, s) => {
      const preisAlt = $o('#mk-preis').value, marktAlt = $o('#mk-markt').value;
      ergebnis.gewaehlt = s.value; ergebnis.gespeichert = null;
      zeichneErgebnis();
      if (preisAlt) $o('#mk-preis').value = preisAlt;
      $o('#mk-markt').value = marktAlt;
      vergleichNeu();
      const neu = $o('#mk-zutat'); if (neu) neu.focus();
      ansagen(s.value ? `Zutat ${ZUTATEN[s.value].name}, Packung in ${EINHEIT_LANG[ZUTATEN[s.value].einheit]}.` : 'Keine Zutat gewählt.');
    }),
    an(ortEl, 'input', '#mk-preis, #mk-menge', (ev, f) => { if (f.getAttribute('aria-invalid') === 'true') formFehler(f.id.replace('mk-', ''), ''); vergleichNeu(); }),
  ];
  return {
    titel: 'Strichcode-Scanner',
    aufraeumen: () => { weg = true; kameraStoppen(); document.removeEventListener('visibilitychange', nichtSichtbar); ab.forEach((f) => f()); },
  };
}
