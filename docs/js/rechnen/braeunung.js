// Bräunungswächter – Rechenkern ohne DOM (läuft auch in Node).
//
// So misst Krümelwerk die Bräunung:
// 1. Aus dem gewählten Bildausschnitt entsteht ein Mittelwert in linearem Licht. Spiegelpunkte (fast weiß) und
//    fast schwarze Punkte (Fugen, Schatten am Rand) zählen nicht mit; auf Wunsch nur der dunklere Teil der Punkte,
//    damit helles Backpapier zwischen den Plätzchen das Ergebnis nicht aufhellt.
// 2. Der Mittelwert wird in den Lab-Farbraum (CIE 1976, Weißpunkt D65) umgerechnet: L* = Helligkeit, a*/b* = Farbton.
// 3. Durch fünf Referenzfarben für Gebäck (Stufe 1 weiß/kaum Farbe … 3 goldgelb … 5 dunkelbraun) läuft eine Linie im
//    Lab-Raum. Die Bräunung ist die Stelle auf dieser Linie, die der gemessenen Farbe am nächsten liegt – eine Zahl
//    zwischen 1,0 und 5,0. Helligkeit zählt dabei etwas stärker als der Farbton, weil Kameras Farben weniger
//    zuverlässig wiedergeben als Helligkeit. Der Abstand zur Linie zeigt, ob überhaupt Gebäck im Bild ist.
// 4. Beim Live-Messen gleicht der Wächter das Licht auf den rohen Teig ab („Blech ist drin“): Die Farbe des rohen
//    Teigs wird auf Stufe 1 gesetzt (Weißabgleich nach von Kries in linearem RGB). Gemessen wird also die Veränderung
//    seit dem Einschieben – Ofenlicht und Weißabgleich der Kamera fallen so großteils heraus.
// 5. Geglättet, mit Trend (Stufen je Minute), Restzeit-Schätzung, einem Auslöser mit Hysterese und Mindestdauer und
//    einer Erkennung für Störungen (zu dunkel, überbelichtet, Bild springt, Licht hat sich verändert).
//
// Die Referenzfarben sind eine eigene Festlegung von Krümelwerk, angelehnt an übliche Farbtafeln für Backwaren.

/** Referenzfarben je Bräunungsstufe (sRGB). */
export const STUFEN = [
  { stufe: 1, name: 'Weiß', lang: 'weiß, kaum Farbe', hex: '#f2e9d8' },
  { stufe: 2, name: 'Hell', lang: 'hell, zart golden', hex: '#ead09a' },
  { stufe: 3, name: 'Goldgelb', lang: 'goldgelb', hex: '#d8a453' },
  { stufe: 4, name: 'Goldbraun', lang: 'goldbraun', hex: '#b0722f' },
  { stufe: 5, name: 'Dunkelbraun', lang: 'dunkelbraun', hex: '#6e4324' },
];

// ───────── Farbräume ─────────
const WEISS = [0.95047, 1, 1.08883];
const D = 6 / 29;
const f = (t) => (t > D * D * D ? Math.cbrt(t) : t / (3 * D * D) + 4 / 29);
const fInv = (t) => (t > D ? t * t * t : 3 * D * D * (t - 4 / 29));

/** sRGB-Kanal 0–255 → lineares Licht 0–1. */
export const linear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
/** Lineares Licht 0–1 → sRGB-Kanal 0–255 (gerundet, begrenzt). */
export const gamma = (v) => {
  const x = Math.max(0, Math.min(1, v));
  return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
};

/** Lineares RGB [r, g, b] (0–1) → { L, a, b }. */
export function labAusLinear([r, g, b]) {
  const X = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
  const Z = 0.0193339 * r + 0.1191920 * g + 0.9503041 * b;
  const fx = f(X / WEISS[0]), fy = f(Y / WEISS[1]), fz = f(Z / WEISS[2]);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}
/** sRGB [r, g, b] (0–255) → { L, a, b }. */
export const srgbZuLab = (rgb) => labAusLinear(rgb.map(linear));
/** { L, a, b } → sRGB [r, g, b] (0–255). */
export function labZuSrgb({ L, a, b }) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const X = WEISS[0] * fInv(fx), Y = WEISS[1] * fInv(fy), Z = WEISS[2] * fInv(fz);
  return [
    3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z,
    -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z,
    0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z,
  ].map(gamma);
}
/** '#a1b2c3' → [161, 178, 195] */
export const hexZuRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const rgbZuHex = (rgb) => '#' + rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

