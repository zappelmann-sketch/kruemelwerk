// Erzeugt die Nachweise für die Abgabe aus den Sitzungsprotokollen von Claude Code:
//   abgabe/03-web-app/prompts.md   der erste Prompt des Nutzers, wörtlich
//   abgabe/03-web-app/kosten.md    Token-Verbrauch und rechnerische Kosten
//   docs/nachweis/protokoll.html    Kurzprotokoll (erster Prompt, Zahlen der Sitzung, Agenten) – über die Projektseite erreichbar
//   docs/nachweis/zahlen.json       dieselben Zahlen für die Projektseite (docs/projekt.html), dazu nur der erste Prompt
//
// Aufruf:  node tools/protokoll.mjs [--quelle <Ordner mit .jsonl>] [--ziel abgabe/03-web-app] [--web docs/nachweis]
// Ohne --quelle wird der Ordner von Claude Code zum aktuellen Projekt genommen (~/.claude/projects/<Projektpfad>).
//
// Datenschutz: E-Mail-Adressen, Benutzernamen in Pfaden und interne Systemhinweise werden entfernt.
// Abgedruckt wird nur der erste Prompt (Wunsch des Nutzers); alles Weitere geht nur als Zahl ein.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const args = process.argv.slice(2);
const arg = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const ROOT = process.cwd();
const ZIEL = path.resolve(ROOT, arg('ziel', 'abgabe/03-web-app'));
const WEB = path.resolve(ROOT, arg('web', 'docs/nachweis'));
// Nur Verbrauch messen, nichts schreiben: --nur-kosten, wahlweise für einen Zeitraum (--seit / --bis, ISO-Zeit).
const SEIT = arg('seit', null) ? new Date(arg('seit')) : null;
const BIS = arg('bis', null) ? new Date(arg('bis')) : null;
const NUR_KOSTEN = args.includes('--nur-kosten') || !!SEIT || !!BIS;

// US-Dollar je Million Token. Listenpreise der Anthropic-API (Stand der mit Claude Code gelieferten Preisliste: 03.11.2026).
const PREISE = {
  'claude-fable-5-2': { name: 'Claude Fable 5.2', in: 8, out: 40, read: 0.2, w5m: 10, w1h: 16 },
  'claude-opus-5-5': { name: 'Claude Opus 5.5', in: 4, out: 20, read: 0.2, w5m: 5, w1h: 8 },
  'claude-sonnet-5-5': { name: 'Claude Sonnet 5.5', in: 2, out: 10, read: 0.1, w5m: 2.5, w1h: 4 },
};

function findSource() {
  const given = arg('quelle', null);
  if (given) return path.resolve(given);
  const base = path.join(os.homedir(), '.claude', 'projects');
  const want = ROOT.replace(/[:\\/]/g, '-').toLowerCase();
  const hit = fs.existsSync(base) ? fs.readdirSync(base).find((d) => d.toLowerCase() === want) : null;
  if (!hit) throw new Error('Kein Protokollordner gefunden unter ' + base + ' (mit --quelle angeben)');
  return path.join(base, hit);
}

// ───────────── Bereinigen ─────────────
// Benutzernamen, wie sie in Texten und Pfaden stehen können: Anmeldename, Name des Benutzerordners und dessen Kurzform aus dem Temp-Pfad
const userNames = [...new Set([os.userInfo().username, path.basename(os.homedir()),
  ...[process.env.TEMP, process.env.TMP, os.tmpdir()].map((p) => (/[\\/]Users[\\/]+([^\\/]+)/i.exec(p || '') || [])[1])].filter((n) => n && n.length > 2))];
const userRe = userNames.length ? new RegExp(userNames.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi') : null;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function scrub(s) {
  let t = String(s ?? '')
    .replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, (m) => (/noreply\.github\.com$|^noreply@anthropic\.com$/i.test(m) ? m : '[E-Mail entfernt]'))
    .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"'`<>|)]+/gi, '$1…')
    .replace(/(\/[a-z]\/Users\/)[^/\s"'`<>|)]+/gi, '$1…');
  return userRe ? t.replace(userRe, '…') : t;
}
const projRe = new RegExp(ROOT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\\/g, '[\\\\/]') + '[\\\\/]?', 'gi');
const short = (p) => scrub(String(p ?? '').replace(projRe, '').replace(/^.*[\\/]scratchpad[\\/]?/i, '<Scratch>/')).replace(/\\/g, '/');
const clip = (s, n = 150) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const zeit = (ts) => new Date(ts).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const uhr = (ts) => new Date(ts).toLocaleTimeString('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit' });

