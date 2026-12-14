// Gesundheitsprofil: Profile und Ernährungsweisen ein- und ausschalten, Widersprüche in der Auswahl, Optionen, Live-Übersicht über
// alle Rezepte (von Haus aus passend, mit Anpassung, unsicher), Rechenhilfen (Cumarin, BE/KE), Quellen.
import { html, icon, an, $, ansagen, melden, fragen, entprellen, stil } from '../kern/dom.js';
import { lesen, setzen, aendern, abonnieren } from '../kern/speicher.js';
import { PROFILE, PROFIL, GRUPPEN, QUELLEN, RICHTWERTE as RW } from '../daten/profile.js';
import { REZEPTE, REZEPT } from '../daten/rezepte/index.js';
import { LAENDER } from '../daten/begriffe.js';
import { bewerten, uebersicht, widersprueche, cumarin, stueckBisTagesmenge, STUFEN, REIHENFOLGE, URSPRUNG } from '../rechnen/eignung.js';
import { rufname } from '../rechnen/ernaehrung.js';
import { posten, gewicht, zahl } from '../rechnen/mengen.js';
import { naehrwerte } from '../rechnen/naehrwerte.js';

const STUFE_TEXT = {
  ok: (n) => (n === 1 ? 'passt' : 'passen'),
  tausch: () => 'mit Anpassung',
  achtung: () => 'mit Vorsicht',
  nein: (n) => (n === 1 ? 'passt nicht' : 'passen nicht'),
};
const STUFE_ERKLAERUNG = {
  ok: 'Nach den Zutaten spricht nichts dagegen.',
  tausch: 'Passt, wenn einzelne Zutaten getauscht werden – das Rezept verträgt den Tausch, und Krümelwerk rechnet Mengen, Schritte und Nährwerte neu.',
  achtung: 'Etwas verdient einen Blick: Spuren, Mengen oder Zutaten, die nicht jeder verträgt.',
  nein: 'Enthält etwas, das sich nicht gleichwertig ersetzen lässt.',
};
// Bei jedem Aufruf neu: Eigene Rezepte können dazukommen, während die App offen ist.
const zimtRezepte = () => REZEPTE.filter((r) => cumarin(r).mg > 0).sort((a, b) => cumarin(b).mg - cumarin(a).mg);
const fremd = (r) => (LAENDER[r.land] && LAENDER[r.land].sprache !== 'de' ? LAENDER[r.land].sprache : null);
const rezeptLink = (r) => html`<a href="#/rezept/${r.id}"${fremd(r) ? html` lang="${fremd(r)}"` : ''}>${r.name}</a>`;
const zahlText = (z) => REIHENFOLGE.filter((s) => z[s]).map((s) => `${z[s]} ${STUFE_TEXT[s](z[s])}`).join(', ');

let gewichtKg = 15;          // Rechenhilfe Cumarin: bleibt erhalten, solange die App offen ist
let beRezept = 'vanillekipferl';

// Der Rahmen der Karte sitzt am Listeneintrag: So steht „Wonach Krümelwerk einordnet“ in der Karte, aber außerhalb des <label> –
// ein Tipp darauf klappt auf, statt den Schalter umzulegen.
function karteHtml(p, aktiv) {
  return html`<li><label class="pf-karte" for="pf-${p.id}">
    <span class="pf-symbol">${icon(p.icon)}</span>
    <span class="pf-karte-text">
      <span class="pf-karte-name" id="pf-n-${p.id}">${p.name}</span>
      <span class="pf-karte-info" id="pf-t-${p.id}">${p.text}</span>
    </span>
    <span class="schalter pf-schalter"><input type="checkbox" role="switch" id="pf-${p.id}" data-profil="${p.id}" aria-labelledby="pf-n-${p.id}" aria-describedby="pf-t-${p.id}"${aktiv.includes(p.id) ? html` checked` : ''}></span>
  </label>
  ${p.kriterium ? html`<details class="klappe pf-mehr">
    <summary><span>Wonach Krümelwerk einordnet<span class="nur-vorlesen">: ${p.kurz}</span></span></summary>
    <div class="klappe-inhalt"><p><strong>Kriterium:</strong> ${p.kriterium}</p><p class="pf-mehr-quelle"><strong>Grundlage:</strong> ${p.quelle}</p></div>
  </details>` : ''}</li>`;
}