const REF_LAB = STUFEN.map((s) => srgbZuLab(hexZuRgb(s.hex)));
const REF_LIN = hexZuRgb(STUFEN[0].hex).map(linear);
const GEWICHT = { L: 1, ab: 0.7 };

// ───────── Bräunungsmaß ─────────
/**
 * Bräunungsstufe einer Farbe: nächster Punkt auf der Linie durch die Referenzfarben.
 * @returns {{ stufe: number, abstand: number }} stufe 1,0–5,0; abstand in Lab-Einheiten (gewichtet)
 */
export function stufeAusLab(lab) {
  let best = { stufe: 1, abstand: Infinity };
  for (let i = 0; i < REF_LAB.length - 1; i++) {
    const p = REF_LAB[i], q = REF_LAB[i + 1];
    const d = [(q.L - p.L) * GEWICHT.L, (q.a - p.a) * GEWICHT.ab, (q.b - p.b) * GEWICHT.ab];
    const x = [(lab.L - p.L) * GEWICHT.L, (lab.a - p.a) * GEWICHT.ab, (lab.b - p.b) * GEWICHT.ab];
    const laenge = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    const u = Math.max(0, Math.min(1, (x[0] * d[0] + x[1] * d[1] + x[2] * d[2]) / laenge));
    const abstand = Math.hypot(x[0] - u * d[0], x[1] - u * d[1], x[2] - u * d[2]);
    if (abstand < best.abstand - 1e-9) best = { stufe: 1 + i + u, abstand };
  }
  return best;
}
/** Farbe (sRGB) zu einer Stufe 1–5, auch für Zwischenwerte – für Skala und Probelauf. */
export function farbeFuerStufe(stufe) {
  const s = Math.max(1, Math.min(5, stufe));
  const i = Math.min(3, Math.floor(s - 1)), u = s - 1 - i;
  const p = REF_LAB[i], q = REF_LAB[i + 1];
  return labZuSrgb({ L: p.L + (q.L - p.L) * u, a: p.a + (q.a - p.a) * u, b: p.b + (q.b - p.b) * u });
}
/** Ganze Stufe mit Namen zu einem Messwert. */
export const einordnen = (stufe) => STUFEN[Math.max(0, Math.min(4, Math.round(stufe) - 1))];

// ───────── Messen ─────────
const GRELL = 250;     // ab hier gilt ein Punkt als Spiegelung/überbelichtet (ein Kanal)
const SCHWARZ = 14;    // bis hier gilt ein Punkt als schwarz (alle Kanäle)

/**
 * Mittelwert eines Bildausschnitts aus RGBA-Daten (z. B. ImageData.data).
 * @param {Uint8ClampedArray|number[]} daten  RGBA, 4 Werte je Punkt
 * @param {{ anteil?: number }} o  anteil < 1: nur der dunklere Anteil der gültigen Punkte (nach Helligkeit) zählt
 * @returns {{ lin, rgb, lab, n, gueltig, anteilHell, anteilDunkel, Y }}
 */
export function mittelwert(daten, { anteil = 1 } = {}) {
  const n = Math.floor(daten.length / 4);
  let hell = 0, dunkel = 0;
  const lin = [], hellig = [];
  for (let i = 0; i < n; i++) {
    const r = daten[i * 4], g = daten[i * 4 + 1], b = daten[i * 4 + 2];
    const max = Math.max(r, g, b);
    if (max >= GRELL) { hell++; continue; }
    if (max <= SCHWARZ) { dunkel++; continue; }
    const p = [linear(r), linear(g), linear(b)];
    lin.push(p);
    hellig.push(0.2126729 * p[0] + 0.7151522 * p[1] + 0.072175 * p[2]);
  }
  let auswahl = lin;
  if (anteil < 1 && lin.length > 8) {
    const grenze = [...hellig].sort((x, y) => x - y)[Math.max(0, Math.ceil(lin.length * anteil) - 1)];
    auswahl = lin.filter((_, i) => hellig[i] <= grenze);
  }
  const summe = [0, 0, 0];
  for (const p of auswahl) { summe[0] += p[0]; summe[1] += p[1]; summe[2] += p[2]; }
  const m = auswahl.length ? summe.map((s) => s / auswahl.length) : [0, 0, 0];
  return messung(m, { n, gueltig: n ? lin.length / n : 0, anteilHell: n ? hell / n : 0, anteilDunkel: n ? dunkel / n : 0 });
}
function messung(lin, extra) {
  return { lin, rgb: lin.map(gamma), lab: labAusLinear(lin), Y: 0.2126729 * lin[0] + 0.7151522 * lin[1] + 0.072175 * lin[2], ...extra };
}
/** Messung aus einer einzigen Farbe (für Tests und Vorschauen). */
export const messungAusFarbe = (rgb) => messung(rgb.map(linear), { n: 1, gueltig: 1, anteilHell: 0, anteilDunkel: 0 });

