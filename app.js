{
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RAW = `Amazing Grace - John Newton - 1779
Amazing grace, how sweet the sound
That saved a wretch like me
I once was lost, but now am found
Was blind, but now I see
'Twas grace that taught my heart to fear
And grace my fears relieved
How precious did that grace appear
The hour I first believed`;
const GREEN = `{title: Greensleeves}
{artist: Traditional}
{year: 1580}
{key: Am}
{x_my_key: Am}
{comment: Verse}
{x_downbeats: 1 10 19 25}
A[Am]las, my [C]love, you [G]do me [Em]wrong
To [Am]cast me off dis[E]courteously
For [Am]I have [C]loved you [G]well and [Em]long
De[Am]lighting [E]in your [Am]company

{comment: Chorus}
[C]Greensleeves was [G]all my [Em]joy
[Am]Greensleeves was my de[E]light
[C]Greensleeves was my [G]heart of [Em]gold
And [Am]who but my [E]Lady [Am]Greensleeves`;
const SAMPLE = `{title: Amazing Grace}
{artist: John Newton}
{year: 1779}
{key: G}
{x_my_key: G}
{tempo: 80}
{comment: Verse 1}
{x_downbeats: 1 8 19 29}
{x_boxes: 0 1 2}
[G]Amazing grace, how [C]sweet the [G]sound
That saved a wretch like [D]me
I [G]once was lost, but [C]now am [G]found
Was [Em]blind, but [D]now I [G]see

{comment: Slower, just piano}
{comment: Verse 2}
[G]'Twas grace that [C]taught my heart to [G]fear
And grace my fears re[D]lieved
How [G]precious did that [C]grace ap[G]pear
The [Em]hour I [D]first be[G]lieved
{comment: Repeat verse 1 to end}`;
let doc, tool = 'form', undo = [], redo = [], sel = null, cur = {n:0, i:0}, am = null, dirty = false;
const view = {chords:true, tab:true, shapes:false, beats:true, parts:true, fit:true};
let store = null, downloads = null, charts = {}, noStore = false, mineShapes = {}, place = null;
const ls = {get(k) { try { return JSON.parse(localStorage.getItem('chartinator:' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('chartinator:' + k, JSON.stringify(v)); return true; } catch { return false; } }};

function toast(t) { (document.querySelector('dialog[open]') || document.body).append($('toast')); $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => $('toast').hidden = true, 4500); }
function act(fn) { undo.push(JSON.stringify(doc)); if (undo.length > 200) undo.shift(); redo = []; fn(); touch(); render(); }
function touch() { dirty = true; doc.updated = Date.now(); ls.set('open', doc); ls.set('unsaved', doc.id); $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; saved('Saving…'); clearTimeout(touch.t); touch.t = setTimeout(save, 900); }
function step(from, to) { if (!from.length) return; to.push(JSON.stringify(doc)); doc = JSON.parse(from.pop()); sel = am = null; touch(); render(); }
function saved(t) { $('saved').textContent = t; }

/* ---- saving: one write at a time ---- */
let busy = false;
async function save() {
  if (busy || !dirty) return;
  if (!store) { if (noStore) { charts[doc.id] = clone(doc); dirty = false; window.CHART.onlist?.(); saved(ls.set('charts', charts) ? 'Saved in this browser only' : 'Not saved: this browser is blocking storage'); } return; }
  busy = true; dirty = false; const d = clone(doc);
  try { await store.doc(d.id).set({title:d.title, artist:d.artist, updated:d.updated, body:JSON.stringify(d)}); charts[d.id] = d; if (!dirty) { ls.set('unsaved', ''); saved('Saved'); } }
  catch (e) { if (doc.id === d.id) dirty = true; saved(e && e.code === 'quota_exceeded' ? 'Not saved: storage is full. Delete some charts.' : 'Not saved yet. Your work is kept in this browser and will try again.'); clearTimeout(touch.t); touch.t = setTimeout(save, 15000); }
  busy = false; if (dirty && !touch.w) { touch.w = setTimeout(() => { touch.w = 0; save(); }, 900); }
}
async function saveShapes(change) {
  const next = clone(mineShapes); change(next);
  try { if (store) await store.doc('_shapes').set({title:'', updated:Date.now(), body:JSON.stringify(next)}); else if (!noStore || !ls.set('shapes', next)) throw 0; mineShapes = next; return true; }
  catch { toast('That tab is on this chart, but it didn’t save to My tabs. Try again in a moment.'); return false; }
}
async function flush() { clearTimeout(touch.t); for (let k = 0; k < 40 && busy; k++) await new Promise(r => setTimeout(r, 100)); await save(); return !dirty; }
async function boot() {
  const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
  use('downloads').then(d => { downloads = d; if (tool === 'done') panel(); });
  const [db, user] = await Promise.all([use('db'), use('user')]);
  const id = db && user ? await user.id() : null;
  if (!id) { noStore = true; charts = ls.get('charts') || {}; mineShapes = ls.get('shapes') || {}; if (dirty) save(); list(); window.CHART.onlist?.(); return; }
  store = db.collection('data/users/' + id);
  const late = setTimeout(() => saved('Can’t reach your saved charts yet'), 10000);
  store.onSnapshot(s => {
    if (!s.metadata.fromCache) { clearTimeout(late); if (/reach/.test($('saved').textContent)) saved(''); }
    const next = {}, got = {};
    s.docs.forEach(x => { try { const v = JSON.parse(x.data().body); if (x.id === '_shapes') mineShapes = v; else if (x.id[0] === '_') got[x.id] = v; else next[x.id] = v; } catch {} });
    charts = next; list(); window.CHART.onlist?.(); if (!s.metadata.fromCache) for (const k in extras) extras[k](k === '*' ? got : got[k]);
    const r = charts[doc.id];
    if (r && !dirty && !busy && (r.updated || 0) > (doc.updated || 0) && !document.activeElement?.closest('#song,#fields')) { doc = clone(r); undo = []; redo = []; ls.set('open', doc); render(); }
  }, () => { clearTimeout(late); saved('Saving stopped. Reload the page to reconnect; your work is kept in this browser.'); });
  if (dirty) {
    try { const r = await store.doc(doc.id).get(); if (r.exists && (r.data().updated || 0) > (doc.updated || 0)) { doc.id = uid(); doc.title += ' (other copy)'; ls.set('open', doc); ls.set('unsaved', doc.id); render(); } } catch {}
    save();
  }
}
async function open(d, note) {
  if (dirty && !(await flush())) { toast('This chart isn’t saved yet, so I’m keeping it open.'); return false; }
  doc = d; undo = []; redo = []; sel = am = null; cur = {n:0, i:0}; ls.set('open', doc); $('undo').disabled = $('redo').disabled = true; if (note) toast(note); return true;
}

/* ---- library ---- */
function list() {
  const q = $('find').value.toLowerCase(), all = Object.values(charts).filter(d => (d.title + ' ' + d.artist).toLowerCase().includes(q)).sort((a, b) => (a.title || 'zz').localeCompare(b.title || 'zz'));
  $('list').innerHTML = all.map(d => `<li><button data-open="${esc(d.id)}"><b>${esc(d.title || 'Untitled')}</b>${d.artist ? ' · ' + esc(d.artist) : ''}</button><button data-pdf="${esc(d.id)}" aria-label="Save ${esc(d.title || 'Untitled')} as PDF">PDF</button><button data-del="${esc(d.id)}">Delete</button></li>`).join('') || `<li class="empty">${q ? 'No chart matches that.' : 'No charts yet. Paste some lyrics to start one.'}</li>`;
}
$('list').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.open) { if (await open(clone(charts[b.dataset.open]))) { $('lib').close(); setTool('form'); } return; }
  if (b.dataset.pdf) return pdf(clone(charts[b.dataset.pdf]));
  if (b.textContent !== 'Really delete?') { b.textContent = 'Really delete?'; return; }
  const id = b.dataset.del;
  try { if (store) await store.doc(id).delete(); delete charts[id]; if (!store) ls.set('charts', charts); if (doc.id === id) { dirty = false; clearTimeout(touch.t); doc = newDoc(); undo = []; redo = []; ls.set('open', doc); render(); } list(); } catch { toast('That didn’t delete. Try again.'); }
};
$('find').oninput = list;
$('mine').onclick = () => { list(); $('lib').showModal(); };
$('new').onclick = () => { $('dump').showModal(); $('dumptext').focus(); };
document.querySelectorAll('[data-x]').forEach(b => b.onclick = () => b.closest('dialog').close());
$('dumpgo').onclick = async () => {
  const t = $('dumptext').value; if (!t.trim()) { toast('Paste some lyrics first.'); return; }
  if (window.SHOP?.stop()) return;
  const {doc:d, junk} = parseDump(t);
  if (!await open(d)) return;
  $('dumptext').value = ''; $('dump').close(); touch(); setTool('form');
  toast(junk ? `Took out ${junk} line${junk > 1 ? 's' : ''} of website clutter.` : 'Ready. Highlight a part and say what it is.');
};
$('help').onclick = () => { $('guide').showModal(); $('guide').scrollTop = 0; };
const example = async (t, tl, note) => { if (await open(parseDump(t).doc)) { $('guide').close(); setTool(tl); toast(note); } };
$('tryit').onclick = () => example(RAW, 'form', 'Start by highlighting “Amazing Grace” at the top, then click Title.');
$('green').onclick = () => example(GREEN, 'done', 'Greensleeves, with a verse, a chorus and minor chords.');
$('seeit').onclick = () => example(SAMPLE, 'done', 'This is the finished example. Click any tool to see how it was made.');
$('undo').onclick = () => step(undo, redo); $('redo').onclick = () => step(redo, undo);

