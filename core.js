/* Pure chart logic: no page access here. */
const TYPES = {title:'Title',artist:'Artist',year:'Year',verse:'Verse',pre:'Pre-chorus',chorus:'Chorus',bridge:'Bridge',intro:'Intro',solo:'Solo',outro:'Outro',tag:'Tag',note:'Comment',tab:'Fret-number lines','':'No label'};
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const newDoc = () => ({id:uid(),title:'',artist:'',year:'',okey:'',key:'',fav:'',bpm:'',extra:[],shapes:{},blocks:[]});
const mkLine = t => ({t, b:[], m:[]});
const clone = o => JSON.parse(JSON.stringify(o));

/* ---- chords ---- */
const CH = /^\(?[A-G](#|b)?(maj|min|m|M|dim|aug|sus|add|no|\+|°|ø|\d|[#b](?=\d)|-(?=\d|$)|\((?=[^)]*\)))*\)*(\/[A-G](#|b)?)?\)?$/;
const isChord = s => CH.test(s) || /^N\.?C\.?$/i.test(s);
const isNote = s => /^[A-G](#|b)?\d?$/.test(s);
const toks = v => v.trim().split(/\s+/).filter(Boolean);
function kind(v) {
  const t = toks(v);
  if (!t.length) return 'empty';
  if (t.length === 1 && isChord(t[0])) return 'chord';
  if (t.length > 1 && t.every(isNote)) return 'notes';
  return 'text';
}
function tidy(v) {
  return toks(v.replace(/♭/g, 'b').replace(/♯/g, '#')).map(t => {
    if (/^n\.?c\.?$/i.test(t)) return 'N.C.';
    const u = t.replace(/^(\(?)([a-g])/, (_, p, c) => p + c.toUpperCase()).replace(/\/([a-g])/, (_, c) => '/' + c.toUpperCase());
    return isChord(u) || isNote(u) ? u : t;
  }).join(' ');
}
const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FLAT = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const pc = n => ({C:0,D:2,E:4,F:5,G:7,A:9,B:11}[n[0]] + (n[1] === '#' ? 1 : n[1] === 'b' ? 11 : 0)) % 12;
const KEYRE = /^([A-G](?:#|b)?)\s*(m|min|minor)?/;
const flatKey = k => { const m = KEYRE.exec(k || ''); return !!m && (m[2] ? ['D','G','C','F','Bb','Eb','Ab'] : ['F','Bb','Eb','Ab','Db','Gb','Cb']).includes(m[1]); };
const PREF = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'], PREFM = ['C','C#','D','Eb','E','F','F#','G','G#','A','Bb','B'];
const firstKey = k => (KEYRE.exec(k || '') || [''])[0].replace(/\s*(min|minor)$/, 'm');
function stepsTo(from, to) { const a = KEYRE.exec(from || ''), b = KEYRE.exec(to || ''); if (!a || !b) return null; const n = (pc(b[1]) - pc(a[1]) + 12) % 12; return n > 6 ? n - 12 : n; }
function moveKey(k, n) {
  const m = KEYRE.exec(k || ''); if (!m) return k;
  return (m[2] ? PREFM : PREF)[(pc(m[1]) + n + 120) % 12] + (m[2] ? 'm' : '');
}
function moveChord(v, n, flat, key) {
  const km = KEYRE.exec(key || ''), root = km && !km[2] ? pc(km[1]) : -1; /* borrowed b3, b6, b7 are spelled flat in a sharp major key */
  return v.split(/(\s+)/).map(t => !(isChord(t) || isNote(t)) || /^N/.test(t) ? t :
    t.replace(/(^\(?|\/)([A-G](?:#|b)?)/g, (_, p, r) => { const to = (pc(r) + n + 120) % 12; return p + (flat || (root >= 0 && p !== '/' && [3,8,10].includes((to - root + 12) % 12)) ? FLAT : SHARP)[to]; })).join('');
}
function transpose(d, n, target) {
  const to = target || moveKey(d.key, n), flat = d.key ? flatKey(to) : false;
  for (const b of d.blocks) for (const l of b.lines) for (const m of l.m) if (!(d.shapes && d.shapes[m.v]) && (kind(m.v) !== 'text' || toks(m.v).every(isChord))) m.v = moveChord(m.v, n, flat, to);
  d.key = to;
}
function keyChords(k) {
  const m = KEYRE.exec(k || ''); if (!m) return [];
  const f = flatKey(k), r = pc(m[1]), at = (s, q) => (f ? FLAT : SHARP)[(r + s) % 12] + q;
  return m[2] ? [at(0,'m'),at(3,''),at(5,'m'),at(7,'m'),at(7,'7'),at(8,''),at(10,'')] : [at(0,''),at(2,'m'),at(4,'m'),at(5,''),at(7,''),at(9,'m'),at(10,'')];
}

/* ---- note names -> six-line guitar tab, standard tuning, low on the neck ---- */
function notesToTab(v) {
  const open = [64,59,55,50,45,40], names = ['e','B','G','D','A','E'];
  const rows = names.map(n => n + '|-'); let prev = null;
  for (const t of toks(v)) {
    const m = /^([A-G](?:#|b)?)(\d)?$/.exec(t), p = pc(m[1]); let n;
    if (m[2]) { n = 12 * (+m[2] + 1) + pc(m[1][0]) + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0); }
    else if (prev === null) { n = 40; while (n % 12 !== p) n++; }
    else { n = prev - 5; while (((n % 12) + 12) % 12 !== p) n++; }
    while (n < 40) n += 12; while (n > 80) n -= 12;
    prev = n;
    let s = open.findIndex(o => n - o >= 0 && n - o <= 4); if (s < 0) s = 0;
    const fret = String(n - open[s]);
    rows.forEach((_, i) => rows[i] += (i === s ? fret : '-'.repeat(fret.length)) + '-');
  }
  return rows.map(r => r + '|');
}

/* ---- section names ---- */
const SEC = /^[\[({]?\s*(verse|pre-?\s?chorus|chorus|refrain|ref\.?|bridge|middle 8|intro|outro|ending|coda|solo|instrumental|interlude|break|hook|tag)\b\.?\s*(\d+|[a-d])?\s*(\(?x\s?\d\)?)?\s*(:[^\])}]*)?[\])}]?\s*:?\s*$/i;
function secOf(s) {
  const m = SEC.exec(s.trim()); if (!m) return null;
  const w = m[1].toLowerCase();
  const type = /^pre/.test(w) ? 'pre' : /^(chorus|refrain|ref|hook)/.test(w) ? 'chorus' : /^(bridge|middle)/.test(w) ? 'bridge' : w === 'intro' ? 'intro' :
    /^(outro|ending|coda)/.test(w) ? 'outro' : /^(solo|instr|inter|break)/.test(w) ? 'solo' : w === 'tag' ? 'tag' : 'verse';
  const clean = s.trim().replace(/^[\[({]+|[\])}]+\s*:?$/g, '').replace(/:.*$/, '').trim();
  const plain = new RegExp('^' + TYPES[type] + '(\\s*\\d+)?$', 'i').test(clean);
  return {type, label: plain ? '' : clean};
}
function labels(d) {
  const n = {}, seen = {};
  for (const b of d.blocks) if (b.type === 'verse' && !b.label) n.verse = (n.verse || 0) + 1;
  return d.blocks.map(b => {
    if (b.label) return b.label;
    if (!b.type || b.type === 'tab') return '';
    if (b.type === 'verse' && n.verse > 1) { seen.verse = (seen.verse || 0) + 1; return 'Verse ' + seen.verse; }
    return TYPES[b.type];
  });
}

/* ---- reading dumped text ---- */
const isTabLine = s => /^\s*(?:[A-Ga-g][#b]?)?\s*[|:]?[-\dhpbrsxX\/\\~|()\s.]+\|?\s*(x\d)?$/.test(s) && (s.match(/-/g) || []).length >= 5;
function isChordLine(s) { const t = toks(s.replace(/[|–—]/g, ' ')); return t.length > 0 && t.every(isChord); }
function inline(s) {
  const l = mkLine(''); let last = 0;
  s.replace(/\[([^\]]*)\]/g, (all, v, at) => { l.t += s.slice(last, at); last = at + all.length; v = v.replace(/^\*/, '').trim(); if (v) l.m.push({i:l.t.length, v}); });
  l.t += s.slice(last); return l;
}
function trimLine(l) {
  const lead = l.t.length - l.t.trimStart().length;
  l.t = l.t.trim(); const n = l.t.length;
  l.m.forEach(m => m.i = Math.max(0, Math.min(n, m.i - lead))); l.b = l.b.map(i => i - lead).filter(i => i >= 0 && i < n);
  return l;
}
function chordOnly(vs) { const l = mkLine(''); vs.forEach(v => { l.m.push({i:l.t.length, v}); l.t += '    '; }); return l; }
function parseDump(text) {
  const d = newDoc(); let junk = 0, cur = null, beats = null, boxes = null, tabOn = false, skipTab = false;
  const src = text.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\t/g, '    ').split('\n');
  const add = (l, type = '') => { if (!cur) d.blocks.push(cur = {type, label:'', lines:[]}); if (beats) { l.b = beats.filter(i => i < l.t.length); beats = null; } if (boxes) { boxes.forEach(i => { if (l.m[i]) l.m[i].x = 1; }); boxes = null; } cur.lines.push(l); };
  let lastText = src.length - 1; while (lastText > 0 && !src[lastText].trim()) lastText--;
  for (let i = 0; i < src.length; i++) {
    let s = src[i].trimEnd();
    if (/^\s*\d+ Contributors?\b.*$/i.test(s) || /^\s*You might also like\s*$/i.test(s) || /^\s*See .+ LiveGet tickets/i.test(s)) { junk++; continue; }
    if (i === lastText && /\d*Embed$/.test(s)) { s = s.replace(/\d*Embed$/, '').trimEnd(); junk++; }
    const dir = /^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i.exec(s);
    if (dir) {
      const k = dir[1].toLowerCase(), v = dir[2] || '', f = {title:'title',t:'title',artist:'artist',subtitle:'artist',st:'artist',year:'year',key:'key',x_original_key:'okey',tempo:'bpm'}[k];
      if (f) d[f] = v;
      else if (k === 'x_my_key') d.fav = v;
      else if (k === 'x_boxes') boxes = v.split(/\s+/).map(Number).filter(Number.isInteger);
      else if (k === 'x_tab') skipTab = true;
      else if (k === 'x_shape') { const m = /^(.*?)\s*=\s*([x\d, |]+)$/.exec(v); if (m) d.shapes[m[1]] = m[2].split('|').map(c => c.trim().split(',').map(f => f.trim() === 'x' ? -1 : +f)).filter(c => c.length === 6); }
      else if (k === 'x_downbeats') beats = v.split(/\s+/).map(Number).filter(Number.isInteger);
      else if (k === 'comment' || k === 'c') { const sec = secOf(v); if (sec) d.blocks.push(cur = {...sec, lines:[]}); else add({...mkLine(v), c:1}); }
      else if (/^(start_of_tab|sot)$/.test(k)) { tabOn = true; if (!skipTab) d.blocks.push(cur = {type:'tab', label:'', lines:[]}); }
      else if (/^(end_of_tab|eot)$/.test(k)) { tabOn = false; if (!skipTab) cur = null; skipTab = false; }
      else if (/^(start_of_|so[cvb]$)/.test(k)) { const w = {soc:'chorus',sov:'verse',sob:'bridge'}[k] || k.slice(9); d.blocks.push(cur = {...(secOf(v || w) || {type:'', label:v || w}), lines:[]}); }
      else if (/^(end_of_|eo[cvb]$)/.test(k)) cur = null;
      else d.extra.push(s.trim());
      continue;
    }
    if (tabOn) { if (!skipTab) cur.lines.push(mkLine(s)); continue; }
    if (!s.trim()) { cur = null; continue; }
    const sec = secOf(s);
    if (sec) { d.blocks.push(cur = {...sec, lines:[]}); continue; }
    if (isTabLine(s)) { if (!cur || cur.type !== 'tab') d.blocks.push(cur = {type:'tab', label:'', lines:[]}); cur.lines.push(mkLine(s)); continue; }
    if (cur && cur.type === 'tab') cur = null;
    if (isChordLine(s)) {
      const nx = (src[i + 1] || '').trimEnd();
      if (nx.trim() && !isChordLine(nx) && !secOf(nx) && !isTabLine(nx) && !/^\s*[\[{]/.test(nx)) {
        const l = mkLine(nx);
        for (const m of s.matchAll(/[^\s|–—]+/g)) {
          let c = m.index; if (c > l.t.length) l.t = l.t.padEnd(c);
          if (c > 0 && /\S/.test(l.t[c] || ' ') && c > 1 && /\s/.test(l.t[c - 2]) && /\S/.test(l.t[c - 1])) c--; /* one column off a word start */
          l.m.push({i:c, v:m[0]});
        }
        i++; add(trimLine(l)); 
      } else add(chordOnly(toks(s.replace(/[|–—]/g, ' '))));
      continue;
    }
    const l = inline(s);
    if (!l.t.trim() && l.m.length) add(chordOnly(l.m.map(m => m.v)));
    else add(trimLine(l));
  }
  if (!d.key) d.key = d.fav;
  return {doc:d, junk};
}

/* ---- writing the chart file ---- */
function toChordPro(d) {
  const o = [], put = (k, v) => v && o.push(`{${k}: ${v}}`), lb = labels(d);
  put('title', d.title); put('artist', d.artist); put('year', d.year); put('key', d.key); put('x_original_key', d.okey); put('x_my_key', d.fav); put('tempo', d.bpm);
  o.push(...(d.extra || []));
  usedNames(d).forEach(v => { const s = d.shapes && d.shapes[v]; if (s) put('x_shape', v + ' = ' + s.map(c => c.map(f => f < 0 ? 'x' : f).join(',')).join(' | ')); });
  d.blocks.forEach((b, n) => {
    o.push('');
    if (b.type === 'tab') { if (b.label) put('comment', b.label); o.push('{start_of_tab}', ...b.lines.map(l => l.t), '{end_of_tab}'); return; }
    put('comment', lb[n]);
    for (const l of b.lines) {
      if (l.c) { put('comment', l.t); continue; }
      for (const m of l.m) { const t = markTab(d, m); if (t) o.push('{x_tab}', '{start_of_tab}', ...t, '{end_of_tab}'); }
      if (l.b.length) put('x_downbeats', l.b.join(' '));
      const bx = l.m.filter(m => m.v).map((m, i) => m.x ? i : -1).filter(i => i >= 0); if (bx.length) put('x_boxes', bx.join(' '));
      let s = '', at = 0;
      for (const m of l.m) if (m.v) { s += l.t.slice(at, m.i) + '[' + (kind(m.v) === 'chord' || splitChord(m.v) ? '' : '*') + m.v + ']'; at = m.i; }
      o.push((s + l.t.slice(at)).trimEnd());
    }
  });
  return o.join('\n').trim() + '\n';
}

/* ---- edits ---- */
function slice(l, a, z) {
  const end = z >= l.t.length;
  return trimLine({...(l.c ? {c:1} : {}), t:l.t.slice(a, z), b:l.b.filter(i => i >= a && i < z).map(i => i - a), m:l.m.filter(m => m.i >= a && (m.i < z || (end && m.i === z))).map(m => ({...m, i:m.i - a}))});
}
function retext(l, nt) {
  const o = l.t; let p = 0, s = 0;
  while (p < o.length && p < nt.length && o[p] === nt[p]) p++;
  while (s < o.length - p && s < nt.length - p && o[o.length - 1 - s] === nt[nt.length - 1 - s]) s++;
  const df = nt.length - o.length, end = o.length - s;
  l.m.forEach(m => { if (m.i >= end) m.i += df; else if (m.i > p) m.i = Math.min(m.i, nt.length - s); });
  l.b = [...new Set(l.b.map(i => i < p ? i : i >= end ? i + df : i < nt.length - s ? i : -1).filter(i => i >= 0 && /\S/.test(nt[i] || ' ')))];
  l.t = nt;
}
function flat(d) { const r = []; d.blocks.forEach((b, bi) => b.lines.forEach((l, li) => r.push({b, bi, l, li}))); return r; }
/* a, z: {n: flat line number, c: character}. z.c is exclusive. */
function wordSnap(t, a, z) {
  while (a < z && /\s/.test(t[a])) a++; while (z > a && /\s/.test(t[z - 1])) z--;
  while (a > 0 && /\S/.test(t[a - 1])) a--; while (z < t.length && /\S/.test(t[z])) z++;
  return [a, z];
}
function setHeader(d, field, a, z) {
  const f = flat(d), got = [];
  for (let n = a.n; n <= z.n; n++) {
    const l = f[n].l, [p, q] = wordSnap(l.t, n === a.n ? a.c : 0, n === z.n ? z.c : l.t.length);
    got.push(l.t.slice(p, q));
    const rest = (l.t.slice(0, p) + ' ' + l.t.slice(q)).trim();
    if (/^[\s\-–—,.:;()|/"“”]*(by)?[\s\-–—,.:;()|/"“”]*$/i.test(rest)) l.gone = 1;
    else { const cut = l.t.slice(0, p) + l.t.slice(q); retext(l, cut); trimLine(l); const nt = l.t.replace(/\s*[-–—,(|/]+\s*$/, '').replace(/^\s*[-–—,)|/]+\s*/, '').replace(/\s*\(\s*\)/, ''); retext(l, nt); }
  }
  let v = got.join(' ').replace(/^[\s\-–—,("“]+|[\s\-–—,)"”]+$/g, '');
  if (field === 'artist') v = v.replace(/^by\s+/i, '');
  d[field] = v;
  sweep(d);
}
function sweep(d) { d.blocks.forEach(b => { const had = b.lines.length; b.lines = b.lines.filter(l => !l.gone); if (had && !b.lines.length) b.gone = 1; }); d.blocks = d.blocks.filter(b => !b.gone); }
function setSection(d, type, a, z) {
  const all = flat(d).slice(a.n, z.n + 1);
  if (type === 'note' && (a.n < z.n || (a.c === 0 && z.c >= all[0].l.t.length))) { all.forEach(x => { x.l.c = 1; x.l.m = []; x.l.b = []; }); return; }
  if (type !== 'note' && all.every(x => x.l.c)) all.forEach(x => delete x.l.c);
  const f = flat(d); let first = a.n, last = z.n;
  if (a.n === z.n) {
    const {b, li, l} = f[a.n], [p, q] = wordSnap(l.t, a.c, z.c);
    const parts = [slice(l, 0, p), slice(l, p, q), slice(l, q, l.t.length)];
    if (q === l.t.length) parts[2].t = '';
    b.lines.splice(li, 1, ...parts.filter((x, k) => k === 1 || x.t));
    if (parts[0].t) first = last = a.n + 1;
    if (type === 'note') { Object.assign(flat(d)[first].l, {c:1, m:[], b:[]}); return; }
  }
  const g = flat(d), nb = {type, label:'', lines:g.slice(first, last + 1).map(x => x.l)}, out = []; let n = 0, placed = false;
  for (const b of d.blocks) {
    if (!b.lines.length) { out.push(b); continue; }
    const from = n, to = n + b.lines.length - 1; n = to + 1;
    if (to < first || from > last) { out.push(b); continue; }
    const pre = b.lines.slice(0, Math.max(0, first - from)), post = b.lines.slice(last - from + 1);
    if (pre.length) out.push({...b, lines:pre});
    if (!placed) { out.push(nb); placed = true; }
    if (post.length) out.push({...b, label: pre.length ? '' : b.label, type: pre.length ? '' : b.type, lines:post});
  }
  d.blocks = out;
}
function delLines(d, a, z) { flat(d).forEach((x, n) => { if (n >= a.n && n <= z.n) x.l.gone = 1; }); sweep(d); }

/* Copy marker places + chords (or downbeats) onto another line, word by word. */
function words(t) { return [...t.matchAll(/\S+/g)].map(m => [m.index, m.index + m[0].length]); }
function mapPos(src, dst, i) {
  if (i >= src.trimEnd().length) return dst.length;
  const a = words(src), b = words(dst); if (!b.length) return Math.min(i, dst.length);
  let w = a.findIndex(x => i < x[1]); if (w < 0) return dst.length;
  const off = Math.max(0, i - a[w][0]); let k = w;
  if (k >= b.length) k = b.length - 1;
  return Math.min(b[k][0] + off, b[k][1] - 1);
}
function copyWork(from, to, what) {
  from.lines.forEach((s, k) => {
    const l = to.lines[k]; if (!l) return;
    if (what === 'm') { l.m = []; for (const m of s.m) { const i = mapPos(s.t, l.t, m.i); if (!l.m.some(x => x.i === i)) l.m.push({...m, i}); } l.m.sort((x, y) => x.i - y.i); }
    else l.b = [...new Set(s.b.map(i => mapPos(s.t, l.t, i)).filter(i => i < l.t.length))].sort((x, y) => x - y);
  });
}
const fileBase = d => ([d.title || 'Untitled', d.artist, d.year].filter(Boolean).join(' - ')).replace(/[\\/:*?"<>|]/g, '');
