// Rezeptseite: Mengenrechner, Zutaten, Schritte mit eingesetzten Mengen, Tipps, Lagerung, Nährwerte, Allergene.
import { html, roh, esc, icon, an, $, melden, ansagen } from '../kern/dom.js';
import { lesen, setzen, aendern, neueId } from '../kern/speicher.js';
import { kuechenEinstellungen } from '../kern/einstellungen.js';
import { REZEPT } from '../daten/rezepte/index.js';
import { KATEGORIEN, LAENDER, SCHWIERIGKEIT, SCHRITTE, GERAETE } from '../daten/begriffe.js';
import { posten, mengeTeile, textFuellen, bleche, temperatur, backzeitText, dauer, gewicht, zahl, geld } from '../rechnen/mengen.js';
import { naehrwerte, allergene } from '../rechnen/naehrwerte.js';
import { bewerten, marken, schrittHinweise, ofenAnpassung, ofenZusatz } from '../rechnen/eignung.js';
import { kennwerte } from '../rechnen/ernaehrung.js';
import { PROFIL, TAUSCH } from '../daten/profile.js';
import { bildTag, bildFarbe, rezeptBild } from '../kern/eigene.js';
import { kosten } from '../rechnen/kosten.js';
import { standText } from '../rechnen/einkauf.js';
import { KETTEN } from '../daten/preise.js';

const SCHNELL = [20, 40, 60, 100, 250, 1000];
const TAGS = {
  klassiker: 'Klassiker', ausstecher: 'Zum Ausstechen', 'ohne-ausstecher': 'Ohne Ausstecher', verschenken: 'Zum Verschenken', schnell: 'Schnell gemacht',
  'ohne-backen': 'Ohne Backen', kinderleicht: 'Kinderleicht', festlich: 'Festlich', 'lange-haltbar': 'Lange haltbar', resteverwertung: 'Resteverwertung', vollkorn: 'Vollkorn',
};
const NAEHR = [
  ['kcal', 'Brennwert', 'kcal', 0], ['fett', 'Fett', 'g', 1], ['ges', 'davon gesättigte Fettsäuren', 'g', 1, true], ['kh', 'Kohlenhydrate', 'g', 1],
  ['zucker', 'davon Zucker', 'g', 1, true], ['ballast', 'Ballaststoffe', 'g', 1], ['eiweiss', 'Eiweiß', 'g', 1], ['salz', 'Salz', 'g', 2],
];
const klemmen = (n) => Math.min(5000, Math.max(1, Math.round(Number(n) || 0)));
const schrittweite = (n) => (n < 100 ? 5 : n < 500 ? 10 : 50);
const abgehakt = new Map();          // je Rezept: Set der abgehakten Zutatenzeilen (bis die Seite neu geladen wird)
let naehrArt = 'stueck';

/** Alles, was von der Stückzahl abhängt – auch für Backmodus und Vorlesen. */
export function rechnen(r, stueck) {
  const e = kuechenEinstellungen();
  const profil = lesen('profil');
  const urteil = bewerten(r, profil);
  const zeilen = posten(r, { stueck, tausch: profil.anpassen ? urteil.tausch : null });
  const kontext = { zeilen, stueck, einstellungen: e };
  const naehr = naehrwerte(r, zeilen, stueck);
  return {
    e, profil, urteil, zeilen, kontext, naehr, allergene: allergene(zeilen), bleche: bleche(r, stueck, { ofen: e.ofen, gleichzeitig: e.blecheGleichzeitig }),
    kenn: kennwerte(zeilen, naehr),                              // Anteile der Energie – nach einem Tausch neu gerechnet
    anpassungen: schrittHinweise(r, urteil.tausch, e),          // { <Schritt ab 0>: [Sätze] } – was sich durch die Tausche an der Arbeit ändert
    ofenNeu: ofenAnpassung(r, urteil.tausch, e),                 // null oder die niedrigere Backtemperatur, die die Tausche verlangen
  };
}
/** Die Backtemperatur, die gilt: die des Rezepts oder die niedrigere für die getauschten Zutaten (ofenNeu aus rechnen()). */
export const backTemperatur = (r, d) => (d.ofenNeu && d.ofenNeu.neu) || temperatur(r, d.e);
/** Kasten „Angepasst“ an einem Schritt (Rezeptseite und Backmodus): die Sätze aus schrittHinweise() für diesen Schritt. */
export const anpassungHtml = (texte) => (texte && texte.length
  ? html`<div class="merk merk--tausch">${icon('verlauf')}<div>${texte.map((t, i) => html`<p>${i ? '' : html`<strong>Angepasst für dein Profil:</strong> `}${t}</p>`)}</div></div>` : '');