/* ---- drawing ---- */
function lineHTML(l, n) {
  if (l.c) return tool === 'form' ? `<input class="wd cm" data-n="${n}" value="${esc(l.t)}" aria-label="Comment" placeholder="Type a comment, like Repeat Chorus">` : `<div class="cm">${esc(l.t)}</div>`;
  const mk = l.m.map((m, k) => ({...m, k})), at = {}; mk.forEach(m => (at[m.i] = at[m.i] || []).push(m));
  const M = i => (at[i] || []).map(m => tool === 'done' && over[m.k] ? over[m.k] : tool === 'chord' ? `<input class="mk${m.v ? '' : ' e'}" data-n="${n}" data-k="${m.k}" value="${esc(m.v)}" style="width:${wid(m.v)}" aria-label="Chord or notes" autocomplete="off" autocapitalize="off" spellcheck="false">${over[m.k] || ''}` : tool === 'done' && !view.chords ? '' : m.v ? `<sup>${esc(m.v)}</sup>` : tool === 'done' ? '' : '<sup class="e">▾</sup>').join('');
  const beats = tool !== 'done' || view.beats, C = i => `<i data-i="${i}" class="${beats && l.b.includes(i) ? 'd' : ''}">${esc(l.t[i])}</i>`;
  let h = ''; const over = {};
  if (tool === 'chord' || (tool === 'done' && view.chords && view.tab)) l.m.forEach((m, k) => { const f = boxOf(doc, m); if (f) over[k] = `<span class="bx">${tool === 'done' ? `<sup>${esc(m.v)}</sup>` : ''}${diagramSVG(f)}</span>`; });
  for (const w of l.t.matchAll(/\s+|\S+/g)) { let s = ''; for (let i = w.index; i < w.index + w[0].length; i++) s += M(i) + C(i); h += /\s/.test(w[0][0]) ? s : `<span class="w">${s}</span>`; }
  const g = tool === 'done' ? (view.chords && view.tab ? l.m : []) : tool === 'chord' ? l.m : [], tabs = g.map(m => markTab(doc, m)).filter(Boolean).map(t => `<div class="gt">${esc(t.join('\n'))}</div>`).join('');
  return tabs + `<div class="ln" data-n="${n}">${h}${M(l.t.length)}<i data-i="${l.t.length}">\u200b</i></div>`;
}
const wid = v => Math.max(2, v.length + 1) * 0.62 + 0.7 + 'em';
function headText() { return [doc.title, [doc.artist, doc.year].filter(Boolean).join(' · '), [doc.okey && 'Recorded in ' + doc.okey, doc.fav && 'Favorite key ' + doc.fav, doc.key && doc.key !== doc.fav && 'Chords in ' + doc.key, doc.bpm && doc.bpm + ' BPM'].filter(Boolean).join(' · ')]; }
const FIELDS = [['title','Title'],['artist','Artist'],['year','Release year'],['bpm','Tempo (BPM)'],['okey','Recorded key(s)'],['fav','Favorite key'],['key','Key the chords are in']];
$('fields').innerHTML = FIELDS.map(([k, t]) => `<label>${t}<input id="f-${k}" autocomplete="off"></label>`).join('');
const tidyKeys = v => v.split(/\s*(?:[,\/&]|\band\b)\s*/).filter(Boolean).map(tidy).join(', ');
$('fields').onchange = e => { const k = e.target.id.slice(2), v = e.target.value.trim(); act(() => { doc[k] = k === 'okey' ? tidyKeys(v) : k === 'fav' || k === 'key' ? tidy(v) : v; if (k === 'fav' && !doc.key) doc.key = doc.fav; }); };
function songHTML() {
  const lb = labels(doc); let n = 0;
  return doc.blocks.map((b, bi) => {
    const lines = b.lines.map((l, li) => tool === 'words' ? `<input class="wd" data-n="${n++}" value="${esc(l.t)}" aria-label="Line of lyrics">` : lineHTML(l, n++)).join('');
    let top = lb[bi] ? `<span>${esc(lb[bi])}</span>` : '';
    if (tool === 'form') top = `<button class="nm" data-blk="${bi}">${esc(lb[bi] || (b.type ? TYPES[b.type] : 'No label yet'))}</button>`;
    if (tool === 'done' && !view.parts && b.lines.length) top = '';
    const what = tool === 'chord' ? 'm' : tool === 'phrase' ? 'b' : '';
    if (what && b.type && b.type !== 'tab' && b.lines.some(l => l[what].length) && doc.blocks.some((o, k) => k !== bi && o.type === b.type && o.lines.length)) top += `<button data-copy="${bi}">Copy ${what === 'm' ? 'chords' : 'downbeats'} to every ${esc(TYPES[b.type].toLowerCase())}</button>`;
    return `<section class="k ${b.type}${sel && sel.blk === bi ? ' on' : ''}">${top ? `<div class="lb">${top}</div>` : ''}${lines}</section>`;
  }).join('');
}
let drawing = false;
function render() { drawing = true; try { draw(); } finally { drawing = false; } }
function draw() {
  document.body.className = tool;
  document.querySelectorAll('#tools button').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === tool));
  $('fields').hidden = tool !== 'form'; $('head').hidden = tool === 'form';
  FIELDS.forEach(([k]) => $('f-' + k).value = doc[k] || '');
  const h = headText(); $('head').innerHTML = `<b>${esc(h[0] || 'Untitled')}</b><span>${esc(h[1])}</span><span>${esc(h[2])}</span>`;
  $('song').innerHTML = songHTML() || '<p class="empty">Nothing here yet. Press Paste lyrics to start a chart.</p>';
  if (tool === 'done' && view.chords && view.shapes) { const c = chordShapes(doc); if (c.length) $('song').insertAdjacentHTML('afterbegin', `<div class="dg">${c.map(([v, s]) => `<figure><figcaption>${esc(v)}</figcaption>${diagramSVG(s[0])}</figure>`).join('')}</div>`); }
  hidePop();
  if (tool === 'phrase' || tool === 'chord') { $('song').tabIndex = 0; caret(); } else $('song').removeAttribute('tabindex');
  panel();
}
function setTool(t) { tool = t; sel = am = place = null; render(); }
$('tools').onclick = e => { const b = e.target.closest('button'); if (b) { document.activeElement?.blur(); setTool(b.dataset.t); } };