function gruppenHtml(aktiv) {
  return html`${GRUPPEN.map((g) => html`
    <fieldset class="pf-gruppe">
      <legend class="pf-gruppe-kopf"><h2 id="pf-g-${g.id}">${g.name}</h2></legend>
      <p class="pf-gruppe-text">${g.text}</p>
      <ul class="pf-karten" role="list">${PROFILE.filter((p) => p.gruppe === g.id).map((p) => karteHtml(p, aktiv))}</ul>
      ${g.fuss ? html`<p class="klein leise pf-gruppe-fuss">${g.fuss}</p>` : ''}
    </fieldset>`)}`;
}

// ───────── Widersprüche in der Auswahl ─────────
// Aussehen je Art: [Variante von .hinweis, Symbol]. Die Art steht immer auch als Wort in der Überschrift des Eintrags.
const KONFLIKT = { leer: ['nein', 'kreuz'], widerspruch: ['nein', 'kreuz'], spannung: ['achtung', 'warnung'], hinweis: ['', 'info'], doppelt: ['', 'info'] };
const SCHWER = ['leer', 'widerspruch', 'spannung'];
const schwere = (liste) => liste.filter((k) => SCHWER.includes(k.art));

/** Überschrift des Kastens – nach dem schwersten Eintrag. */
function konfliktTitel(liste) {
  if (liste.some((k) => k.art === 'leer' || k.art === 'widerspruch')) return 'Deine Auswahl widerspricht sich';
  if (liste.some((k) => k.art === 'spannung')) return 'Deine Auswahl verträgt sich schlecht';
  return liste.length === 1 ? 'Ein Hinweis zu deiner Auswahl' : 'Hinweise zu deiner Auswahl';
}
/**
 * Welche Schalter ein Eintrag zum Ausschalten anbietet: bei „doppelt“ den überflüssigen, bei einem Widerspruch die Beteiligten.
 * „Kein Rezept passt“ bekommt nur dann eigene Knöpfe, wenn kein Widerspruch darunter sie schon anbietet.
 */
function ausKnoepfe(k, liste) {
  if (k.art === 'doppelt') return k.profile.slice(-1);
  if (k.art === 'leer' && liste.some((x) => x.art === 'widerspruch')) return [];
  return (k.art === 'widerspruch' || k.art === 'leer') && k.profile.length <= 4 ? k.profile : [];
}
function konflikteHtml(liste) {
  if (!liste.length) return '';
  return html`<section class="karte karte--polster pf-konflikt" aria-labelledby="pf-konflikt-titel">
    <h2 id="pf-konflikt-titel" tabindex="-1">${icon(schwere(liste).length ? 'warnung' : 'info')} ${konfliktTitel(liste)}</h2>
    <ul class="stapel stapel--eng pf-konflikt-liste" role="list">${liste.map((k) => { const [art, symbol] = KONFLIKT[k.art]; const aus = ausKnoepfe(k, liste); return html`<li class="hinweis ${art ? `hinweis--${art}` : ''}">${icon(symbol)}<div>
      <p><strong>${k.titel}</strong></p><p>${k.text}</p>
      ${aus.length ? html`<p class="pf-konflikt-knoepfe">${aus.map((id) => html`<button type="button" class="knopf knopf--klein" data-aus="${id}">„${rufname(id)}“ ausschalten</button>`)}</p>` : ''}
    </div></li>`; })}</ul>
  </section>`;
}
/** Die mitlaufende Leiste am Handy: die vier Zahlen (nur fürs Auge, sie stehen in der Übersicht) und der Weg zum Widerspruch. */
function leisteHtml(ue, konflikte) {
  const schwer = schwere(konflikte);
  return html`<div aria-hidden="true">${zahlenHtml(ue, 'pf-zahlen pf-zahlen--leiste')}</div>
    ${schwer.length ? html`<button type="button" class="pf-leiste-warn" data-tun="zu-konflikten">${icon('warnung')}<span>${konfliktTitel(schwer)} – ansehen</span></button>` : ''}`;
}