/** Derselbe Inhalt zum Vorlesen. */
export const anpassungText = (texte) => (texte && texte.length ? ` Angepasst für dein Profil: ${texte.join(' ')}` : '');
/** Marken des Gesundheitsprofils (aus marken()) als HTML; klasse z. B. „marke--bild“ auf Fotos. */
export const markenHtml = (zeichen, klasse = '') => html`${zeichen.map((m) => html`<span class="marke ${klasse} marke--${m.marke}">${icon(m.icon)} ${m.vor ? html`<span class="nur-vorlesen">${m.vor}</span>` : ''}${m.name}</span>`)}`;
// art 'n' ({n:2|Stern|Sterne}): Die Wörter stammen aus dem schon maskierten Text – ein zweites esc() machte aus „&“ „&amp;amp;“
const markiere = (s, art) => `<b class="menge${s.length <= 26 ? ' menge--kurz' : ''}">${art === 'n' ? s : esc(s)}</b>`;
/** Schritt-Text mit eingesetzten Mengen als fertiges HTML. */
export const schrittHtml = (text, r, kontext) => roh(textFuellen(esc(text), r, kontext, markiere));
/** Gewählte Stückzahl eines Rezepts (zuletzt eingestellt oder Grundmenge). */
export const gewaehlteMenge = (r) => klemmen(lesen('mengen')[r.id] || r.ergibt.stueck);
/** Bei getauschten Zeilen: was das Rezept ursprünglich nennt („statt 1 Ei“) – für Zutatenliste und Backmodus. */
export function stattText(p, e) {
  if (!p.vorher) return '';
  const t = mengeTeile(p.vorher.z, p.vorher.menge, { mass: p.vorher.mass, loeffel: e.loeffel !== false, kurz: true });
  return `statt ${t.zahl} ${t.name}`;
}
/** „Blech“ oder „Durchgang“: Bei Umluft mit mehreren Blechen zugleich zählt der Wecker Durchgänge, nicht Bleche. */
export const blechWort = (b) => (b.parallel > 1 ? 'Durchgang' : 'Blech');

function zutatenHtml(r, d) {
  const haken = abgehakt.get(r.id) || new Set();
  const gruppen = new Map();
  for (const p of d.zeilen) { if (!gruppen.has(p.gruppe)) gruppen.set(p.gruppe, []); gruppen.get(p.gruppe).push(p); }
  return html`${[...gruppen].map(([name, liste]) => html`
    ${gruppen.size > 1 || name ? html`<h3 class="zutaten-gruppe">${name}</h3>` : ''}
    <ul class="zutaten" role="list">${liste.map((p) => {
      const t = mengeTeile(p.z, p.menge, { mass: p.mass, loeffel: d.e.loeffel !== false, halb: p.halb });
      const klein = [t.zusatz, stattText(p, d.e), p.hinweis].filter(Boolean);
      return html`<li><label class="zutat"><span class="kasten"><input type="checkbox" data-zutat="${p.k}"${haken.has(p.k) ? roh(' checked') : ''}></span>
        <span class="zutat-menge">${t.zahl}</span>
        <span class="zutat-name">${t.name}${p.getauscht ? html` <span class="marke marke--info">getauscht</span>` : ''}${p.optional ? html` <span class="marke">nach Wunsch</span>` : ''}
          ${klein.length ? html`<small>${klein.join(' · ')}</small>` : ''}</span></label></li>`;
    })}</ul>`)}`;
}

function schritteHtml(r, d) {
  return html`${r.schritte.map((s, i) => {
    const art = SCHRITTE[s.art] || { name: s.art, icon: 'plaetzchen' };
    const wecker = s.backen && r.ofen ? { name: `${r.name} backen`, minuten: r.ofen.minuten[0], text: `Backwecker: ${backzeitText(r)}` } : s.timer ? { ...s.timer, text: `Wecker stellen: ${dauer(s.timer.minuten)}` } : null;
    const anders = d.anpassungen[i];
    return html`<li class="schritt" id="schritt-${i + 1}">
      <span class="schritt-nr" aria-hidden="true">${i + 1}</span>
      <div class="schritt-koerper">
        <div class="schritt-kopf"><h3><span class="nur-vorlesen">Schritt ${i + 1}: </span>${s.titel}</h3>
          <span class="schritt-art">${icon(art.icon)} ${art.name}${s.minuten ? html` · etwa ${dauer(s.minuten)}` : ''}</span></div>
        <p class="schritt-text">${schrittHtml(s.text, r, d.kontext)}</p>
        ${wecker || s.tipp || s.warnung || anders ? html`<div class="schritt-zusatz">
          ${anpassungHtml(anders)}
          ${s.backen && r.ofen && d.bleche.durchgaenge > 1 ? html`<p class="klein leise" style="margin:0">${zahl(d.bleche.bleche)} Bleche in ${zahl(d.bleche.durchgaenge)} Backdurchgängen – den Wecker für ${d.bleche.parallel > 1 ? 'jeden Durchgang' : 'jedes Blech'} neu stellen.</p>` : ''}
          ${wecker ? html`<button type="button" class="knopf knopf--klein" data-wecker="${i}" data-minuten="${wecker.minuten}" data-name="${wecker.name}">${icon('wecker')} ${wecker.text}</button>` : ''}
          ${s.tipp ? html`<div class="merk merk--tipp">${icon('lampe')}<p><strong>Tipp:</strong> ${s.tipp}</p></div>` : ''}
          ${s.warnung ? html`<div class="merk merk--warnung">${icon('warnung')}<p><strong>Achtung:</strong> ${s.warnung}</p></div>` : ''}
        </div>` : ''}
      </div></li>`;
  })}`;
}

