// Startseite: Bühne mit Suche und Adventszähler, darunter alle Rezepte mit Filtern.
import { html, icon, an, $, entprellen, ansagen } from '../kern/dom.js';
import { lesen, setzen, aendern, abonnieren } from '../kern/speicher.js';
import { REZEPTE, EINGEBAUT } from '../daten/rezepte/index.js';
import { bildTag, bildFarbe } from '../kern/eigene.js';
import { BILDER } from '../daten/bildnachweise.js';
import { KATEGORIEN, LAENDER, SCHWIERIGKEIT } from '../daten/begriffe.js';
import { kennzahlen, glaetten, passtZuSuche } from '../rechnen/kennzahlen.js';
import { bewerten, marken, widersprueche } from '../rechnen/eignung.js';
import { dauer, zahl } from '../rechnen/mengen.js';

// Die Filter bleiben erhalten, solange die App offen ist – wer aus einem Rezept zurückkommt, findet seine Auswahl wieder.
const filter = { text: '', kategorie: '', land: '', art: '', sortierung: 'empfohlen', favoriten: false, eignung: '', eigene: false };

// Filter nach dem Gesundheitsprofil (nur sichtbar, wenn dort etwas eingeschaltet ist). „passend“ ist derselbe Schalter wie
// „Auf der Startseite nur Passendes zeigen“ im Profil; die beiden feineren Stufen gelten, solange die App offen ist.
const EIGNUNG = {
  '': ['Profil: alles zeigen', () => true],
  passend: ['Profil: nur Passendes', (u) => u.stufe !== 'nein'],
  geeignet: ['Profil: von Haus aus', (u) => u.ursprung === 'geeignet'],
  anpassen: ['Profil: mit Anpassung', (u) => u.ursprung === 'anpassen'],
};

// Wegweiser am Ende der Startseite: Adresse, Stimmungsbild, Titel, ein Satz dazu.
const WEGE = [
  ['#/plan', 'stimmung-backen', 'Backtag planen', 'Mehrere Sorten, ein Zeitplan: Bleche, Reihenfolge im Ofen und Uhrzeiten.'],
  ['#/einkauf', 'stimmung-zutaten', 'Einkaufen mit Liste', 'Alle Zutaten zusammengezählt, mit Richtpreisen und Märkten in der Nähe.'],
  ['#/ofen', 'stimmung-blech', 'Wecker und Ofen', 'Backwecker, die bimmeln, und eine Kamera, die auf die Bräunung achtet.'],
  ['#/profil', 'stimmung-gewuerze', 'Backen, das dir bekommt', 'Allergien, Diabetes, Keto oder vegan: Rezepte nach deinem Profil, mit Tauschvorschlägen.'],
  ['#/familie', 'stimmung-teller', 'Für die Familie backen', 'Wünsche per Link sammeln und in den Backplan übernehmen.'],
  ['#/tagebuch', 'stimmung-dose', 'Backtagebuch', 'Festhalten, was aus dem Ofen kam – mit Sternen, Notizen und Orden.'],
];