/** Leiste mit den vier Zahlen (Handy: klebt oben; Übersicht: großer Balken). */
function zahlenHtml(ue, klasse) {
  return html`<ul class="${klasse}" role="list">${REIHENFOLGE.map((s) => html`<li class="pf-zahl pf-zahl--${s}">
    ${icon(STUFEN[s].icon)}<b>${ue.zahlen[s]}</b><span>${STUFE_TEXT[s](ue.zahlen[s])}</span></li>`)}</ul>`;
}

function bilanzHtml(profil, offen) {
  const aktiv = profil.aktiv.filter((id) => PROFIL[id]);
  if (!aktiv.length) {
    return html`<div class="pf-leer">${icon('herzpuls', 'icon--gross')}
      <p><strong>Noch nichts eingeschaltet.</strong> Dann passen alle ${REZEPTE.length} Rezepte – schalte links bzw. oben ein, worauf Krümelwerk achten soll, und hier erscheint sofort, was das für jedes Rezept bedeutet.</p></div>`;
  }
  const ue = uebersicht(profil);
  const anteil = (s) => `${((ue.zahlen[s] / ue.gesamt) * 100).toFixed(2)}%`;
  const u = ue.ursprung;     // zählt quer zu den Kacheln: „mit Vorsicht“ steckt je nach Tausch in „von Haus aus“ oder „mit Anpassung“
  // Nur in der Liste „mit Vorsicht“ ist offen, ob das Rezept so passt, wie es dasteht – dort steht es bei jedem Rezept dabei.
  const wie = (s, e) => (s === 'achtung' ? [URSPRUNG[e.urteil.ursprung].kurz, e.urteil.unsicher ? 'Einordnung unsicher' : ''].filter(Boolean).join(', ') : '');
  return html`
    <p class="pf-fuer">Für: ${aktiv.map((id) => html`<span class="marke">${icon(PROFIL[id].icon)} ${PROFIL[id].kurz}</span>`)}</p>
    <div class="pf-balken" aria-hidden="true">${REIHENFOLGE.filter((s) => ue.zahlen[s]).map((s) => html`<i class="pf-balken-teil pf-balken-teil--${s}" style="width:${anteil(s)}"></i>`)}</div>
    ${zahlenHtml(ue, 'pf-zahlen')}
    ${u.geeignet + u.anpassen ? html`<p class="pf-ursprung">Von Haus aus (ohne Tausch) ${u.geeignet > 1 ? html`gehen <b>${u.geeignet}</b> Rezepte` : u.geeignet ? html`geht <b>1</b> Rezept` : 'geht kein Rezept'}, ${u.anpassen ? html`<b>${u.anpassen}</b> nur mit Anpassung` : 'eine Anpassung braucht keines'}${ue.zahlen.achtung ? ' – die Rezepte „mit Vorsicht“ mitgezählt' : ''}.${ue.unsicher ? html` Bei <b>${ue.unsicher}</b> davon ist die Einordnung unsicher.` : ''}</p>
    <p class="pf-zeigen"><span>Auf der Startseite zeigen:</span>
      ${u.geeignet ? html`<a class="knopf knopf--klein" href="#/?profil=geeignet">${icon(URSPRUNG.geeignet.icon)} von Haus aus</a>` : ''}
      ${u.anpassen ? html`<a class="knopf knopf--klein" href="#/?profil=anpassen">${icon(URSPRUNG.anpassen.icon)} mit Anpassung</a>` : ''}
      <a class="knopf knopf--klein" href="#/?profil=passend">alles Passende</a></p>` : html`<p class="pf-ursprung">Zu dieser Auswahl passt kein Rezept der Sammlung.</p>`}
    <div class="stapel stapel--eng pf-listen">${REIHENFOLGE.filter((s) => ue.zahlen[s]).map((s) => html`
      <details class="klappe pf-klappe pf-klappe--${s}" data-stufe="${s}"${offen.has(s) ? html` open` : ''}>
        <summary><span class="pf-klappe-titel">${icon(STUFEN[s].icon)} <span>${ue.zahlen[s]} ${ue.zahlen[s] === 1 ? 'Rezept' : 'Rezepte'} ${STUFE_TEXT[s](ue.zahlen[s])}</span></span></summary>
        <div class="klappe-inhalt">
          <p class="klein leise">${STUFE_ERKLAERUNG[s]}</p>
          <ul class="pf-rezepte" role="list">${ue.stufen[s].map((e) => { const w = wie(s, e); return html`<li>${rezeptLink(e.rezept)}${w || e.grund ? html`<small>${w ? html`<b class="pf-wie">${w}</b>${e.grund ? ' · ' : ''}` : ''}${e.grund}</small>` : ''}</li>`; })}</ul>
        </div>
      </details>`)}</div>
    <p class="klein leise pf-bilanz-fuss">Gerechnet aus den Zutaten jedes Rezepts${profil.anpassen ? ', mit automatischem Tausch' : ' – getauscht wird nur, wenn du es selbst tust'}. Die Begründung steht auf jeder Rezeptseite.</p>`;
}