function panel() { buttons(); $('hint').replaceChildren(...$('panel').querySelectorAll('p')); }
function buttons() {
  const B = (a, t, x = '') => `<button data-a="${a}" ${x}>${esc(t)}</button>`, P = $('panel');
  if (tool === 'form') P.innerHTML = '<p>Highlight some words, then click what they are. Click a section’s name to pick the whole section. Comment is for instructions like Repeat Chorus.</p>' + Object.entries(TYPES).map(([k, t]) => B('type:' + k, k === 'note' ? 'Turn into comment' : t)).join('') + '<span class="gap"></span>' + B('com', 'Type a comment') + B('dup', 'Repeat below') + B('del', 'Delete');
  if (tool === 'phrase') P.innerHTML = '<p>Click the letters where the downbeats land. Click again to clear one. They turn into underlines on the finished chart.</p>' + B('clearb', 'Clear all downbeats');
  if (tool === 'words') P.innerHTML = '<p>Type to fix a line. Enter splits a line, Backspace at the start joins it to the one above. Chords and downbeats stay with their words.</p>';
  if (tool === 'chord') {
    const f = flat(doc), m = am && f[am.n]?.l.m[am.k], used = [...new Set(flat(doc).flatMap(x => x.l.m.map(m => m.v)).filter(v => kind(v) === 'chord'))], ch = [...new Set([...keyChords(doc.key), ...used])].slice(0, 16);
    P.innerHTML = '<p>Click where each chord goes to drop a marker. Then press Tab and type a chord: its variations pop up with their guitar tab. Put guitar tab here adds it right beside the chord. Tab or Enter jumps to the next marker. For a run of notes, type them with spaces, like G A Bb B.</p>' +
      B('fill', 'Fill in markers') + B('left', '◂', 'aria-label="Move marker left"' + (m ? '' : ' disabled')) + B('right', '▸', 'aria-label="Move marker right"' + (m ? '' : ' disabled')) + B('rm', 'Remove marker', m ? '' : 'disabled') + B('box', m && m.x ? 'Take guitar tab off' : 'Put guitar tab here', m && (m.x || shapeOf(doc, m.v) || kind(m.v) === 'notes') ? '' : 'disabled') + B('allbox', f.some(x => x.l.m.some(m => m.x)) ? 'Take all guitar tab off' : 'Guitar tab at every chord') + B('build', 'Build your own guitar tab') +
      '<span class="gap"></span>' + (ch.length ? ch.map(c => B('put:' + c, c)).join('') : '');
  }
  if (tool === 'done') P.innerHTML = '<p>This is what prints. Turn chords off for a words-only sheet.</p>' + [['chords','Chords'],['shapes','Guitar tab at top'],['tab','Guitar tab in the words'],['beats','Downbeats'],['parts','Part names'],['fit','Fit PDF to one page']].map(([k, t]) => B('v:' + k, t, `aria-pressed="${view[k]}"`)).join('') +
    '<span class="gap"></span>' + B('tr:-1', 'Key −', 'aria-label="Down a half step"') + B('tr:1', 'Key +', 'aria-label="Up a half step"') + (firstKey(doc.fav) && firstKey(doc.fav) !== doc.key ? B('to:fav', 'To favorite, ' + firstKey(doc.fav)) : '') + (firstKey(doc.okey) && firstKey(doc.okey) !== doc.key ? B('to:okey', 'To recorded, ' + firstKey(doc.okey)) : '') + '<span class="gap"></span>' + B('pdf', 'Save as PDF', 'class="save"') + (downloads ? B('file', 'Save chart file') : '') + B('copy', 'Copy chart');
}
$('panel').onpointerdown = e => { if (e.target.closest('button')) e.preventDefault(); };
$('panel').onmousedown = e => { if (e.target.closest('button')) e.preventDefault(); };
$('panel').onclick = e => {
  const b = e.target.closest('button'); if (!b) return; const [a, v] = b.dataset.a.split(/:(.*)/s), f = flat(doc);
  if (a === 'type') return applyType(v);
  if (a === 'dup' || a === 'del') return blockAct(a);
  if (a === 'clearb') return act(() => f.forEach(x => x.l.b = []));
  if (a === 'v') { view[v] = !view[v]; ls.set('view', view); return render(); }
  if (a === 'com') return addComment();
  if (a === 'tr' || a === 'to') { const n = a === 'tr' ? +v : stepsTo(doc.key, firstKey(doc[v])); if (n === null) return toast('Fill in the key the chords are in first, in the Forminator.'); act(() => transpose(doc, n, a === 'to' ? firstKey(doc[v]) : '')); if (usedNames(doc).some(x => doc.shapes?.[x])) toast('Chords moved. Tabs you built yourself stay as you made them, so check those.'); return; }
  if (a === 'build') return openBuilder(am && mkEl(am)?.value || '');
  if (a === 'pdf') return pdf(); if (a === 'file') return give(fileBase(doc) + '.chordpro.txt', toChordPro(doc));
  if (a === 'copy') return navigator.clipboard.writeText(toChordPro(doc)).then(() => toast('Chart copied, chords and all.'), () => toast('This browser wouldn’t let me copy.'));
  /* chord tool */
  if (a === 'fill') return firstEmpty();
  if (a === 'put') { if (!am) firstEmpty(); const i = am && mkEl(am); if (!i) return; i.value = v; commit(i); return jump(i, 1); }
  if (a === 'allbox') { const on = !f.some(x => x.l.m.some(m => m.x)); if (on && !chordShapes(doc).length) return toast('Fill in some chords first.'); return act(() => f.forEach(x => x.l.m.forEach(m => { if (on && shapeOf(doc, m.v)?.length === 1) m.x = 1; else delete m.x; }))); }
  if (!am) return; commit(mkEl(am)); const l = f[am.n].l, m = l.m[am.k];
  if (a === 'box') act(() => { if (m.x) delete m.x; else m.x = 1; });
  if (a === 'rm') { act(() => l.m.splice(am.k, 1)); am = null; return panel(); }
  if (a === 'left' || a === 'right') { const to = m.i + (a === 'left' ? -1 : 1); if (to < 0 || to > l.t.length || l.m.some(x => x.i === to)) return; act(() => m.i = to); }
  mkEl(am)?.focus();
};