/**
 * Ungeeignete Bedingungen einer einzelnen Messung.
 * @returns {string[]} Kennungen: 'zu-wenig', 'ueberbelichtet', 'zu-dunkel' (blockieren die Messung), 'spiegelung' (nur Hinweis)
 */
export function bedingungen(m) {
  const aus = [];
  if (m.anteilHell > 0.4 || (m.gueltig > 0 && m.lab.L > 98)) aus.push('ueberbelichtet');
  else if (m.anteilHell > 0.12) aus.push('spiegelung');
  if (m.anteilDunkel > 0.6 || (m.gueltig > 0 && m.lab.L < 15)) aus.push('zu-dunkel');
  if (m.gueltig < 0.2 && !aus.includes('ueberbelichtet') && !aus.includes('zu-dunkel')) aus.push('zu-wenig');
  return aus;
}
export const BLOCKIERT = new Set(['zu-wenig', 'ueberbelichtet', 'zu-dunkel']);

// ───────── Glätten, Trend ─────────
/** Exponentielle Glättung. */
export const glaetten = (alt, neu, alpha = 0.3) => (alt == null ? neu : alt + alpha * (neu - alt));

/**
 * Trend aus einer Zeitreihe [{ t (ms), stufe }]: Steigung per linearer Regression über das letzte Zeitfenster.
 * @returns {{ proMinute: number, punkte: number }}
 */
export function trend(reihe, { fenster = 90000 } = {}) {
  if (!reihe.length) return { proMinute: 0, punkte: 0 };
  const ende = reihe[reihe.length - 1].t;
  const p = reihe.filter((x) => x.t >= ende - fenster);
  if (p.length < 3 || p[p.length - 1].t - p[0].t < fenster / 6) return { proMinute: 0, punkte: p.length };
  const mt = p.reduce((s, x) => s + x.t, 0) / p.length, ms = p.reduce((s, x) => s + x.stufe, 0) / p.length;
  let oben = 0, unten = 0;
  for (const x of p) { oben += (x.t - mt) * (x.stufe - ms); unten += (x.t - mt) ** 2; }
  return { proMinute: unten ? (oben / unten) * 60000 : 0, punkte: p.length };
}
/** Geschätzte Minuten bis zur Schwelle – oder null, wenn kein verlässlicher Anstieg da ist. */
export function restzeit(stufe, schwelle, proMinute) {
  if (stufe >= schwelle) return 0;
  if (!(proMinute > 0.02)) return null;
  const m = (schwelle - stufe) / proMinute;
  return m > 120 ? null : m;
}

// ───────── Auslöser ─────────
/** Empfindlichkeit: wie früh gemeldet wird und wie lange ein Wert stabil sein muss. */
export const EMPFINDLICHKEIT = {
  ruhig: { name: 'Ruhig', text: 'meldet beim Ziel und lässt sich kaum von Schatten stören', vorlauf: 0, mindestMs: 12000, hysterese: 0.25 },
  normal: { name: 'Ausgewogen', text: 'meldet kurz vor dem Ziel', vorlauf: 0.15, mindestMs: 8000, hysterese: 0.2 },
  frueh: { name: 'Früh', text: 'meldet eine Spur früher, verzeiht aber weniger Störungen', vorlauf: 0.3, mindestMs: 5000, hysterese: 0.15 },
};
/** Ab welcher Stufe gemeldet wird. Bei Ziel 1 (soll weiß bleiben) meldet der Wächter, sobald Farbe kommt. */
export function schwelleFuer(ziel, empfindlichkeit = 'normal') {
  const e = EMPFINDLICHKEIT[empfindlichkeit] || EMPFINDLICHKEIT.normal;
  return ziel <= 1 ? 1.5 - e.vorlauf / 2 : ziel - e.vorlauf;
}