function cumarinZeilen() {
  return html`${zimtRezepte().map((r) => {
    const c = cumarin(r);
    const n = stueckBisTagesmenge(r, gewichtKg, c);
    const knapp = n <= 6;
    return html`<tr><th scope="row">${rezeptLink(r)}${c.geschaetzt ? html`<span class="pf-stern" aria-hidden="true">*</span><span class="nur-vorlesen"> (geschätzt)</span>` : ''}</th>
      <td class="r">${zahl(c.mg, 2)} mg</td>
      <td class="r">${knapp ? html`<span class="pf-knapp">${icon('warnung')} ${n < 1 ? 'unter 1' : zahl(Math.floor(n * 10) / 10, 1)}</span>` : zahl(Math.floor(n * 10) / 10, 1)}</td></tr>`;
  })}`;
}

function cumarinHtml() {
  return html`<section class="karte karte--polster pf-hilfe" aria-labelledby="pf-cumarin-titel">
    <h3 id="pf-cumarin-titel">${icon('stern')} Zimt und Cumarin</h3>
    <p>Cassia-Zimt – der übliche Zimt im Supermarkt – enthält Cumarin. Das Bundesinstitut für Risikobewertung nennt als tolerierbare Tagesmenge <strong>0,1 mg je Kilogramm Körpergewicht</strong>. Wer sie kurzzeitig überschreitet, muss sich keine Sorgen machen; dauerhaft sollte es nicht sein.</p>
    <div class="feld pf-gewicht">
      <label for="pf-kg">Körpergewicht</label>
      <div class="pf-gewicht-zeile"><input class="eingabe" id="pf-kg" type="number" inputmode="decimal" min="5" max="200" step="1" value="${gewichtKg}" aria-describedby="pf-kg-hilfe"><span aria-hidden="true">kg</span></div>
      <p class="feld-hilfe" id="pf-kg-hilfe">Ein Kleinkind wiegt um 15 kg, ein Erwachsener um 60–80 kg.</p>
    </div>
    <p class="pf-tdi" id="pf-tdi" role="status">Tagesmenge bei ${zahl(gewichtKg)} kg: <b>${zahl(gewichtKg * RW.tdi, 1)} mg Cumarin</b></p>
    <div class="tabelle-huelle"><table class="tabelle pf-tabelle">
      <caption>Cumarin in einem Stück – und nach wie vielen Stück an einem Tag die tolerierbare Tagesmenge erreicht ist</caption>
      <thead><tr><th scope="col">Rezept</th><th scope="col" class="r">Cumarin je Stück</th><th scope="col" class="r">Stück am Tag</th></tr></thead>
      <tbody id="pf-cumarin">${cumarinZeilen()}</tbody>
    </table></div>
    <p class="klein leise pf-hilfe-fuss">Gerechnet mit Cassia-Zimt mit im Mittel 3 mg Cumarin je Gramm (BfR); in einzelnen Proben steckt deutlich mehr. ${html`<span aria-hidden="true">*</span>`} Lebkuchen- und Spekulatiusgewürz sind zur Hälfte als Zimt gerechnet – eine Annahme, die Mischungen sind verschieden. ${icon('warnung')}<span class="nur-vorlesen">Warnzeichen:</span> markiert, wenn schon wenige Stück reichen. Ceylon-Zimt enthält kaum Cumarin und ist für Kinder die bessere Wahl.</p>
  </section>`;
}