/* ---- Forminator ---- */
document.addEventListener('selectionchange', () => {
  if (tool !== 'form') return; const s = getSelection(); if (!s.rangeCount || s.isCollapsed || !$('song').contains(s.anchorNode)) return;
  const r = s.getRangeAt(0), hit = [...$('song').querySelectorAll('.ln i')].filter(i => r.comparePoint(i.firstChild, 0) === 0 && r.comparePoint(i.firstChild, 1) === 0 && i.textContent !== '\u200b');
  if (!hit.length) return; const P = i => ({n:+i.closest('.ln').dataset.n, c:+i.dataset.i}), a = P(hit[0]), z = P(hit[hit.length - 1]);
  sel = {a, z:{n:z.n, c:z.c + 1}}; $('song').querySelectorAll('.k.on').forEach(k => k.classList.remove('on'));
});
$('song').addEventListener('pointerdown', e => { if (tool === 'form') { const ln = e.target.closest('[data-n]'); place = ln ? +ln.dataset.n : null; sel = null; $('song').querySelectorAll('.k.on').forEach(k => k.classList.remove('on')); } });
function pickBlock(bi) { getSelection().removeAllRanges(); sel = {blk:bi}; render(); }
function span() {
  if (sel?.blk === undefined) return sel; const f = flat(doc), n = f.findIndex(x => x.bi === sel.blk), c = doc.blocks[sel.blk].lines.length;
  return c ? {a:{n, c:0}, z:{n:n + c - 1, c:f[n + c - 1].l.t.length}} : null;
}
function applyType(t) {
  if (!sel) return toast('Highlight some words first, then click ' + TYPES[t] + '.');
  const s = span(), bi = sel.blk; sel = null; getSelection().removeAllRanges();
  if (['title','artist','year'].includes(t)) { if (s) act(() => setHeader(doc, t, s.a, s.z)); return; }
  act(() => { if (bi !== undefined) { doc.blocks[bi].type = t; doc.blocks[bi].label = ''; } else setSection(doc, t, s.a, s.z); });
}
function addComment() {
  const s = span(), f = flat(doc), line = {t:'', b:[], m:[], c:1}, bi = sel?.blk, n = s && bi === undefined ? s.z.n : place; sel = null; getSelection().removeAllRanges();
  act(() => { if (bi !== undefined) doc.blocks.splice(bi + 1, 0, {type:'', label:'', lines:[line]}); else if (n !== null && f[n]) f[n].b.lines.splice(f[n].li + 1, 0, line); else doc.blocks.push({type:'', label:'', lines:[line]}); });
  const at = flat(doc).findIndex(x => x.l === line), i = $('song').querySelector(`.cm[data-n="${at}"]`); i?.focus(); i?.scrollIntoView({block:'center'}); toast('Type the comment, then press Enter.');
}
function blockAct(a) {
  if (!sel) return toast('Highlight some lines or click a section’s name first.');
  const s = span(), bi = sel.blk ?? flat(doc)[s.a.n].bi, one = sel.blk !== undefined; sel = null; getSelection().removeAllRanges();
  act(() => { if (a === 'dup') doc.blocks.splice(bi + 1, 0, clone(doc.blocks[bi])); else if (one) doc.blocks.splice(bi, 1); else delLines(doc, s.a, s.z); });
}