function rechnerInfo(r, d, stueck) {
  const teile = [];
  if (r.ofen) {
    const b = d.bleche;
    teile.push(html`<b>${b.bleche === 1 ? '1 Blech' : `${zahl(b.bleche)} Bleche`}</b>${b.durchgaenge > 1 ? html` in ${zahl(b.durchgaenge)} Backdurchgängen` : ''}, ${dauer(b.minuten)} im Ofen`);
  }
  teile.push(html`${gewicht(d.naehr.fertiggewicht)} Gebäck`);
  const kapazitaet = (d.e.knetMenge || 1000) * 2.2;
  const portionen = Math.ceil(d.naehr.teiggewicht / kapazitaet - 0.05);
  const viel = portionen > 1 ? html`<br>${icon('info')} Bereite den Teig in <b>${zahl(portionen)} Portionen</b> zu (je etwa ${gewicht(d.naehr.teiggewicht / portionen)}) – mehr schafft eine Rührschüssel nicht auf einmal.` : '';
  return html`${teile.map((t, i) => html`${i ? ' · ' : ''}${t}`)}${viel}`;
}

/** Was das Backen kostet: Zutaten anteilig, Strom geschätzt – als Richtwert, aufklappbar mit der Rechnung dahinter. */
function kostenHtml(r, d, stueck) {
  let k;
  try {
    k = kosten(r, stueck, { profil: d.profil, markt: lesen('liste.markt') || 'aldi', eigenePreise: lesen('preise') || {}, strompreis: d.e.strompreis, ofen: d.e.ofen, gleichzeitig: d.e.blecheGleichzeitig });
  } catch (e) { console.error(e); return ''; }
  const je = k.jeStueck < 0.995 ? `${zahl(Math.max(1, Math.round(k.jeStueck * 100)))} Cent` : geld(k.jeStueck);
  const kette = KETTEN[k.markt] ? KETTEN[k.markt].name : '';
  const strom = k.strom.ohneOfen ? html`<div><dt>Backofen</dt><dd>wird nicht gebraucht</dd></div>`
    : k.strom.gas ? html`<div><dt>Gasherd, ${dauer(k.strom.minuten)} Backzeit</dt><dd>nicht berechnet</dd></div>`
      : html`<div><dt>Strom für den Ofen <span class="leise">(etwa ${zahl(k.strom.kwh, 1)} kWh)</span></dt><dd>${geld(k.strom.euro)}</dd></div>`;
  return html`<details class="klappe kosten">
    <summary><span>${icon('euro')} <b>${k.unsicher ? 'ungefähr' : 'etwa'} ${geld(k.gesamt)}</b> für ${zahl(stueck)} Stück <span class="kosten-je">· ${je} je Stück</span></span></summary>
    <div class="klappe-inhalt">
      <dl class="kosten-liste">
        <div><dt>Zutaten, die wirklich im Gebäck landen</dt><dd>${geld(k.zutaten)}</dd></div>
        ${strom}
        <div class="kosten-kasse"><dt>An der Kasse, wenn du alles neu kaufst <span class="leise">(ganze Packungen)</span></dt><dd>${geld(k.kasse)}</dd></div>
      </dl>
      <p class="klein leise">Richtpreise${kette ? ` für ${kette}` : ''}, Stand ${standText()} – keine tagesaktuellen Ladenpreise${k.unsicher ? '; ein Teil ist geschätzt' : ''}. Den Markt, eigene Preise und deinen Vorrat stellst du in der <a href="#/einkauf">Einkaufsliste</a> ein, den Strompreis in den <a href="#/einstellungen">Einstellungen</a>.</p>
    </div>
  </details>`;
}