const SPRUNG_L = 9;            // so viele L*-Einheiten Unterschied zum geglätteten Wert gelten als Sprung
const SPRUNG_HALT_MS = 2500;   // bleibt ein Sprung so lange stabil …
const SPRUNG_HALT_N = 10;      // … und so viele Messungen lang, hat sich das Licht verändert (nicht nur ein Schatten)
const ZONE_N = 3;              // so viele Messungen muss das Ziel mindestens am Stück erreicht sein
const DUNKLER_TEIG_L = 52;     // roher Teig dunkler als das: Kamera taugt kaum

/**
 * Der Bräunungswächter als Zustandsautomat.
 *   const w = new Waechter({ ziel: 3, empfindlichkeit: 'normal' });
 *   w.start(t, messung) → { stufe, hinweise, geeignet, wartet? }   (wartet: Bild taugt noch nicht, Abgleich folgt beim ersten brauchbaren)
 *   w.schritt(t, messung) → { zustand: 'misst'|'stoerung'|'erreicht', stufe, roh, schwelle, abstand, neuErreicht, hinweise, trend, rest }
 * t in Millisekunden Backzeit (im Probelauf die Zeitraffer-Zeit). Störungsregeln verlangen eine Mindestzeit und eine
 * Mindestzahl an Messungen – so bleiben sie im Zeitraffer und in Echtzeit gleich streng.
 */
export class Waechter {
  constructor({ ziel = 3, empfindlichkeit = 'normal' } = {}) {
    this.ziel = ziel;
    this.einstellen(empfindlichkeit);
    this.verlauf = [];
    this.gestartet = false;
  }
  einstellen(empfindlichkeit) {
    this.empfindlichkeit = EMPFINDLICHKEIT[empfindlichkeit] ? empfindlichkeit : 'normal';
    this.regel = EMPFINDLICHKEIT[this.empfindlichkeit];
    this.schwelle = schwelleFuer(this.ziel, this.empfindlichkeit);
  }
  korrigieren(lin) { return lin.map((v, i) => v * this.k[i]); }

  /**
   * Merkt sich die Farbe des rohen Teigs und gleicht das Licht darauf ab. Taugt das Bild nicht (zu dunkel, überbelichtet,
   * kaum Gebäck), wartet der Wächter mit dem Abgleich auf die erste brauchbare Messung – sonst würde er auf ein
   * schwarzes Bild abgleichen und später rohen Teig für dunkelbraun halten. Rückgabe: wartet: true, solange nichts abgeglichen ist.
   */
  start(t, m) {
    const hinweise = bedingungen(m);
    Object.assign(this, {
      gestartet: true, abgeglichen: false, t0: t, glatt: 1, dunkel: false,
      sprung: null, zoneSeit: null, zoneN: 0, erreicht: false, letzterPunkt: -Infinity, verlauf: [],
    });
    if (hinweise.some((h) => BLOCKIERT.has(h))) return { stufe: 1, hinweise, geeignet: false, wartet: true };
    return this.abgleichen(t, m, hinweise);
  }
  abgleichen(t, m, hinweise) {
    this.k = REF_LIN.map((ref, i) => Math.max(0.4, Math.min(2.5, m.lin[i] > 1e-4 ? ref / m.lin[i] : 1)));
    const lab = labAusLinear(this.korrigieren(m.lin));
    const roh = stufeAusLab(lab).stufe;
    const absolut = stufeAusLab(m.lab).stufe;
    const dunkel = m.lab.L < DUNKLER_TEIG_L || absolut >= 3.2;
    if (dunkel) hinweise.push('dunkler-teig');
    Object.assign(this, {
      abgeglichen: true, dunkel, startLab: m.lab, glatt: roh, Lglatt: lab.L, linGlatt: this.korrigieren(m.lin),
      letzterPunkt: t - this.t0, verlauf: [{ t: t - this.t0, stufe: roh }],
    });
    return { stufe: roh, hinweise, geeignet: !dunkel && !hinweise.some((h) => BLOCKIERT.has(h)) };
  }