/* ---- Phrasinator and Chordinator share a cursor ---- */
function caret() { $('song').querySelectorAll('i.cur').forEach(i => i.classList.remove('cur')); if (document.activeElement?.classList.contains('mk')) return; $('song').querySelector(`.ln[data-n="${cur.n}"] i[data-i="${cur.i}"]`)?.classList.add('cur'); }
function nearest(e) {
  const ln = e.target.closest?.('.ln'); if (!ln) return null; let best = null, bd = 1e9;
  for (const i of ln.querySelectorAll('i')) { const r = i.getBoundingClientRect(), dy = e.clientY < r.top ? r.top - e.clientY : e.clientY > r.bottom ? e.clientY - r.bottom : 0, dx = tool === 'chord' ? Math.abs(e.clientX - r.left) : e.clientX < r.left ? r.left - e.clientX : e.clientX > r.right ? e.clientX - r.right : 0, d = dy * 50 + dx; if (d < bd) { bd = d; best = i; } }
  return best && {n:+ln.dataset.n, i:+best.dataset.i, d:bd};
}
$('song').addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || (tool !== 'phrase' && tool !== 'chord') || document.activeElement?.classList.contains('mk') || e.target.closest('.mk')) return; const p = nearest(e); if (p && (p.n !== cur.n || p.i !== cur.i)) { cur = p; caret(); } });
$('song').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b?.dataset.blk) return pickBlock(+b.dataset.blk);
  if (b?.dataset.copy) { const from = doc.blocks[b.dataset.copy], w = tool === 'chord' ? 'm' : 'b', to = doc.blocks.filter(o => o !== from && o.type === from.type && o.lines.length); act(() => to.forEach(o => copyWork(from, o, w))); return toast(`Copied to ${to.length} other${to.length > 1 ? 's' : ''}. Undo if that wasn’t right.`); }
  if (e.target.closest('.mk')) return showPop(e.target);
  if ((tool !== 'phrase' && tool !== 'chord')) return;
  const p = nearest(e); if (!p) return; cur = {n:p.n, i:p.i}; if (tool === 'phrase' && p.d > 12) return caret(); mark();
});
function mark() {
  const x = flat(doc)[cur.n]; if (!x || x.b.type === 'tab') return; const l = x.l;
  if (tool === 'phrase') { if (!/\S/.test(l.t[cur.i] || ' ')) return; act(() => l.b = l.b.includes(cur.i) ? l.b.filter(i => i !== cur.i) : [...l.b, cur.i].sort((a, b) => a - b)); }
  else { const k = l.m.findIndex(m => m.i === cur.i); if (k >= 0) return mkEl({n:cur.n, k})?.focus(); am = null; act(() => { l.m.push({i:cur.i, v:''}); l.m.sort((a, b) => a.i - b.i); }); }
  $('song').focus({preventScroll:true});
}
function moveCur(k) {
  const f = flat(doc); if (!f.length) return; const len = () => f[cur.n].l.t.length;
  if (k === 'ArrowRight') { if (cur.i < len()) cur.i++; else if (cur.n < f.length - 1) cur = {n:cur.n + 1, i:0}; }
  if (k === 'ArrowLeft') { if (cur.i > 0) cur.i--; else if (cur.n > 0) { cur = {n:cur.n - 1, i:0}; cur.i = len(); } }
  if (k === 'ArrowDown' || k === 'ArrowUp') { cur.n = Math.max(0, Math.min(f.length - 1, cur.n + (k === 'ArrowDown' ? 1 : -1))); cur.i = Math.min(cur.i, len()); }
  caret(); $('song').querySelector('i.cur')?.scrollIntoView({block:'nearest'});
}
const mkEl = a => $('song').querySelector(`.mk[data-n="${a.n}"][data-k="${a.k}"]`), mks = () => [...$('song').querySelectorAll('.mk')];
function commit(i) {
  if (!i) return; const m = flat(doc)[i.dataset.n]?.l.m[i.dataset.k]; if (!m) return; const v = tidy(i.value);
  i.value = v; i.style.width = wid(v); i.classList.toggle('e', !v);
  if (v !== m.v) { undo.push(JSON.stringify(doc)); redo = []; m.v = v; const own = mineShapes[v]; if (own && !doc.shapes?.[v]) (doc.shapes ||= {})[v] = clone(own); touch(); }
}
function jump(i, d) { commit(i); hidePop(); const all = mks(), to = all[all.indexOf(i) + d]; if (to) { to.focus(); to.select(); } else { i.blur(); toast(all.some(x => !x.value) ? 'Last marker. Some are still blank.' : 'That’s every marker filled in.'); } }
function firstEmpty() { const all = mks(), i = all.find(x => !x.value) || all[0]; if (i) { i.focus(); i.select(); } else toast('No markers yet. Click in the words to drop one.'); }
$('song').addEventListener('focusin', e => { if (e.target.classList.contains('mk')) { am = {n:+e.target.dataset.n, k:+e.target.dataset.k}; caret(); panel(); } });
$('song').addEventListener('focusout', e => { if (!drawing && e.target.classList.contains('mk') && e.target.isConnected && !$('make').open) { commit(e.target); hidePop(); setTimeout(() => { if (tool === 'chord' && !document.activeElement?.classList.contains('mk')) { am = null; panel(); caret(); } }); } });
$('song').addEventListener('focusout', e => { if (!drawing && e.target.classList.contains('cm') && e.target.isConnected && !e.target.value.trim()) { const l = flat(doc)[e.target.dataset.n]?.l; setTimeout(() => { if (l && !l.t.trim()) { l.gone = 1; sweep(doc); touch(); render(); } }, 150); } });
$('song').addEventListener('input', e => {
  const i = e.target; if (i.classList.contains('mk')) { i.style.width = wid(i.value); i.classList.toggle('e', !i.value); showPop(i); }
  if (i.classList.contains('wd')) { if (!i.dataset.u) { undo.push(JSON.stringify(doc)); redo = []; i.dataset.u = 1; } retext(flat(doc)[i.dataset.n].l, i.value); touch(); }
});
document.addEventListener('keydown', e => {
  const t = e.target; if (document.querySelector('dialog[open]')) return;
  if (t.classList?.contains('mk')) {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !$('pop').hidden) { e.preventDefault(); return movePop(e.key === 'ArrowDown' ? 1 : -1); }
    if (e.key === 'Escape' && !$('pop').hidden) { e.preventDefault(); return hidePop(); }
    if ((e.key === 'Tab' || e.key === 'Enter') && $('pop').querySelector('[aria-selected=true]')) { e.preventDefault(); return $('pop').querySelector('[aria-selected=true]').click(); }
    if (e.key === 'Tab' || e.key === 'Enter') { e.preventDefault(); return jump(t, e.shiftKey ? -1 : 1); }
    if (e.key === 'Escape') return t.blur();
    if (e.key === 'Backspace' && !t.value) { e.preventDefault(); const n = t.dataset.n, k = t.dataset.k; am = null; act(() => flat(doc)[n].l.m.splice(k, 1)); $('song').focus({preventScroll:true}); }
    return;
  }
  if (t.classList?.contains('cm')) { if (e.key === 'Enter') t.blur(); return; }
  if (t.classList?.contains('wd')) {
    const n = +t.dataset.n, x = flat(doc)[n], go = (k, c) => { const i = $('song').querySelector(`.wd[data-n="${k}"]`); if (i) { i.focus(); i.setSelectionRange(c, c); } };
    if (e.key === 'Enter') { e.preventDefault(); const c = t.selectionStart; act(() => { const a = slice(x.l, 0, c), z = slice(x.l, c, x.l.t.length); if (c >= x.l.t.length) { z.t = ''; z.m = []; } x.b.lines.splice(x.li, 1, a, z); }); go(n + 1, 0); }
    if (e.key === 'Backspace' && !t.selectionStart && !t.selectionEnd && n > 0) { e.preventDefault(); const p = flat(doc)[n - 1], j = p.l.t && x.l.t ? 1 : 0, at = p.l.t.length + j;
      act(() => { p.l.t += (j ? ' ' : '') + x.l.t; x.l.b.forEach(i => p.l.b.push(i + at)); x.l.m.forEach(m => p.l.m.push({...m, i:m.i + at})); x.l.gone = 1; sweep(doc); }); go(n - 1, at); }
    if (e.key === 'ArrowDown') go(n + 1, 0); if (e.key === 'ArrowUp') go(n - 1, 0);
    return;
  }
  const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase();
  if (/^(INPUT|TEXTAREA)$/.test(t.tagName)) return;
  if (z === 'z' || z === 'y') { e.preventDefault(); return z === 'y' || e.shiftKey ? step(redo, undo) : step(undo, redo); }
  if ((tool !== 'phrase' && tool !== 'chord') || (t !== document.body && t !== $('song'))) return;
  if (/^Arrow/.test(e.key)) { e.preventDefault(); moveCur(e.key); }
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); mark(); }
  if (e.key === 'Tab' && tool === 'chord' && !e.shiftKey && mks().length) { e.preventDefault(); firstEmpty(); }
});

