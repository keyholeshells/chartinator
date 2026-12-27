/* Song names and searching: no page access here. */
const fileKind = n => /\.pdf$/i.test(n) ? 'pdf' : /\.(chordpro|cho|crd|chopro|pro|txt)$/i.test(n) ? 'chart' : /\.(jpe?g|png|webp|gif)$/i.test(n) ? 'img' : '';
function parseName(n) {
  const p = n.replace(/(\.chordpro)?\.[a-z0-9]+$/i, '').replace(/\s*\(\d\)$/, '').replace(/_/g, ' ').split(/\s+[-–—]\s+/).map(s => s.trim()).filter(Boolean); let year = '';
  const m = p.length > 1 && /^'?(\d{4}|\d{2})$/.exec(p[p.length - 1]); if (m) { year = m[1].length === 2 ? (+m[1] > 30 ? '19' : '20') + m[1] : m[1]; p.pop(); }
  return {title:p[0] || n, artist:p.slice(1).join(' - '), year};
}
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’‘`]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const sortName = s => norm(s).replace(/^(the|a|an) /, '');
const searchKey = s => ({t:norm(s.title), a:norm(s.artist), y:String(s.year || ''), p:norm(s.path), w:s.words ? ' ' + norm(s.words) + ' ' : ''});
function near(a, b, max) { /* edit distance, swaps count once; stops at max */
  if (Math.abs(a.length - b.length) > max) return max + 1; let p2 = [], p = Array.from({length:b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; let lo = i; for (let j = 1; j <= b.length; j++) { let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1); c[j] = v; if (v < lo) lo = v; } if (lo > max) return max + 1; p2 = p; p = c; }
  return p[b.length];
}
function hit(q, text, w) {
  if (!text) return 0; const pad = ' ' + text; if ((pad + ' ').includes(' ' + q + ' ')) return w; if (pad.includes(' ' + q)) return w * .8; if (q.length > 2 && text.includes(q)) return w * .5;
  if (q.length < 4 || /^\d+$/.test(q)) return 0; const max = q.length > 6 ? 2 : 1; for (const x of text.split(' ')) if (x.length > 2 && near(q, x, max) <= max) return w * .3; return 0;
}
function searchSongs(pool, query) {
  const all = norm(query).split(' ').filter(Boolean); if (!all.length) return pool.map(x => x.s);
  const strong = all.filter(t => !/^(the|a|an|by|and|of)$/.test(t)), need = strong.length ? strong : all, whole = norm(query), bare = sortName(query), out = [];
  for (const {s, k} of pool) {
    let score = 0, ok = true;
    for (const t of need) {
      const dec = /^(?:19|20)?(\d0)s$/.exec(t); let v = Math.max(hit(t, k.t, 10), hit(t, k.a, 7), hit(t, k.p, 1.5), k.y && (k.y === t || (t.length === 2 && k.y.endsWith(t))) ? 6 : 0, dec && k.y.length === 4 && k.y[2] === dec[1][0] && (t.length === 3 || t.startsWith(k.y.slice(0, 2))) ? 6 : 0);
      if (!v && t.length > 2 && k.w.includes(' ' + t)) v = 1; if (!v) { ok = false; break; } score += v;
    }
    if (!ok) continue; const bt = k.t.replace(/^(the|a|an) /, ''); if (bt === bare) score += 30; else if (bt.startsWith(bare)) score += 12; else if (k.t.includes(whole)) score += 6; if (k.a === whole) score += 15; if (need.length > 1 && k.w.includes(whole)) score += 4;
    out.push([score, k.t, s]);
  }
  return out.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)).map(x => x[2]);
}