  schritt(t, m) {
    if (!this.gestartet) throw new Error('Erst start() aufrufen');
    const hinweise = bedingungen(m);
    if (!this.abgeglichen) {
      const ohne = { zustand: 'stoerung', stufe: 1, schwelle: this.schwelle, ziel: this.ziel, abstand: this.schwelle - 1, neuErreicht: false, hinweise, trend: { proMinute: 0, punkte: 0 }, rest: null };
      if (hinweise.some((h) => BLOCKIERT.has(h))) return ohne;
      this.abgleichen(t, m, hinweise);
      return { ...ohne, zustand: 'misst', stufe: this.glatt, abstand: this.schwelle - this.glatt, roh: this.glatt };
    }
    const ergebnis = (zustand, extra = {}) => {
      const tr = trend(this.verlauf);
      return {
        zustand, stufe: this.glatt, schwelle: this.schwelle, ziel: this.ziel, abstand: this.schwelle - this.glatt,
        neuErreicht: false, hinweise, trend: tr, rest: restzeit(this.glatt, this.schwelle, tr.proMinute), ...extra,
      };
    };
    if (hinweise.some((h) => BLOCKIERT.has(h))) { this.zoneSeit = null; this.zoneN = 0; return ergebnis('stoerung'); }

    let korr = this.korrigieren(m.lin);
    let lab = labAusLinear(korr);
    // Sprünge: Ein Schatten oder eine Hand kommt und geht; eine neue Belichtung bleibt.
    if (this.sprung) {
      this.sprung.n++;
      if (Math.abs(lab.L - this.Lglatt) < SPRUNG_L / 2) { this.sprung = null; hinweise.push('schatten'); }
      else if (Math.abs(lab.L - this.sprung.L) > 3) { Object.assign(this.sprung, { L: lab.L, seit: t, n: 0 }); hinweise.push('sprung'); return ergebnis('stoerung'); }
      else if (t - this.sprung.seit >= SPRUNG_HALT_MS && this.sprung.n >= SPRUNG_HALT_N) {
        this.k = this.linGlatt.map((v, i) => (m.lin[i] > 1e-4 ? v / m.lin[i] : this.k[i]));
        korr = this.korrigieren(m.lin); lab = labAusLinear(korr);
        this.sprung = null; hinweise.push('belichtung');
      } else { hinweise.push('sprung'); return ergebnis('stoerung'); }
    } else if (Math.abs(lab.L - this.Lglatt) > SPRUNG_L) {
      this.sprung = { seit: t, L: lab.L, n: 0 };
      this.zoneSeit = null; this.zoneN = 0;
      hinweise.push('sprung');
      return ergebnis('stoerung');
    }

    const { stufe: roh, abstand } = stufeAusLab(lab);
    if (abstand > 30) hinweise.push('keine-gebaeckfarbe');
    this.glatt = glaetten(this.glatt, roh);
    this.Lglatt = glaetten(this.Lglatt, lab.L);
    this.linGlatt = this.linGlatt.map((v, i) => glaetten(v, korr[i]));
    const bt = t - this.t0;
    if (bt - this.letzterPunkt >= 1000) { this.verlauf.push({ t: bt, stufe: this.glatt }); this.letzterPunkt = bt; }

    // Auslöser mit Hysterese und Mindestdauer
    let neuErreicht = false;
    const unten = this.schwelle - this.regel.hysterese;
    if (!this.erreicht) {
      if (this.glatt >= this.schwelle) {
        if (this.zoneSeit == null) this.zoneSeit = t;
        this.zoneN++;
        if (t - this.zoneSeit >= this.regel.mindestMs && this.zoneN >= ZONE_N) { this.erreicht = true; neuErreicht = true; }
      } else if (this.glatt < unten) { this.zoneSeit = null; this.zoneN = 0; }
    } else if (this.glatt < unten) { this.erreicht = false; this.zoneSeit = null; this.zoneN = 0; }
    return ergebnis(this.erreicht ? 'erreicht' : 'misst', { roh, farbabstand: abstand, neuErreicht });
  }
}

/** Vergleich einer Stufe mit dem Ziel eines Rezepts – für „Foto prüfen“. */
export function vergleich(stufe, ziel) {
  const d = stufe - ziel;
  if (Math.abs(d) < 0.35) return { art: 'passt', text: 'passt zur empfohlenen Bräunung' };
  if (d < 0) return { art: 'heller', text: d < -1 ? 'deutlich heller als empfohlen' : 'etwas heller als empfohlen' };
  return { art: 'dunkler', text: d > 1 ? 'deutlich dunkler als empfohlen' : 'etwas dunkler als empfohlen' };
}