function beWerte(profil) {
  const r = REZEPT[beRezept] || REZEPTE[0];
  const u = bewerten(r, profil);
  const zeilen = posten(r, { tausch: profil.anpassen ? u.tausch : null });
  const n = naehrwerte(r, zeilen, r.ergibt.stueck);
  const getauscht = zeilen.some((z) => z.getauscht);
  return html`<div class="kennzahlen">
      <div class="kennzahl"><b>${zahl(n.jeStueck.kh, 1)} g</b><span>Kohlenhydrate je Stück</span></div>
      <div class="kennzahl"><b>${zahl(n.be, 1)}</b><span>BE je Stück</span></div>
      <div class="kennzahl"><b>${zahl(n.ke, 1)}</b><span>KE je Stück</span></div>
      <div class="kennzahl"><b>${zahl(n.zusatzzucker, 1)} g</b><span>zugesetzter Zucker</span></div>
    </div>
    ${(n.unvollstaendig || []).length ? html`<div class="hinweis hinweis--achtung">${icon('warnung')}<div><p><strong>Die Zahlen sind zu niedrig.</strong> Für ${n.unvollstaendig.join(', ')} sind keine Nährwerte hinterlegt – diese Zutat zählt hier mit 0.</p></div></div>` : ''}
    <p class="klein leise pf-hilfe-fuss">Ein Stück wiegt etwa ${gewicht(n.stueckgewicht)}.${getauscht ? ' Gerechnet mit den Zutaten, die Krümelwerk für dein Profil tauscht.' : ''} Ein Stück mit 1 BE oder mehr kennzeichnet das Profil „Diabetes“ mit Vorsicht.</p>`;
}

function beHtml(profil) {
  return html`<section class="karte karte--polster pf-hilfe" aria-labelledby="pf-be-titel">
    <h3 id="pf-be-titel">${icon('herzpuls')} BE und KE kurz erklärt</h3>
    <p><strong>1 BE</strong> (Broteinheit) sind 12 g Kohlenhydrate, <strong>1 KE</strong> (Kohlenhydrateinheit) 10 g. Beide Systeme sind gebräuchlich – deshalb nennt Krümelwerk immer auch die Gramm. Wie stark eine Einheit den Blutzucker hebt, ist von Mensch zu Mensch verschieden; die Insulindosis stimmst du mit deinem Diabetesteam ab.</p>
    <div class="feld">
      <label for="pf-be-rezept">Rezept nachschlagen</label>
      <select class="auswahl" id="pf-be-rezept">${[...REZEPTE].sort((a, b) => a.name.localeCompare(b.name, 'de')).map((r) => html`<option value="${r.id}"${r.id === beRezept ? html` selected` : ''}>${r.name}</option>`)}</select>
    </div>
    <div id="pf-be-werte" class="pf-be-werte">${beWerte(profil)}</div>
  </section>`;
}

