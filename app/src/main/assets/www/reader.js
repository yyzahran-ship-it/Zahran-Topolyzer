/* Offline page reader. The phone's text recognition gives words with positions; this file finds the printed labels
   and takes the number beside each one. The page is recognised two or three times in different ways. A value is filled in
   only when two agree, none contradicts them, and it is printed the way that value should be. Nothing is corrected or calculated to make a value fit. */
const READER = (() => {
  // key: [label, lowest, highest, decimals as printed (null = any), section]
  const num = String.raw`[+\-]?\s?\d+(?:\.\d+)?`;
  const PENTA = {
    Df: [/\bD\s?f\b/, -10, 40, 2], Db: [/\bD\s?b\b/, -10, 40, 2], Dp: [/\bD\s?p\b/, -10, 40, 2], Dt: [/\bD\s?t\b/, -10, 40, 2], Da: [/\bD\s?a\b/, -10, 40, 2],
    BAD_D: [/(?:^|[^A-Za-z.\d]\s?|\d\s)D(?=\s?[:=])|\bFinal\s?D\b/, -10, 60, 2],
    K1: [/\bK\s?[1lI|]\b/, 30, 75, 1], K2: [/\bK\s?2\b/, 30, 80, 1], Km: [/\bK\s?m\b/, 30, 78, 1], Kmax: [/\bK\s?Max\b\.?(?:\s?\(Front\))?/i, 35, 100, 1],
    K1b: [/\bK\s?[1lI|]\b/, -14, -2, 1], K2b: [/\bK\s?2\b/, -14, -2, 1],
    astig: [/\bAstig\b\.?/i, -20, 20, 1, 'front'], ax1: [/\bAxis\b\s?:?\s?\(?\s?flat\s?\)?/i, 0, 180, 1, 'front'], ax2: [/\bAxis\b\s?:?\s?\(?\s?steep\s?\)?/i, 0, 180, 1, 'front'],
    Q: [/\bQ-?\s?val\b\.?\s?:?\s?\(\s?\d+\s?(?:mm|°|o)?\s?\)/i, -5, 5, 2, 'front'], Rmin: [/\bR\s?min\b/i, 3.3, 9.5, 2, 'front'],
    ISV: [/\b[I1l]SV\b/, 0, 300, 0], IVA: [/\b[I1l]VA\b/, 0, 5, 2], KI: [/\bK\s?[I1l]\b/, .7, 2.6, 2], CKI: [/\bCK\s?[I1l]\b/, .8, 1.6, 2], IHA: [/\b[I1l]HA\b/, 0, 300, 1], IHD: [/\b[I1l]HD\b/, 0, .6, 3],
    front_elev_thin: [/\bF\.?\s?Ele\.?\s?Th\b\.?/i, -80, 200, 0], back_elev_thin: [/\bB\.?\s?Ele\.?\s?Th\b\.?/i, -80, 300, 0],
    thin: [/\bThinnest(?:\s?Loc\w*)?\.?/i, 200, 750, 0, '', 'scan'], apex: [/\bPachy\.?\s?(?:Vertex|Apex)\b(?:\s?N\b)?\.?/i, 200, 750, 0, '', 'scan'], pupil: [/\bPupil\s?Cent(?:er|re)\b/i, 200, 750, 0, '', 'scan'],
    PPImin: [/\bMin\b\.?/, .1, 4, 2, 'progression'], PPIavg: [/\bAvg\b\.?/, .1, 5, 2, 'progression'], PPImax: [/\bMax\b\.?/, .1, 8, 2, 'progression'],
    ARTmax: [/\bART\s?-?\s?Max\b\.?/i, 20, 900, 0], ARTavg: [/\bART\s?-?\s?Avg\b\.?/i, 20, 1200, 0],
    ACD: [/\bA\.?\s?C\.?\s?Depth\b\s?(?:\(\s?(?:Int|Ext)\.?\s?\))?/i, 1.3, 5, 2], angle: [/\bAngle\b/, 5, 75, 1],
    ARC: [/\bARC\b\s?(?:\(\s?3[^)]*\))?/, 4.5, 10, 2], PRC: [/\bPRC\b\s?(?:\(\s?3[^)]*\))?/, 3.3, 8.5, 2],
  };
  const SIRI = {
    SIf: [/\bS\s?[I1l]\s?f\b/, -30, 40, 2], SIb: [/\bS\s?[I1l]\s?b\b/, -10, 15, 2], KVf: [/\bKV\s?f\b/i, 0, 300, null], KVb: [/\bKV\s?b\b/i, 0, 500, null], BCVf: [/\bBCV\s?f\b/i, 0, 40, 2], BCVb: [/\bBCV\s?b\b/i, 0, 20, 2],
    K1: [/\bK\s?[1lI|]\b/, 30, 75, 2, 'simk'], K2: [/\bK\s?2\b/, 30, 80, 2, 'simk'], Km: [/\bAvg\b\.?/i, 30, 78, 2, 'simk'], astig: [/\bCyl\b\.?/i, -20, 20, 2, 'simk'],
    thin: [/\bThk\b/i, 200, 750, 0, 'thinnest'], apex_curv: [/\bCurv\b\.?/i, 30, 100, 2, 'apex'], angle: [/\bIridocorneal\s?angle\b/i, 5, 75, 0],
  };
  const HEAD = { Pentacam: [['front', /\bCornea\s?Front\b/i], ['back', /\bCornea\s?Back\b/i], ['progression', /\bProgression\s?Ind/i]],
    Sirius: [['simk', /\bSim\s?-?\s?k\b/i], ['screen', /\bKeratoconus\s?screening\b/i], ['other', /\b(?:Anterior|Posterior|Shape\s?Ind\w*|Refractive\s?an\w*|Anterior\s?chamber|Pupil)\b/i], ['thinnest', /\bThinnest\s?loc/i], ['apex', /(?:^|\W)Apex\b/i]] };

  function rows(words) {                            // links each word to its right-hand neighbour, so a slightly tilted photo still gives whole lines
    const w = words.filter(o => o.t.trim()).map(o => ({ ...o, t: o.t.replace(/[−–—]/g, '-').replace(/(\d),(\d)/g, '$1.$2').trim(), h: o.y1 - o.y0, y: (o.y0 + o.y1) / 2 }));
    const right = w.map(a => { let best = -1, bd = 1e9; w.forEach((b, j) => { if (b === a) return; const dx = b.x0 - a.x1, m = Math.min(a.h, b.h); if (dx > -.4 * m && b.x0 > a.x0 && dx < 14 * a.h && Math.abs(b.y - a.y) < .5 * m + .02 * Math.max(dx, 0) && Math.max(a.h, b.h) < 2.4 * m && dx < bd) { bd = dx; best = j; } }); return [best, bd]; });
    const left = w.map(() => -1); right.forEach(([j, d], i) => { if (j >= 0 && (left[j] < 0 || d < right[left[j]][1])) left[j] = i; });
    const out = []; w.forEach((_, i) => { if (left[i] >= 0) return; const seq = []; for (let k = i; k >= 0;) { seq.push(w[k]); const n = right[k][0]; k = n >= 0 && left[n] === k ? n : -1; } let s = ''; const at = []; for (const q of seq) { if (s) s += ' '; at.push([s.length, s.length + q.t.length, q]); s += q.t; } out.push({ s, at }); });
    return out;
  }
  const span = (row, a, b) => { const q = row.at.filter(([s, e]) => s < b && e > a).map(z => z[2]); return q.length ? { x0: Math.min(...q.map(z => z.x0)), x1: Math.max(...q.map(z => z.x1)), y0: Math.min(...q.map(z => z.y0)), y1: Math.max(...q.map(z => z.y1)) } : null; };
  const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) });

  function parse(words, W) {
    const R = rows(words), all = R.map(r => r.s).join('\n'), found = {}, out = { values: {}, device: null, eyes: [], date: null, datePrinted: '', quality: '' };
    const score = re => (all.match(re) || []).length;
    const p = score(/pentacam|oculus|belin|ambr[oó]sio|cornea\s?(?:front|back)|topometric|F\.?\s?Ele\.?\s?Th|ARTmax|\bISV\b/gi), s = score(/\bsirius\b|\bCSO\b|phoenix|\bS[I1l][fb]\b|\bB?CV[fb]\b|\bKV[fb]\b|sim-?\s?k\b|keratoconus\s?screening/gi);
    if (p !== s) out.device = p > s ? 'Pentacam' : 'Sirius';
    if (!out.device) return out;
    const heads = R.flatMap(r => HEAD[out.device].flatMap(([n, re]) => { const g = new RegExp(re.source, 'gi'), o = []; for (let m; (m = g.exec(r.s));) { const b = span(r, m.index, m.index + m[0].length); if (b) o.push({ n, b }); } return o; }));
    const section = b => { let best = null; for (const h of heads) { const dy = (b.y0 + b.y1) / 2 - (h.b.y0 + h.b.y1) / 2; if (dy < -.4 * (h.b.y1 - h.b.y0) || Math.abs(h.b.x0 - b.x0) > .22 * W || b.x1 < h.b.x0 - .12 * W) continue; const d = Math.max(dy, 0) + .35 * Math.abs(h.b.x0 - b.x0); if (!best || d < best.d) best = { d, n: h.n }; } return best?.n || ''; };
    const add = (k, v, box, weak) => (found[k] ||= []).push({ v, box, weak });
    for (const r of R) for (const [k, [label, lo, hi, dec, sec, scan]] of Object.entries(out.device === 'Pentacam' ? PENTA : SIRI)) {
      const g = new RegExp(label.source, label.flags.replace('g', '') + 'g');
      for (let m; (m = g.exec(r.s));) {
        if (!m[0]) { g.lastIndex++; continue; }
        const e = m.index + m[0].length, lb = span(r, m.index, e); if (!lb) continue;
        if (sec && section(lb) !== sec && !(sec === 'progression' && /progression/i.test(r.s))) continue;
        const rest = r.s.slice(e), stop = rest.search(/[A-Za-z]{3,}|[A-Z][a-z]?\s?\d?\s?[:=]/), part = stop >= 0 && !scan ? rest.slice(0, stop) : rest, list = [...part.matchAll(new RegExp(num, 'g'))];
        const pick = scan ? list.find(q => { const v = Number(q[0].replace(/\s/g, '')); return v >= lo && v <= hi; }) : list[0]; if (!pick) continue;
        if (!scan && /[A-Za-z]{2,}|\d/.test(part.slice(0, pick.index))) continue;
        const t = pick[0].replace(/\s/g, ''), v = Number(t), a = e + pick.index + pick[0].length - pick[0].trimStart().length, vb = span(r, a, e + pick.index + pick[0].length); if (!vb || !(v >= lo && v <= hi) || vb.x0 - lb.x1 > .22 * W) continue;
        if (/^[\d.]/.test(r.s.slice(e + pick.index + pick[0].length))) continue;
        const d = (t.split('.')[1] || '').length; add(k, v, join(lb, vb), dec !== null && d !== dec);
        const after = r.s.slice(e + pick.index + pick[0].length);
        if (k === 'thin' && out.device === 'Pentacam') { const c = [...after.matchAll(/([+\-])\s?(\d\.\d\d)/g)].slice(0, 2); if (c.length === 2) c.forEach((q, i) => { const o = e + pick.index + pick[0].length + q.index; add(i ? 'thin_y' : 'thin_x', Number(q[1] + q[2]), join(lb, span(r, o, o + q[0].length)), false); }); }
        if (out.device === 'Sirius' && (k === 'K1' || k === 'K2')) { const q = after.match(/@\s?(\d{1,3})\s?(?:°|o|º)?/); if (q && Number(q[1]) <= 180) add(k === 'K1' ? 'ax1' : 'ax2', Number(q[1]), join(lb, vb), false); }
      }
    }
    for (const r of R) {
      if (out.device === 'Pentacam') for (const [rk, kk] of [['Rf', /\bK\s?[1lI|]\b/], ['Rs', /\bK\s?2\b/]]) {   // a radius counts as front or back only when the K printed on the same line shows which
        const m = r.s.match(new RegExp((rk === 'Rf' ? 'R\\s?f' : 'R\\s?s') + '\\s?[:=]?\\s?(\\d\\.\\d\\d)\\s?mm')); if (!m) continue; const rest = r.s.slice(m.index + m[0].length), q = rest.match(new RegExp(kk.source + `\\s?[:=]?\\s?(${num})`)); if (!q) continue;
        const kv = Math.abs(Number(q[1].replace(/\s/g, ''))), side = kv > 30 ? '' : kv < 14 ? 'b' : null; if (side !== null) add(rk + side, Number(m[1]), span(r, m.index, m.index + m[0].length), false);
      } else {
        const c = r.s.match(/\bClass\b\s?[:=]?\s?(Normal|Suspect\s?keratoconus|Keratoconus(?:\s?compatible)?|Abnormal(?:\s?or\s?treated)?)\b/i); if (c) add('Class', c[1], span(r, c.index, c.index + c[0].length), false);
        const a = r.s.match(/\bCCT\s?\+\s?AD\s?[:=]?\s?\d\.\d+\s?(?:mm)?\s?\+\s?(\d\.\d+)/i); if (a) add('ACD', Number(a[1]), span(r, a.index, a.index + a[0].length), false);
      }
      const x = r.s.match(/\bExam(?:ination)?\b\.?\s?(?:Date)?\s?:?\s?(\d{1,2})[\/.\-](\d{1,2})[\/.\-](20\d\d)/i); if (x && !out.datePrinted) { out.datePrinted = `${x[1]}/${x[2]}/${x[3]}`; const [d, m] = [+x[1], +x[2]], f = n => String(n).padStart(2, '0'); if (d > 12 && m <= 12) out.date = `${x[3]}-${f(m)}-${f(d)}`; else if (m > 12 && d <= 12) out.date = `${x[3]}-${f(d)}-${f(m)}`; else if (d === m) out.date = `${x[3]}-${f(m)}-${f(d)}`; }
      const q = r.s.match(/\bQS\b\s?:?\s?([A-Za-z]+)/); if (q && !out.quality) out.quality = q[1].slice(0, 20);
      for (const z of r.s.matchAll(/\b(OD|OS)\b/g)) out.eyes.push(z[1]); const y = r.s.match(/\bEye\s?:?\s?(Right|Left)\b/i); if (y) out.eyes.push(/right/i.test(y[1]) ? 'OD' : 'OS');
    }
    for (const [k, l] of Object.entries(found)) { const u = [...new Set(l.map(o => o.v))]; out.values[k] = { v: l[0].v, box: l[0].box, weak: u.length > 1 || l.every(o => o.weak), all: u }; }
    return out;
  }

  const KEEP = new Set([...Object.keys(ZRS.P), ...Object.keys(ZRS.X)]);
  function compare(...R) {                          // a value needs two readings that agree and none that contradicts them
    const first = f => R.map(f).find(Boolean), dev = [...new Set(R.map(r => r.device).filter(Boolean))], out = { values: {}, given: {}, doubt: {}, box: {}, stop: null, device: dev[0] };
    if (!dev.length) out.stop = 'This does not look like a Pentacam or Sirius page, or the text is not sharp enough.'; else if (dev.length > 1) out.stop = 'The readings disagree on the device.';
    const votes = R.flatMap(r => r.eyes), od = votes.filter(e => e === 'OD').length, os = votes.length - od; out.eye = od && !os ? 'OD' : os && !od ? 'OS' : null; out.eyeClash = !!(od && os);
    const dates = R.map(r => r.date).filter(Boolean); out.date = dates.find((d, i) => dates.indexOf(d) !== i && dates.every(x => x === d)) || null; const printed = R.map(r => r.datePrinted).filter(Boolean); out.datePrinted = printed.find((d, i) => printed.indexOf(d) !== i) || ''; out.quality = first(r => r.quality) || '';
    for (const k of KEEP) { const l = R.map(r => r.values[k]).filter(Boolean); if (!l.length) continue; out.box[k] = l[0].box; const sure = l.filter(q => !q.weak), v = sure[0]?.v; if (sure.length > 1 && l.every(q => q.all.every(x => x === v))) out.values[k] = v; else out.doubt[k] = [...new Set(l.flatMap(q => q.all))].slice(0, 4); }
    return out;
  }
  /* The colour the printout gives a value: a filled box behind it (Pentacam) or a triangle before the label (Sirius). */
  function colour(cv, x, y, w, h, share) {
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(cv.width - x, Math.round(w)); h = Math.min(cv.height - y, Math.round(h)); if (w < 4 || h < 4) return null;
    const d = cv.getContext('2d').getImageData(x, y, w, h).data; let yel = 0, red = 0; for (let i = 0; i < d.length; i += 4) { const [r, g, b] = [d[i], d[i + 1], d[i + 2]], m = Math.max(r, g, b), n = Math.min(r, g, b); if (m < 110 || (m - n) / m < .42) continue; if (r > g * 1.7 && r > b * 1.7) red++; else if (r > b * 1.7 && g > b * 1.6 && Math.abs(r - g) < .3 * r) yel++; }
    const t = w * h; return red > share * t && red > yel ? 'abnormal' : yel > share * t ? 'borderline' : null;
  }
  const draw = (cv, x, y, w, h, s, hard) => { const t = document.createElement('canvas'); t.width = Math.round(w * s); t.height = Math.round(h * s); const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, x, y, w, h, 0, 0, t.width, t.height);
    if (hard) { const im = g.getImageData(0, 0, t.width, t.height), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (Math.min(d[i], d[i + 1], d[i + 2]) * .5 + (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) * .5 - 128) * 1.35 + 140)); d[i] = d[i + 1] = d[i + 2] = v; } g.putImageData(im, 0, 0); } return t; };
  async function pass(cv, ocr, nx, ny, edge, hard, tick) {
    const W = cv.width, H = cv.height, ov = nx > 1 ? .09 : 0, got = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = Math.max(0, i / nx - ov) * W, y = Math.max(0, j / ny - ov) * H, w = Math.min(1, (i + 1) / nx + ov) * W - x, h = Math.min(1, (j + 1) / ny + ov) * H - y, s = Math.max(.5, Math.min(3, edge / Math.max(w, h)));
      const r = await ocr(draw(cv, x, y, w, h, s, hard)); tick();
      for (const [t, x0, y0, x1, y1] of r.words) { const o = { t, x0: x + x0 / s, y0: y + y0 / s, x1: x + x1 / s, y1: y + y1 / s }; o.edge = nx > 1 ? Math.min(i ? o.x0 - x : 1e9, i < nx - 1 ? x + w - o.x1 : 1e9, j ? o.y0 - y : 1e9, j < ny - 1 ? y + h - o.y1 : 1e9) : 1e9; got.push(o); }
      got.angle ??= []; if (Math.abs(r.angle) < 12) got.angle.push(r.angle);
    }
    const keep = []; for (const o of got.sort((a, b) => b.edge - a.edge)) if (!keep.some(k => Math.min(k.x1, o.x1) - Math.max(k.x0, o.x0) > .3 * Math.min(k.x1 - k.x0, o.x1 - o.x0) && Math.min(k.y1, o.y1) - Math.max(k.y0, o.y0) > .4 * Math.min(k.y1 - k.y0, o.y1 - o.y0))) keep.push(o);   // overlapping parts see the same word twice: the one further from a cut edge is kept
    const an = (got.angle || []).sort((a, b) => a - b), a = -(an[an.length >> 1] || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return keep.map(o => { const x = (o.x0 + o.x1) / 2, y = (o.y0 + o.y1) / 2, dx = x * c - y * s - x, dy = x * s + y * c - y; return { t: o.t, x0: o.x0 + dx, x1: o.x1 + dx, y0: o.y0 + dy, y1: o.y1 + dy, dx, dy }; });
  }
  async function read(cv, ocr, stopped, say) {
    let n = 0, of = 9; const tick = () => { if (stopped()) throw { code: 'cancelled' }; say(++n, of); };
    const land = cv.width >= cv.height, W = cv.width, sets = [await pass(cv, ocr, 1, 1, 3200, false, tick), await pass(cv, ocr, land ? 4 : 2, land ? 2 : 4, 1900, true, tick)]; let R = sets.map(a => parse(a, W)), r = compare(...R);
    if (!r.stop && (Object.keys(r.doubt).length || !r.date || !r.eye)) { of = 15; sets.push(await pass(cv, ocr, land ? 3 : 2, land ? 2 : 3, 2300, false, tick)); R = sets.map(a => parse(a, W)); r = compare(...R); }
    r.snip = {}; const all = sets.flat();
    for (const [k, q] of Object.entries(r.box)) {
      const near = all.find(o => o.x0 >= q.x0 - 2 && o.x1 <= q.x1 + 2 && o.y0 >= q.y0 - 2 && o.y1 <= q.y1 + 2) || { dx: 0, dy: 0 }, h = q.y1 - q.y0, x0 = q.x0 - near.dx, y0 = q.y0 - near.dy, tri = r.device === 'Sirius' && /^(SI|BCV)[fb]$/.test(k), left = tri ? 2.2 : .6;
      const c = tri ? colour(cv, x0 - h * 2, y0 - h * .2, h * 2, h * 1.4, .1) : /_elev_thin$/.test(k) ? colour(cv, x0, y0, q.x1 - q.x0, h, .35) : null; if (c) r.given[k] = c;
      const x = Math.max(0, x0 - h * left), y = Math.max(0, y0 - h * .5), w = Math.min(cv.width - x, q.x1 - q.x0 + h * (left + 2.6)), hh = Math.min(cv.height - y, h * 2); r.snip[k] = draw(cv, x, y, w, hh, Math.max(.3, Math.min(2.5, 44 / hh))).toDataURL('image/jpeg', .8);
    }
    return r;
  }
  return { read, parse, compare, rows };
})();
if (typeof module !== 'undefined') module.exports = READER;