/* ---- choices while typing a chord ---- */
function hidePop() { $('pop').hidden = true; $('pop').innerHTML = ''; }
function card(v, s, sub) { return `<button data-pick="${esc(v)}"><b>${esc(v)}</b>${s.length === 1 ? diagramSVG(s[0]) : `<pre>${esc(stepsToTab(s).join('\n'))}</pre>`}<small>${esc(sub)}</small></button>`; }
function showPop(i) {
  const v = i.value.trim(); if (!v) return hidePop(); const q = v.toLowerCase(), own = {...mineShapes, ...doc.shapes};
  const mine = Object.keys(own).filter(k => k.toLowerCase().startsWith(q)), run = kind(tidy(v)) === 'notes' ? `<button data-pick="${esc(tidy(v))}"><b>${esc(tidy(v))}</b><pre>${notesToTab(tidy(v)).join('\n')}</pre><small>as a run of notes</small></button>` : '';
  $('pop').innerHTML = mine.map(k => card(k, own[k], 'yours')).join('') + run + options(v).filter(o => !mine.includes(o)).map(o => { const s = chordShape(o); return s ? card(o, s, chordNotes(o)) : `<button data-pick="${esc(o)}"><b>${esc(o)}</b><small>${esc(chordNotes(o))}</small></button>`; }).join('') + '<button data-own class="own"><b>Build your own</b><small>Make a shape or a lick and name it</small></button>';
  $('pop').querySelectorAll('[data-pick]').forEach(b => { const d = describe(b.dataset.pick); if (d) b.title = b.dataset.pick + ': ' + d; });
  $('pop').hidden = false; const S = document.querySelector('.sheet').getBoundingClientRect(), r = i.getBoundingClientRect(), w = $('pop').offsetWidth;
  $('pop').style.top = r.bottom - S.top + 6 + 'px'; $('pop').style.left = Math.max(6, Math.min(r.left - S.left, S.width - w - 6)) + 'px'; $('pop').scrollTop = 0;
}
function movePop(d) { const all = [...$('pop').querySelectorAll('button')], k = all.findIndex(b => b.getAttribute('aria-selected') === 'true'); all[k]?.removeAttribute('aria-selected'); const b = all[(k + d + all.length) % all.length] || all[0]; b.setAttribute('aria-selected', 'true'); b.scrollIntoView({block:'nearest'}); }
$('pop').onpointerdown = $('pop').onmousedown = e => { if (e.target.closest('button')) e.preventDefault(); };
$('pop').onclick = e => {
  const b = e.target.closest('button'), i = am && mkEl(am); if (!b || !i) return; if (b.dataset.own !== undefined) return openBuilder(i.value);
  const v = b.dataset.pick; i.value = v; commit(i); const at = am; if (flat(doc)[at.n].l.m[at.k].x || markTab(doc, flat(doc)[at.n].l.m[at.k])) { render(); jump(mkEl(at), 1); } else jump(i, 1);
};

/* ---- build your own ---- */
let bs = [[-1,-1,-1,-1,-1,-1]], bk = 0, bm = null;
function openBuilder(name) {
  bm = am; hidePop(); const v = tidy(name || ''), own = doc.shapes?.[v] || mineShapes[v]; bs = clone(own || (kind(v) === 'notes' ? notesToSteps(v) : chordShape(v)) || [[-1,-1,-1,-1,-1,-1]]); bk = 0;
  $('bname').value = kind(v) === 'notes' ? '' : v; $('bnotes').value = ''; if (!$('make').open) $('make').showModal(); drawBuilder();
}
function drawBuilder() {
  const nm = m => SHARP[m % 12];
  $('neck').innerHTML = '<tr><th class="s"></th>' + Array.from({length:13}, (_, f) => `<th>${f || 'open'}</th>`).join('') + '</tr>' + [5,4,3,2,1,0].map(s => `<tr><th class="s">${SN[s]}</th>${Array.from({length:13}, (_, f) => `<td><button data-s="${s}" data-f="${f}" aria-pressed="${bs[bk][s] === f}" aria-label="${SN[s]} string, fret ${f}, note ${nm(TUNE[s] + f)}">${nm(TUNE[s] + f)}</button></td>`).join('')}</tr>`).join('');
  $('steps').innerHTML = bs.map((_, k) => `<button data-k="${k}" aria-pressed="${k === bk}">${k + 1}</button>`).join('') + '<button data-add>Add a step</button>' + (bs.length > 1 ? '<button data-cut>Remove this step</button>' : '') + '<button data-wipe>Clear step</button>';
  $('bprev').innerHTML = bs.length === 1 ? diagramSVG(bs[0]) : `<pre>${esc(stepsToTab(bs).join('\n'))}</pre>`;
  $('btype').textContent = bs.length === 1 ? 'One step: guitar tab for a chord' : bs.length + ' steps: a run of notes, left to right';
  const k = Object.keys(mineShapes); $('bmine').innerHTML = k.length ? '<span class="lab">My tabs</span>' + k.map(v => `<button data-load="${esc(v)}">${esc(v)}</button>`).join('') + (mineShapes[$('bname').value.trim()] ? '<button data-forget>Delete this one from My tabs</button>' : '') : '';
  $('bsave').textContent = bm ? 'Save and use it here' : 'Save to My tabs';
}
$('neck').onclick = e => { const b = e.target.closest('button'); if (!b) return; const {s, f} = b.dataset, x = $('neckbox').scrollLeft; bs[bk][s] = bs[bk][s] === +f ? -1 : +f; drawBuilder(); $('neckbox').scrollLeft = x; $('neck').querySelector(`[data-s="${s}"][data-f="${f}"]`).focus({preventScroll:true}); };
$('steps').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.k) bk = +d.k; if ('add' in d && bs.length < 32) { bs.splice(bk + 1, 0, [-1,-1,-1,-1,-1,-1]); bk++; } if ('cut' in d) { bs.splice(bk, 1); bk = Math.min(bk, bs.length - 1); } if ('wipe' in d) bs[bk] = [-1,-1,-1,-1,-1,-1]; drawBuilder(); };
$('bfill').onclick = () => { const v = tidy($('bnotes').value); if (!v || !toks(v).every(isNote)) return toast('Type note names with spaces between them, like G A Bb B.'); bs = notesToSteps(v); bk = 0; drawBuilder(); };
$('bmine').onclick = async e => { const d = e.target.closest('button')?.dataset; if (!d) return; if (d.load) { $('bname').value = d.load; bs = clone(mineShapes[d.load]); bk = 0; } if ('forget' in d) await saveShapes(m => delete m[$('bname').value.trim()]); drawBuilder(); };
$('bsave').onclick = async () => {
  const v = tidy($('bname').value); if (!v) { $('bname').focus(); return toast('Give it a name first.'); } if (bs.every(c => c.every(f => f < 0))) return toast('Tap at least one spot on the neck.');
  if (/[\]\[{}=|]/.test(v) || v === '__proto__') return toast('Leave brackets, = and | out of the name.');
  const s = clone(bs), at = bm; $('make').close();
  if (at || doc.shapes?.[v]) act(() => { (doc.shapes ||= {})[v] = s; if (at) { const m = flat(doc)[at.n].l.m[at.k]; m.v = v; m.x = 1; } });
  if (await saveShapes(m => m[v] = s)) toast(`“${v}” is in My tabs. Type its name at any marker to use it again.`);
  if (at) { am = at; const i = mkEl(at); if (i) { i.focus(); } }
};