function toolLine(b) {
  const i = b.input || {};
  switch (b.name) {
    case 'Read': return 'liest ' + short(i.file_path);
    case 'Write': return 'schreibt ' + short(i.file_path);
    case 'Edit': return 'ändert ' + short(i.file_path);
    case 'Glob': return 'sucht Dateien: ' + clip(i.pattern, 80);
    case 'Grep': return 'durchsucht nach: ' + clip(i.pattern, 80);
    case 'Bash': case 'PowerShell': return b.name + ': ' + clip(scrub(i.description || i.command), 140);
    case 'Agent': return `startet Agent „${i.name || i.subagent_type || ''}“: ${clip(i.description, 100)}`;
    case 'SendMessage': return `Nachricht an Agent „${i.to}“: ${clip(i.summary || i.message, 100)}`;
    case 'Skill': return 'lädt Skill ' + i.skill;
    case 'ToolSearch': return 'lädt Werkzeug: ' + clip(i.query, 80);
    default: return b.name;
  }
}

/** /init und andere Befehle kommen als <command-name>…</command-name><command-args>…</command-args>. */
function humanText(raw) {
  let t = String(raw ?? '');
  const name = /<command-name>([\s\S]*?)<\/command-name>/.exec(t);
  if (name) {
    const a = /<command-args>([\s\S]*?)<\/command-args>/.exec(t);
    t = name[1].trim() + (a && a[1].trim() ? ' ' + a[1].trim() : '');
  }
  return scrub(t).trim();
}
const textOf = (content) => (typeof content === 'string' ? content : (content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));

// ───────────── Einlesen ─────────────
function readLines(file) {
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    try { out.push(JSON.parse(line)); } catch { /* letzte Zeile kann gerade geschrieben werden */ }
  }
  return out;
}

/** Verbrauch je API-Antwort (eine Antwort steht mit mehreren Zeilen im Protokoll → je message.id nur einmal zählen). */
function collectUsage(entries, into) {
  const byId = new Map();
  for (const e of entries) {
    const m = e.type === 'assistant' && e.message;
    if (!m || !m.usage || !m.id) continue;
    if (SEIT || BIS) { const t = new Date(e.timestamp); if ((SEIT && t < SEIT) || (BIS && t >= BIS)) continue; }
    const old = byId.get(m.id);
    if (!old || (m.usage.output_tokens || 0) >= (old.usage.output_tokens || 0)) byId.set(m.id, { model: m.model, usage: m.usage });
  }
  for (const { model, usage: u } of byId.values()) {
    const k = model || 'unbekannt';
    const s = into[k] || (into[k] = { n: 0, in: 0, w5m: 0, w1h: 0, read: 0, out: 0 });
    const cc = u.cache_creation || {};
    const w1h = cc.ephemeral_1h_input_tokens || 0;
    const w5m = cc.ephemeral_5m_input_tokens != null ? cc.ephemeral_5m_input_tokens : Math.max(0, (u.cache_creation_input_tokens || 0) - w1h);
    s.n++; s.in += u.input_tokens || 0; s.w5m += w5m; s.w1h += w1h; s.read += u.cache_read_input_tokens || 0; s.out += u.output_tokens || 0;
  }
  return into;
}
const cost = (model, s) => { const p = PREISE[model]; return p ? (s.in * p.in + s.w5m * p.w5m + s.w1h * p.w1h + s.read * p.read + s.out * p.out) / 1e6 : null; };