const ARTEN = {
  schnell: ['In einer Stunde fertig', (r, k) => k.gesamt <= 60],
  kinderleicht: ['Backen mit Kindern', (r) => r.kinder || (r.tags || []).includes('kinderleicht')],
  einfach: ['Für Einsteiger', (r) => r.schwierigkeit === 1],
  verschenken: ['Zum Verschenken', (r) => (r.tags || []).includes('verschenken')],
  'lange-haltbar': ['Lange haltbar', (r) => (r.tags || []).includes('lange-haltbar') || r.lagerung.tage >= 28],
  'ohne-ausstecher': ['Ohne Ausstecher', (r) => (r.tags || []).includes('ohne-ausstecher')],
  'ohne-backen': ['Ohne Backofen', (r) => !r.ofen || (r.tags || []).includes('ohne-backen')],
  'ohne-ei': ['Ohne Ei', (r, k) => !k.allergene.unbekannt.length && !k.allergene.enthalten.some((a) => a.id === 'ei')],
  'ohne-nuss': ['Ohne Nüsse', (r, k) => !k.allergene.unbekannt.length && !k.allergene.enthalten.some((a) => a.id === 'nuss' || a.id === 'erdnuss')],
  leicht: ['Unter 60 kcal je Stück', (r, k) => !k.unvollstaendig.length && k.kcal < 60],
};
const SORTIERUNG = {
  empfohlen: ['Empfohlen', null],
  schnell: ['Schnell fertig', (a, b) => a.k.gesamt - b.k.gesamt],
  einfach: ['Einfach zuerst', (a, b) => a.r.schwierigkeit - b.r.schwierigkeit || a.k.aktiv - b.k.aktiv],
  kcal: ['Wenig Kalorien', (a, b) => a.k.kcal - b.k.kcal],
  haltbar: ['Am längsten haltbar', (a, b) => b.r.lagerung.tage - a.r.lagerung.tage],
  name: ['Von A bis Z', (a, b) => a.r.name.localeCompare(b.r.name, 'de')],
};

/** Tage bis Heiligabend (0 = heute). Nach dem Fest zählt es aufs nächste Jahr. */
export function tageBisHeiligabend(heute = new Date()) {
  const tag = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  let ziel = new Date(tag.getFullYear(), 11, 24);
  if (tag > new Date(tag.getFullYear(), 11, 26)) ziel = new Date(tag.getFullYear() + 1, 11, 24);
  return Math.round((ziel - tag) / 86400000);
}

function adventKarte() {
  const tage = tageBisHeiligabend();
  // Backtipp: das Gebäck, das am längsten durchziehen muss und trotzdem noch rechtzeitig fertig wird.
  const reif = REZEPTE.filter((r) => (r.lagerung.reife || 0) > 0 && r.lagerung.reife <= Math.max(tage, 0)).sort((a, b) => b.lagerung.reife - a.lagerung.reife)[0];
  const fix = [...REZEPTE].sort((a, b) => kennzahlen(a).gesamt - kennzahlen(b).gesamt)[0];
  let kopf, tipp;
  if (tage < 0) { kopf = html`<p class="advent-zahl"><b>Frohe</b> <span>Weihnachten!</span></p>`; }
  else if (tage === 0) kopf = html`<p class="advent-zahl"><b>Heute</b> <span>ist Heiligabend</span></p>`;
  else kopf = html`<p class="advent-zahl"><b>${tage}</b> <span>${tage === 1 ? 'Tag' : 'Tage'} bis Heiligabend</span></p>`;
  if (tage > 0 && reif) {
    tipp = html`<p><strong>Backtipp für heute:</strong> <a href="#/rezept/${reif.id}">${reif.name}</a> ${reif.lagerung.reife >= tage ? 'jetzt backen – sie brauchen' : 'brauchen'} ${reif.lagerung.reife === 1 ? 'einen Tag' : `${reif.lagerung.reife} Tage`} in der Dose, bis sie richtig gut sind.</p>`;
  } else if (fix) {
    tipp = html`<p><strong>${tage <= 0 ? 'Für spontane Gäste' : 'Wenn es schnell gehen muss'}:</strong> <a href="#/rezept/${fix.id}">${fix.name}</a> – in ${dauer(kennzahlen(fix).gesamt)} auf dem Teller.</p>`;
  }
  return html`<aside class="advent" aria-label="Adventszähler">${kopf}<hr>${tipp}</aside>`;
}

const stufe = (n) => html`<span class="stufe" aria-hidden="true">${[1, 2, 3].map((i) => html`<i class="${i <= n ? 'an' : ''}"></i>`)}</span>`;