/* ---- saving files ---- */
async function give(filename, data, done = 'Saved. Look in your downloads.') { try { await downloads.save({filename, data}); toast(done); return true; } catch (e) { if (e.code !== 'declined') toast('That file couldn’t be saved here. Try it in a browser on your computer.'); } }
function lib() { return window.jspdf ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'jspdf.umd.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }); }
const plain = s => s.replace(/[‘’‛′]/g, "'").replace(/[“”″]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '.').replace(/[^\x20-\xff]/g, '?');
function buildPDF() {
  const W = 612, H = 792, X = 36, lb = labels(doc);
  const lay = (fs, P) => { /* P null: measure only. Returns pages used. */
    let y = 40, pages = 1; const lh = fs * 1.42, D = P || meas;
    const need = h => { if (y + h > H - 30) { pages++; y = 40; if (P) P.addPage(); } };
    const font = (st, z, f = 'times') => { D.setFont(f, st); D.setFontSize(z); };
    const put = (s, x, yy, st, z, f) => { font(st, z, f); if (P) P.text(s, x, yy); return D.getTextWidth(s); };
    headText().forEach((s, k) => { if (!s && k) return; const z = k ? fs * .95 : fs * 1.3; font('bold', z); D.splitTextToSize(plain(s || 'Untitled'), W - 2 * X).forEach(q => { y += z * 1.15; if (P) P.text(q, W / 2, y, {align:'center'}); }); });
    y += lh * .6;
    const dg = view.chords && view.shapes ? chordShapes(doc) : [];
    const box = (v, f, x, y, k = 1) => { const g = diagram(f), sx = s => x + (8 + s * 5.6) * k, ry = r => y + (14 + r * 32 / g.rows) * k;
      if (!P) return; if (v) { font('bold', 9); P.text(plain(v), x + 22, y + 4, {align:'center', maxWidth:44}); } P.setDrawColor(0);
      for (let s = 0; s < 6; s++) { P.setLineWidth(.5 * k); P.line(sx(s), ry(0), sx(s), ry(g.rows)); }
      for (let r = 0; r <= g.rows; r++) { P.setLineWidth((!r && g.base === 1 ? 1.8 : .5) * k); P.line(sx(0), ry(r), sx(5), ry(r)); }
      font('normal', 6 * k, 'helvetica'); g.dots.forEach(d => { if (d.r >= 0) P.circle(sx(d.s), ry(d.r + .5), 2.1 * k, 'F'); else P.text(d.f === 0 ? 'o' : 'x', sx(d.s), y + 12 * k, {align:'center'}); });
      if (g.base > 1) P.text(String(g.base), x + k, ry(.7)); };
    if (dg.length) { const per = Math.floor((W - 2 * X) / 46);
      dg.forEach(([v, sh], k) => { if (k % per === 0) { need(62); y += k ? 62 : 8; } box(v, sh[0], X + (k % per) * 46, y); });
      y += 58; }
    doc.blocks.forEach((b, bi) => {
      const st = b.type === 'bridge' ? 'bolditalic' : 'bold', x0 = X + ({chorus:2, tag:2, pre:1, bridge:1}[b.type] || 0) * fs;
      const show = lb[bi] && (view.parts || !b.lines.length);
      need(lh * (show && b.lines.length ? 2 : 1)); if (show) { y += lh; put(plain(lb[bi]), x0, y, b.lines.length ? 'italic' : 'bold', b.lines.length ? fs * .85 : fs); }
      const tabRows = rows => { const z = Math.min(fs * .8, (W - x0 - X) / (Math.max(1, ...rows.map(r => r.length)) * .6)); need(rows.length * z * 1.15); rows.forEach(r => { need(z * 1.15); y += z * 1.15; put(plain(r), x0, y, 'normal', z, 'courier'); }); };
      if (b.type === 'tab') tabRows(b.lines.map(l => l.t));
      else for (const l of b.lines) {
        if (l.c) { font('italic', fs * .92); D.splitTextToSize(plain(l.t), W - X - x0).forEach(q => { need(lh); y += lh; put(q, x0, y, 'italic', fs * .92); }); continue; }
        if (view.chords && view.tab) l.m.forEach(m => { const r = markTab(doc, m); if (r) tabRows(r); });
        const bm = view.chords && view.tab ? l.m.filter(m => m.v && boxOf(doc, m)) : [], bk = fs / 20, rh = lh + (bm.length ? fs * .95 : 0);
        need(rh); y += rh; let x = x0; const cz = fs * .62, t = plain(l.t);
        const chord = i => view.chords ? l.m.filter(m => m.i === i && m.v).map(m => plain(m.v)) : [];
        for (const w of [...t.matchAll(/\s+|\S+/g), {index:t.length, 0:''}]) {
          let ww = 0; for (let i = w.index; i < w.index + (w[0].length || 1); i++) { font('bold', cz); chord(i).forEach(c => ww += D.getTextWidth(c) + 1); ww += bm.filter(m => m.i === i).length * 42 * bk; if (i < t.length) { font(st, fs); ww += D.getTextWidth(t[i]); } }
          if (/^\s/.test(w[0]) ? false : x > x0 && x + ww > W - X) { need(rh); y += rh; x = x0 + fs; }
          for (let i = w.index; i < w.index + (w[0].length || 1); i++) {
            chord(i).forEach(c => x += put(c, x, y - fs * .42, 'bold', cz) + 1);
            bm.filter(m => m.i === i).forEach(m => { box('', boxOf(doc, m), x - 4 * bk, y - fs * .2 - 46 * bk, bk); x += 42 * bk; });
            if (i < t.length) { const cw = put(t[i], x, y, st, fs); if (P && view.beats && l.b.includes(i)) { P.setLineWidth(fs * .08); P.line(x, y + fs * .16, x + cw, y + fs * .16); } x += cw; }
          }
        }
      }
      y += lh * .75;
    });
    return pages;
  };
  const J = window.jspdf.jsPDF, meas = new J({unit:'pt', format:'letter'}); let fs = 14;
  if (view.fit) { while (fs > 8.5 && lay(fs, null) > 1) fs -= .25; if (lay(fs, null) > 1) fs = 12; }
  const P = new J({unit:'pt', format:'letter'}); const pages = lay(fs, P); return {P, pages};
}
$('pdf').onclick = () => pdf();
document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); document.activeElement?.blur(); pdf(); } });
async function pdf(d = doc) {
  if (!d.blocks.length) return toast('There’s nothing on this chart yet. Paste some lyrics first.');
  if (!downloads) return toast('Saving files isn’t available here. Open the Chartinator in a web browser while signed in, then try again.');
  try { await lib(); } catch { return toast('The PDF maker didn’t load. Check your connection and try again.'); }
  const keep = doc; let made; doc = d; try { made = buildPDF(); } finally { doc = keep; } const {P, pages} = made; 
  await give(fileBase(d) + (view.chords ? '' : ' (words)') + '.pdf', P.output('blob'), 'PDF saved. Look in your downloads.' + (view.fit && pages > 1 ? ` It was too long for one page, so it’s ${pages} pages.` : ''));
}

