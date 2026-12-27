/* QLyrics: the reading side. Songs come from saved charts, files kept on this device, and a linked Google Drive folder. */
{
const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C = window.CHART, ls = C.ls, toast = C.toast;

/* ---- files kept on this device ---- */
let dbp; const mem = {items:new Map(), blobs:new Map()};
const idb = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('qlyrics', 1); r.onupgradeneeded = () => { r.result.createObjectStore('items', {keyPath:'id'}); r.result.createObjectStore('blobs'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (store, mode, f) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction(store, mode), q = f(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
const kv = {
  items:async () => { try { return await run('items', 'readonly', s => s.getAll()); } catch { return [...mem.items.values()]; } },
  put:async (it, buf) => { try { if (buf) await run('blobs', 'readwrite', s => s.put(buf, it.id)); await run('items', 'readwrite', s => s.put(it)); return true; } catch { mem.items.set(it.id, it); if (buf) mem.blobs.set(it.id, buf); return false; } },
  puts:async its => { try { await run('items', 'readwrite', s => { its.forEach(i => s.put(i)); }); } catch { its.forEach(i => mem.items.set(i.id, i)); } },
  blob:async id => { if (mem.blobs.has(id)) return mem.blobs.get(id); try { return await run('blobs', 'readonly', s => s.get(id)); } catch { return null; } },
  drop:async ids => { ids.forEach(i => { mem.items.delete(i); mem.blobs.delete(i); }); try { await run('items', 'readwrite', s => { ids.forEach(i => s.delete(i)); }); await run('blobs', 'readwrite', s => { ids.forEach(i => s.delete(i)); }); } catch {} }
};

/* ---- the song list ---- */
let home = 'songs', setId = null, ready = false, files = [], tabs = ls.get('q-tabs') || [], active = ls.get('q-active') || null, src = 'all', letter = '', shown = 200;
const opt = Object.assign({sort:'title', night:false, fit:'width', zoom:1, chords:true}, ls.get('q-opt'));
const songs = () => [...C.all().filter(d => d.blocks?.length).map(d => ({id:'c:' + d.id, src:'chart', kind:'chart', title:d.title || 'Untitled', artist:d.artist, year:d.year, path:'My charts', words:d.blocks.flatMap(b => b.lines.map(l => l.t)).join(' ')})), ...files];
const find = id => songs().find(s => s.id === id);
let index = null; const reindex = () => { index = null; };
function results() {
  index ||= songs().map(s => ({s, k:searchKey(s)}));
  const q = $('qfind').value, pool = index.filter(({s}) => src === 'all' || s.src === src || (src.startsWith('p:') && s.path === src.slice(2)));
  let r = searchSongs(pool, q);
  if (!q.trim()) { const f = opt.sort, key = s => (f === 'year' ? (s.year || '9999') + ' ' : f === 'artist' ? sortName(s.artist || '~') + ' ' : '') + sortName(s.title); r = r.map(s => [key(s), s]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0).map(x => x[1]); if (letter) r = r.filter(s => { const c = sortName(f === 'artist' ? s.artist || '' : s.title)[0] || '#'; return letter === '#' ? !/[a-z]/.test(c) : c === letter.toLowerCase(); }); }
  return r;
}
function list() {
  const r = results(), all = songs(), q = $('qfind').value.trim(), paths = [...new Set(files.map(f => f.path).filter(Boolean))].sort(), open = new Set(tabs.map(t => t.id));
  $('qsrc').innerHTML = [['all','Everything'],['chart','My charts'],...paths.map(p => ['p:' + p, p.split('/').pop()])].map(([k, t]) => `<option value="${esc(k)}"${k === src ? ' selected' : ''}>${esc(t)}</option>`).join('');
  $('qaz').hidden = !!q || opt.sort === 'year' || all.length < 30;
  $('qaz').innerHTML = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'].map(l => `<button data-l="${l}" aria-pressed="${l === letter}">${l || 'All'}</button>`).join('');
  $('qcount').textContent = all.length ? `${r.length.toLocaleString()} ${r.length === 1 ? 'song' : 'songs'}` : '';
  $('qlist').innerHTML = r.slice(0, shown).map(s => `<li><button data-id="${esc(s.id)}"><b>${esc(s.title)}</b><span>${esc([s.artist, s.year].filter(Boolean).join(' · '))}</span></button><button class="plus" data-add="${esc(s.id)}" aria-label="Add ${esc(s.title)} to a set list">+ Set</button><small>${open.has(s.id) ? 'open' : s.src === 'chart' ? 'chart' : s.src === 'drive' && !s.have ? 'in Drive' : s.kind === 'chart' ? 'chart file' : ''}</small></li>`).join('') +
    (r.length > shown ? `<li><button data-more>Show more (${(r.length - shown).toLocaleString()} left)</button></li>` : '') || `<li class="empty">${q ? 'Nothing matches that. Try fewer words, or part of the title.' : all.length ? 'Nothing here.' : 'No songs yet. Add a folder from this device, or link Google Drive.'}</li>`;
}
$('qfind').oninput = () => { shown = 200; list(); $('qlist').scrollTop = 0; };
$('qfind').onkeydown = e => { if (e.key === 'Enter') { const b = $('qlist').querySelector('[data-id]'); if (b) b.click(); } };
$('qsort').onchange = e => { opt.sort = e.target.value; letter = ''; keep(); list(); };
$('qsrc').onchange = e => { src = e.target.value; shown = 200; list(); };
$('qaz').onclick = e => { const b = e.target.closest('button'); if (b) { letter = b.dataset.l; shown = 200; list(); } };
$('qlist').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('more' in b.dataset) { shown += 300; return list(); } if (b.dataset.add) return addTo(b.dataset.add); openTab(b.dataset.id); };
const keep = () => { ls.set('q-opt', opt); ls.set('q-tabs', tabs.map(({id, title, scroll, move, n}) => ({id, title, scroll, move, n}))); ls.set('q-active', active); ls.set('q-play', play); };

/* ---- adding songs ---- */
async function addFiles(fl) {
  const good = [...fl].filter(f => fileKind(f.name) && !f.name.startsWith('.')), bad = fl.length - good.length; if (!good.length) return toast('No PDFs, pictures or chart files in there.');
  let ok = true, n = 0; navigator.storage?.persist?.().catch(() => {});
  for (const f of good) {
    const path = (f.webkitRelativePath || '').split('/').slice(0, -1).join('/') || 'Added files', kind = fileKind(f.name), buf = await f.arrayBuffer(), it = {id:'f:' + path + '/' + f.name, src:'file', kind, path, name:f.name, have:1, ...parseName(f.name)};
    if (kind === 'chart') { const d = parseDump(new TextDecoder().decode(buf)).doc; if (d.title) Object.assign(it, {title:d.title, artist:d.artist || it.artist, year:d.year || it.year}); it.words = d.blocks.flatMap(b => b.lines.map(l => l.t)).join(' ').slice(0, 6000); }
    ok = await kv.put(it, buf) && ok; if (++n % 10 === 0) $('qnote').textContent = `Adding ${n} of ${good.length}…`;
  }
  $('qnote').textContent = ''; await load(); tabs.forEach(t => panes[t.id]?.remove()); for (const k in panes) delete panes[k]; if (active) show(active);
  toast(`Added ${good.length} song${good.length > 1 ? 's' : ''}.` + (bad ? ` Skipped ${bad} other file${bad > 1 ? 's' : ''}.` : '') + (ok ? '' : ' This browser won’t keep them after you close the page.'));
}
for (const id of ['qdir', 'qfiles']) $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
$('qadd').onclick = () => { $('src').showModal(); sources(); };
$('qpick').onclick = () => window.androidFolder ? androidFolder(addFiles) : $('qdir').click(); $('qpickf').onclick = () => $('qfiles').click();
async function load() { files = (await kv.items()) || []; reindex(); list(); if (home === 'sets' && !active && !$('qsets').hidden) setsView(); }

/* ---- Google Drive, through the viewer's own Drive connector ---- */
let mcp = null, link = null, stop = false, busy = false;
const DR = 'Google Drive';
const blocks = r => (r?.content || []).flatMap(b => { if (b.type !== 'text') return []; try { return [JSON.parse(b.text)]; } catch { return []; } });
async function search(query, all) { const out = []; let pageToken; do { const r = await mcp.callTool(DR, 'search_files', {query, pageSize:100, excludeContentSnippets:true, ...(pageToken ? {pageToken} : {})}), p = r.payload?.files ? r.payload : blocks(r).find(x => x.files) || {}; out.push(...(p.files || [])); pageToken = p.files?.length ? p.nextPageToken : null; if (busy) $('qnote').textContent = `Reading Google Drive: ${out.length} found…`; } while (all && pageToken && out.length < 6000); return out; }
function driveSays(e) {
  const c = e?.code; if (c === 'needs_reauth') return 'Google Drive needs you to sign in again, in your Claude settings under Connectors.';
  if (c === 'server_not_connected' || c === 'selection_required') return 'Google Drive isn’t connected. Connect it in your Claude settings under Connectors, then try again.';
  if (c === 'not_in_manifest' || c === 'approval_required' || c === 'consent_required') return 'Google Drive wasn’t allowed for this page. Try again and choose Allow.';
  if (c === 'response_too_large') return 'That file is too big to open from Google Drive.';
  return 'Google Drive didn’t answer. Try again in a minute.';
}
$('qdrive').onsubmit = async e => {
  e.preventDefault(); if (!mcp) return toast('Google Drive can’t be linked from this view.'); const q = $('qdname').value.trim(); if (!q) return;
  $('qfound').innerHTML = '<li class="empty">Looking…</li>';
  try { const f = await search(`title contains '${q.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType = 'application/vnd.google-apps.folder'`); $('qfound').innerHTML = f.map(x => `<li><button data-f="${esc(x.id)}" data-n="${esc(x.title)}">${esc(x.title)}</button></li>`).join('') || '<li class="empty">No folder has that name.</li>'; }
  catch (x) { $('qfound').innerHTML = `<li class="empty">${esc(driveSays(x))}</li>`; }
};
$('qfound').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (!/^[\w-]+$/.test(b.dataset.f)) return; link = {id:b.dataset.f, name:b.dataset.n}; $('qfound').innerHTML = ''; await C.saveDoc('_reader', {drive:link}); ls.set('q-drive', link); syncDrive(); };
async function syncDrive() {
  if (!link || !mcp || busy) return; busy = true; sources();
  try {
    const folders = Object.fromEntries((await search(`'${link.id}' in ancestors and mimeType = 'application/vnd.google-apps.folder'`, true)).map(f => [f.id, f.title])), got = await search(`'${link.id}' in ancestors and mimeType != 'application/vnd.google-apps.folder'`, true), old = new Map(((await kv.items()) || []).map(f => [f.id, f]));
    const now = got.filter(f => fileKind(f.title)).map(f => { const id = 'd:' + f.id, was = old.get(id), same = was && was.mod === f.modifiedTime; return {id, src:'drive', kind:fileKind(f.title), path:link.name + (folders[f.parentId] ? '/' + folders[f.parentId] : ''), name:f.title, mod:f.modifiedTime, have:same && was.have ? 1 : 0, ...parseName(f.title)}; });
    const ids = new Set(now.map(x => x.id)), gone = files.filter(f => f.src === 'drive' && !ids.has(f.id)).map(f => f.id);
    if (now.length) { await kv.drop(gone); await kv.puts(now); }
    toast(now.length ? `${now.length.toLocaleString()} songs from “${link.name}”.` : `I found no PDFs or chart files in “${link.name}”, so nothing changed.`);
  } catch (e) { toast(driveSays(e)); }
  busy = false; $('qnote').textContent = ''; await load(); sources();
}
function bytes(r) {
  const c = [r?.payload?.content, r?.payload?.blob, ...blocks(r).map(b => b.content), ...(r?.content || []).map(b => b.resource?.blob || b.blob || b.data)].find(x => typeof x === 'string' && x.length > 20 && /^[A-Za-z0-9+/_\s-]+=*\s*$/.test(x));
  if (!c) { const t = (r?.content || []).map(b => b.resource?.text).find(x => typeof x === 'string'); if (t) return new TextEncoder().encode(t).buffer; throw {code:'no_file'}; }
  const s = atob(c.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer;
}
async function getFile(s) {
  const b = (s.src !== 'drive' || s.have) && await kv.blob(s.id); if (b) return b; if (s.src !== 'drive') throw {code:'missing'}; if (!mcp) throw {code:'server_not_connected'};
  const buf = bytes(await mcp.callTool(DR, 'download_file_content', {fileId:s.id.slice(2)})); s.have = 1; await kv.put({...s}, buf.slice(0)); return buf;
}
async function keepAll() {
  const want = files.filter(f => f.src === 'drive' && !f.have); stop = false; busy = true; sources(); let n = 0, bad = 0, row = 0, last;
  for (const f of want) { if (stop) break; try { await getFile(f); n++; row = 0; } catch (e) { bad++; row++; last = e; if (row >= 4) break; await new Promise(r => setTimeout(r, Math.min(20000, e?.retryAfterMs || 1500))); } $('qnote').textContent = `Saving to this device: ${n} of ${want.length}…`; }
  busy = false; $('qnote').textContent = ''; list(); sources(); toast(row >= 4 ? `Saved ${n}, then stopped. ${driveSays(last)}` : `Saved ${n} song${n === 1 ? '' : 's'} to this device.` + (bad ? ` ${bad} didn’t come through; press it again to retry.` : ''));
}
function sources() {
  const loc = files.filter(f => f.src === 'file'), dr = files.filter(f => f.src === 'drive'), have = dr.filter(f => f.have).length, tops = {}; loc.forEach(f => { const k = f.path.split('/')[0]; tops[k] = (tops[k] || 0) + 1; });
  $('qhave').innerHTML = Object.entries(tops).map(([k, n]) => `<li><span><b>${esc(k)}</b><br>${n.toLocaleString()} songs kept on this device</span><button data-drop="${esc(k)}">Remove</button></li>`).join('') +
    (link ? `<li><span><b>${esc(link.name)}</b> in Google Drive<br>${dr.length.toLocaleString()} songs, ${have.toLocaleString()} saved on this device</span></li><li class="row">${busy ? '<button data-do="stop">Stop</button>' : `<button data-do="sync">Check for new songs</button>${have < dr.length ? '<button data-do="keep" class="save">Save them all to this device</button>' : ''}<button data-do="unlink">Unlink</button>`}</li>` : '');
}
$('qhave').onclick = async e => {
  const b = e.target.closest('button'), d = b?.dataset; if (!d) return;
  if (d.do === 'sync') return syncDrive(); if (d.do === 'keep') return keepAll(); if (d.do === 'stop') { stop = true; return; }
  if (b.textContent !== 'Really remove?') { b.textContent = 'Really remove?'; return; }
  if (d.drop) await kv.drop(files.filter(f => f.src === 'file' && f.path.split('/')[0] === d.drop).map(f => f.id));
  if (d.do === 'unlink') { await kv.drop(files.filter(f => f.src === 'drive').map(f => f.id)); link = null; ls.set('q-drive', null); await C.saveDoc('_reader', {drive:null}); }
  await load(); sources(); toast('Removed from QLyrics. The original files weren’t touched.');
};

/* ---- set lists: one saved document each, so two devices don't overwrite each other ---- */
let sets = ls.get('sets') || [], play = ls.get('q-play') || null; const gone = new Set(), cur = () => sets.find(s => s.id === setId);
const lsets = () => ls.set('sets', sets), same = (a, b) => norm(a.title) === norm(b.title) && (!a.artist || !b.artist || norm(a.artist) === norm(b.artist));
function songOf(it, all = songs()) { return all.find(s => s.id === it.id) || all.find(s => same(s, it)); }
const waiting = {};
function saveSet(s) { s.updated = Date.now(); lsets(); clearTimeout(waiting[s.id]); waiting[s.id] = setTimeout(() => pushSet(s), 700); }
const pushing = new Set();
async function pushSet(s) {
  if (gone.has(s.id)) return; if (pushing.has(s.id)) { clearTimeout(waiting[s.id]); waiting[s.id] = setTimeout(() => pushSet(s), 500); return; }
  pushing.add(s.id); const at = s.updated, ok = await C.saveDoc('_set-' + s.id, {id:s.id, name:s.name, items:s.items, updated:at}); pushing.delete(s.id);
  if (ok) { s.synced = at; lsets(); } else if (C.hasStore()) { clearTimeout(waiting[s.id]); waiting[s.id] = setTimeout(() => pushSet(s), 15000); }
}
C.extra('*', got => {
  const there = Object.entries(got).filter(([k, v]) => k.startsWith('_set-') && Array.isArray(v?.items)).map(x => x[1]), ids = new Set(there.map(s => s.id)); let ch = false;
  for (const r of there) { if (gone.has(r.id)) continue; const m = sets.find(s => s.id === r.id); if (!m) { sets.push({...clone(r), synced:r.updated}); ch = true; } else if (r.updated > m.updated) { Object.assign(m, clone(r), {synced:r.updated}); ch = true; } }
  const n = sets.length; sets = sets.filter(s => ids.has(s.id) || !s.synced || pushing.has(s.id)); if (n !== sets.length) ch = true;
  sets.forEach(s => { if (s.updated !== s.synced && !waiting[s.id]) pushSet(s); }); if (ch) { lsets(); if (home === 'sets' && !active && !dragging && !/^(qsn|qsf)$/.test(document.activeElement?.id)) setsView(); }
});
const newSet = name => { const s = {id:Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name:name.trim() || 'New set list', items:[]}; sets.push(s); saveSet(s); return s; };
const count = s => { const n = s.items.filter(i => !i.brk).length; return n + (n === 1 ? ' song' : ' songs'); };
const itemOf = s => ({id:s.id, title:s.title, artist:s.artist || '', year:s.year || ''});
let adding = null;
function addTo(id) { adding = find(id); if (!adding) return; $('addname').value = ''; $('addt').textContent = `Add “${adding.title}” to`; $('addl').innerHTML = [...sets].sort((a, b) => b.updated - a.updated).map(s => `<li><button data-s="${esc(s.id)}"><b>${esc(s.name)}</b> · ${count(s)}</button></li>`).join(''); $('addset').showModal(); }
const putIn = s => { s.items.push(itemOf(adding)); saveSet(s); $('addset').close(); toast(`Added to ${s.name}. ${count(s)}.`); };
$('addl').onclick = e => { const b = e.target.closest('button'), s = b && sets.find(s => s.id === b.dataset.s); if (s) putIn(s); };
$('addnew').onsubmit = e => { e.preventDefault(); if (!$('addname').value.trim()) return toast('Give the set list a name.'); putIn(newSet($('addname').value)); };
function setsView() {
  const s = cur(); if (!s) {
    setId = null; $('qsets').innerHTML = `<form id="qsnew" class="row"><input class="box" id="qsn" autocomplete="off" placeholder="Name a new set list, like Friday night" aria-label="New set list name"><button class="save">Make set list</button></form><ul class="sl">` + [...sets].sort((a, b) => b.updated - a.updated).map(s => `<li><button data-open="${esc(s.id)}"><b>${esc(s.name)}</b><span>${count(s)}</span></button><button class="save" data-play="${esc(s.id)}"${s.items.some(i => !i.brk) ? '' : ' disabled'}>Start</button></li>`).join('') + '</ul>' + (sets.length ? '' : '<p class="empty">No set lists yet. Name one above, then add songs to it.</p>');
    return;
  }
  const all = songs(); let n = 0;
  $('qsets').innerHTML = `<div class="row"><button data-back>All set lists</button><input class="box" id="qsname" value="${esc(s.name)}" aria-label="Set list name"><button class="save" data-play="${esc(s.id)}"${s.items.some(i => !i.brk) ? '' : ' disabled'}>Start set</button></div>
<div id="qsadd"><input class="box" id="qsf" type="search" autocomplete="off" placeholder="Type a song to add, then press Enter" aria-label="Add a song"><ul id="qsr"></ul></div>
<ol class="sl" id="qsl">${s.items.map((it, i) => { const h = `<button class="grip" data-grip="${i}" aria-label="Move ${esc(it.brk ? 'break' : it.title)}. Use the up and down arrow keys.">≡</button>`, x = `<button data-rm="${i}" aria-label="Take ${esc(it.brk ? 'break' : it.title)} off the list">×</button>`; if (it.brk) return `<li class="brk" data-i="${i}">${h}<span>Break</span>${x}</li>`; const ok = songOf(it, all); return `<li data-i="${i}">${h}<em>${++n}</em><button data-see="${i}"><b>${esc(it.title)}</b><span>${esc([it.artist, it.year].filter(Boolean).join(' · '))}${ok ? '' : ' · not on this device'}</span></button>${x}</li>`; }).join('')}</ol>${s.items.length ? '' : '<p class="empty">Nothing here yet. Type a song title above.</p>'}
<div class="row"><button data-brk>Add a break</button><button data-dup>Make a copy</button><button data-print>Save list as PDF</button><button data-kill>Delete set list</button></div>`;
}
function found() { const s = cur(), q = $('qsf').value; index ||= songs().map(s => ({s, k:searchKey(s)})); const r = q.trim() ? searchSongs(index, q).slice(0, 7) : []; $('qsr').innerHTML = r.map((x, k) => `<li><button data-put="${esc(x.id)}"${k ? '' : ' class="first"'}><b>${esc(x.title)}</b> <span>${esc([x.artist, x.year].filter(Boolean).join(' · '))}</span>${s.items.some(i => i.id === x.id) ? ' <small>already in this set</small>' : ''}</button></li>`).join('') || (q.trim() ? '<li class="empty">No song matches that.</li>' : ''); }
function put(id) { const x = find(id), s = cur(); if (!x || !s) return; s.items.push(itemOf(x)); saveSet(s); setsView(); $('qsf').focus(); }
$('qsets').addEventListener('input', e => { if (e.target.id === 'qsf') found(); });
$('qsets').addEventListener('change', e => { if (e.target.id === 'qsname') { const s = cur(); s.name = e.target.value.trim() || s.name; saveSet(s); } });
$('qsets').addEventListener('submit', e => { e.preventDefault(); const v = $('qsn').value; if (!v.trim()) return toast('Give the set list a name.'); setId = newSet(v).id; setsView(); $('qsf').focus(); });
$('qsets').addEventListener('keydown', e => {
  if (e.target.id === 'qsf' && e.key === 'Enter') { e.preventDefault(); const b = $('qsr').querySelector('[data-put]'); if (b) put(b.dataset.put); }
  if (e.target.id === 'qsname' && e.key === 'Enter') e.target.blur();
  const g = e.target.dataset?.grip; if (g !== undefined && /^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); e.stopPropagation(); const to = +g + (e.key === 'ArrowUp' ? -1 : 1), s = cur(); if (to < 0 || to >= s.items.length) return; s.items.splice(to, 0, ...s.items.splice(+g, 1)); saveSet(s); setsView(); $('qsl').querySelector(`[data-grip="${to}"]`).focus(); }
});
$('qsets').addEventListener('click', async e => {
  const b = e.target.closest('button'), d = b?.dataset, s = cur(); if (!d) return;
  if (d.open) { setId = d.open; return setsView(); } if (d.play) return startSet(sets.find(s => s.id === d.play)); if ('back' in d) { setId = null; return setsView(); }
  if (d.put) return put(d.put); if (d.see) { const x = songOf(s.items[d.see]); return x ? openTab(x.id) : toast('That song isn’t on this device. Add its folder first.'); }
  if (d.rm) { s.items.splice(d.rm, 1); saveSet(s); return setsView(); } if ('brk' in d) { s.items.push({brk:1}); saveSet(s); return setsView(); }
  if ('dup' in d) { const c = newSet(s.name + ' (copy)'); c.items = clone(s.items); saveSet(c); setId = c.id; setsView(); return toast('This is the copy. Rename it at the top.'); }
  if ('print' in d) return printSet(s);
  if ('kill' in d) { if (b.textContent !== 'Really delete?') { b.textContent = 'Really delete?'; return; } clearTimeout(waiting[s.id]); gone.add(s.id); if (!await C.dropDoc('_set-' + s.id)) { gone.delete(s.id); return toast('That didn’t delete. Try again.'); } sets = sets.filter(x => x.id !== s.id); lsets(); setId = null; setsView(); }
});
let dragging = null;
$('qsets').addEventListener('pointerdown', e => { const g = e.target.closest('.grip'); if (!g) return; e.preventDefault(); g.focus(); dragging = g.closest('li'); dragging.classList.add('drag'); g.setPointerCapture(e.pointerId); });
$('qsets').addEventListener('pointermove', e => { if (!dragging) return; const box = $('qsets').getBoundingClientRect(); if (e.clientY < box.top + 50) $('qsets').scrollBy(0, -12); if (e.clientY > box.bottom - 50) $('qsets').scrollBy(0, 12); for (const li of $('qsl').children) { if (li === dragging) continue; const r = li.getBoundingClientRect(); if (e.clientY > r.top && e.clientY < r.bottom) { const after = e.clientY > r.top + r.height / 2; if ((after ? li.nextSibling : li) !== dragging) li[after ? 'after' : 'before'](dragging); break; } } });
const drop = () => { if (!dragging) return; dragging = null; const s = cur(), order = [...$('qsl').children].map(li => s.items[li.dataset.i]); if (order.some((x, i) => x !== s.items[i])) { s.items = order; saveSet(s); } setsView(); };
$('qsets').addEventListener('pointerup', drop); $('qsets').addEventListener('pointercancel', drop);
async function printSet(s) {
  if (!C.canSave()) return toast('Saving files isn’t available here. Open the app in a web browser while signed in.'); try { await C.lib(); } catch { return toast('The PDF maker didn’t load. Check your connection.'); }
  const P = new window.jspdf.jsPDF({unit:'pt', format:'letter'}), clean = t => String(t).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/[^\x20-\xff]/g, '?'), rows = s.items.length, z = Math.max(11, Math.min(24, 660 / Math.max(1, rows) / 1.45)); let y = 60, n = 0;
  P.setFont('times', 'bold'); P.setFontSize(28); P.text(clean(s.name), 306, y, {align:'center'}); y += 20;
  for (const it of s.items) { y += z * 1.45; if (y > 760) { P.addPage(); y = 60; } P.setFontSize(z); P.setFont('times', it.brk ? 'italic' : 'bold'); if (it.brk) { P.text('Break', 90, y); continue; } P.text(String(++n), 76, y, {align:'right'}); let t = clean(it.title); while (P.getTextWidth(t) > 300) t = t.slice(0, -1); P.text(t, 90, y); P.setFont('times', 'normal'); P.setFontSize(z * .7); P.text(clean(it.artist).slice(0, 34), 560, y, {align:'right'}); }
  C.give('Set list - ' + s.name.replace(/[\\/:*?"<>|]/g, '') + '.pdf', P.output('blob'), 'Set list saved. Look in your downloads.');
}
async function startSet(s) {
  const all = songs(), got = s.items.filter(i => !i.brk).map(it => ({it, s:songOf(it, all)})), ok = got.filter(x => x.s), miss = got.length - ok.length; if (!ok.length) return toast('None of these songs are on this device. Add their folder first.');
  remember(); active = null; tabs = tabs.filter(t => t.n === undefined && !ok.some(x => x.s.id === t.id)); const seen = new Set(), run = []; ok.forEach(x => { if (seen.has(x.s.id)) return; seen.add(x.s.id); run.push({id:x.s.id, title:x.s.title, scroll:0, move:x.it.move || 0, n:run.length + 1}); }); tabs = [...run, ...tabs]; play = s.id;
  show(run[0].id); if (miss) toast(`${miss} song${miss > 1 ? 's aren’t' : ' isn’t'} on this device, so I skipped ${miss > 1 ? 'them' : 'it'}.`);
  const need = ok.map(x => x.s).filter(x => x.src === 'drive' && !x.have); let bad = 0; for (const x of need) { if (play !== s.id) return; try { await getFile(x); } catch { bad++; } } if (need.length) toast(bad ? `${bad} song${bad > 1 ? 's' : ''} in this set couldn’t be fetched from Google Drive yet.` : 'Every song in this set is ready on this device.');
}
function endSet() { remember(); const id = active; tabs.filter(t => t.n !== undefined).forEach(t => { panes[t.id]?.remove(); delete panes[t.id]; }); tabs = tabs.filter(t => t.n === undefined); setId = play; play = null; home = 'sets'; active = null; show(tabs.some(t => t.id === id) ? id : null); }
function nextUp() {
  const s = sets.find(s => s.id === play), t = tabs.find(t => t.id === active); if (!play || !t) return null; const run = tabs.filter(t => t.n !== undefined); if (t.n === undefined) { return {text:'Back to the set', id:play && lastSet && run.some(r => r.id === lastSet) ? lastSet : run[0]?.id}; }
  const nx = run[t.n]; if (!nx) return {text:'Last song', id:null}; const its = s?.items || [], all = songs(), k = its.findIndex(i => !i.brk && songOf(i, all)?.id === t.id); return {text:'Next: ' + (its[k + 1]?.brk ? 'break, then ' : '') + nx.title, id:nx.id};
}
let lastSet = null; const step = d => { const run = tabs.filter(t => t.n !== undefined), i = run.findIndex(t => t.id === active), to = run[i + d]; if (i < 0 || !to) return false; to.scroll = 0; show(to.id); return true; };

/* ---- tabs ---- */
const panes = {};
function strip() {
  if (tabs.find(t => t.id === active)?.n !== undefined) lastSet = active;
  $('qtabs').innerHTML = `<button data-home="songs" aria-pressed="${!active && home === 'songs'}">Songs</button><button data-home="sets" aria-pressed="${!active && home === 'sets'}">Set lists</button>` + tabs.map(t => `<span class="tab" ${t.id === active ? 'data-on' : ''}><button data-tab="${esc(t.id)}" aria-pressed="${t.id === active}">${t.n ? t.n + '. ' : ''}${esc(t.title)}</button>${t.n ? '' : `<button data-x="${esc(t.id)}" aria-label="Close ${esc(t.title)}">×</button>`}</span>`).join('');
  const nu = nextUp(); $('qset').hidden = !play; if (play) { $('qnext').hidden = !nu; $('qnext').textContent = nu ? nu.text : ''; $('qnext').disabled = !nu?.id; $('qnext').dataset.id = nu?.id || ''; $('qsnow').textContent = sets.find(s => s.id === play)?.name || 'Set list'; }
  $('qtabs').querySelector('[data-on]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  const s = active && find(active), ch = s?.kind === 'chart'; $('qctl').hidden = !active;
  document.querySelectorAll('.onlychart').forEach(b => b.hidden = !ch); $('qfit').hidden = ch; $('qfit').textContent = opt.fit === 'width' ? 'Whole page' : 'Full width'; $('qnight').setAttribute('aria-pressed', opt.night); $('qchords').setAttribute('aria-pressed', opt.chords); $('reader').classList.toggle('night', opt.night);
}
function openTab(id) { const s = find(id); if (!s) return; if (!tabs.some(t => t.id === id)) tabs.push({id, title:s.title, scroll:0, move:0}); show(id); }
function remember() { const t = tabs.find(t => t.id === active), p = panes[active]; if (t && p && !p.hidden) t.scroll = p.scrollTop; }
function show(id) {
  remember(); active = id || null; const t = tabs.find(t => t.id === id); if (!t) active = null;
  $('qhome').hidden = !!active; for (const k in panes) panes[k].hidden = k !== active; strip(); keep(); if (!active) { $('qsongs').hidden = home !== 'songs'; $('qsets').hidden = home !== 'sets'; if (home === 'sets') setsView(); else list(); return; }
  let p = panes[active]; if (!p) { const ids = Object.keys(panes); if (ids.length > 7) { const old = ids.find(i => i !== active); panes[old].remove(); delete panes[old]; } p = panes[active] = document.createElement('div'); p.className = 'pane'; p.tabIndex = 0; $('qpanes').append(p); }
  if (p.dataset.look !== look(t)) draw(t, p); else p.scrollTop = t.scroll; p.focus({preventScroll:true});
}
function close(id) { const i = tabs.findIndex(t => t.id === id); if (i < 0) return; remember(); tabs.splice(i, 1); panes[id]?.remove(); delete panes[id]; if (active === id) { active = null; show((tabs[i] || tabs[i - 1])?.id); } else { strip(); keep(); } }
$('qtabs').onclick = e => { const d = e.target.closest('button')?.dataset; if (!d) return; if ('x' in d) return close(d.x); if (d.home) { if (d.home === 'sets' && home === 'sets' && !active) setId = null; home = d.home; return show(null); } show(d.tab); };
$('qnext').onclick = e => { const t = tabs.find(t => t.id === e.currentTarget.dataset.id); if (t) { if (t.id !== lastSet) t.scroll = 0; show(t.id); } }; $('qend').onclick = endSet; $('qaddto').onclick = () => addTo(active);
const look = t => [!!find(t.id), ready, opt.zoom, opt.fit, opt.chords, t.move, innerWidth, opt.fit === 'page' ? innerHeight : 0, find(t.id)?.src === 'chart' ? C.stamp(t.id.slice(2)) : ''].join();
async function docOf(s) { if (s.src === 'chart') return clone(C.get(s.id.slice(2))); const d = parseDump(new TextDecoder().decode(await getFile(s))).doc; d.title ||= s.title; d.artist ||= s.artist; d.year ||= s.year; return d; }
async function draw(t, p) {
  const s = find(t.id), me = look(t); p.dataset.look = me; if (!s) { p.innerHTML = `<p class="empty">${ready ? 'This song isn’t on this device anymore.' : 'Opening…'}</p>`; return; }
  const fresh = () => panes[t.id] === p && p.dataset.look === me;
  if (!p.firstChild) p.innerHTML = '<p class="empty">Opening…</p>';
  try {
    if (s.kind === 'chart') { const d = await docOf(s); if (!fresh()) return; if (t.move) transpose(d, t.move); p.innerHTML = `<div class="page" style="--fs:${Math.round(21 * opt.zoom)}px">${C.html(d, opt.chords)}</div>`; }
    else if (s.kind === 'img') { const u = URL.createObjectURL(new Blob([await getFile(s)])); if (!fresh()) return; p.innerHTML = `<img alt="${esc(s.title)}" style="width:${100 * opt.zoom}%">`; p.firstChild.onload = () => URL.revokeObjectURL(u); p.firstChild.src = u; }
    else {
      const buf = await getFile(s); await pdfLib(); const pdf = await pdfjsLib.getDocument({data:new Uint8Array(buf.slice(0))}).promise, out = [], W = p.clientWidth - 8, H = p.clientHeight - 8, dpr = Math.min(devicePixelRatio || 1, 2.5);
      for (let n = 1; n <= pdf.numPages; n++) { const pg = await pdf.getPage(n), v = pg.getViewport({scale:1}), k = (opt.fit === 'page' ? Math.min(W / v.width, H / v.height) : Math.min(W, 1000) / v.width) * opt.zoom, vp = pg.getViewport({scale:k * dpr}), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = v.width * k + 'px'; await pg.render({canvasContext:c.getContext('2d'), viewport:vp}).promise; if (!fresh()) { pdf.destroy(); return; } out.push(c); }
      p.replaceChildren(...out); pdf.destroy();
    }
    if (t.id === active) p.scrollTop = t.scroll;
  } catch (e) { if (!fresh()) return; p.dataset.look = ''; const m = document.createElement('p'); m.className = 'empty'; m.textContent = e?.code === 'missing' ? 'This file isn’t on this device anymore. Add its folder again.' : e?.code === 'no_file' ? 'Google Drive answered, but without the file. Add the folder from this device instead.' : e?.code ? driveSays(e) : 'This file wouldn’t open. It may be damaged or locked with a password.'; p.replaceChildren(m); }
}
let pj; const pdfLib = () => pj ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'pdf.min.js'; s.onload = () => { pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; ok(); }; s.onerror = () => { pj = null; no(Error('pdf')); }; document.head.append(s); });
function redraw() { strip(); keep(); remember(); if (active) draw(tabs.find(t => t.id === active), panes[active]); }
const zoom = f => { opt.zoom = Math.max(.5, Math.min(3, Math.round(opt.zoom * f * 100) / 100)); redraw(); };
$('qless').onclick = () => zoom(1 / 1.15); $('qmore').onclick = () => zoom(1.15);
$('qfit').onclick = () => { opt.fit = opt.fit === 'width' ? 'page' : 'width'; opt.zoom = 1; redraw(); };
$('qnight').onclick = () => { opt.night = !opt.night; strip(); keep(); };
$('qchords').onclick = () => { opt.chords = !opt.chords; redraw(); };
for (const [id, d] of [['qdn', -1], ['qup', 1]]) $(id).onclick = () => { const t = tabs.find(t => t.id === active); t.move = (t.move || 0) + d; if (Math.abs(t.move) === 12) t.move = 0; if (t.n !== undefined) { const s = sets.find(s => s.id === play), all = songs(), it = s?.items.find(i => !i.brk && songOf(i, all)?.id === t.id); if (it) { it.move = t.move; saveSet(s); } } redraw(); };
$('qedit').onclick = async () => { const s = find(active); try { const d = await docOf(s); location.hash = ''; go('chart'); await C.edit(d, s.src !== 'chart'); } catch { toast('That chart didn’t open.'); } };
const full = on => { document.body.classList.toggle('full', on); try { (on ? document.documentElement.requestFullscreen?.() : document.fullscreenElement && document.exitFullscreen?.())?.catch?.(() => {}); } catch {} setTimeout(() => active && show(active), 250); };
$('qfull').onclick = () => full(!document.body.classList.contains('full'));
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('full')) full(false); });
function nudge(d) { const all = [null, ...tabs.map(t => t.id)], i = all.indexOf(active); show(all[Math.max(0, Math.min(all.length - 1, i + d))]); }
document.addEventListener('keydown', e => {
  if (document.body.dataset.app !== 'read' || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return; if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
  const p = panes[active], by = d => { e.preventDefault(); const end = d > 0 ? p.scrollTop + p.clientHeight >= p.scrollHeight - 6 : p.scrollTop <= 4; if (end && Math.abs(d) === 1 && step(d)) return; p.scrollBy({top:d * p.clientHeight * .85, behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'}); };
  if (e.key === '/') { e.preventDefault(); home = 'songs'; show(null); $('qfind').focus(); $('qfind').select(); }
  if (e.key === 'ArrowRight') nudge(1); if (e.key === 'ArrowLeft') nudge(-1); if (e.key === 'Escape') full(false);
  if (p && (e.key === 'PageDown' || (e.key === ' ' && e.target.tagName !== 'BUTTON'))) by(1); if (p && e.key === 'PageUp') by(-1);
  if (p && e.target !== p && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) by(e.key === 'ArrowDown' ? .3 : -.3);
});
let touch = null;
$('qpanes').addEventListener('touchstart', e => { touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY, Date.now()] : null; }, {passive:true});
$('qpanes').addEventListener('touchend', e => { if (!touch) return; const p = panes[active], dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1]; if (p && p.scrollWidth <= p.clientWidth + 4 && Math.abs(dx) > 90 && Math.abs(dy) < 60 && Date.now() - touch[2] < 700) { const i = tabs.findIndex(t => t.id === active) - Math.sign(dx); if (tabs[i]) show(tabs[i].id); } touch = null; }, {passive:true});
let rs; addEventListener('resize', () => { clearTimeout(rs); rs = setTimeout(() => { if (active && document.body.dataset.app === 'read') show(active); }, 250); });

/* keep the screen awake while a song is open, where the browser allows it */
let lock = null; async function awake() { try { if (document.body.dataset.app === 'read' && active && !document.hidden) { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } else { await lock?.release(); lock = null; } } catch {} }
document.addEventListener('visibilitychange', awake); $('reader').addEventListener('click', awake);

/* ---- QRequest at phone size beside the chart (landscape, 900 wide or more). Not on the hosted page, which can't show other sites. ---- */
const QR = 'https://www.keyholeshells.com', wide = () => innerWidth >= 900 && innerWidth > innerHeight; let side = false, frame = null, hi = 0, lastCue = '';
function beside(on) {
  side = on; ls.set('q-side', on); fitSide(); if (!on) return;
  if (!navigator.onLine) { $('qrsay').textContent = 'QRequest needs the internet. Your charts still work without it.'; return; }
  $('qrsay').textContent = ''; if (frame) return; frame = document.createElement('iframe'); frame.title = 'QRequest stage'; frame.allow = 'clipboard-write; screen-wake-lock'; frame.src = QR + '/performer-stage'; $('qr').append(frame); hello();
}
function hello() { clearInterval(hi); let n = 0; hi = setInterval(() => { if (!frame || ++n > 60) return clearInterval(hi); frame.contentWindow?.postMessage({type:'qlyrics-here'}, QR); }, 1500); }
function fitSide() { const on = side && wide(); $('qq').hidden = !window.OFFLINE || !wide(); $('qq').setAttribute('aria-pressed', on); $('qr').hidden = !on; document.body.classList.toggle('side', on); }
function reloadQR() { frame?.remove(); frame = null; beside(true); }
$('qq').onclick = () => { beside(!side); if (active) show(active); }; $('qrx').onclick = () => { beside(false); if (active) show(active); }; $('qrre').onclick = reloadQR; addEventListener('resize', fitSide); addEventListener('online', () => { if (side && !frame) beside(true); });
addEventListener('message', e => {
  if (!frame || e.origin !== QR || e.source !== frame.contentWindow || !e.data) return; const d = e.data;
  if (d.type === 'qrequest-here') clearInterval(hi);
  if (d.type === 'qrequest-key' && /^(Page(Down|Up)|Arrow(Left|Right|Up|Down))$/.test(d.key)) document.body.dispatchEvent(new KeyboardEvent('keydown', {key:d.key, bubbles:true, cancelable:true}));
  if (d.type === 'qrequest-cue') cue(String(d.song || '').slice(0, 200), String(d.artist || '').slice(0, 200));
});
function forCue(song, artist) {
  const t = norm(song), bare = s => norm(String(s).replace(/[([].*?[)\]]/g, ' ')), all = songs(), a = norm(/^unknown/i.test(artist) ? '' : artist), named = all.filter(s => norm(s.title) === t || (bare(s.title) && bare(s.title) === bare(song))), by = named.filter(s => a && norm(s.artist) && (norm(s.artist).includes(a) || a.includes(norm(s.artist)) || near(norm(s.artist), a, 2) <= 2));
  const pool = by.length ? by : named.filter(s => !a || !norm(s.artist)); if (!pool.length && named.length === 1) pool.push(named[0]); return pool.find(s => s.src === 'chart') || pool[0] || null;
}
function cue(song, artist) {
  if (!song || document.body.dataset.app !== 'read') return; if (document.querySelector('dialog[open]')) return; const s = forCue(song, artist); if (s) { openTab(s.id); return; }
  home = 'songs'; show(null); src = 'all'; letter = ''; $('qfind').value = song; list(); if (!results().length) { $('qfind').value = ''; list(); } toast(`No chart matched “${song}”.` + ($('qfind').value ? ' These are the closest.' : ''));
}
if (window.OFFLINE) document.querySelector('.besideqr').hidden = false;

/* ---- switching between the two apps ---- */
function go(app) {
  document.body.dataset.app = app; $('brand').firstChild.textContent = app === 'read' ? 'QLyrics ' : 'Chartinator '; document.title = app === 'read' ? 'QLyrics' : 'Chartinator'; $('apps').hidden = true; $('brand').setAttribute('aria-expanded', false);
  document.querySelectorAll('#apps a').forEach(a => a.toggleAttribute('aria-current', a.dataset.app === app)); if (app === 'read') { reindex(); show(active); } else full(false);
}
$('brand').onclick = e => { e.stopPropagation(); $('apps').hidden = !$('apps').hidden; $('brand').setAttribute('aria-expanded', !$('apps').hidden); };
document.addEventListener('click', e => { if (!e.target.closest('#apps')) { $('apps').hidden = true; $('brand').setAttribute('aria-expanded', false); } });
$('apps').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); location.hash = a.dataset.app === 'read' ? 'qlyrics' : ''; go(a.dataset.app); };
addEventListener('hashchange', () => go(location.hash === '#qlyrics' ? 'read' : 'chart'));
C.onlist = () => { reindex(); if (document.body.dataset.app === 'read') { if (!active) { if (home === 'songs') list(); } else if (find(active)?.src === 'chart') show(active); } };
$('qsort').value = opt.sort; go(location.hash === '#qlyrics' ? 'read' : 'chart');
const loaded = load().then(() => { ready = true; if (active && document.body.dataset.app === 'read') show(active); });
link = ls.get('q-drive'); if (window.OFFLINE && ls.get('q-side')) beside(true); else fitSide();
C.extra('_reader', v => { const d = v?.drive; if (d?.id !== link?.id) { link = d && /^[\w-]+$/.test(d.id) ? d : null; ls.set('q-drive', link); loaded.then(() => { if (mcp && link) syncDrive(); }); } });
window.claude?.use?.('mcp').then(m => { mcp = m; loaded.then(() => { if (link && !files.some(f => f.src === 'drive')) syncDrive(); }); }).catch(() => {});
}