function karte(r, k, favoriten, profil) {
  const land = LAENDER[r.land];
  const zeichen = profil.aktiv.length ? marken(bewerten(r, profil)) : [];
  const fav = favoriten.includes(r.id);
  return html`<li><article class="rezeptkarte">
    <div class="rezeptkarte-bild bildflaeche"${bildFarbe(r.id)}>${icon('plaetzchen')}${bildTag(r.id)}</div>
    <div class="rezeptkarte-oben">
      <span class="rezeptkarte-marken">${zeichen.map((m) => html`<span class="marke marke--bild marke--${m.marke}">${icon(m.icon)} ${m.vor ? html`<span class="nur-vorlesen">${m.vor}</span>` : ''}${m.name}</span>`)}</span>
      <button type="button" class="herz" data-herz="${r.id}" aria-pressed="${fav}" aria-label="${r.name} als Lieblingsrezept merken">${icon('herz')}</button>
    </div>
    <div class="rezeptkarte-inhalt">
      ${r.eigen
    ? html`<span class="land land--eigen"><span class="rezeptkarte-eigen">${icon('notiz')} Eigenes Rezept</span><span>${land.name}${r.region ? html` · ${r.region}` : ''}</span></span>`
    : html`<span class="land">${land.name}${r.region ? html` · ${r.region}` : ''}</span>`}
      <h3 class="rezeptkarte-titel"><a href="#/rezept/${r.id}"${land.sprache !== 'de' ? html` lang="${land.sprache}"` : ''}>${r.name}</a></h3>
      <p class="rezeptkarte-unter">${r.untertitel}</p>
      <div class="rezeptkarte-daten">
        <span>${icon('uhr')}<span class="nur-vorlesen">Dauer </span>${dauer(k.gesamt)}</span>
        <span>${stufe(r.schwierigkeit)} ${SCHWIERIGKEIT[r.schwierigkeit]}</span>
        <span>${icon('flamme')} ${k.unvollstaendig.length ? 'mind. ' : ''}${zahl(Math.round(k.kcal))} kcal<span class="nur-vorlesen"> je Stück${k.unvollstaendig.length ? ', unvollständig' : ''}</span></span>
      </div>
    </div>
  </article></li>`;
}

function auswahl() {
  const favoriten = lesen('favoriten'), profil = lesen('profil');
  const worte = glaetten(filter.text).split(/\s+/).filter(Boolean);
  let liste = REZEPTE.map((r) => ({ r, k: kennzahlen(r) })).filter(({ r, k }) => {
    if (filter.kategorie && r.kategorie !== filter.kategorie) return false;
    if (filter.land && r.land !== filter.land) return false;
    if (filter.art && !ARTEN[filter.art][1](r, k)) return false;
    if (filter.favoriten && !favoriten.includes(r.id)) return false;
    if (filter.eigene && !r.eigen) return false;
    if (filter.eignung && profil.aktiv.length && !EIGNUNG[filter.eignung][1](bewerten(r, profil))) return false;
    if (worte.length && !passtZuSuche(k.suchtext + ' ' + LAENDER[r.land].name + ' ' + KATEGORIEN[r.kategorie].lang, worte)) return false;
    return true;
  });
  const s = SORTIERUNG[filter.sortierung][1];
  if (s) liste = [...liste].sort(s);
  else liste = [...liste.filter((x) => x.r.eigen), ...liste.filter((x) => !x.r.eigen)];      // empfohlen: die eigenen Rezepte zuerst
  return { liste, favoriten, profil };
}

const aktiveFilter = () => !!(filter.text || filter.kategorie || filter.land || filter.art || filter.favoriten || filter.eignung || filter.eigene);