/* ---- every format, one chart or all of them ---- */
let zp; const zipLib = () => zp ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'jszip.min.js'; s.onload = ok; s.onerror = () => { zp = null; no(); }; document.head.append(s); });
function making(d, chords, f) { const k = [doc, view.chords]; doc = d; view.chords = chords; try { return f(); } finally { [doc, view.chords] = k; } }
async function fileFor(d, f, chords) {
  if (f === 'pdf') { await lib(); return ['pdf', making(d, chords, () => buildPDF().P.output('arraybuffer'))]; }
  if (f === 'docx') { await zipLib(); return ['docx', await wordFile(d, chords, JSZip)]; }
  if (f === 'txt') return ['txt', plainText(d, chords)];
  return ['chordpro.txt', toChordPro(d)];
}
function openSave(all) { const n = Object.keys(charts).length; $('sv-all').disabled = !n; $('svn').textContent = n.toLocaleString() + (n === 1 ? ' chart' : ' charts'); $(all && n ? 'sv-all' : 'sv-one').checked = true; $('sv-ch').checked = view.chords; $('svs').textContent = ''; svNote(); $('savebox').showModal(); }
const picked = n => document.querySelector(`[name=${n}]:checked`).value;
function svNote() { const f = picked('svf'); $('svnote').textContent = {pdf:'Ready to print or read anywhere, with guitar tab.', docx:'Opens in Word, Google Docs and Pages, with chords as real superscripts. Guitar tab boxes aren’t included.', txt:'Just text, with chords in [brackets].', cho:'The Chartinator’s own file, in ChordPro format. Use this for a backup: it keeps everything, and you can add it back later.'}[f]; $('sv-ch').disabled = f === 'cho'; }
$('savebox').onchange = svNote; $('more').onclick = () => openSave(false); $('allsave').onclick = () => { $('lib').close(); openSave(true); };
$('svgo').onclick = async () => {
  if (!downloads) return toast('Saving files isn’t available here. Open the Chartinator in a web browser while signed in, then try again.');
  const f = picked('svf'), chords = f === 'cho' || $('sv-ch').checked, tail = chords ? '' : ' (words)'; $('svgo').disabled = true;
  try {
    if (picked('svw') === 'one') { if (!doc.blocks.length) return toast('There’s nothing on this chart yet.'); const [ext, data] = await fileFor(clone(doc), f, chords); await give(fileBase(doc) + tail + '.' + ext, data); }
    else {
      await zipLib(); const z = new JSZip(), all = Object.values(charts).filter(d => d.blocks?.length), used = {}; let n = 0;
      for (const d of all) { const [ext, data] = await fileFor(clone(d), f, chords), base = fileBase(d) + tail, k = base.toLowerCase(), c = used[k] = (used[k] || 0) + 1; z.file(base + (c > 1 ? ` (${c})` : '') + '.' + ext, data); if (++n % 5 === 0) { $('svs').textContent = `Making ${n} of ${all.length}…`; await new Promise(r => setTimeout(r)); } }
      $('svs').textContent = 'Packing them up…'; await give('My charts.zip', await z.generateAsync({type:'blob', compression:'DEFLATE'}), `${all.length} charts saved in one zip file. Look in your downloads.`);
    }
    $('savebox').close();
  } catch { toast('That didn’t work. Check your connection and try again.'); } finally { $('svgo').disabled = false; $('svs').textContent = ''; }
};
$('addcharts').onclick = () => $('chartfiles').click();
$('chartfiles').onchange = async e => {
  const fl = [...e.target.files], texts = []; e.target.value = '';
  try { for (const f of fl) if (/\.zip$/i.test(f.name)) { await zipLib(); const z = await JSZip.loadAsync(await f.arrayBuffer()); for (const x of Object.values(z.files)) if (!x.dir && fileKind(x.name) === 'chart') texts.push([x.name.split('/').pop(), await x.async('string')]); } else if (fileKind(f.name) === 'chart') texts.push([f.name, await f.text()]); } catch { return toast('One of those files wouldn’t open, so nothing was added.'); }
  const same = d => toChordPro(d), have = new Set(Object.values(charts).map(same)); let n = 0, dup = 0;
  for (const [name, t] of texts) { const d = parseDump(t).doc; if (!d.blocks.length) continue; const p = parseName(name); d.title ||= p.title; d.artist ||= p.artist; d.year ||= p.year; if (have.has(same(d))) { dup++; continue; } d.updated = Date.now(); have.add(same(d)); try { if (store) await store.doc(d.id).set({title:d.title, artist:d.artist, updated:d.updated, body:JSON.stringify(d)}); charts[d.id] = d; n++; } catch { toast(`Added ${n}, then saving stopped. Try the rest again in a minute.`); break; } if (n % 10 === 0) toast(`Adding ${n} of ${texts.length}…`); }
  if (!store && noStore) ls.set('charts', charts); list(); window.CHART.onlist?.(); if (n || dup || !texts.length) toast(texts.length ? `Added ${n} chart${n === 1 ? '' : 's'}.` + (dup ? ` Skipped ${dup} you already have.` : '') : 'No chart files in there.');
};

/* ---- what QLyrics needs from here ---- */
const extras = {};
window.CHART = {ls, toast, all:() => Object.values(charts), get:id => charts[id], stamp:id => charts[id]?.updated || 0,
  html:(d, chords) => { const k = [doc, tool, view.chords]; doc = d; tool = 'done'; view.chords = chords; try { const h = headLines(d); return `<div class="head"><b>${esc(h[0])}</b><span>${esc(h[1])}</span><span>${esc(h[2])}</span></div>` + songHTML(); } finally { [doc, tool, view.chords] = k; } },
  edit:async (d, copy) => { if (copy) d.id = uid(); if (await open(d)) { if (copy) touch(); setTool('form'); } },
  saveDoc:async (id, v) => { try { if (store) await store.doc(id).set({title:'', updated:Date.now(), body:JSON.stringify(v)}); return !!store; } catch { return false; } },
  hasStore:() => !!store,
  dropDoc:async id => { try { if (store) await store.doc(id).delete(); return true; } catch { return false; } }, lib, give, zip:async () => { await zipLib(); return JSZip; }, canSave:() => !!downloads, extra:(id, f) => { extras[id] = f; }};

/* ---- start ---- */
function start(s) {
  Object.assign(view, ls.get('view') || {}); s = s || {};
  doc = s.doc || ls.get('open'); if (doc && !doc.blocks) doc = null; if (doc) doc.shapes ||= {}; let ex = false;
  if (!doc) { doc = parseDump(SAMPLE).doc; ex = true; }
  if (s.tool) tool = s.tool; undo = s.undo || []; redo = s.redo || []; dirty = !!s.dirty || ls.get('unsaved') === doc.id;
  $('undo').disabled = !undo.length; $('redo').disabled = !redo.length; if (s.dump) { $('dumptext').value = s.dump; }
  setTimeout(() => lib().catch(() => {}), 2500); render(); if (ex) saved('This is an example. Press Paste lyrics to start your own.'); boot();
}
const hot = window.claude?.hot; hot?.snapshot?.(() => ({doc, tool, undo:undo.slice(-20), redo:redo.slice(-20), dirty, dump:$('dumptext').value}));
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