export async function zeigen(ort) {
  await stil('profil');
  const profil = lesen('profil');
  const offen = new Set();

  ort.innerHTML = html`<div class="huelle pf">
    <header class="pf-kopf">
      <p class="vorzeile">Gesundheitsprofil</p>
      <h1 tabindex="-1">Backen, das dir bekommt</h1>
      <p class="pf-einleitung">Sag Krümelwerk, worauf es achten soll – Allergien, Unverträglichkeiten oder eine Ernährungsweise, auch mehreres zugleich. Jedes Rezept wird dann aus seinen Zutaten und Nährwerten geprüft, Zutaten werden getauscht, wo das Rezept es verträgt, und du siehst, was von Haus aus passt und was erst mit Anpassung.</p>
      <ul class="pf-fakten" role="list">
        <li>${icon('schild')} 14 Allergene aus jeder Zutat</li>
        <li>${icon('salat')} 10 Ernährungsweisen mit festen Kriterien</li>
        <li>${icon('verlauf')} Tauscht nur, was gelingt</li>
        <li>${icon('schloss')} Bleibt in deinem Browser</li>
      </ul>
      <div class="hinweis pf-rat">${icon('info')}<div>
        <p><strong>Informationen, keine medizinische Beratung.</strong> Krümelwerk rechnet mit Durchschnittswerten aus den Zutaten. Maßgeblich sind das Etikett deiner Produkte und der Rat deiner Ärztin, deines Arztes oder deiner Ernährungsfachkraft. Bei schwerer Allergie nur Zutaten mit passender Kennzeichnung verwenden.</p>
      </div></div>
    </header>

    <div class="pf-leiste" id="pf-leiste"></div>

    <div class="pf-spalten">
      <div class="pf-haupt" id="pf-gruppen">${gruppenHtml(profil.aktiv)}</div>
      <div class="pf-seite">
        <div class="pf-konflikte" id="pf-konflikte"></div>
        <section class="karte karte--polster pf-bilanz" aria-labelledby="pf-bilanz-titel">
          <h2 id="pf-bilanz-titel" tabindex="-1">So passen die ${REZEPTE.length} Rezepte zu dir</h2>
          <div id="pf-bilanz"></div>
        </section>
        <section class="karte karte--polster pf-optionen" aria-labelledby="pf-opt-titel">
          <h2 id="pf-opt-titel">So arbeitet Krümelwerk</h2>
          <div class="stapel stapel--eng">
            <label class="schalter" for="pf-anpassen"><span class="schalter-text"><span id="pf-anpassen-n">Zutaten automatisch tauschen</span><small id="pf-anpassen-t">Zutatenliste, Schritte, Nährwerte und Einkaufsliste rechnen gleich mit dem Ersatz.</small></span>
              <input type="checkbox" role="switch" id="pf-anpassen" data-option="anpassen" aria-labelledby="pf-anpassen-n" aria-describedby="pf-anpassen-t"${profil.anpassen ? html` checked` : ''}></label>
            <label class="schalter" for="pf-nur"><span class="schalter-text"><span id="pf-nur-n">Auf der Startseite nur Passendes zeigen</span><small id="pf-nur-t">Rezepte, die nicht passen, werden ausgeblendet. „Mit Vorsicht“ bleibt sichtbar.</small></span>
              <input type="checkbox" role="switch" id="pf-nur" data-option="nurPassende" aria-labelledby="pf-nur-n" aria-describedby="pf-nur-t"${profil.nurPassende ? html` checked` : ''}></label>
          </div>
          <button type="button" class="knopf knopf--gefahr knopf--klein pf-zurueck" data-tun="zuruecksetzen">${icon('verlauf')} Alles zurücksetzen</button>
        </section>
      </div>
    </div>

    <section class="pf-abschnitt" aria-labelledby="pf-hilfen-titel">
      <h2 id="pf-hilfen-titel">Rechenhilfen</h2>
      <div class="raster raster--zwei pf-hilfen">${cumarinHtml()}<div id="pf-be">${beHtml(profil)}</div></div>
    </section>

    <section class="pf-abschnitt pf-quellen" aria-labelledby="pf-quellen-titel">
      <h2 id="pf-quellen-titel">Worauf die Angaben beruhen</h2>
      <p>Die Regeln stützen sich auf öffentlich zugängliche Angaben dieser Stellen (Stand der Recherche: Dezember 2026). Wo sich Quellen widersprechen oder nur Erfahrungswerte vorliegen – etwa bei Histamin –, gibt Krümelwerk nur Hinweise und schließt nichts aus.</p>
      <ul class="pf-quellen-liste">${QUELLEN.map((q) => html`<li>${q}</li>`)}</ul>
      <p class="klein leise">Krümelwerk bezeichnet kein Gebäck als „für Diabetiker geeignet“ oder als heilsam. Auch die Ernährungsweisen sind keine Empfehlung: Krümelwerk ordnet das Gebäck nach den genannten Kriterien ein und sagt nichts darüber, ob eine Ernährungsweise dir guttut. Bei erblicher Fruktoseintoleranz, schwerer Allergie oder in der Schwangerschaft gelten allein die Vorgaben deiner Ärztin oder deines Arztes.</p>
    </section>
  </div>`;

  const bilanz = $('#pf-bilanz', ort), leiste = $('#pf-leiste', ort), konfliktOrt = $('#pf-konflikte', ort);
  function bilanzZeichnen() {
    const p = lesen('profil');
    for (const d of bilanz.querySelectorAll('details[data-stufe]')) { if (d.open) offen.add(d.dataset.stufe); else offen.delete(d.dataset.stufe); }
    bilanz.innerHTML = bilanzHtml(p, offen);
    const aktiv = p.aktiv.filter((id) => PROFIL[id]);
    const konflikte = aktiv.length ? widersprueche(p) : [];
    konfliktOrt.innerHTML = konflikteHtml(konflikte);
    leiste.innerHTML = aktiv.length ? leisteHtml(uebersicht(p), konflikte) : '';
    leiste.hidden = !aktiv.length;
  }
  /** Für die Ansage nach dem Umschalten: der Widerspruch, den dieser Schalter ausgelöst hat – oder dass gar nichts mehr passt. */
  function konfliktAnsage(p, id) {
    const liste = widersprueche(p);
    const k = liste.find((x) => x.art === 'leer') || schwere(liste).find((x) => x.profile.includes(id));
    return k ? ` Achtung: ${k.titel}.` : '';
  }
  function schalterAbgleichen() {
    const p = lesen('profil');
    for (const i of ort.querySelectorAll('[data-profil]')) i.checked = p.aktiv.includes(i.dataset.profil);
    for (const i of ort.querySelectorAll('[data-option]')) i.checked = !!p[i.dataset.option];
  }
  const beNeu = () => { $('#pf-be-werte', ort).innerHTML = beWerte(lesen('profil')); };
  bilanzZeichnen();

  const ab = [
    an(ort, 'change', '[data-profil]', (e, i) => {
      const id = i.dataset.profil;
      aendern('profil', (alt) => ({ ...alt, aktiv: i.checked ? [...new Set([...alt.aktiv, id])] : alt.aktiv.filter((x) => x !== id) }));
      const p = lesen('profil');
      const z = p.aktiv.length ? uebersicht(p).zahlen : null;
      ansagen(`${PROFIL[id].name} ${i.checked ? 'eingeschaltet' : 'ausgeschaltet'}. ${z ? `${zahlText(z)}.` : `Kein Profil aktiv, alle ${REZEPTE.length} Rezepte passen.`}${i.checked ? konfliktAnsage(p, id) : ''}`);
    }),
    // „… ausschalten“ im Kasten mit den Widersprüchen: Der Knopf verschwindet beim Neuzeichnen – der Fokus geht auf die Überschrift
    // des Kastens oder, wenn sich nichts mehr widerspricht, auf die Übersicht.
    an(ort, 'click', '[data-aus]', (e, b) => {
      const id = b.dataset.aus;
      if (!PROFIL[id]) return;
      aendern('profil', (alt) => ({ ...alt, aktiv: alt.aktiv.filter((x) => x !== id) }));
      const p = lesen('profil');
      const ziel = $('#pf-konflikt-titel', ort) || $('#pf-bilanz-titel', ort);
      if (ziel) ziel.focus();
      ansagen(`${PROFIL[id].name} ausgeschaltet. ${p.aktiv.length ? `${zahlText(uebersicht(p).zahlen)}.` : `Kein Profil aktiv, alle ${REZEPTE.length} Rezepte passen.`}${konfliktAnsage(p, '')}`);
    }),
    an(ort, 'click', '[data-tun="zu-konflikten"]', () => {
      const ziel = $('#pf-konflikt-titel', ort);
      if (!ziel) return;
      konfliktOrt.scrollIntoView({ block: 'start' });
      ziel.focus({ preventScroll: true });
    }),
    an(ort, 'change', '[data-option]', (e, i) => {
      setzen(`profil.${i.dataset.option}`, i.checked);
      ansagen(i.dataset.option === 'anpassen'
        ? (i.checked ? 'Zutaten werden automatisch getauscht.' : 'Zutaten werden nicht mehr automatisch getauscht. Die Rezepte nennen den Tausch nur noch als Vorschlag.')
        : (i.checked ? 'Die Startseite zeigt nur noch passende Rezepte.' : 'Die Startseite zeigt wieder alle Rezepte.'));
    }),
    an(ort, 'click', '[data-tun="zuruecksetzen"]', async () => {
      const ja = await fragen({ titel: 'Gesundheitsprofil zurücksetzen?', text: 'Alle Profile werden ausgeschaltet, und die Optionen stehen wieder auf Anfang. Deine Rezepte, Favoriten und Listen bleiben.', ja: 'Zurücksetzen', gefahr: true });
      if (!ja) return;
      setzen('profil', { aktiv: [], nurPassende: false, anpassen: true });
      melden('Das Gesundheitsprofil ist zurückgesetzt.');
    }),
    an(ort, 'input', '#pf-kg', entprellen((e, i) => {
      const kg = Number(String(i.value).replace(',', '.'));
      const gueltig = kg >= 5 && kg <= 200;
      i.setAttribute('aria-invalid', String(!gueltig));
      if (!gueltig) { $('#pf-tdi', ort).textContent = 'Bitte ein Gewicht zwischen 5 und 200 kg eingeben.'; return; }
      gewichtKg = kg;
      $('#pf-tdi', ort).innerHTML = html`Tagesmenge bei ${zahl(gewichtKg, 1)} kg: <b>${zahl(gewichtKg * RW.tdi, 1)} mg Cumarin</b>`;
      $('#pf-cumarin', ort).innerHTML = cumarinZeilen();
    }, 250)),
    an(ort, 'change', '#pf-be-rezept', (e, s) => {
      beRezept = s.value; beNeu();
      const k = [...ort.querySelectorAll('#pf-be-werte .kennzahl')].map((x) => `${x.querySelector('b').textContent} ${x.querySelector('span').textContent}`);
      ansagen(`${REZEPT[beRezept].name}: ${k.join(', ')}.`);
    }),
    abonnieren('profil', () => { schalterAbgleichen(); bilanzZeichnen(); beNeu(); }),
  ];
  // Die Zähler-Leiste klebt auf schmalen Fenstern unter dem Kopf und wird mit großer Schrift hoch. Was den Fokus bekommt oder
  // angesprungen wird, soll darunter landen, nicht dahinter (WCAG 2.4.11): Der Browser lässt beim Scrollen so viel Platz, wie sie braucht.
  const wurzel = document.documentElement;
  const platzHalten = () => {
    const h = leiste.offsetHeight;      // 0, solange die Leiste ausgeblendet ist (breites Fenster, kein Profil gewählt)
    wurzel.style.scrollPaddingTop = h ? `calc(var(--kopf-h) + ${h}px + .5rem)` : '';
  };
  const waechter = typeof ResizeObserver === 'function' ? new ResizeObserver(platzHalten) : null;
  if (waechter) waechter.observe(leiste);
  platzHalten();
  ab.push(() => { if (waechter) waechter.disconnect(); wurzel.style.scrollPaddingTop = ''; });
  return { titel: 'Gesundheitsprofil', aufraeumen: () => ab.forEach((f) => f()) };
}