export async function zeigen(ort, { frage = {} } = {}) {
  // Länder für die Auswahl: Deutschland, Österreich und die Schweiz vorn, der Rest nach dem Alphabet
  const VORN = ['DE', 'AT', 'CH'];
  const laender = [...new Set(REZEPTE.map((r) => r.land))].sort((a, b) => (VORN.indexOf(a) + 1 || 9) - (VORN.indexOf(b) + 1 || 9) || LAENDER[a].name.localeCompare(LAENDER[b].name, 'de'));
  const mitgebracht = REZEPTE.slice(0, EINGEBAUT);
  const hatEigene = REZEPTE.length > EINGEBAUT;
  if (!hatEigene) filter.eigene = false;
  const profilAn = lesen('profil.aktiv').length > 0;
  // Aus dem Gesundheitsprofil führt „Auf der Startseite zeigen“ mit ?profil=geeignet|anpassen|passend direkt in die gefilterte Liste.
  const wunsch = profilAn && frage.profil && Object.hasOwn(EIGNUNG, frage.profil) ? frage.profil : '';
  if (wunsch) {
    filter.eignung = wunsch;
    if (!lesen('profil.nurPassende')) setzen('profil.nurPassende', true);
    // Der Wunsch gilt einmal: Wer danach den Filter ändert und neu lädt, soll nicht wieder hier landen.
    history.replaceState(history.state, '', `${location.pathname}${location.search}#/`);
  } else if (!profilAn || !lesen('profil.nurPassende')) filter.eignung = '';
  else if (!filter.eignung) filter.eignung = 'passend';
  ort.innerHTML = html`
  <section class="buehne" aria-labelledby="start-titel">
    <div class="huelle buehne-innen">
      <div>
        <p class="vorzeile">Krümelwerk · Die Plätzchen-Werkstatt</p>
        <h1 id="start-titel" tabindex="-1">Was duftet heute <em>aus deinem Ofen?</em></h1>
        <p class="buehne-text">${mitgebracht.length} Weihnachtsplätzchen aus ${new Set(mitgebracht.map((r) => r.land)).size} Ländern – aufs Gramm genau für 20 oder 2000 Stück. Mit Einkaufsliste, Preisen, Backwecker und Krümel, der dich Schritt für Schritt begleitet.</p>
        <form class="suche" role="search" data-suche>
          ${icon('suche')}
          <label class="nur-vorlesen" for="such">Rezepte, Zutaten oder Länder suchen</label>
          <input class="eingabe" id="such" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="Zimtsterne, Marzipan, Italien …" value="${filter.text}">
        </form>
        <ul class="buehne-fakten">
          <li>${icon('schichten')} Jede Menge umgerechnet</li>
          <li>${icon('herzpuls')} Allergene &amp; Nährwerte</li>
          <li>${icon('laut')} Liest vor</li>
          <li>${icon('schloss')} Ohne Konto, ohne Tracking</li>
        </ul>
      </div>
      ${adventKarte()}
    </div>
  </section>
  <section class="huelle abschnitt" aria-labelledby="liste-titel">
    <div class="abschnitt-kopf"><h2 id="liste-titel">Alle Rezepte</h2><a class="knopf knopf--klein st-neu" href="#/eigene/neu">${icon('plus')} Eigenes Rezept anlegen</a></div>
    <div class="filter">
      <div class="chips chips--rollen" role="group" aria-label="Gebäckart">
        <button type="button" class="chip" data-kat="" aria-pressed="${!filter.kategorie}">Alle</button>
        ${Object.entries(KATEGORIEN).filter(([id]) => REZEPTE.some((r) => r.kategorie === id)).map(([id, k]) => html`<button type="button" class="chip" data-kat="${id}" aria-pressed="${filter.kategorie === id}">${k.name}</button>`)}
      </div>
      <div class="filter-zeile">
        <select class="auswahl" data-wahl="land" aria-label="Herkunft"><option value="">Alle Länder</option>${laender.map((l) => html`<option value="${l}"${filter.land === l ? roh_sel : ''}>${LAENDER[l].name}</option>`)}</select>
        <select class="auswahl" data-wahl="art" aria-label="Besonderheit"><option value="">Alle Anlässe</option>${Object.entries(ARTEN).map(([id, a]) => html`<option value="${id}"${filter.art === id ? roh_sel : ''}>${a[0]}</option>`)}</select>
        <select class="auswahl" data-wahl="sortierung" aria-label="Sortierung">${Object.entries(SORTIERUNG).map(([id, s]) => html`<option value="${id}"${filter.sortierung === id ? roh_sel : ''}>${id === 'empfohlen' ? 'Sortierung: empfohlen' : s[0]}</option>`)}</select>
        <button type="button" class="chip" data-schalter="favoriten" aria-pressed="${filter.favoriten}">${icon('herz')} Lieblinge</button>
        ${hatEigene ? html`<button type="button" class="chip" data-schalter="eigene" aria-pressed="${filter.eigene}">${icon('notiz')} Meine Rezepte</button>` : ''}
        ${profilAn ? html`<select class="auswahl" data-wahl="eignung" aria-label="Gesundheitsprofil">${Object.entries(EIGNUNG).map(([id, e]) => html`<option value="${id}"${filter.eignung === id ? roh_sel : ''}>${e[0]}</option>`)}</select>` : ''}
      </div>
    </div>
    <div id="konflikt"></div>
    <p class="treffer" id="treffer" role="status"></p>
    <ul class="rezeptliste" id="liste" role="list"></ul>
    <div id="nichts" hidden></div>
    <aside class="karte karte--polster st-eigen" aria-labelledby="eigen-titel">
      ${icon('notiz')}
      <div><h3 id="eigen-titel">Dein Familienrezept fehlt?</h3>
        <p>Trag es selbst ein – mit Zutaten, Schritten und Foto. Danach rechnet Krümelwerk es um wie jedes andere: Mengen, Einkaufsliste, Backplan, Nährwerte, Backmodus. Es bleibt auf deinem Gerät.</p></div>
      <p class="st-eigen-knoepfe"><a class="knopf knopf--haupt" href="#/eigene/neu">${icon('plus')} Eigenes Rezept anlegen</a>${hatEigene ? html` <a class="knopf" href="#/eigene">${icon('liste')} Meine Rezepte</a>` : ''}</p>
    </aside>
  </section>
  <section class="huelle abschnitt st-wege" aria-labelledby="wege-titel">
    <div class="abschnitt-kopf"><h2 id="wege-titel">Die ganze Werkstatt</h2><p class="leise st-wege-satz">Mehr als Rezepte: Krümelwerk begleitet dich vom Einkauf bis zur Dose.</p></div>
    <ul class="st-wege-liste" role="list">
      ${WEGE.map(([ziel, bild, titel, satz]) => html`<li><a class="st-weg" href="${ziel}">
        <span class="st-weg-bild bildflaeche"${BILDER[bild] ? html` style="background-color:${BILDER[bild].farbe}"` : ''}>${icon('plaetzchen')}<img src="bilder/stimmung/${bild}-k.webp" alt="" width="800" height="450" loading="lazy" decoding="async" data-ersatz></span>
        <span class="st-weg-text"><strong>${titel}</strong><span>${satz}</span></span>
      </a></li>`)}
    </ul>
  </section>`;

  const liste = $('#liste', ort), treffer = $('#treffer', ort), nichts = $('#nichts', ort), konflikt = $('#konflikt', ort);
  let erstes = true;
  function zeichnen() {
    const a = auswahl();
    liste.innerHTML = html`${a.liste.map(({ r, k }) => karte(r, k, a.favoriten, a.profil))}`;
    const n = a.liste.length;
    treffer.textContent = n === REZEPTE.length ? `${n} Rezepte` : n === 1 ? `1 Rezept von ${REZEPTE.length}` : `${n} Rezepte von ${REZEPTE.length}`;
    // Widerspricht sich die Auswahl im Gesundheitsprofil, stünde sonst an jedem Rezept unerklärt „passt nicht“.
    const hart = a.profil.aktiv.length ? widersprueche(a.profil).find((k) => k.art === 'leer' || k.art === 'widerspruch') : null;
    konflikt.innerHTML = hart ? html`<div class="hinweis hinweis--nein st-konflikt">${icon('warnung')}<div><p><strong>${hart.titel}.</strong> ${hart.text}</p>
      <p><a class="knopf knopf--klein" href="#/profil">${icon('herzpuls')} Zum Gesundheitsprofil</a></p></div></div>` : '';
    nichts.hidden = n > 0;
    nichts.innerHTML = n ? '' : html`<div class="leer">${icon('lupe')}<h3>Dazu gibt es noch kein Rezept</h3>
      <p>${filter.favoriten && !a.favoriten.length ? 'Du hast noch keine Lieblingsrezepte. Tippe bei einem Rezept auf das Herz.'
    : filter.eignung && a.profil.aktiv.length ? html`Zu deinem Gesundheitsprofil gibt es in dieser Auswahl kein Rezept, das ${{ passend: 'passt', geeignet: 'von Haus aus passt', anpassen: 'sich anpassen lässt' }[filter.eignung]}. Stell den Filter „Profil“ um oder sieh im <a href="#/profil">Gesundheitsprofil</a> nach, was dort eingeschaltet ist.`
      : 'Versuch es mit einem anderen Begriff oder nimm einen Filter heraus.'}</p>
      <button type="button" class="knopf knopf--haupt" data-zurueck>Alle Rezepte zeigen</button></div>`;
    if (!erstes) ansagen(treffer.textContent);
    erstes = false;
  }
  zeichnen();

  const chipsSetzen = () => { for (const b of ort.querySelectorAll('[data-kat]')) b.setAttribute('aria-pressed', String(b.dataset.kat === filter.kategorie)); };
  const ab = [
    an(ort, 'click', '[data-kat]', (e, b) => { filter.kategorie = b.dataset.kat; chipsSetzen(); zeichnen(); }),
    an(ort, 'click', '[data-schalter]', (e, b) => { const f = b.dataset.schalter; filter[f] = !filter[f]; b.setAttribute('aria-pressed', String(filter[f])); zeichnen(); }),
    an(ort, 'change', '[data-wahl]', (e, s) => {
      filter[s.dataset.wahl] = s.value;
      // Der Profil-Filter gehört zum Schalter „nur Passendes zeigen“ im Gesundheitsprofil; das Abo auf „profil“ zeichnet dann neu.
      if (s.dataset.wahl === 'eignung') setzen('profil.nurPassende', !!s.value); else zeichnen();
    }),
    an(ort, 'input', '#such', entprellen((e, i) => { filter.text = i.value; zeichnen(); }, 160)),
    an(ort, 'submit', '[data-suche]', (e) => { e.preventDefault(); filter.text = $('#such', ort).value; zeichnen(); $('#liste-titel', ort).scrollIntoView({ block: 'start' }); }),
    an(ort, 'click', '[data-zurueck]', () => {
      Object.assign(filter, { text: '', kategorie: '', land: '', art: '', favoriten: false, eignung: '', eigene: false });
      if (lesen('profil.nurPassende')) setzen('profil.nurPassende', false);
      $('#such', ort).value = ''; for (const s of ort.querySelectorAll('[data-wahl]')) s.value = filter[s.dataset.wahl];
      for (const b of ort.querySelectorAll('[data-schalter]')) b.setAttribute('aria-pressed', 'false');
      chipsSetzen(); zeichnen(); $('#such', ort).focus();
    }),
    an(ort, 'click', '[data-herz]', (e, b) => {
      const id = b.dataset.herz, an_ = b.getAttribute('aria-pressed') !== 'true';
      aendern('favoriten', (f) => (an_ ? [...new Set([...f, id])] : f.filter((x) => x !== id)));
      b.setAttribute('aria-pressed', String(an_));
      ansagen(an_ ? 'Als Lieblingsrezept gemerkt' : 'Nicht mehr gemerkt');
      if (filter.favoriten && !an_) zeichnen();
    }),
    abonnieren('profil', zeichnen),
    abonnieren('eigene.rezepte', zeichnen),
  ];
  // Wer mit einem Profil-Wunsch kommt, will die Liste sehen, nicht die Bühne: Der Router scrollt dorthin und setzt den Fokus.
  return { titel: 'Krümelwerk', aufraeumen: () => ab.forEach((f) => f()), aktiveFilter, zu: wunsch ? $('#liste-titel', ort) : null };
}

const roh_sel = html` selected`;