function naehrHtml(r, d, stueck) {
  const n = d.naehr;
  const satz = naehrArt === 'stueck' ? n.jeStueck : naehrArt === '100' ? n.je100 : n.gesamt;
  const kopf = naehrArt === 'stueck' ? `je Stück (${gewicht(n.stueckgewicht)})` : naehrArt === '100' ? 'je 100 g' : `gesamt (${zahl(stueck)} Stück)`;
  return html`
    <div class="naehr-wahl" role="group" aria-label="Bezugsgröße der Nährwerte">
      ${[['stueck', 'je Stück'], ['100', 'je 100 g'], ['alles', 'gesamt']].map(([id, t]) => html`<button type="button" data-naehr="${id}" aria-pressed="${naehrArt === id}">${t}</button>`)}
    </div>
    <div class="tabelle-huelle"><table class="tabelle">
      <caption class="nur-vorlesen">Nährwerte ${kopf}</caption>
      <thead><tr><th scope="col">Nährwerte</th><th scope="col" class="r">${kopf}</th></tr></thead>
      <tbody>${NAEHR.map(([f, name, einheit, stellen, ein]) => html`<tr><th scope="row" class="${ein ? 'ein' : ''}" style="font-weight:${ein ? 400 : 600}">${name}</th>
        <td class="r">${f === 'kcal' ? `${zahl(Math.round(satz.kcal * 4.184))} kJ / ${zahl(Math.round(satz.kcal))} kcal` : `${zahl(satz[f], satz[f] >= 100 ? 0 : stellen)} ${einheit}`}</td></tr>`)}</tbody>
    </table></div>
    <div class="kennzahlen" style="margin-top:var(--s3)">
      <div class="kennzahl"><b>${zahl(Math.round(n.jeStueck.kcal))}</b><span>kcal je Stück</span></div>
      <div class="kennzahl"><b>${zahl(n.be, 1)}</b><span>BE je Stück (12 g Kohlenhydrate)</span></div>
      <div class="kennzahl"><b>${zahl(n.ke, 1)}</b><span>KE je Stück (10 g Kohlenhydrate)</span></div>
      <div class="kennzahl"><b>${zahl(n.zusatzzucker, 1)} g</b><span>zugesetzter Zucker je Stück</span></div>
    </div>
    ${n.unvollstaendig.length ? html`<div class="hinweis hinweis--achtung" style="margin-top:var(--s3)">${icon('warnung')}<div><p><strong>Die Zahlen sind zu niedrig.</strong> Für ${n.unvollstaendig.join(', ')} sind keine Nährwerte hinterlegt – diese ${n.unvollstaendig.length === 1 ? 'Zutat zählt' : 'Zutaten zählen'} mit 0.${r.eigen ? html` Du kannst sie unter <a href="#/eigene">Meine Rezepte</a> nachtragen.` : ''}</p></div></div>` : ''}
    ${n.unvollstaendig.length || !(d.kenn.kcal > 0) ? '' : html`<p class="klein rz-energie"><strong>Woher die Energie kommt:</strong> rund ${zahl(Math.round(d.kenn.kh))} % aus Kohlenhydraten, ${zahl(Math.round(d.kenn.fett))} % aus Fett und ${zahl(Math.round(d.kenn.eiweiss))} % aus Eiweiß. Nach diesen Anteilen ordnet Krümelwerk Ernährungsweisen wie Low Carb oder Low Fat ein.</p>`}
    <p class="klein leise" style="margin-top:var(--s3)">Berechnet aus den Zutaten (Durchschnittswerte)${d.zeilen.some((z) => z.getauscht) ? ' – mit den Zutaten, die für dein Gesundheitsprofil getauscht sind' : ''}. Je nach Produkt und Stückgröße weichen die Werte ab.</p>`;
}

