/* Word and plain-text versions of a chart. No page access here. */
const xml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const headLines = d => [d.title || 'Untitled', [d.artist, d.year].filter(Boolean).join(' · '), [d.okey && 'Recorded in ' + d.okey, d.fav && 'Favorite key ' + d.fav, d.key && d.key !== d.fav && 'Chords in ' + d.key, d.bpm && d.bpm + ' BPM'].filter(Boolean).join(' · ')];
function wordXML(d, chords) {
  const run = (t, p = '', size = 28) => t ? `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${p}<w:sz w:val="${size}"/>${''}</w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>` : '';
  const para = (runs, o = {}) => `<w:p><w:pPr>${o.keep ? '<w:keepNext/>' : ''}<w:spacing w:before="0" w:after="${o.after || 0}"/>${o.ind ? `<w:ind w:left="${o.ind}"/>` : ''}${o.mid ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs}</w:p>`;
  const sup = t => `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:b/><w:sz w:val="28"/><w:vertAlign w:val="superscript"/></w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
  const out = headLines(d).map((h, k) => h ? para(run(h, '<w:b/>', k ? 26 : 36), {mid:1}) : ''), lb = labels(d); out.push(para(''));
  d.blocks.forEach((b, n) => {
    const ind = {chorus:480, tag:480, pre:240, bridge:240}[b.type] || 0; if (lb[n]) out.push(para(run(lb[n], b.lines.length ? '<w:i/>' : '<w:b/>', b.lines.length ? 24 : 28), {ind, keep:b.lines.length}));
    b.lines.forEach((l, k) => {
      const last = k === b.lines.length - 1, o = {ind, keep:!last, after:0};
      if (l.c) return out.push(para(run(l.t, '<w:i/>', 26), o));
      if (b.type === 'tab') return out.push(para(`<w:r><w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${xml(l.t)}</w:t></w:r>`, o));
      const p = '<w:b/>' + (b.type === 'bridge' ? '<w:i/>' : ''); let s = '', buf = '';
      for (let i = 0; i <= l.t.length; i++) {
        const m = chords ? l.m.filter(m => m.i === i && m.v) : []; if (m.length) { s += run(buf, p); buf = ''; m.forEach(m => s += sup(m.v)); }
        if (l.b.includes(i)) { s += run(buf, p); buf = ''; s += `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${p}<w:sz w:val="28"/><w:u w:val="single"/></w:rPr><w:t xml:space="preserve">${xml(l.t[i])}</w:t></w:r>`; } else buf += l.t[i] || '';
      }
      out.push(para(s + run(buf, p), o));
    });
    out.push(para(''));
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${out.join('')}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}
async function wordFile(d, chords, Zip) {
  const z = new Zip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/document.xml', wordXML(d, chords));
  return z.generateAsync({type:'uint8array', compression:'DEFLATE'});
}
function plainText(d, chords) {
  const lb = labels(d), o = headLines(d).filter(Boolean);
  d.blocks.forEach((b, n) => { o.push(''); if (lb[n]) o.push(lb[n]); for (const l of b.lines) { if (l.c) { o.push('(' + l.t + ')'); continue; } let s = '', at = 0; if (chords) for (const m of l.m) if (m.v) { s += l.t.slice(at, m.i) + '[' + m.v + ']'; at = m.i; } o.push((s + l.t.slice(at)).trimEnd()); } });
  return o.join('\r\n') + '\r\n';
}
