/* Guitar shapes. A shape is a list of steps; a step is six frets, low E to high e, -1 = not played.
   One step is a chord, several steps are a lick. */
const TUNE = [40,45,50,55,59,64], SN = ['E','A','D','G','B','e'];
const QUAL = {'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],sus4:[0,5,7],sus2:[0,2,7],add9:[0,4,7,2],'6':[0,4,7,9],m6:[0,3,7,9],'9':[0,4,7,10,2],'5':[0,7],'7sus4':[0,5,7,10],dim:[0,3,6],dim7:[0,3,6,9],m7b5:[0,3,6,10],aug:[0,4,8]};
const QNAME = {'':'major',m:'minor','7':'seventh',m7:'minor seventh',maj7:'major seventh',sus4:'suspended fourth',sus2:'suspended second',add9:'added ninth','6':'sixth',m6:'minor sixth','9':'ninth','5':'power chord','7sus4':'seventh suspended',dim:'diminished',dim7:'diminished seventh',m7b5:'half diminished',aug:'augmented'};
const ALIAS = {min:'m','-':'m',M:'',maj:'',M7:'maj7',min7:'m7','-7':'m7',sus:'sus4','+':'aug','°':'dim','°7':'dim7','ø':'m7b5','ø7':'m7b5','2':'add9',min6:'m6',dom7:'7'};
const sh = s => s.split('').map(c => c === 'x' ? -1 : +c);
const OPEN = {C:'x32010',C7:'x32310',Cmaj7:'x32000',C6:'x32210',Cadd9:'x32030',Csus4:'x33011',Csus2:'x30013',G:'320003',G7:'320001',Gmaj7:'320002',G6:'320000',Gadd9:'320203',Gsus4:'330013',Gsus2:'300033',Dadd9:'x54230',B7:'x21202',Fmaj7:'xx3210'};
const SHAPE_E = {'':'022100',m:'022000','7':'020100',m7:'020000',maj7:'021100',sus4:'022200','6':'022120',m6:'022020','5':'022xxx','7sus4':'020200'};
const SHAPE_A = {'':'x02220',m:'x02210','7':'x02020',m7:'x02010',maj7:'x02120',sus4:'x02230',sus2:'x02200',add9:'x02420','6':'x02222',m6:'x02212','5':'x022xx','7sus4':'x02030',dim:'x0121x',dim7:'x01212',m7b5:'x0101x',aug:'x03221','9':'x02423'};
const SHAPE_D = {'':'xx0232',m:'xx0231','7':'xx0212',m7:'xx0211',maj7:'xx0222',sus4:'xx0233',sus2:'xx0230','6':'xx0202',m6:'xx0201',dim7:'xx0101',aug:'xx0332','7sus4':'xx0213'};
function splitChord(v) {
  const m = /^([A-G](?:#|b)?)([^/]*)(?:\/([A-G](?:#|b)?))?$/.exec(v); if (!m) return null;
  const q = m[2] in ALIAS ? ALIAS[m[2]] : m[2]; return q in QUAL ? {root:m[1], q, bass:m[3] || ''} : null;
}
const spanOK = f => { const p = f.filter(x => x > 0); return !p.length || Math.max(...p) - Math.min(...p) <= 4; };
function chordShape(v) {
  const c = splitChord(v); if (!c) return null; const r = pc(c.root);
  let best = OPEN[c.root + c.q] ? sh(OPEN[c.root + c.q]) : null;
  if (!best) {
    const E = (r - 4 + 12) % 12, A = (r - 9 + 12) % 12, up = (s, n) => sh(s).map(x => x < 0 ? -1 : x + n), all = [];
    if (SHAPE_E[c.q]) all.push([E, up(SHAPE_E[c.q], E)]);
    if (SHAPE_A[c.q]) all.push([A, c.q === '9' && A > 0 ? [-1, A, A - 1, A, A, A] : up(SHAPE_A[c.q], A)]);
    if (r === 2 && SHAPE_D[c.q]) all.push([-1, sh(SHAPE_D[c.q])]);
    all.sort((a, b) => a[0] - b[0]); best = all[0]?.[1]; if (!best) return null;
  }
  if (c.bass) {
    const b = pc(c.bass), low = best.findIndex(x => x >= 0); if ((TUNE[low] + best[low]) % 12 === b) return [best];
    const onE = [(b - 4 + 12) % 12, ...best.slice(1)], onA = [-1, (b - 9 + 12) % 12, ...best.slice(2)];
    const ok = f => { const l = f.findIndex(x => x >= 0); return spanOK(f) && f.every((x, s) => s <= l || x < 0 || TUNE[s] + x > TUNE[l] + f[l]) && f.filter(x => x > 0).length <= 5; };
    let pick = [onA, onE].filter(ok); if (!pick.length) pick = [[onE[0], -1, ...best.slice(2)], [-1, -1, (b - 2 + 12) % 12, ...best.slice(3)]].filter(ok);
    pick.sort((p, q) => Math.max(...p) - Math.max(...q)); if (!pick.length) return null; best = pick[0];
  }
  return [best];
}
function chordNotes(v) {
  const c = splitChord(v); if (!c) return ''; const L = 'CDEFGAB', step = {0:0,2:1,3:2,4:2,5:3,6:4,7:4,8:4,9:5,10:6,11:6}, ri = L.indexOf(c.root[0]);
  const out = QUAL[c.q].map(iv => { const l = L[(ri + step[iv]) % 7], d = ((pc(c.root) + iv - pc(l)) % 12 + 18) % 12 - 6; return Math.abs(d) > 1 ? (c.root[1] === 'b' ? FLAT : SHARP)[(pc(c.root) + iv) % 12] : l + (d === 1 ? '#' : d === -1 ? 'b' : ''); });
  return out.join(' ') + (c.bass ? ' over ' + c.bass : '');
}
/* What to offer while someone types a chord name. */
function options(typed) {
  const v = tidy(typed), m = /^([A-G](?:#|b)?)(.*)$/.exec(v); if (!m || /\s/.test(v)) return [];
  const [, root, rest] = m, third = moveChord(root, 4, flatKey(root)), fifth = moveChord(root, 7, flatKey(root));
  let all = ['','m','7','m7','maj7','sus4','sus2','add9','6','m6','9','5','7sus4','dim','dim7','m7b5','aug'].map(q => root + q); all.splice(8, 0, root + '/' + third, root + '/' + fifth);
  if (rest) all = all.filter(x => x.startsWith(v)); if (splitChord(v) && !all.includes(v)) all.unshift(v);
  else if (all.includes(v)) all = [v, ...all.filter(x => x !== v)];
  return all;
}
const describe = v => { const c = splitChord(v); return c ? QNAME[c.q] + (c.bass ? ', ' + c.bass + ' in the bass' : '') : ''; };
function stepsToTab(steps) {
  const rows = [5,4,3,2,1,0].map(s => ({s, t:SN[s] + '|-'}));
  for (const c of steps) { const w = Math.max(1, ...c.map(f => String(f).length * (f >= 0))); rows.forEach(r => r.t += (c[r.s] >= 0 ? String(c[r.s]) : '').padEnd(w, '-') + '-'); }
  return rows.map(r => r.t + '|');
}
function notesToSteps(v) { const t = notesToTab(v), n = toks(v).length, out = []; let at = 3; for (let k = 0; k < n; k++) { const col = [5,4,3,2,1,0].map(i => /^\d+/.exec(t[i].slice(at))?.[0]); out.push(col.map(x => x === undefined ? -1 : +x)); at += Math.max(...col.map(x => (x || '-').length)) + 1; } return out; }
const usedNames = d => [...new Set(d.blocks.flatMap(b => b.lines.flatMap(l => l.m.map(m => m.v))).filter(Boolean))];
const shapeOf = (d, v) => (d.shapes && d.shapes[v]) || chordShape(v);
const markTab = (d, m) => { if (!m.x) return null; const s = d.shapes && d.shapes[m.v]; return s && s.length > 1 ? stepsToTab(s) : !s && kind(m.v) === 'notes' ? notesToTab(m.v) : null; };
const boxOf = (d, m) => { const s = m.x && shapeOf(d, m.v); return s && s.length === 1 ? s[0] : null; };
const chordShapes = d => usedNames(d).map(v => [v, shapeOf(d, v)]).filter(x => x[1] && x[1].length === 1);
function diagram(f) { const p = f.filter(x => x > 0), hi = Math.max(0, ...p), base = hi <= 4 ? 1 : Math.min(...p); return {base, rows:Math.max(4, hi - base + 1), dots:f.map((x, s) => ({s, f:x, r:x > 0 ? x - base : -1}))}; }
function diagramSVG(f) {
  const g = diagram(f), X = s => 14 + s * 9, Y = r => 14 + r * 11, h = Y(g.rows) + 4;
  return `<svg viewBox="0 0 70 ${h}" width="70" height="${h}" aria-hidden="true"><g stroke="currentColor" fill="none">${SN.map((_, s) => `<path d="M${X(s)} 14V${Y(g.rows)}"/>`).join('')}${Array.from({length:g.rows + 1}, (_, r) => `<path d="M14 ${Y(r)}H59" stroke-width="${!r && g.base === 1 ? 3 : 1}"/>`).join('')}</g><g fill="currentColor" font-size="9" font-family="sans-serif" text-anchor="middle">${g.dots.map(d => d.r >= 0 ? `<circle cx="${X(d.s)}" cy="${Y(d.r) + 5.5}" r="3.7"/>` : `<text x="${X(d.s)}" y="10">${d.f === 0 ? 'o' : '×'}</text>`).join('')}${g.base > 1 ? `<text x="5" y="${Y(0) + 9}">${g.base}</text>` : ''}</g></svg>`;
}