function allergenHtml(d) {
  const a = d.allergene;
  // Eigene Zutaten ohne bestätigte Angaben: Dann gibt es keine Entwarnung, auch wenn sonst nichts gefunden wurde.
  const offen = a.unbekannt.length ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div><p><strong>Angaben fehlen:</strong> Für ${a.unbekannt.join(', ')} hat niemand Allergene bestätigt. Was diese ${a.unbekannt.length === 1 ? 'Zutat enthält' : 'Zutaten enthalten'}, sagt nur das Etikett.</p></div></div>` : '';
  if (!a.enthalten.length && !a.spuren.length) return a.unbekannt.length ? offen : html`<p>In den Zutaten steckt keines der 14 kennzeichnungspflichtigen Allergene. Prüfe trotzdem die Etiketten deiner Produkte.</p>`;
  return html`${offen}
    ${a.enthalten.length ? html`<ul class="allergen-liste">${a.enthalten.map((x) => html`<li><span class="marke marke--achtung">${icon('warnung')} ${x.name}</span> <span class="klein leise">durch ${x.durch.join(', ')}</span></li>`)}</ul>` : ''}
    ${a.spuren.length ? html`<p class="klein" style="margin-top:var(--s3)"><strong>Spuren möglich:</strong> ${a.spuren.map((x) => `${x.name} (${x.durch.join(', ')})`).join('; ')}.</p>` : ''}
    <p class="klein leise">Maßgeblich ist immer das Etikett des Produkts, das du kaufst – Rezepturen und Spurenhinweise unterscheiden sich je Hersteller.</p>`;
}

function gesundheitHtml(r, d) {
  // Je eingeschaltetem Profil ein Kasten. Der Titel sagt bei Ernährungsweisen, ob das Rezept von Haus aus passt oder erst mit
  // Anpassung; eine unsichere Einordnung (Schätzung, Grenzfall, fehlende Angaben) bekommt immer ihr eigenes Schild.
  const teile = d.urteil.hinweise.map((h) => html`<div class="hinweis hinweis--${{ ok: 'ok', tausch: 'ok', achtung: 'achtung', nein: 'nein' }[h.stufe] || ''}">${icon({ ok: 'haken', tausch: 'verlauf', achtung: 'warnung', nein: 'kreuz' }[h.stufe] || 'info')}<div><p><strong>${h.titel}</strong></p>
    ${h.unsicher ? html`<p class="rz-unsicher"><span class="marke marke--achtung">${icon('frage')} Einordnung unsicher</span></p>` : ''}<p>${h.text}</p></div></div>`);
  for (const h of r.hinweise || []) teile.push(html`<div class="hinweis">${icon('info')}<div><p>${h}</p></div></div>`);
  // Tauscharten der Ernährungsweisen: Was gelingt, steht immer da; ein „gelingt hier nicht“ nur, wenn es eine eingeschaltete Weise betrifft.
  const gefragt = new Set(d.profil.aktiv.flatMap((id) => (PROFIL[id] ? [...(PROFIL[id].tausch || []), ...(PROFIL[id].zielArten || [])] : [])));
  const anp = Object.entries(r.anpassung || {}).filter(([id, a]) => TAUSCH[id] && a && (a.ok || !TAUSCH[id].weise || gefragt.has(id)));
  return html`
    ${teile.length ? html`<div class="stapel">${teile}</div>` : ''}
    ${anp.length ? html`<h3 class="rz-tausch-titel">Was sich an diesem Rezept tauschen lässt</h3>
    <div class="stapel stapel--eng">${anp.map(([id, a]) => html`<details class="klappe"><summary><span>${icon(a.ok ? 'haken' : 'kreuz')} ${TAUSCH[id].name}${a.ok ? '' : ' – hier nicht zu empfehlen'}</span></summary><div class="klappe-inhalt"><p>${a.hinweis}</p></div></details>`)}</div>` : ''}
    ${d.profil.aktiv.length ? '' : html`<p class="klein leise" style="margin-top:var(--s3)">Allergie, Unverträglichkeit, Diabetes oder eine Ernährungsweise wie Low Carb oder vegan? Im <a href="#/profil">Gesundheitsprofil</a> stellst du es einmal ein – Krümelwerk prüft dann jedes Rezept und schlägt passende Zutaten vor.</p>`}`;
}

export async function zeigen(ort, { teile, frage }) {
  const r = REZEPT[teile.id];
  if (!r) {
    ort.innerHTML = html`<div class="huelle abschnitt"><div class="leer">${icon('lupe')}<h1 tabindex="-1">Dieses Rezept gibt es nicht</h1><p>Vielleicht hat sich jemand vertippt – oder die Plätzchen sind schon aufgegessen.</p><a class="knopf knopf--haupt" href="#/">Zu allen Rezepten</a></div></div>`;
    return { titel: 'Rezept nicht gefunden' };
  }
  // Stückzahl aus einem geteilten Link: Nur eine echte Zahl ab 1 übernehmen – „?stueck=abc“ oder „=0“ setzt nicht still auf 1 Stück.
  const ausLink = Number(String(frage.stueck ?? '').replace(',', '.'));
  if (ausLink >= 1) setzen('mengen', { ...lesen('mengen'), [r.id]: klemmen(ausLink) });
  let stueck = gewaehlteMenge(r);
  let d = rechnen(r, stueck);
  const land = LAENDER[r.land];
  const fremd = land.sprache !== 'de' ? roh(` lang="${land.sprache}"`) : '';
  const zeichen = d.profil.aktiv.length ? marken(d.urteil) : [];
  const fav = lesen('favoriten').includes(r.id);
  const schnell = [...new Set([...SCHNELL, r.ergibt.stueck])].sort((a, b) => a - b);
  const o = r.ofen;
  const bild = rezeptBild(r.id, false);

  ort.innerHTML = html`<article class="huelle rz" data-rezept="${r.id}">
    <nav class="kruemelpfad nicht-drucken" aria-label="Brotkrumen"><a href="#/">${icon('links')} Alle Rezepte</a></nav>
    <header class="rz-kopf">
      <div>
        <p class="land">${land.name}${r.region ? html` · ${r.region}` : ''} · ${KATEGORIEN[r.kategorie].name}</p>
        <h1 class="rz-titel" tabindex="-1"${fremd}>${r.name}</h1>
        ${r.untertitel ? html`<p class="rz-unter">${r.untertitel}</p>` : ''}
        <div class="rz-marken">
          ${markenHtml(zeichen)}
          ${r.eigen ? html`<span class="marke marke--gold">${icon('notiz')} Eigenes Rezept</span>` : ''}
          <span class="marke">${SCHWIERIGKEIT[r.schwierigkeit]}</span>
          ${r.kinder ? html`<span class="marke">${icon('kind')} Kinder können mithelfen</span>` : ''}
          ${(r.tags || []).filter((t) => TAGS[t]).map((t) => html`<span class="marke">${TAGS[t]}</span>`)}
        </div>
        ${r.geschichte ? html`<p class="rz-geschichte">${r.geschichte}</p>` : ''}
        <div class="rz-tun nicht-drucken">
          <a class="knopf knopf--haupt knopf--gross" href="#/rezept/${r.id}/backen">${icon('start')} ${r.ofen ? 'Jetzt backen' : 'Jetzt zubereiten'}</a>
          <button type="button" class="knopf knopf--gross" data-tun="plan">${icon('plan')} In den Backplan</button>
          <button type="button" class="knopf knopf--rund" data-tun="vorlesen" aria-label="Rezept vorlesen">${icon('laut')}</button>
          <button type="button" class="knopf knopf--rund" data-tun="herz" aria-pressed="${fav}" aria-label="Als Lieblingsrezept merken">${icon('herz')}</button>
          <button type="button" class="knopf knopf--rund" data-tun="teilen" aria-label="Rezept teilen">${icon('teilen')}</button>
          <button type="button" class="knopf knopf--rund" data-tun="drucken" aria-label="Rezept drucken">${icon('drucken')}</button>
        </div>
        <p class="rz-eigen nicht-drucken">${r.eigen
          ? html`<a class="knopf knopf--klein" href="#/eigene/${r.id}">${icon('stift')} Rezept bearbeiten</a> <a class="knopf knopf--klein knopf--leise" href="#/eigene">${icon('liste')} Meine Rezepte</a>`
          : html`<a class="knopf knopf--klein knopf--leise" href="#/eigene/neu?vorlage=${r.id}">${icon('kopieren')} Als eigenes Rezept abwandeln</a>`}</p>
      </div>
      <div class="rz-bild bildflaeche"${bildFarbe(r.id)}>${icon('plaetzchen')}${bildTag(r.id, { klein: false, alt: bild.alt || `${r.name}, fertig ${r.ofen ? 'gebacken' : 'zubereitet'}`, vorrang: true })}${bild.urheber ? html`<a class="marke marke--bild rz-quelle nicht-drucken" href="#/bildnachweise" title="${bild.symbol ? `Symbolbild – ${bild.symbol}. ` : ''}Bildnachweis ansehen">${bild.symbol ? 'Symbolbild · ' : ''}Foto: ${bild.urheber.replace(/ from .*$/, '')} · ${bild.lizenz}</a>` : ''}${bild.ki ? html`<a class="marke marke--bild rz-quelle nicht-drucken" href="#/bildnachweise" title="Für diese Sorte gab es kein frei lizenziertes Foto – das Bild ist mit KI erzeugt. Bildnachweis ansehen">KI-Bild</a>` : ''}</div>
    </header>

    <div class="rz-zeiten">
      <div class="rz-zeit">${icon('haende')}<div><b>${dauer(r.zeiten.arbeit)}</b><span>Arbeitszeit</span></div></div>
      ${r.zeiten.ruhe ? html`<div class="rz-zeit">${icon('sanduhr')}<div><b>${dauer(r.zeiten.ruhe)}</b><span>Ruhen &amp; Kühlen</span></div></div>` : ''}
      ${o ? html`<div class="rz-zeit">${icon('flamme')}<div><b>${backzeitText(r)}</b><span>Backzeit je Blech</span></div></div>
      <div class="rz-zeit">${icon('thermometer')}<div><b id="rz-temp">${roh(esc(backTemperatur(r, d)).replace('-/', '-/<wbr>'))}</b><span>${d.ofenNeu ? `${ofenZusatz(d.ofenNeu)} · ` : ''}${o.schiene || 'mittlere Schiene'}</span></div></div>` : html`<div class="rz-zeit">${icon('schneeflocke')}<div><b>Ohne Backen</b><span>bleibt der Ofen kalt</span></div></div>`}
      <div class="rz-zeit">${icon('kalender')}<div><b>${r.lagerung.tage >= 14 ? `${Math.round(r.lagerung.tage / 7)} Wochen` : `${r.lagerung.tage} Tage`}</b><span>haltbar</span></div></div>
    </div>

    <div class="rechner" role="group" aria-label="Mengenrechner">
      <label class="rechner-wort" for="stk">Ich backe</label>
      <div class="zaehler">
        <button type="button" data-schritt="-1" aria-label="Weniger Stück">${icon('minus')}</button>
        <input id="stk" type="number" inputmode="numeric" min="1" max="5000" step="1" value="${stueck}" aria-describedby="rechner-info">
        <button type="button" data-schritt="1" aria-label="Mehr Stück">${icon('plus')}</button>
      </div>
      <span class="rechner-wort" aria-hidden="true">Stück</span>
      <div class="rechner-schnell" role="group" aria-label="Schnellwahl">${schnell.map((n) => html`<button type="button" class="chip" data-menge="${n}" aria-pressed="${n === stueck}">${zahl(n)}</button>`)}</div>
      <p class="rechner-info rechner-info--innen" id="rechner-info"></p>
    </div>
    <!-- Auf kleinen Bildschirmen steht der Infotext unter der Leiste, damit die mitlaufende Leiste flach bleibt. -->
    <p class="rechner-info rechner-info--unten"></p>

    <div class="rz-spalten">
      <section class="rz-links" aria-labelledby="zt-titel">
        <h2 id="zt-titel">Zutaten</h2>
        <div id="zutaten"></div>
        <div class="zutaten-fuss nicht-drucken">
          <button type="button" class="knopf knopf--haupt" data-tun="einkauf">${icon('korb')} Auf die Einkaufsliste</button>
          <button type="button" class="knopf" data-tun="loeffel" aria-pressed="${d.e.loeffel !== false}">TL &amp; EL statt Gramm</button>
        </div>
        <div id="kosten" class="nicht-drucken"></div>
        <h3 style="margin-top:var(--s5)">Das brauchst du</h3>
        <ul class="geraete">${r.geraete.map((g) => { const x = GERAETE[g] || { name: g, icon: 'besteck' }; return html`<li class="geraet" title="${x.wozu || ''}">${icon(x.icon)} ${x.name}</li>`; })}</ul>
      </section>
      <div class="rz-rechts">
        <section aria-labelledby="zb-titel">
          <h2 id="zb-titel">Zubereitung</h2>
          <ol class="schritte" id="schritte" role="list"></ol>
        </section>
        ${o ? html`<div class="hinweis" style="margin-top:var(--s4)">${icon('auge')}<div>
          ${o.braeunung && o.braeunung.text ? html`<p><strong>Woran du erkennst, dass sie fertig sind:</strong> ${o.braeunung.text}</p>` : ''}
          <p class="nicht-drucken"><a class="knopf knopf--klein knopf--leise rz-waechter" href="#/ofen/kamera?rezept=${r.id}">${icon('kamera')} Bräunungswächter: Die Kamera schaut mit in den Ofen</a></p>
        </div></div>` : ''}
        ${(r.omasTipps || []).length ? html`<section class="rz-block" aria-labelledby="oma-titel">
          <h2 id="oma-titel">${icon('notiz')} ${r.eigen ? 'Tipps und Tricks' : 'Omas Tricks'}</h2>
          <div class="zettel"><ul class="zettel-liste">${r.omasTipps.map((t) => html`<li>${t}</li>`)}</ul></div>
        </section>` : ''}
        ${(r.pannen || []).length ? html`<section class="rz-block" aria-labelledby="panne-titel">
          <h2 id="panne-titel">${icon('frage')} Pannenhilfe</h2>
          <div class="stapel stapel--eng">${r.pannen.map((p) => html`<details class="klappe"><summary><span>${p.problem}</span></summary><div class="klappe-inhalt"><p>${p.loesung}</p></div></details>`)}</div>
        </section>` : ''}
        <section class="rz-block" aria-labelledby="lager-titel">
          <h2 id="lager-titel">${icon('paket')} Aufbewahren &amp; Verschenken</h2>
          <dl class="lager-liste">
            <div>${icon('haus')}<dt>Aufbewahren</dt><dd>${r.lagerung.ort}</dd></div>
            <div>${icon('kalender')}<dt>Haltbar</dt><dd>Etwa ${r.lagerung.tage >= 14 ? `${Math.round(r.lagerung.tage / 7)} Wochen` : `${r.lagerung.tage} Tage`}${r.lagerung.reife ? html` – am besten nach ${r.lagerung.reife === 1 ? 'einem Tag' : `${r.lagerung.reife} Tagen`} Ruhe in der Dose` : ''}.</dd></div>
            ${r.lagerung.einfrieren ? html`<div>${icon('schneeflocke')}<dt>Einfrieren</dt><dd>${r.lagerung.einfrieren}</dd></div>` : ''}
          </dl>
        </section>
        <div class="rz-zwei">
          <section class="rz-block" aria-labelledby="naehr-titel"><h2 id="naehr-titel">${icon('flamme')} Nährwerte</h2><div id="naehr"></div></section>
          <section class="rz-block" aria-labelledby="all-titel"><h2 id="all-titel">${icon('herzpuls')} Allergene &amp; Verträglichkeit</h2><div id="allergene"></div><div id="gesundheit" style="margin-top:var(--s4)"></div></section>
        </div>
      </div>
    </div>
  </article>`;

  const feld = $('#stk', ort);
  function mengenteile() {
    $('#zutaten', ort).innerHTML = zutatenHtml(r, d);
    $('#schritte', ort).innerHTML = schritteHtml(r, d);
    const infoText = rechnerInfo(r, d, stueck);
    for (const el of ort.querySelectorAll('.rechner-info')) el.innerHTML = infoText;
    const kostenOffen = !!$('#kosten details[open]', ort);
    $('#kosten', ort).innerHTML = kostenHtml(r, d, stueck);
    if (kostenOffen) { const kl = $('#kosten details', ort); if (kl) kl.open = true; }
    $('#naehr', ort).innerHTML = naehrHtml(r, d, stueck);
    $('#allergene', ort).innerHTML = allergenHtml(d);
    $('#gesundheit', ort).innerHTML = gesundheitHtml(r, d);
    for (const b of ort.querySelectorAll('[data-menge]')) b.setAttribute('aria-pressed', String(Number(b.dataset.menge) === stueck));
  }
  function mengeSetzen(n, { feldLassen = false, leise = false } = {}) {
    stueck = klemmen(n);
    if (!feldLassen) feld.value = String(stueck);
    aendern('mengen', (m) => ({ ...m, [r.id]: stueck }));
    d = rechnen(r, stueck);
    mengenteile();
    if (!leise) ansagen(`Alle Mengen für ${zahl(stueck)} Stück umgerechnet.`);
  }
  mengenteile();

  const teil = (pfad, tun, sonst) => import(pfad).then(tun).catch((e) => { console.error(e); melden(sonst); });
  const einplanen = () => {
    const plan = lesen('plan');
    const da = plan.find((p) => p.rezept === r.id && !p.bestellung);   // Einträge aus Familien-Bestellungen bleiben unberührt
    if (da) setzen('plan', plan.map((p) => (p === da ? { ...p, stueck } : p))); else setzen('plan', [...plan, { id: neueId('p'), rezept: r.id, stueck }]);
    return !da;
  };
  const ab = [
    an(ort, 'click', '[data-schritt]', (e, b) => { const w = schrittweite(stueck + (b.dataset.schritt === '1' ? 0 : -1)); const n = b.dataset.schritt === '1' ? Math.floor(stueck / w) * w + w : Math.ceil(stueck / w) * w - w; mengeSetzen(n); }),
    an(ort, 'click', '[data-menge]', (e, b) => mengeSetzen(b.dataset.menge)),
    an(ort, 'input', '#stk', () => { if (feld.value !== '' && Number(feld.value) >= 1) mengeSetzen(feld.value, { feldLassen: true, leise: true }); }),
    an(ort, 'change', '#stk', () => mengeSetzen(feld.value || r.ergibt.stueck)),
    an(ort, 'change', '[data-zutat]', (e, i) => { const s = abgehakt.get(r.id) || new Set(); if (i.checked) s.add(i.dataset.zutat); else s.delete(i.dataset.zutat); abgehakt.set(r.id, s); }),
    an(ort, 'click', '[data-naehr]', (e, b) => { naehrArt = b.dataset.naehr; $('#naehr', ort).innerHTML = naehrHtml(r, d, stueck); $(`[data-naehr="${naehrArt}"]`, ort).focus(); }),
    an(ort, 'click', '[data-wecker]', (e, b) => teil('../teile/wecker.js', (m) => m.stellen({ name: b.dataset.name, minuten: Number(b.dataset.minuten), rezept: r.id }), 'Der Wecker ließ sich nicht stellen.')),
    an(ort, 'click', '[data-tun]', (e, b) => {
      const tun = b.dataset.tun;
      if (tun === 'herz') {
        const an_ = b.getAttribute('aria-pressed') !== 'true';
        aendern('favoriten', (f) => (an_ ? [...new Set([...f, r.id])] : f.filter((x) => x !== r.id)));
        b.setAttribute('aria-pressed', String(an_)); melden(an_ ? `${r.name} ist jetzt ein Lieblingsrezept.` : 'Nicht mehr gemerkt.');
      } else if (tun === 'plan') {
        const neu = einplanen();
        melden(neu ? `${r.name} (${zahl(stueck)} Stück) steht im Backplan.` : `Backplan aktualisiert: ${zahl(stueck)} Stück ${r.name}.`, { aktion: { text: 'Zum Backplan', fn: () => { location.hash = '#/plan'; } } });
      } else if (tun === 'einkauf') {
        einplanen();
        melden(`Zutaten für ${zahl(stueck)} Stück ${r.name} stehen auf der Einkaufsliste.`, { aktion: { text: 'Zur Liste', fn: () => { location.hash = '#/einkauf'; } } });
      } else if (tun === 'loeffel') {
        const neu = !(lesen('einstellungen.loeffel') !== false);
        setzen('einstellungen.loeffel', neu); b.setAttribute('aria-pressed', String(neu));
        d = rechnen(r, stueck); mengenteile(); ansagen(neu ? 'Kleine Mengen in Teelöffeln und Esslöffeln.' : 'Alle Mengen in Gramm.');
      } else if (tun === 'drucken') window.print();
      else if (tun === 'teilen' && r.eigen) {
        teil('../kern/eigene.js', (m) => m.rezeptTeilen(r.id).then((wie) => { if (wie === 'datei') melden('Rezept als Datei gespeichert – wer sie in Krümelwerk unter „Meine Rezepte“ einliest, hat dein Rezept samt Foto.', { dauer: 9000 }); }), 'Das Rezept ließ sich nicht als Datei speichern.');
      } else if (tun === 'teilen') {
        const url = `${location.origin}${location.pathname}#/rezept/${r.id}?stueck=${stueck}`;
        const daten = { title: `${r.name} – Krümelwerk`, text: `${r.name}: ${r.untertitel}. Umgerechnet auf ${zahl(stueck)} Stück.`, url };
        if (navigator.share) navigator.share(daten).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => melden('Link zum Rezept kopiert.'), () => melden('Der Link ließ sich nicht kopieren.'));
        else melden(url, { dauer: 12000 });
      } else if (tun === 'vorlesen') {
        teil('../teile/vorlesen.js', (m) => m.umschalten([
          `${r.name}. ${r.untertitel}. Für ${zahl(stueck)} Stück brauchst du:`,
          ...d.zeilen.map((p) => { const t = mengeTeile(p.z, p.menge, { mass: p.mass, loeffel: d.e.loeffel !== false, lang: true }); return `${t.zahl} ${t.name}.`; }),
          ...r.schritte.map((s, i) => `Schritt ${i + 1}: ${s.titel}. ${textFuellen(s.text, r, d.kontext)}${anpassungText(d.anpassungen[i])}`),
        ], { knopf: b, sprache: 'de-DE' }), 'Vorlesen steht in diesem Browser nicht zur Verfügung.');
      }
    }),
  ];
  return { titel: r.name, aufraeumen: () => { ab.forEach((f) => f()); import('../teile/vorlesen.js').then((m) => m.stopp()).catch(() => {}); } };
}
