/* Backing up and bringing back, so people know their work is theirs if a device, a browser or the app itself goes away. Offline copies only.
   One button saves everything in a zip of plain text files plus one file that restores it all. Nothing happens by itself. */
(() => {
  const $ = id => document.getElementById(id), P = 'chartinator:', get = k => { try { return JSON.parse(localStorage[P + k] || 'null'); } catch { return null; } }, set = (k, v) => { try { localStorage[P + k] = JSON.stringify(v); } catch {} };
  let col, docs = null;
  const charts = () => Object.entries(docs).filter(([id]) => id[0] !== '_').map(([id, v]) => { try { return {id, updated:v.updated || 0, d:JSON.parse(v.body)}; } catch { return null; } }).filter(c => c?.d.blocks?.length);
  const everything = () => JSON.stringify({chartinator:1, saved:new Date().toISOString(), docs}, null, 1);
  const named = list => { const used = {}; return list.map(c => { const b = [c.d.title || c.d.blocks.flatMap(b => b.lines).find(l => l.t.trim())?.t.trim() || 'Untitled', c.d.artist].filter(Boolean).join(' - ').replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').replace(/^[. ]+/, '').trim().slice(0, 90) || 'Untitled', k = b.toLowerCase(), n = used[k] = (used[k] || 0) + 1; return {...c, name:b + (n > 1 ? ` (${n})` : '') + '.txt'}; }); };

  $('lib').querySelector('.row').insertAdjacentHTML('afterend', `<div id="bkbox"><h3>Your work is yours to keep</h3><p id="bkmsg"></p><div class="row"><button id="bkgo">Back up everything</button><button id="bkin">Bring back a backup</button></div><input type="file" id="bkfile" hidden accept=".json,.zip"></div>`);
  const top = document.createElement('button'); top.className = 'mk1'; top.id = 'bktop'; top.textContent = 'Back up'; $('help').before(top); top.onclick = () => zipUp();
  $('guide').querySelector('h2').insertAdjacentHTML('afterend', '<p><b>Your work is yours to keep.</b> Press <b>Back up</b> at the top any time to download every chart as plain text that opens anywhere, with or without the Chartinator. <b>My charts</b>, then <b>Bring back a backup</b>, puts it all on this device or a new one.</p>');

  const changed = () => { const was = get('backed') || {}; return charts().filter(c => was[c.id] !== c.updated).length; };
  function tell() {
    const at = get('backed-at'), n = changed();
    $('bkmsg').textContent = 'Download every chart as plain text that opens anywhere, with or without the Chartinator. ' + (at ? `Last backup: ${new Date(at).toLocaleDateString(undefined, {month:'long', day:'numeric'})}. ${n ? `${n} chart${n === 1 ? ' has' : 's have'} changed since.` : 'Nothing has changed since.'}` : 'You haven’t made a backup yet.');
  }

  async function zipUp() {
    if (!charts().length) return CHART.toast('No charts to back up yet.');
    try {
      const Zip = await CHART.zip(), z = new Zip(), list = named(charts()), day = new Date().toISOString().slice(0, 10);
      list.forEach(c => z.file('Charts/' + c.name, toChordPro(c.d))); z.file('everything.json', everything());
      z.file('Read me.txt', 'Your Chartinator backup.\r\n\r\nThe Charts folder has each chart as plain text, with chords in [brackets]. Any phone or computer can open them, with or without the Chartinator.\r\n\r\nTo bring everything back, open the Chartinator, press My charts, then Bring back a backup, and choose this zip file. Songs you added to QLyrics from your own files are not in here.\r\n');
      const saved = Object.fromEntries(list.map(c => [c.id, c.updated]));
      if (!await CHART.give(`Chartinator backup ${day}.zip`, await z.generateAsync({type:'blob', compression:'DEFLATE'}), 'Backed up. Look in your downloads, and keep a copy somewhere else too, like Google Drive or a USB stick.')) return;
      set('backed', saved); set('backed-at', Date.now()); tell();
    } catch { CHART.toast('The backup didn’t save. Try again.'); }
  }
  $('bkgo').onclick = zipUp; $('bkin').onclick = () => $('bkfile').click();

  // Newer always wins, and nothing is ever deleted.
  $('bkfile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; let got;
    try {
      let text; if (/\.json$/i.test(f.name)) text = await f.text(); else { const Zip = await CHART.zip(), z = await Zip.loadAsync(await f.arrayBuffer()); text = await z.file('everything.json').async('string'); }
      got = JSON.parse(text); if (!got.chartinator || typeof got.docs !== 'object') throw 0;
    } catch { return CHART.toast('That isn’t a Chartinator backup. For loose chart files, use Add chart files.'); }
    let n = 0, had = 0;
    try {
      for (const [id, v] of Object.entries(got.docs)) {
        if (!/^[\w-]{1,80}$/.test(id) || typeof v?.body !== 'string' || id === '_reader') continue; let body; try { body = JSON.parse(v.body); } catch { continue; }
        const mine = docs[id], chart = id[0] !== '_';
        if (id === '_shapes') { const m = mine ? JSON.parse(mine.body) : {}; await col.doc(id).set({title:'', updated:Date.now(), body:JSON.stringify({...body, ...m})}); continue; }
        if (chart && (!Array.isArray(body.blocks) || body.id !== id)) continue;
        if (mine && (mine.updated || 0) >= (v.updated || 0)) { if (chart) had++; continue; }
        await col.doc(id).set({title:String(v.title || ''), artist:String(v.artist || ''), updated:+v.updated || Date.now(), body:v.body}); if (chart) n++;
      }
      CHART.toast(`Brought back ${n} chart${n === 1 ? '' : 's'}, with your set lists.` + (had ? ` ${had} were already here.` : ''));
    } catch { CHART.toast(`Brought back ${n}, then saving stopped. Try again.`); }
  };

  window.claude.use('db').then(db => { col = db.collection(''); col.onSnapshot(s => {
    docs = Object.fromEntries(s.docs.map(x => [x.id, x.data()])); tell();
  }); }).catch(() => {});
})();