function parseMain(entries) {
  const events = [];
  for (const e of entries) {
    if (e.isSidechain) continue;
    if (e.type === 'user') {
      if (e.isMeta) continue;
      if (e.isCompactSummary) { events.push({ kind: 'compact', ts: e.timestamp }); continue; }
      const c = e.message && e.message.content;
      const isToolResult = Array.isArray(c) && c.some((b) => b.type === 'tool_result');
      if (isToolResult) continue;
      const t = humanText(textOf(c));
      if (t && (!e.origin || e.origin.kind === 'human')) events.push({ kind: 'human', ts: e.timestamp, text: t });
    } else if (e.type === 'attachment' && e.attachment && e.attachment.type === 'queued_command') {
      const a = e.attachment;
      if (a.origin && a.origin.kind && a.origin.kind !== 'human') continue;
      const t = humanText(textOf(a.prompt));
      if (t && !t.startsWith('<task-notification')) events.push({ kind: 'human', ts: a.timestamp || e.timestamp, text: t, queued: true });
    } else if (e.type === 'assistant' && e.message) {
      for (const b of e.message.content || []) {
        if (b.type === 'text' && b.text.trim()) events.push({ kind: 'assistant', ts: e.timestamp, text: scrub(b.text).trim() });
        else if (b.type === 'tool_use') events.push({ kind: 'tool', ts: e.timestamp, text: toolLine(b), agent: b.name === 'Agent' ? b.input : null });
      }
    }
  }
  // doppelte Prompts (eingereiht und später zugestellt) nur einmal
  const seen = new Set();
  return events.filter((ev) => { if (ev.kind !== 'human') return true; const k = ev.text; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => new Date(a.ts) - new Date(b.ts));
}

function parseAgent(file) {
  const entries = readLines(file);
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch { /* ohne Metadaten */ }
  const events = [];
  let brief = '';
  for (const e of entries) {
    if (e.type === 'user') {
      const c = e.message && e.message.content;
      if (Array.isArray(c) && c.some((b) => b.type === 'tool_result')) continue;
      const t = scrub(textOf(c)).trim();
      if (!t) continue;
      if (!brief) brief = t; else events.push({ kind: 'lead', ts: e.timestamp, text: t });
    } else if (e.type === 'assistant' && e.message) {
      for (const b of e.message.content || []) {
        if (b.type === 'text' && b.text.trim()) events.push({ kind: 'assistant', ts: e.timestamp, text: scrub(b.text).trim() });
        else if (b.type === 'tool_use') events.push({ kind: 'tool', ts: e.timestamp, text: toolLine(b) });
      }
    }
  }
  const first = entries.find((e) => e.timestamp), last = [...entries].reverse().find((e) => e.timestamp);
  return { name: meta.name || path.basename(file, '.jsonl'), description: meta.description || '', brief, events, usage: collectUsage(entries, {}), from: first && first.timestamp, to: last && last.timestamp, tools: events.filter((x) => x.kind === 'tool').length };
}

// ───────────── Ausgabe ─────────────
/** Sehr kleines Markdown: Absätze, Listen, **fett**, `code`, Links, Codeblöcke. */
function md(text) {
  const blocks = [];
  let t = esc(text).replace(/```[^\n]*\n([\s\S]*?)```/g, (_, code) => { blocks.push(`<pre>${code}</pre>`); return `\u0000${blocks.length - 1}\u0000`; });
  t = t.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (_, label, url) => (/^https?:/.test(url) ? `<a href="${url}" rel="noopener">${label}</a>` : `<span class="ref">${label}</span>`));
  const out = [];
  let list = null;
  for (const line of t.split('\n')) {
    const li = /^\s*(?:[-*]|\d+\.)\s+(.*)$/.exec(line);
    if (li) { if (!list) { list = []; out.push(list); } list.push(li[1]); continue; }
    list = null;
    const h = /^#{1,4}\s+(.*)$/.exec(line);
    if (h) out.push(`<p class="h">${h[1]}</p>`);
    else if (line.trim()) out.push(`<p>${line}</p>`);
  }
  return out.map((x) => (Array.isArray(x) ? '<ul>' + x.map((i) => `<li>${i}</li>`).join('') + '</ul>' : x)).join('\n').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[+i]);
}
const num = (n) => Math.round(n).toLocaleString('de-DE');
const usd = (n) => (n == null ? '–' : n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $');

function main() {
  const src = findSource();
  const sessions = fs.readdirSync(src).filter((f) => f.endsWith('.jsonl')).map((f) => path.join(src, f));
  if (!sessions.length) throw new Error('Keine Sitzungsdateien in ' + src);
  let events = [];
  const usage = { Leitung: {} };
  const agents = [];
  for (const file of sessions) {
    const entries = readLines(file);
    events = events.concat(parseMain(entries));
    collectUsage(entries.filter((e) => !e.isSidechain), usage.Leitung);
    const sub = path.join(file.replace(/\.jsonl$/, ''), 'subagents');
    if (fs.existsSync(sub)) for (const f of fs.readdirSync(sub).filter((x) => x.endsWith('.jsonl'))) agents.push(parseAgent(path.join(sub, f)));
  }
  events.sort((a, b) => new Date(a.ts) - new Date(b.ts));
  agents.sort((a, b) => new Date(a.from) - new Date(b.from));
  // Zwei Agenten können denselben Namen tragen (erst Recherche, später Bau) – beide zählen, der spätere bekommt eine Nummer.
  const gesehen = {};
  for (const a of agents) {
    gesehen[a.name] = (gesehen[a.name] || 0) + 1;
    if (gesehen[a.name] > 1) a.name = `${a.name} ${gesehen[a.name]}`;
    usage['Agent „' + a.name + '“'] = a.usage;
  }
  if (NUR_KOSTEN) {
    let usdSum = 0, outSum = 0;
    const parts = [];
    for (const [who, models] of Object.entries(usage)) {
      let c = 0;
      for (const [model, s] of Object.entries(models)) { c += cost(model, s) || 0; outSum += s.out; }
      usdSum += c;
      parts.push(`${who.replace(/Agent „|“/g, '')} ${c.toFixed(1)}`);
    }
    console.log(`KOSTEN ${usdSum.toFixed(2)} USD · Ausgabe ${outSum} Token · ${parts.join(' · ')}`);
    return;
  }
  const prompts = events.filter((e) => e.kind === 'human');
  const first = events[0], last = events[events.length - 1];

  fs.mkdirSync(ZIEL, { recursive: true });
  fs.mkdirSync(WEB, { recursive: true });

  // ── prompts.md ── (Wunsch des Nutzers: nur der erste Prompt, mit dem alles begann)
  const p1 = prompts[0];
  const pm = ['# Der erste Prompt des Nutzers – wörtlich', '',
    'Automatisch aus dem Sitzungsprotokoll von Claude Code erzeugt (`node tools/protokoll.mjs`). Der Text ist unverändert,',
    'einschließlich Tippfehlern und Diktat-Eigenheiten. Entfernt wurden nur E-Mail-Adressen und Benutzernamen in Pfaden.', '',
    `Mit diesem Prompt hat am ${zeit(p1.ts)} Uhr alles angefangen. Bis ${zeit(last.ts)} Uhr kamen ${prompts.length - 1} weitere Eingaben dazu`,
    '(Nachträge und Wünsche); sie sind hier nicht abgedruckt.', '',
    `## Prompt · ${zeit(p1.ts)} Uhr`, '', ...p1.text.split('\n').map((l) => '> ' + l), ''];
  fs.writeFileSync(path.join(ZIEL, 'prompts.md'), pm.join('\n'), 'utf8');

  // ── Zweite KI: ChatGPT für die Rezeptbilder ──
  // Diese Zahlen stehen nicht in den Protokollen von Claude Code. Sie stammen aus den Auswertungen, die ChatGPT (Codex)
  // selbst aus seinem Sitzungsprotokoll erstellt hat: abgabe/03-web-app/ki-nachweis/chatgpt-plaetzchenbilder.md (erster
  // Auftrag, 14.12.2026) und chatgpt-plaetzchenbilder-2.md (zweiter Auftrag, Nacht zum 15.12.2026). Liegt zu einem
  // Auftrag keine Auswertung vor (gemessen: false), zählt der Nachweis dort nur die Bilder und sagt das dazu.
  const CHATGPT_ORDNER = 'https://github.com/zappelmann-sketch/kruemelwerk/blob/main/abgabe/03-web-app/ki-nachweis/';
  const CHATGPT_LAEUFE = [
    { name: 'Erster Auftrag', dativ: 'ersten Auftrag', wann: '14.12.2026', datei: 'chatgpt-plaetzchenbilder.md', gemessen: true, bilder: 19,
      auftraege: 1, anfragen: 81, modellanfragen: 46, bildaufrufe: 35, wiederholungen: 16,
      werkzeugaufrufe: 104, ausgabeToken: 3767, tokenGesamt: 3406699, tokenAusCache: 3263104, usdOhneBilder: 0.64 },
    { name: 'Zweiter Auftrag', dativ: 'zweiten Auftrag', wann: 'Nacht zum 15.12.2026', datei: 'chatgpt-plaetzchenbilder-2.md', gemessen: true, bilder: 42,
      auftraege: 1, anfragen: 158, modellanfragen: 75, bildaufrufe: 83, wiederholungen: 41,
      werkzeugaufrufe: 206, ausgabeToken: 3807, tokenGesamt: 16171810, tokenAusCache: 15869947, usdOhneBilder: 2.65 },
  ];
  const CG_FELDER = ['auftraege', 'anfragen', 'modellanfragen', 'bildaufrufe', 'wiederholungen', 'werkzeugaufrufe', 'ausgabeToken', 'tokenGesamt', 'tokenAusCache', 'usdOhneBilder'];
  const cgGemessen = CHATGPT_LAEUFE.filter((l) => l.gemessen);
  const cgOffen = CHATGPT_LAEUFE.filter((l) => !l.gemessen);
  const cgSumme = Object.fromEntries(CG_FELDER.map((f) => [f, cgGemessen.reduce((a, l) => a + l[f], 0)]));
  cgSumme.usdOhneBilder = Math.round(cgSumme.usdOhneBilder * 100) / 100;
  const CHATGPT = {
    quelle: 'Auswertungen von ChatGPT (Codex) aus dem eigenen Sitzungsprotokoll',
    modell: 'GPT-6.2 Sol', bildwerkzeug: 'in Codex eingebauter Bildgenerator (image_gen)',
    bilder: CHATGPT_LAEUFE.reduce((a, l) => a + l.bilder, 0), vollstaendig: cgOffen.length === 0,
    laeufe: CHATGPT_LAEUFE, summeGemessen: cgSumme,
  };
  // Eine Tabellenzeile je Kennzahl: je Auftrag eine Spalte, dazu die Summe (nur wenn alle Aufträge ausgewertet sind).
  const CG_ZEILEN = [
    ['Bilder', (l) => num(l.bilder), num(CHATGPT.bilder)],
    ['Arbeitsaufträge des Nutzers', 'auftraege'], ['Anfragen an die KI', 'anfragen'],
    ['davon an das Sprachmodell', 'modellanfragen'], ['davon an den Bildgenerator', 'bildaufrufe'],
    ['Wiederholte Bilder', 'wiederholungen'], ['Werkzeugaufrufe', 'werkzeugaufrufe'],
    ['Ausgabe (Token)', 'ausgabeToken'], ['Eingabe und Ausgabe zusammen (Token)', 'tokenGesamt'],
    ['davon aus dem Zwischenspeicher (Token)', 'tokenAusCache'], ['Rechnerische Kosten des Sprachmodells', 'usdOhneBilder', usd],
  ].map(([titel, f, fmt = num]) => (typeof f === 'function'
    ? [titel, ...CHATGPT_LAEUFE.map(f), fmt]
    : [titel, ...CHATGPT_LAEUFE.map((l) => (l.gemessen ? fmt(l[f]) : 'nicht ausgewertet')), CHATGPT.vollstaendig ? fmt(cgSumme[f]) : '–']));
  const cgAnzahl = ['', 'einem', 'zwei', 'drei', 'vier'][CHATGPT_LAEUFE.length] ?? num(CHATGPT_LAEUFE.length);
  const cgAuftraege = CHATGPT_LAEUFE.map((l) => `${num(l.bilder)} Bilder (${l.wann})`).join(' und ');
  // Warum es KI-Bilder sind: Beim ersten Auftrag fand sich kein freies Foto, beim zweiten wurde auf Wunsch des Nutzers nicht mehr gesucht.
  const cgGrund = `Für die ${num(CHATGPT_LAEUFE[0].bilder)} Sorten des ersten Auftrags gab es kein frei lizenziertes Foto ohne Menschen und Marken; `
    + `für die ${num(CHATGPT_LAEUFE[1].bilder)} Sorten des zweiten wurde auf Wunsch des Nutzers kein Foto mehr gesucht.`;
  const cgOffenSatz = cgOffen.length
    ? `Zum ${cgOffen.map((l) => l.dativ).join(' und zum ')} lag bei der Veröffentlichung noch keine Auswertung von ChatGPT vor; von ihm sind hier nur die Bilder gezählt.`
    : '';

  // ── kosten.md ──
  const rows = [], lines = [];
  let total = 0, known = true;
  const sum = { n: 0, in: 0, w5m: 0, w1h: 0, read: 0, out: 0 };
  for (const [who, models] of Object.entries(usage)) {
    for (const [model, s] of Object.entries(models)) {
      const c = cost(model, s);
      if (c == null) known = false; else total += c;
      for (const k of Object.keys(sum)) sum[k] += s[k];
      const name = PREISE[model] ? PREISE[model].name : model;
      lines.push({ wer: who, modell: name, anfragen: s.n, eingabe: s.in, cacheGeschrieben: s.w5m + s.w1h, cacheGelesen: s.read, ausgabe: s.out, usd: c == null ? null : Math.round(c * 100) / 100 });
      rows.push(`| ${who} | ${name} | ${num(s.n)} | ${num(s.in)} | ${num(s.w5m + s.w1h)} | ${num(s.read)} | ${num(s.out)} | ${usd(c)} |`);
    }
  }
  const km = ['# Verbrauch und rechnerische Kosten', '',
    'Automatisch aus den Sitzungsprotokollen von Claude Code erzeugt (`node tools/protokoll.mjs`).', '',
    `Zeitraum: ${zeit(first.ts)} bis ${zeit(last.ts)} Uhr`, '',
    '| Wer | Modell | Anfragen | Eingabe | Cache geschrieben | Cache gelesen | Ausgabe | Kosten |', '|---|---|---:|---:|---:|---:|---:|---:|', ...rows,
    `| **Summe** | | **${num(sum.n)}** | **${num(sum.in)}** | **${num(sum.w5m + sum.w1h)}** | **${num(sum.read)}** | **${num(sum.out)}** | **${usd(total)}**${known ? '' : ' (ohne Modelle ohne Preisangabe)'} |`, '',
    'Alle Zahlen sind Token. „Kosten“ ist der Listenpreis der Anthropic-API für genau diesen Verbrauch – gearbeitet wurde in Claude Code,',
    'abgerechnet wird dort über das Abo des Nutzers, nicht nach dieser Tabelle. Der Betrag zeigt, was dieselbe Arbeit über die API gekostet hätte.', '',
    'Preise je Million Token (US-Dollar, Stand der mit Claude Code gelieferten Preisliste vom 03.11.2026):', '',
    '| Modell | Eingabe | Ausgabe | Cache lesen | Cache schreiben (5 min) | Cache schreiben (1 h) |', '|---|---:|---:|---:|---:|---:|',
    ...Object.values(PREISE).map((p) => `| ${p.name} | ${p.in} | ${p.out} | ${p.read} | ${p.w5m} | ${p.w1h} |`), '',
    `## Zweite KI: ChatGPT für ${num(CHATGPT.bilder)} Rezeptbilder`, '',
    `Nicht in der Tabelle oben enthalten. ${num(CHATGPT.bilder)} Rezeptbilder hat ChatGPT (OpenAI, Desktop-App mit Codex)`,
    `nach Auftragsdateien von Claude erzeugt, in ${cgAnzahl} Aufträgen: ${cgAuftraege}.`,
    `${cgGrund} Die Zahlen stammen aus den Auswertungen,`,
    'die ChatGPT selbst aus seinem Sitzungsprotokoll erstellt hat: ' + cgGemessen.map((l) => `[ki-nachweis/${l.datei}](ki-nachweis/${l.datei})`).join(' und ') + '.',
    ...(cgOffenSatz ? [cgOffenSatz] : []), '',
    `| Kennzahl | ${CHATGPT_LAEUFE.map((l) => l.name).join(' | ')} | Zusammen |`, `|---|${'---:|'.repeat(CHATGPT_LAEUFE.length + 1)}`,
    ...CG_ZEILEN.map((z) => `| ${z.join(' | ')} |`), '',
    `Modell: ${CHATGPT.modell} für Steuerung und Bildprüfung, Bilder: ${CHATGPT.bildwerkzeug}. Je Auftrag ein Agent, keine Unteragenten.`,
    'Was die Aufrufe des Bildgenerators kosten, lässt sich aus dem Protokoll nicht berechnen; sie fehlen in den rechnerischen Kosten.', ''];
  fs.writeFileSync(path.join(ZIEL, 'kosten.md'), km.join('\n'), 'utf8');

  // ── protokoll.html ── (Kurzprotokoll: der erste Prompt, die Zahlen der ganzen Sitzung, die Agenten)
  const toolCount = events.filter((e) => e.kind === 'tool').length + agents.reduce((a, x) => a + x.tools, 0);
  const modelle = (u) => Object.keys(u).filter((m) => PREISE[m]).map((m) => PREISE[m].name.replace('Claude ', '')).join(', ') || '–';
  const jeModell = {};
  for (const a of agents) for (const m of Object.keys(a.usage)) if (PREISE[m]) jeModell[PREISE[m].name] = (jeModell[PREISE[m].name] || 0) + 1;
  const modellSatz = Object.entries(jeModell).map(([n, z]) => `${z} mit ${n}`).join(', ');
  // Was das Protokoll allein nicht zeigt: Ergebnisse, die der Nutzer verworfen hat
  const ANMERKUNG = { zeichner: 'vom Nutzer abgelehnt und verworfen – er will nur realistische Bilder' };
  const aufgabe = (a) => a.description + (ANMERKUNG[a.name] ? ` – ${ANMERKUNG[a.name]}` : '');
  const agentRows = agents.map((a) => `<tr><th scope="row">${esc(a.name)}</th><td>${esc(aufgabe(a))}</td><td>${modelle(a.usage)}</td><td class="z">${zeit(a.from)} – ${uhr(a.to)}</td><td class="r">${num(a.tools)}</td></tr>`).join('\n');
  const html = `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>KI-Nachweis – Krümelwerk</title>
<meta name="description" content="So ist Krümelwerk entstanden: der erste Prompt im Wortlaut, die Zahlen der Sitzung und die Agenten.">
<link rel="icon" href="../bilder/icon.svg" type="image/svg+xml">
<style>
@font-face{font-family:"Fraunces";src:url("../fonts/fraunces-latin-opsz-normal.woff2") format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Inter";src:url("../fonts/inter-latin-wght-normal.woff2") format("woff2");font-weight:100 900;font-display:swap}
:root{color-scheme:light;--grund:#faf5ea;--flaeche:#fffdf8;--linie:#e4d7bf;--tinte:#23180f;--tinte-2:#5a4838;--tanne:#14503f;--tanne-tief:#0c3329;--auf-tanne:#fdf8ee;--gold:#f3d98a;--gold-tief:#7d5a0c;--gold-hauch:#f8ecc9}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--grund);color:var(--tinte);font:1rem/1.6 "Inter",system-ui,-apple-system,"Segoe UI",sans-serif}
header.kopf{background:linear-gradient(160deg,var(--tanne),var(--tanne-tief));color:var(--auf-tanne)}
.innen{max-width:62rem;margin:0 auto;padding:1.5rem 1rem}
main.innen{padding-bottom:4rem}
nav{display:flex;gap:.5rem 1.5rem;flex-wrap:wrap;margin-bottom:1.5rem}
nav a{color:var(--auf-tanne);display:inline-flex;align-items:center;min-height:2.75rem;font-weight:600}
.ober{margin:0;font-size:.82rem;letter-spacing:.12em;text-transform:uppercase;color:var(--gold);font-weight:700}
h1{font:600 clamp(1.7rem,4.5vw,2.6rem)/1.15 "Fraunces",Georgia,serif;margin:.3rem 0 .8rem}
h2{font:600 1.5rem/1.2 "Fraunces",Georgia,serif;margin:2.5rem 0 .6rem;color:var(--tanne-tief)}
.kopf .lead{color:var(--auf-tanne);max-width:48rem;margin:.6rem 0 0}
.lead{color:var(--tinte-2);max-width:48rem}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(10rem,1fr));gap:.75rem;margin:1.5rem 0 0;padding:0;list-style:none}
.stats li{background:var(--flaeche);border:1px solid var(--linie);border-radius:14px;padding:.7rem 1rem;color:var(--tinte-2);font-size:.9rem}
.stats b{display:block;font:600 1.45rem/1.2 "Fraunces",Georgia,serif;color:var(--tanne-tief);font-variant-numeric:tabular-nums}
.stats li.breit{grid-column:1/-1}.stats li.breit b{font-size:1.15rem}
.msg{background:var(--flaeche);border:1px solid var(--linie);border-left:.4rem solid var(--tanne);border-radius:14px;padding:1rem 1.2rem;margin:.8rem 0;overflow-wrap:anywhere}
.msg header{display:flex;gap:.8rem;align-items:baseline;flex-wrap:wrap;font-size:.88rem;color:var(--tinte-2);margin-bottom:.3rem}
.msg header b{color:var(--tanne-tief)}
.msg p{margin:.6rem 0}.msg ul{margin:.5rem 0;padding-left:1.3rem}
code{font-family:ui-monospace,Consolas,monospace;font-size:.9em;background:var(--gold-hauch);border-radius:5px;padding:.05em .3em}
a{color:var(--tanne);text-underline-offset:.15em}a:hover{color:var(--tanne-tief)}
:focus-visible{outline:3px solid var(--tanne-tief);outline-offset:3px;box-shadow:0 0 0 6px #f3c95f;border-radius:4px}
.kopf :focus-visible{outline-color:var(--auf-tanne);box-shadow:none}
.tablewrap{overflow-x:auto;background:var(--flaeche);border:1px solid var(--linie);border-radius:14px;padding:.3rem .9rem}
table{border-collapse:collapse;width:100%;font-size:.95rem}
th,td{text-align:left;padding:.55rem .6rem;border-bottom:1px solid var(--linie);vertical-align:top}
thead th{color:var(--tinte-2);font-weight:600;font-size:.88rem}tbody th{font-weight:700}
tbody tr:last-child>*{border-bottom:0}.r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.z{white-space:nowrap;color:var(--tinte-2)}
footer{border-top:1px solid var(--linie);color:var(--tinte-2);font-size:.9rem}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--grund:#15110d;--flaeche:#1f1913;--linie:#3b3024;--tinte:#f4ecdf;--tinte-2:#cdbfa9;--tanne:#8fd1b5;--tanne-tief:#b9e6d2;--gold-hauch:#3a2f14}
header.kopf{background:linear-gradient(160deg,#14503f,#0c3329)}.kopf :focus-visible{outline-color:#fdf8ee}.msg{border-left-color:#8fd1b5}}
@media print{header.kopf{background:none;color:#000}nav{display:none}.kopf .lead,.ober{color:#000}}
</style></head><body>
<header class="kopf"><div class="innen">
<nav aria-label="Krümelwerk"><a href="../index.html">Zur App</a><a href="../projekt.html">Zur Projektseite</a></nav>
<p class="ober">Ship It Adventure · Aufgabe 3 „Web-App, Thema Kochen und Backen an Weihnachten“</p>
<h1>KI-Nachweis: So ist Krümelwerk entstanden</h1>
<p class="lead">Die App wurde mit Claude Code gebaut: Claude Fable 5.2 als Leitung, dazu ${agents.length} Agenten (${modellSatz}).
${num(CHATGPT.bilder)} Rezeptbilder hat ChatGPT erzeugt; dazu gibt es unten einen eigenen Abschnitt.
Unten steht der erste Prompt des Nutzers im Wortlaut; mit ihm hat alles angefangen. Die Zahlen fassen die ganze Arbeit zusammen.</p>
</div></header>
<main class="innen">
<ul class="stats"><li><b>${prompts.length}</b>Eingaben des Nutzers</li><li><b>${num(sum.n)}</b>Anfragen an die KI</li><li><b>${num(toolCount)}</b>Werkzeugaufrufe</li><li><b>${agents.length}</b>Agenten</li><li><b>${num(sum.out)}</b>Token geschrieben</li><li class="breit"><b>${zeit(first.ts)} – ${zeit(last.ts)} Uhr</b>Zeitraum</li></ul>
<h2>Der erste Prompt</h2>
<article class="msg"><header><b>Nutzer</b><time datetime="${p1.ts}">${zeit(p1.ts)} Uhr</time></header>${md(p1.text)}</article>
<p class="lead">Der Prompt wurde eingesprochen und steht unverändert da, mit allen Eigenheiten der Spracherkennung („Cloud“ meint Claude). Im Prompt heißt es noch, die KI solle allein bauen; in einem Nachtrag wenige Minuten später hat der Nutzer Agenten erlaubt, höchstens vier gleichzeitig. Wie es danach weiterging, steht auf der <a href="../projekt.html#entstehung">Projektseite</a>.</p>
<h2>Die Agenten</h2>
<p class="lead">Die Leitung hat ${agents.length} Agenten mit je einem eigenen Auftrag gestartet, nie mehr als vier gleichzeitig: für Recherche, Rezepte und Lektorat, für einzelne Ansichten und zuletzt für das Code-Review.</p>
<div class="tablewrap" tabindex="0" role="region" aria-label="Tabelle der Agenten"><table><thead><tr><th scope="col">Agent</th><th scope="col">Aufgabe</th><th scope="col">Modell</th><th scope="col">Zeitraum</th><th scope="col" class="r">Werkzeugaufrufe</th></tr></thead><tbody>
${agentRows}
</tbody></table></div>
<h2>Zweite KI: ChatGPT für ${num(CHATGPT.bilder)} Rezeptbilder</h2>
<p class="lead">${num(CHATGPT.bilder)} Rezeptbilder der App sind mit KI erzeugt. ${cgGrund} Claude hat dafür Auftragsdateien mit einem Bildprompt je Sorte geschrieben; der Nutzer hat sie der ChatGPT-Desktop-App (Codex) von OpenAI übergeben, in ${cgAnzahl} Aufträgen: ${cgAuftraege}. In der App tragen diese Bilder das Kennzeichen „KI-Bild“. Die Zahlen hat ChatGPT selbst aus seinem Sitzungsprotokoll ausgewertet; in den Zahlen oben sind sie nicht enthalten.${cgOffenSatz ? ' ' + cgOffenSatz : ''}</p>
<ul class="stats"><li><b>${num(CHATGPT.bilder)}</b>Rezeptbilder</li><li><b>${num(CHATGPT_LAEUFE.length)}</b>Arbeitsaufträge des Nutzers</li>${CHATGPT.vollstaendig ? `<li><b>${num(cgSumme.anfragen)}</b>Anfragen an die KI</li><li><b>${num(cgSumme.werkzeugaufrufe)}</b>Werkzeugaufrufe</li><li><b>${num(cgSumme.ausgabeToken)}</b>Token geschrieben</li><li class="breit"><b>${num(cgSumme.bildaufrufe)} Bildaufrufe</b>${num(CHATGPT.bilder)} Bilder und ${num(cgSumme.wiederholungen)} Wiederholungen</li>` : ''}</ul>
<div class="tablewrap" tabindex="0" role="region" aria-label="Tabelle der Aufträge an ChatGPT"><table><thead><tr><th scope="col">Kennzahl</th>${CHATGPT_LAEUFE.map((l) => `<th scope="col" class="r">${l.name}</th>`).join('')}<th scope="col" class="r">Zusammen</th></tr></thead><tbody>
${CG_ZEILEN.map((z) => `<tr><th scope="row">${z[0]}</th>${z.slice(1).map((w) => `<td class="r">${w}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></div>
<p class="lead">Modell: ${CHATGPT.modell} für Steuerung und Bildprüfung, die Bilder mit dem ${CHATGPT.bildwerkzeug.replace('eingebauter', 'eingebauten')}. Je Auftrag ein Agent, keine Unteragenten. Was die Aufrufe des Bildgenerators kosten, lässt sich aus dem Protokoll nicht berechnen; sie fehlen in den rechnerischen Kosten. Die Auswertungen im Wortlaut liegen im Repository: ${cgGemessen.map((l) => `<a href="${CHATGPT_ORDNER}${l.datei}">${l.name}</a>`).join(', ')}.</p>
</main>
<footer><div class="innen">Automatisch erzeugt mit <code>tools/protokoll.mjs</code> aus den Sitzungsprotokollen von Claude Code. Entfernt wurden nur E-Mail-Adressen und Benutzernamen in Pfaden. Der Abschnitt zu ChatGPT beruht auf dessen eigenen Auswertungen. Verbrauch und rechnerische Kosten stehen in <a href="https://github.com/zappelmann-sketch/kruemelwerk/blob/main/abgabe/03-web-app/kosten.md">kosten.md</a>.</div></footer>
</body></html>`;
  fs.writeFileSync(path.join(WEB, 'protokoll.html'), html, 'utf8');

  // ── zahlen.json (für die Projektseite) ──
  const zahlen = {
    erzeugt: new Date().toISOString(), von: first.ts, bis: last.ts, zeitraum: `${zeit(first.ts)} bis ${zeit(last.ts)} Uhr`,
    // Die Projektseite zeigt nur den ersten Prompt (Wunsch des Nutzers); gezählt werden trotzdem alle.
    promptAnzahl: prompts.length,
    prompts: prompts.slice(0, 1).map((p, i) => ({ nr: i + 1, zeit: zeit(p.ts), nachgereicht: !!p.queued, text: p.text })),
    anfragen: sum.n, werkzeugaufrufe: toolCount, antworten: events.filter((e) => e.kind === 'assistant').length,
    agenten: agents.map((a) => ({ name: a.name, aufgabe: aufgabe(a), werkzeugaufrufe: a.tools })),
    token: { eingabe: sum.in, cacheGeschrieben: sum.w5m + sum.w1h, cacheGelesen: sum.read, ausgabe: sum.out },
    kosten: { usd: Math.round(total * 100) / 100, vollstaendig: known, zeilen: lines },
    chatgpt: CHATGPT,
  };
  fs.writeFileSync(path.join(WEB, 'zahlen.json'), JSON.stringify(zahlen, null, 1), 'utf8');

  console.log(`Prompts: ${prompts.length} · Ereignisse: ${events.length} · Agenten: ${agents.length} · Werkzeugaufrufe: ${toolCount}`);
  console.log(`Summe: ${num(sum.out)} Token Ausgabe, rechnerisch ${usd(total)}${known ? '' : ' (Modelle ohne Preis nicht eingerechnet)'}`);
  console.log('Geschrieben nach ' + path.relative(ROOT, ZIEL) + ' und ' + path.relative(ROOT, WEB));
}

main();
