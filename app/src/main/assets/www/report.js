/* PDF report in the ZRS-007 layout, a port of make_report.py. Writes the PDF directly, with no library.
   Input is the same data file: study_id, exam_date, device, version, eyes, extra, sections. */
const REPORT = (() => {
  const mm = 72 / 25.4, W = 595.276, H = 841.89, L = 16 * mm, FW = W - 32 * mm, TOP = H - 36 * mm, BOT = 20 * mm;
  const NAVY = '#1F2A44', TEAL = '#1C7F8E', GREY = '#5B6472', LINE = '#C9D1DA', K = '#000000', WH = '#FFFFFF';
  const FL = { abnormal: ['#D92D20', WH, 'abnormal'], borderline: ['#FFE04A', K, 'borderline'], normal: [null, K, ''], none: [null, K, ''], unreadable: ['#E4E7EC', K, ''] };
  const CATS = { 'consistent with ectasia': 'abnormal', 'suspicious': 'borderline', 'no tomographic signs, repeat advised': 'borderline', 'no tomographic signs': 'normal', 'provisional': 'unreadable', 'cannot be judged': 'unreadable' };
  const rgb = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
  const clean = s => [...String(s).replace(/[−–—]/g, '-').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/’/g, "'").replace(/[“”]/g, '"').replace(/μ/g, 'µ').replace(/→/g, 'to').replace(/\s+/g, ' ')]
    .map(c => c === '•' ? '\x95' : c.charCodeAt(0) < 256 ? c : '?').join('');
  const width = (s, size, b) => { let w = 0; for (const c of s) w += HELV[b ? 'b' : 'n'][c.charCodeAt(0)]; return w * size / 1000; };
  function wrap(s, size, b, max) {
    const out = []; let line = '';
    for (let word of clean(s).split(' ')) {
      while (width(word, size, b) > max) { let n = word.length; while (n > 1 && width(word.slice(0, n), size, b) > max) n--; if (line) { out.push(line); line = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
      const t = line ? line + ' ' + word : word;
      if (width(t, size, b) > max) { out.push(line); line = word; } else line = t;
    }
    out.push(line); return out;
  }
  function build(d) {
    const pages = []; let c, y;
    const rect = (x, y0, w, h, fill, stroke) => { if (fill) c.push(`${rgb(fill)} rg ${x.toFixed(2)} ${y0.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`); if (stroke) c.push(`${rgb(stroke)} RG .7 w ${x.toFixed(2)} ${y0.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`); };
    const text = (x, y0, s, size = 10, b = false, col = K) => c.push(`BT /F${b ? 2 : 1} ${size} Tf ${rgb(col)} rg ${x.toFixed(2)} ${y0.toFixed(2)} Td (${clean(s).replace(/[\\()]/g, '\\$&')}) Tj ET`);
    const page = () => {
      c = []; pages.push(c); y = TOP;
      rect(0, H - 28 * mm, W, 28 * mm, NAVY); c.push(`q ${23 * mm} 0 0 ${23 * mm} ${L} ${H - 25.5 * mm} cm /Im1 Do Q`);
      text(L + 28 * mm, H - 13.5 * mm, 'Zahran Refractive Suite', 17, true, WH); text(L + 28 * mm, H - 20 * mm, 'Corneal tomography report', 11, false, WH);
      text(L, 12 * mm, 'Decision support under validation, not a diagnosis. Confirm every value against the original printout.', 8, false, GREY);
      text(L, 8.5 * mm, `Suite version ${d.version}   Study ID ${d.study_id || 'not given'}`, 8, false, GREY);
      const n = `Page ${pages.length}`; text(W - L - width(n, 8), 8.5 * mm, n, 8, false, GREY);
    };
    const need = h => { if (y - h < BOT) { page(); return true; } return false; };
    const head = (t, after = 0) => { need(28 + after); y -= y < TOP - 1 ? 21 : 12; text(L, y, t, 12, true, NAVY); y -= 8; };
    page();
    const eyes = ['OD', 'OS'].filter(e => d.eyes[e]);
    const info = [['Study ID:', d.study_id || 'not given'], ['Exam date:', d.exam_date || 'not given'], ['Device:', d.device || 'not given'], ['Quality:', eyes.map(e => `${e} ${d.eyes[e].quality || 'not given'}`).join(', ')]];
    info.forEach(([a, b], i) => { text(L, y - 13 - i * 15, a, 10, true); text(L + width(a + ' ', 10, true) + 1, y - 13 - i * 15, wrap(b, 10, false, FW * .55 - 70)[0], 10); });
    rect(L + FW * .55, y - 24 * mm, FW * .45, 24 * mm, null, LINE); text(L + FW * .55 + 6, y - 13, 'Patient label (attach by hand)', 8.5, false, GREY); y -= 24 * mm + 2;
    if (d.unchecked) { y -= 6; const t = 'Read automatically from the page. Not yet checked against the printout by the surgeon.'; rect(L, y - 18, FW, 18, '#FFE9D2'); text(L + 6, y - 12.5, t, 9.5, true, '#7A3E00'); y -= 16; }

    if (eyes.some(e => d.eyes[e].category)) {
      head('Conclusion', 60);
      const w = FW / eyes.length, cs = eyes.map(e => { const cat = d.eyes[e].category || 'Not screened'; return { e, f: FL[CATS[cat.toLowerCase()] || 'none'], a: wrap(cat, 12, true, w - 12), b: d.eyes[e].reason ? wrap(d.eyes[e].reason, 9, false, w - 12) : [] }; });
      const h = Math.max(...cs.map(q => 24 + q.a.length * 15 + q.b.length * 12)); need(h);
      cs.forEach((q, i) => {
        const x = L + i * w; rect(x, y - h, w, h, q.f[0], LINE); let t = y - 16; text(x + 6, t, q.e, 9, false, q.f[1]);
        for (const l of q.a) text(x + 6, t -= 15, l, 12, true, q.f[1]); for (const l of q.b) text(x + 6, t -= 12.5, l, 9, false, q.f[1]);
      }); y -= h;
    }
    function grid(title, rows, heads, key) {
      const cw = [FW * .27, ...eyes.map(() => FW * .49 / eyes.length), FW * .24], xs = cw.map((_, i) => L + cw.slice(0, i).reduce((a, b) => a + b, 0));
      const hd = () => { rect(L, y - 18, FW, 18, TEAL); heads.forEach((t, i) => text(xs[i] + 6, y - 12.5, t, 10, true, WH)); y -= 18; };
      const laid = rows.map(r => {
        if (r.length === 1) return { g: r[0], h: 17 };
        const cells = r[1].map(([t, f], i) => { const s = FL[f], tx = t && s[2] ? `${t} (${s[2]})` : t; return { f: s, l: t ? wrap(tx, 10, !!s[2], cw[i + 1] - 12) : [] }; });
        const a = wrap(r[0], 10, false, cw[0] - 10), z = wrap(r[2] || '', 8.5, false, cw[cw.length - 1] - 10);
        return { a, z, cells, h: Math.max(a.length * 13, z.length * 11, ...cells.map(q => q.l.length * 13)) + 5 };
      });
      const total = laid.reduce((s, r) => s + r.h, 0);
      head(title, key ? 70 : Math.min(total + 20, TOP - BOT - 40));
      if (key) {
        rect(L, y - 13, 6 * mm, 13, FL.abnormal[0]); text(L + 6 * mm + 6, y - 10, 'Abnormal', 8.5, false, GREY); rect(L + 28 * mm, y - 13, 6 * mm, 13, FL.borderline[0]); text(L + 34 * mm + 6, y - 10, 'Borderline', 8.5, false, GREY);
        text(L + 56 * mm + 6, y - 10, 'No colour: normal, or no limit set. Grey: unreadable.', 8.5, false, GREY); y -= 19;
      }
      hd();
      laid.forEach((r, i) => {
        if (need(r.h + (r.g && laid[i + 1] ? laid[i + 1].h : 0))) hd();
        if (r.g) { rect(L, y - r.h, FW, r.h, '#EEF6F8'); text(xs[0] + 6, y - 12, r.g, 9, true, TEAL); y -= r.h; return; }
        const mid = (n, lh) => y - (r.h - n * lh) / 2 - lh + 3.3;
        r.cells.forEach((q, j) => { if (q.f[0] && q.l.length) rect(xs[j + 1], y - r.h, cw[j + 1], r.h, q.f[0]); q.l.forEach((l, n) => text(xs[j + 1] + 6, mid(q.l.length, 13) - n * 13, l, 10, !!q.f[2], q.f[1])); });
        r.a.forEach((l, n) => text(xs[0] + 6, mid(r.a.length, 13) - n * 13, l, 10)); r.z.forEach((l, n) => text(xs[xs.length - 1] + 6, mid(r.z.length, 11) - n * 11, l, 8.5, false, GREY));
        y -= r.h; c.push(`${rgb(LINE)} RG .5 w ${L.toFixed(2)} ${y.toFixed(2)} m ${(L + FW).toFixed(2)} ${y.toFixed(2)} l S`);
      });
    }
    const rows = [], notes = []; let group = null, star = false, sir = false;
    for (const [k, [g, label, , , , ref]] of Object.entries(ZRS.P)) {
      const cs = eyes.map(e => { const r = ZRS.flagOf(k, d.eyes[e].values[k], (d.eyes[e].given || {})[k]); if (r.clash) notes.push(`${e} ${label.replace(' *', '')}: marked ${d.eyes[e].given[k]} on the printout, but ${r.flag} by the suite's limits. Check the printout.`); const q = (d.eyes[e].doubt || {})[k]; if (q) return [q[0] === 'not seen' ? 'not read, check' : `${q.join(' or ')}, check`, 'unreadable']; return [r.text, r.flag]; });
      if (!cs.some(q => q[0])) continue;
      if (g !== group) { rows.push([g]); group = g; } star ||= label.endsWith('*'); sir ||= g === ZRS.SIR; rows.push([label, cs, ref]);
    }
    const small = t => wrap(t, 8.5, false, FW).forEach(l => { need(11); y -= 11; text(L, y, l, 8.5, false, GREY); });
    if (rows.length) {
      grid('Measurements', rows, ['Parameter', ...eyes, 'Normal range'], true); y -= 2;
      if (star) small('* Limit is provisional or from a single source.');
      if (sir) small("Sirius values take the colour of the device's own warning triangle. Where none is printed, the range shown is used.");
    }
    for (const x of d.extra || []) grid(x.title, x.rows.map(r => [r.label, eyes.map(e => { const v = r[e] && typeof r[e] === 'object' ? r[e] : { value: r[e] }; return [v.value == null ? '' : String(v.value), v.flag || (/^unreadable$/i.test(v.value) ? 'unreadable' : 'none')]; }), r.reference || '']), ['Item', ...eyes, 'Limit or note']);
    const bullets = (t, items) => { const f = wrap(items[0], 10, false, FW - 12); head(t, f.length * 13 + 4); for (const i of items) { const ls = wrap(i, 10, false, FW - 12); need(ls.length * 13 + 2); ls.forEach((l, n) => { y -= 13; if (!n) text(L, y, '•'); text(L + 10, y, l); }); y -= 2; } };
    for (const s of d.sections || []) if (s.items.length) bullets(s.title, s.items);
    if (notes.length) bullets('Check these flags', notes);
    const imgs = [];
    for (const e of eyes) { const l = Object.entries(d.eyes[e].snip || {}).filter(([k]) => ZRS.P[k]); if (!l.length) continue; page(); head(`Values as printed on the page, ${e}`); let col = 0; const cw = FW / 3;
      for (const [k, u] of l) { const b = atob(u.split(',')[1]); let i = 2, w = 0, h = 0; while (i < b.length) { const m = b.charCodeAt(i + 1), n = b.charCodeAt(i + 2) * 256 + b.charCodeAt(i + 3); if (m >= 0xC0 && m <= 0xC3) { h = b.charCodeAt(i + 5) * 256 + b.charCodeAt(i + 6); w = b.charCodeAt(i + 7) * 256 + b.charCodeAt(i + 8); break; } i += 2 + n; } if (!w) continue;
        if (!col) need(48); const s = Math.min((cw - 12) / w, 26 / h), x = L + col * cw; text(x, y - 11, `${ZRS.P[k][1].replace(' *', '')}: ${d.eyes[e].doubt?.[k] ? 'check' : ZRS.flagOf(k, d.eyes[e].values[k], d.eyes[e].given[k]).text}`, 8.5, false, GREY); imgs.push({ b, w, h }); c.push(`q ${(w * s).toFixed(2)} 0 0 ${(h * s).toFixed(2)} ${x.toFixed(2)} ${(y - 15 - h * s).toFixed(2)} cm /S${imgs.length} Do Q`); if (++col === 3) { col = 0; y -= 48; } }
      if (col) y -= 48; }
    need(9 * mm + 16); y -= 9 * mm + 12; text(L, y, `Reviewed by: ${'_'.repeat(30)}      Signature: ${'_'.repeat(20)}      Date: ${'_'.repeat(14)}`, 9);

    const o = [], img = atob(LOGO.jpg), n = pages.length;
    o[1] = '<</Type/Catalog/Pages 2 0 R>>'; o[2] = `<</Type/Pages/Count ${n}/Kids[${pages.map((_, i) => `${7 + imgs.length + i * 2} 0 R`).join(' ')}]>>`;
    o[3] = '<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>'; o[4] = '<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold/Encoding/WinAnsiEncoding>>';
    o[5] = `<</Type/XObject/Subtype/Image/Width ${LOGO.w}/Height ${LOGO.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${img.length}>>stream\n${img}\nendstream`;
    o[6] = '<</Title(Corneal tomography report)/Author(Zahran Refractive Suite)>>';
    const F = 7 + imgs.length, xo = imgs.map((_, i) => `/S${i + 1} ${7 + i} 0 R`).join(''); imgs.forEach((m, i) => { o[7 + i] = `<</Type/XObject/Subtype/Image/Width ${m.w}/Height ${m.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${m.b.length}>>stream\n${m.b}\nendstream`; });
    pages.forEach((p, i) => { const s = p.join('\n'); o[F + i * 2] = `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>/XObject<</Im1 5 0 R${xo}>>>>/Contents ${F + 1 + i * 2} 0 R>>`; o[F + 1 + i * 2] = `<</Length ${s.length}>>stream\n${s}\nendstream`; });
    let f = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const at = [];
    for (let i = 1; i < o.length; i++) { at[i] = f.length; f += `${i} 0 obj\n${o[i]}\nendobj\n`; }
    const x = f.length; f += `xref\n0 ${o.length}\n0000000000 65535 f \n${at.slice(1).map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size ${o.length}/Root 1 0 R/Info 6 0 R>>\nstartxref\n${x}\n%%EOF`;
    return Uint8Array.from(f, ch => ch.charCodeAt(0));
  }
  return { build };
})();
