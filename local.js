/* The offline app's own storage and file saving. Same shape as the hosted page's, so the rest of the app is identical.
   Everything stays in this browser on this device (IndexedDB "chartinator"). */
(() => {
  const open = new Promise((ok, no) => { const r = indexedDB.open('chartinator', 1); r.onupgradeneeded = () => r.result.createObjectStore('docs'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, f) => { const d = await open; return new Promise((ok, no) => { const t = d.transaction('docs', mode), r = f(t.objectStore('docs')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error); }); };
  const subs = new Set(), wire = 'BroadcastChannel' in self ? new BroadcastChannel('chartinator') : null;
  const snap = (id, v) => ({id, exists:!!v, data:() => v, metadata:{fromCache:false}});
  const all = async () => { const [ids, vals] = await Promise.all([run('readonly', s => s.getAllKeys()), run('readonly', s => s.getAll())]); return {docs:ids.map((id, i) => snap(id, vals[i])), metadata:{fromCache:false}}; };
  const tell = async () => { const s = await all(); subs.forEach(f => f(s)); };
  const changed = () => { wire?.postMessage(1); return tell(); }; if (wire) wire.onmessage = tell;
  const col = {
    doc:id => ({get:async () => snap(id, await run('readonly', s => s.get(id))), set:async v => { await run('readwrite', s => s.put(v, id)); changed(); }, delete:async () => { await run('readwrite', s => s.delete(id)); changed(); }}),
    onSnapshot:(f, bad) => { subs.add(f); all().then(f, bad); return () => subs.delete(f); }
  };
  const downloads = {save:async ({filename, data}) => { const u = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])), a = document.createElement('a'); a.href = u; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); return {status:'saved'}; }};
  window.OFFLINE = true; navigator.storage?.persist?.().catch(() => {});
  window.claude = {use:async n => n === 'db' ? (await open, {collection:() => col}) : n === 'user' ? {id:async () => 'me'} : n === 'downloads' ? downloads : null};
})();
