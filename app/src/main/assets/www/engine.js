/* Zahran Refractive Suite: calculation engine.
   Every limit and formula is ported from the suite's skills. No page code in this file. */
const ZRS = (() => {
  // ---------- number helpers that behave like Python ----------
  function round(x, d = 0) {                       // exact decimal value, ties to even
    if (!isFinite(x)) return x;
    const s = Math.abs(x).toFixed(Math.min(100, d + 60)), cut = d ? s.indexOf('.') + 1 + d : s.indexOf('.');
    const rest = s.slice(cut).replace('.', '');
    let r = Number(Math.abs(x).toFixed(d));
    if (/^50*$/.test(rest)) { const down = s.slice(0, cut); r = Number(down); if (Number(down.replace('.', '').slice(-1)) % 2) r = Number((r + 10 ** -d).toFixed(d)); }
    return x < 0 ? -r : r;
  }
  const fix = (x, d) => { const r = round(x, d); return (r < 0 || Object.is(r, -0) ? '-' : '') + Math.abs(r).toFixed(d); };
  const mod = (a, n) => ((a % n) + n) % n;
  const rad = d => d * (Math.PI / 180), deg = r => r * (180 / Math.PI);
  const ok = v => v !== null && v !== undefined && v !== '';

  // ---------- reference values (corneal-topography-reader, refractive-pdf-report) ----------
  const up = (b, a) => v => v >= a ? 'abnormal' : v >= b ? 'borderline' : 'normal';
  const over = (b, a) => v => v > a ? 'abnormal' : v >= b ? 'borderline' : 'normal';
  const prov = b => v => v > b ? 'borderline' : 'normal';
  const D = [up(1.6, 2.6), 'below 1.6'];
  const BAD = 'Belin/Ambrósio', SIR = 'Sirius screening', FS = 'Front surface', EL = 'Elevation', TH = 'Thickness', AC = 'Anterior chamber';
  const P = {
    BAD_D: [BAD, 'BAD-D', '', 2, ...D], Df: [BAD, 'Df', '', 2, ...D], Db: [BAD, 'Db', '', 2, ...D],
    Dp: [BAD, 'Dp', '', 2, ...D], Dt: [BAD, 'Dt', '', 2, ...D], Da: [BAD, 'Da', '', 2, ...D],
    Class: [SIR, 'Class', '', 0, null, 'device class'],
    SIf: [SIR, 'SIf *', 'D', 2, prov(1.25), '1.25 or less'], SIb: [SIR, 'SIb *', 'D', 2, prov(.11), '0.11 or less'],
    KVf: [SIR, 'KVf *', 'µm', 1, prov(10.7), '10.7 or less'], KVb: [SIR, 'KVb *', 'µm', 1, prov(20), '20 or less'],
    BCVf: [SIR, 'BCVf *', 'D', 2, prov(.78), '0.78 or less'], BCVb: [SIR, 'BCVb *', 'D', 2, prov(.54), '0.54 or less'],
    RMSfA: [SIR, 'RMS/A front, 6 mm', 'µm/mm²', 2, up(.088, .13), 'below 0.088'],
    RMSbA: [SIR, 'RMS/A back, 6 mm', 'µm/mm²', 2, up(.212, .269), 'below 0.212'],
    RMSfA8: [SIR, 'RMS/A front, 8 mm', 'µm/mm²', 2, up(.088, .13), 'below 0.088'],
    RMSbA8: [SIR, 'RMS/A back, 8 mm', 'µm/mm²', 2, up(.212, .269), 'below 0.212'],
    apex_curv: [SIR, 'Apex curvature', 'D', 2, null, ''],
    K1: [FS, 'K1', 'D', 1, null, ''], K2: [FS, 'K2', 'D', 1, null, ''], Kmax: [FS, 'Kmax', 'D', 1, null, ''],
    astig: [FS, 'Astigmatism', 'D', 1, null, ''],
    Rmin: [FS, 'Rmin', 'mm', 2, v => v < 6.71 ? 'abnormal' : 'normal', '6.71 or more'],
    ISV: [FS, 'ISV', '', 0, over(37, 40), 'below 37'], IVA: [FS, 'IVA', 'mm', 2, over(.28, .31), 'below 0.28'],
    KI: [FS, 'KI', '', 2, v => v > 1.07 ? 'abnormal' : 'normal', '1.07 or less'],
    CKI: [FS, 'CKI', '', 2, v => v >= 1.03 ? 'abnormal' : 'normal', 'below 1.03'],
    IHA: [FS, 'IHA', 'µm', 1, over(19, 21), 'below 19'], IHD: [FS, 'IHD', '', 3, over(.014, .016), 'below 0.014'],
    front_elev_thin: [EL, 'Front elevation at thinnest', 'µm', 0, null, 'device colour'],
    front_diff: [EL, 'Front difference map', 'µm', 0, over(5, 7), 'below 5'],
    back_elev_thin: [EL, 'Back elevation at thinnest', 'µm', 0, null, 'device colour'],
    back_diff: [EL, 'Back difference map', 'µm', 0, over(12, 16), 'below 12'],
    thin: [TH, 'Thinnest point', 'µm', 0, null, ''], thin_dist: [TH, 'Vertex to thinnest', 'mm', 2, null, ''],
    PPImin: [TH, 'PPI min', '', 2, over(.80, .86), 'below 0.80'], PPIavg: [TH, 'PPI avg', '', 2, over(1.08, 1.17), 'below 1.08'],
    PPImax: [TH, 'PPI max', '', 2, over(1.40, 1.52), 'below 1.40'],
    ARTmax: [TH, 'ARTmax', 'µm', 0, v => v < 357 ? 'abnormal' : v <= 368 ? 'borderline' : 'normal', 'above 368'],
    ACD: [AC, 'ACD', 'mm', 2, null, ''], angle: [AC, 'Angle', '°', 1, null, ''],
  };
  // Printed values used for checks, staging and planning, but not listed in the report table
  const X = {
    Rf: ['Rf (K1 radius)', 'mm'], Rs: ['Rs (K2 radius)', 'mm'], Km: ['Km', 'D'], ax1: ['K1 axis (flat)', '°'], ax2: ['K2 axis (steep)', '°'],
    K1b: ['Back K1', 'D'], K2b: ['Back K2', 'D'], Rfb: ['Back Rf', 'mm'], Rsb: ['Back Rs', 'mm'], Q: ['Q front', ''],
    apex: ['Thickness at apex', 'µm'], pupil: ['Thickness at pupil centre', 'µm'], ARTavg: ['ART avg', 'µm'],
    thin_x: ['Thinnest x', 'mm'], thin_y: ['Thinnest y', 'mm'], ARC: ['ARC, 3 mm at thinnest', 'mm'], PRC: ['PRC, 3 mm at thinnest', 'mm'],
  };
  const FLAGGED = ['normal', 'borderline', 'abnormal'];
  const flagOf = (key, value, given) => {          // same order of precedence as make_report.py cell()
    if (!ok(value)) return { flag: 'none', text: '' };
    if (String(value).toLowerCase() === 'unreadable') return { flag: 'unreadable', text: 'unreadable' };
    let [group, label, unit, dec, rule] = P[key];
    if (typeof value === 'number') {
      if (group === SIR && FLAGGED.includes(given)) rule = null;
      const flag = rule ? rule(value) : (given || 'none');
      const clash = !!(rule && given && given !== flag && given !== 'none');
      return { flag, clash, text: fix(value, dec) + (unit === '°' ? unit : unit ? ' ' + unit : '') };
    }
    return { flag: given || 'none', text: String(value) };
  };
  const classFlag = s => /compatible/i.test(s) ? 'abnormal' : /suspect/i.test(s) ? 'borderline' : /normal/i.test(s) ? 'normal' : 'none';

  // ---------- consistency checks ----------
  function check(v, device = 'Pentacam') {
    const f = [], g = k => v[k], has = (...k) => k.every(x => typeof v[x] === 'number');
    const near = (n, calc, seen, tol) => { if (Math.abs(calc - seen) > tol) f.push(`${n}: printed ${seen}, expected about ${fix(calc, 2)}`); };
    for (const [k, r] of [['K1', 'Rf'], ['K2', 'Rs'], ['Kmax', 'Rmin']]) if (has(k, r)) near(`${k} vs ${r}`, 337.5 / g(r), g(k), .3);
    if (device === 'Pentacam') for (const [k, r] of [['K1b', 'Rfb'], ['K2b', 'Rsb']]) if (has(k, r)) near(`${k} vs ${r}`, 40 / g(r), Math.abs(g(k)), .15);
    if (has('K1', 'K2', 'astig')) near('astig', g('K2') - g('K1'), Math.abs(g('astig')), .15);
    if (has('K1', 'K2', 'Km')) near('Km', (g('K1') + g('K2')) / 2, g('Km'), .2);
    if (has('K1', 'K2') && g('K1') > g('K2')) f.push('K1 is steeper than K2: swapped?');
    if (has('K2', 'Kmax') && g('Kmax') < g('K2') - .1) f.push('Kmax is below K2');
    if (has('ax1', 'ax2')) { const d = mod(Math.abs(g('ax1') - g('ax2')), 180); if (Math.abs(d - 90) > 2) f.push('K1 and K2 axes are not 90 degrees apart'); }
    for (const p of ['apex', 'pupil']) if (has('thin', p) && g('thin') > g(p)) f.push(`thinnest is thicker than ${p}`);
    if (has('PPImin', 'PPIavg', 'PPImax') && !(g('PPImin') <= g('PPIavg') && g('PPIavg') <= g('PPImax'))) f.push('PPI min/avg/max out of order');
    for (const [a, p] of [['ARTmax', 'PPImax'], ['ARTavg', 'PPIavg']]) if (has(a, p, 'thin')) {
      const lo = g('thin') / (g(p) + .06), hi = g('thin') / (g(p) - .06);
      if (!(lo <= g(a) && g(a) <= hi)) f.push(`${a}: printed ${g(a)}, expected ${fix(lo, 0)}-${fix(hi, 0)}`);
    }
    const lim = { K1: [30, 75], K2: [30, 80], Kmax: [35, 100], thin: [200, 750], apex: [200, 750], Rf: [4.5, 11], Rs: [4.2, 11], Rfb: [3, 9.5], Rsb: [3, 9.5], ACD: [1.3, 5] };
    for (const k in lim) if (has(k) && !(lim[k][0] <= g(k) && g(k) <= lim[k][1])) f.push(`${k}=${g(k)} is implausible: re-read`);
    return f;
  }

  // ---------- ectasia screening ----------
  const DOMAINS = {
    Pentacam: { 'Front curvature': ['Rmin', 'ISV', 'IVA', 'KI', 'CKI', 'IHA', 'IHD'], 'Front elevation': ['front_diff', 'front_elev_thin', 'Df'],
      'Back surface': ['back_diff', 'back_elev_thin', 'Db'], 'Thickness profile': ['PPImin', 'PPIavg', 'PPImax', 'ARTmax', 'Dp', 'Dt', 'Da'] },
    Sirius: { 'Front curvature': ['SIf', 'BCVf', 'RMSfA', 'RMSfA8'], 'Front elevation': ['KVf'],
      'Back surface': ['SIb', 'KVb', 'BCVb', 'RMSbA', 'RMSbA8'], 'Thickness profile': [] },
  };
  /* eye: {values, given, quality, surgery (bool), together: 'yes'|'no'|'unsure', fellowKC (bool)} */
  function screen(eye, device) {
    const val = eye.values || {}, given = eye.given || {}, dom = {}, why = [];
    for (const [name, keys] of Object.entries(DOMAINS[device])) {
      const cells = keys.filter(k => ok(val[k])).map(k => ({ k, v: val[k], ...flagOf(k, val[k], given[k]) }));
      const seen = cells.filter(c => FLAGGED.includes(c.flag));
      const worst = ['abnormal', 'borderline', 'normal'].find(f => seen.some(c => c.flag === f)) || 'not available';
      dom[name] = { state: worst, unread: cells.filter(c => c.flag === 'unreadable').map(c => c.k), drivers: seen.filter(c => c.flag === worst && worst !== 'normal') };
    }
    const st = n => dom[n].state, names = Object.keys(dom);
    const abn = names.filter(n => st(n) === 'abnormal'), bor = names.filter(n => st(n) === 'borderline');
    const main = device === 'Pentacam' ? flagOf('BAD_D', val.BAD_D, given.BAD_D) : ok(val.Class) ? { flag: given.Class || classFlag(String(val.Class)), text: String(val.Class) } : { flag: 'none', text: '' };
    const mainThere = device === 'Pentacam' ? typeof val.BAD_D === 'number' : typeof val.SIb === 'number' || typeof val.KVb === 'number' || typeof val.BCVb === 'number';
    const list = ns => ns.map(n => `${n.toLowerCase()} (${dom[n].drivers.map(d => `${P[d.k][1].replace(' *', '')} ${d.text}`).join(', ')})`).join('; ');
    const base = () => {
      if (st('Back surface') === 'abnormal' && ['Front curvature', 'Front elevation', 'Thickness profile'].some(n => st(n) === 'abnormal')) {
        if (eye.together === 'yes') return ['Consistent with ectasia', `Back surface and ${abn.filter(n => n !== 'Back surface').join(' and ').toLowerCase()} abnormal at the same location`];
        why.push(eye.together === 'no' ? 'Back and front or thickness findings are abnormal but do not coincide in location' : 'Meets the values for consistent with ectasia; confirm on the maps whether the findings coincide in location');
        return ['Suspicious', `Abnormal: ${list(abn)}`];
      }
      if (abn.length) return ['Suspicious', `Abnormal: ${list(abn)}`];
      if (bor.length >= 2) return ['Suspicious', `Borderline in ${bor.length} domains: ${list(bor)}`];
      if (st('Back surface') === 'borderline') return ['Suspicious', `Borderline ${list(bor)}`];
      if (['borderline', 'abnormal'].includes(main.flag)) return ['Suspicious', `${device === 'Pentacam' ? 'BAD-D' : 'Device class'} ${main.text}${bor.length ? `; borderline ${list(bor)}` : ' with each domain normal'}`];
      if (bor.length === 1) return ['No tomographic signs, repeat advised', `Only borderline finding: ${list(bor)}`];
      if (eye.fellowKC) return ['Suspicious', 'Fellow eye has keratoconus or ectasia; ectasia is a bilateral disease'];
      return ['No tomographic signs', 'All available domains normal'];
    };
    let category, reason, leaning = null;
    if (!Object.values(val).some(ok)) [category, reason] = ['Cannot be judged', 'No page supplied for this eye'];
    else if (eye.surgery) [category, reason] = ['Cannot be judged', 'Previous corneal surgery or crosslinking: normative indices do not apply'];
    else if (eye.quality === 'poor') [category, reason] = ['Cannot be judged', 'Poor scan quality'];
    else {
      [category, reason] = base();
      if (eye.fellowKC && category === 'No tomographic signs, repeat advised') [category, reason] = ['Suspicious', reason + '; fellow eye has keratoconus or ectasia'];
      const unread = names.flatMap(n => dom[n].unread).map(k => P[k][1].replace(' *', ''));
      if (unread.length && category.startsWith('No tomographic')) { leaning = category; category = 'Provisional'; reason = `Not read: ${unread.join(', ')}. Leaning: ${leaning.toLowerCase()}`; }
      const noBack = st('Back surface') === 'not available';
      if (!mainThere || noBack) {
        leaning ??= category; category = 'Provisional';
        reason = `${device === 'Pentacam' ? (mainThere ? 'No back-surface finding read' : 'No Belin/Ambrósio D value') : 'Keratoconus screening block missing or unreadable'}. Leaning: ${leaning.toLowerCase()}. ${reason}`;
      }
    }
    if (typeof val.thin === 'number' && val.thin <= 496 && device === 'Pentacam' && abn.length === 1 && abn[0] === 'Thickness profile' && !bor.length)
      why.push('Thinnest point is 496 µm or less and only the thickness domain (with or without BAD-D) is abnormal: this may be a thin normal cornea. In one series BAD-D was normal in only 46% of such healthy eyes');
    if (abn.concat(bor).length && abn.concat(bor).every(n => n.startsWith('Front')) && st('Back surface') === 'normal' && ['normal', 'not available'].includes(st('Thickness profile')))
      why.push('Front changes with a normal back surface: contact lens warpage or dry eye is possible. Repeat after lens cessation');
    return { category, reason, leaning, domains: dom, main, notes: why };
  }
  function pair(od, os) {
    const out = [];
    for (const k of ['K1', 'K2', 'Km', 'Kmax', 'thin', 'ARTmax', 'BAD_D', 'back_elev_thin', 'SIb', 'KVb'])
      if (typeof od[k] === 'number' && typeof os[k] === 'number') out.push(`${k}: OD ${od[k]}, OS ${os[k]}, difference ${fix(Math.abs(od[k] - os[k]), 2)}`);
    for (const [n, e, s] of [['OD', od, -1], ['OS', os, 1]]) {
      const x = e.thin_x, y = e.thin_y;
      if (typeof x === 'number' && typeof y === 'number') {
        const side = x * s > 0 ? 'temporal' : 'nasal';
        out.push(`${n} thinnest: ${fix((x * x + y * y) ** .5, 2)} mm from vertex, ${y < 0 ? 'inferior' : 'superior'}-${side}`);
        if (side === 'nasal' && Math.abs(x) > .3) out.push(`${n}: thinnest is nasal; confirm the eye label`);
      }
    }
    return out;
  }

  // ---------- staging ----------
  const CUT = { ARC: [7.25, 7.05, 6.35, 6.15], PRC: [5.90, 5.70, 5.15, 4.95], thin: [490, 450, 400, 300] };
  function stage(v) {
    const r = {};
    for (const [n, k] of [['A', 'ARC'], ['B', 'PRC'], ['C', 'thin']]) r[n] = ok(v[k]) ? CUT[k].filter(c => v[k] <= c).length : null;
    r.D = ok(v.BDVA) ? [1, .5, .2, .05].filter(c => v.BDVA < c).length : null;
    return r;
  }
  function severity(r) {
    const g = Object.values(r).filter(x => x !== null);
    if (g.includes(4)) return 'severe';
    if (g.length < 4) return null;
    return g.reduce((a, b) => a + b, 0) <= 1 ? 'mild' : 'moderate';
  }
  function boundaries(v) {
    const out = [], near = { ARC: [.11, 'A', 'mm'], PRC: [.13, 'B', 'mm'], thin: [20, 'C', 'µm'] };
    for (const k in near) if (ok(v[k])) CUT[k].forEach((c, i) => {
      const d = v[k] - c;
      if (Math.abs(d) <= near[k][0] + 1e-9) out.push(`${near[k][1]}: ${v[k]} ${near[k][2]} is ${fix(Math.abs(d), k === 'thin' ? 0 : 2)} ${near[k][2]} ${d > 0 ? 'above' : 'below'} the ${c} cut-off; neighbouring grade ${near[k][1]}${d > 0 ? i + 1 : i}`);
    });
    return out;
  }

  // ---------- progression ----------
  const ANY = { ARC: [.106, -1], PRC: [.131, -1], ARTmax: [44, -1], BAD_D: [.81, 1] };
  const SEV = { mild: { K1: [.72, 1], K2: [.77, 1], Kmax: [1.48, 1], thin: [21.4, -1] }, moderate: { K1: [.78, 1], K2: [.80, 1], Kmax: [1.74, 1], thin: [33.3, -1] }, severe: { K1: [1.40, 1], K2: [1.60, 1], Kmax: [3.18, 1], thin: [42.7, -1] } };
  const DOM = { ARC: 'front', K1: 'front', K2: 'front', Kmax: 'front', PRC: 'back', thin: 'thickness', ARTmax: 'thickness' };
  function change(a, b, months, sev = 'moderate', poor = false, cxl = false) {
    const rows = [], worse = new Set(), half = new Set();
    for (const [k, [l, s]] of Object.entries({ ...ANY, ...SEV[sev] })) {
      if (!ok(a[k]) || !ok(b[k])) continue;
      const d = b[k] - a[k], w = round(d * s, 4);
      const flag = w > l ? 'worse beyond noise' : -w > l ? 'better beyond noise' : 'within noise';
      rows.push([k, a[k], b[k], round(d, 3), l, flag, months >= 6 ? round(d * 12 / months, 2) : null]);
      const dom = DOM[k];
      if (dom && !(cxl && dom === 'thickness')) { if (w > l) worse.add(dom); if (w > l / 2) half.add(dom); }
    }
    if (!rows.length) return [rows, 'Cannot be judged', []];
    const r = worse.size > 1 && !poor ? 'Worse beyond noise' : worse.size || half.size > 1 ? 'Possible progression' : 'No change beyond noise';
    return [rows, r, [...worse].sort()];
  }

  // ---------- surgery ----------
  const LIMITS = { lasik_rsb_min: 250, lasik_rsb_caution: 300, smile_rsb_min: 250, smile_rsb_caution: 280, prk_rsb_min: 300, prk_rsb_caution: 350, prk_thin_min: 480, pta_high: 40, thin_caution: 500, flap: 110, cap: 120, epi: 50 };
  function plan(proc, thinnest, removed, { central, flap, cap, epi } = {}, L = LIMITS) {
    const r = { proc, flags: [] }; let top;
    if (proc === 'prk' && thinnest < L.prk_thin_min) r.flags.push(`OUTSIDE: thinnest ${thinnest} below ${L.prk_thin_min}`);
    else if (thinnest < L.thin_caution) r.flags.push(`caution: thinnest ${thinnest} below ${L.thin_caution}`);
    if (proc === 'prk') {
      if (!ok(epi)) r.flags.push(`estimate: epithelium assumed ${L.epi}`);
      top = epi || L.epi; r.total_left = thinnest - removed; r.pta_no_limit = round(100 * (top + removed) / thinnest, 1);
    } else top = proc === 'lasik' ? (flap || L.flap) : (cap || L.cap);
    const rsb = r.rsb = thinnest - top - removed, lo = L[proc + '_rsb_min'], ca = L[proc + '_rsb_caution']; r.top = top;
    if (rsb < lo) r.flags.push(`OUTSIDE: residual bed ${rsb} below ${lo}`);
    else if (rsb < ca) r.flags.push(`caution: residual bed ${rsb} below ${ca}`);
    if (proc === 'lasik') {
      r.pta_thinnest = round(100 * (top + removed) / thinnest, 1);
      if (central) r.pta_central = round(100 * (top + removed) / central, 1);
      if (Math.max(r.pta_thinnest, r.pta_central || 0) >= L.pta_high) r.flags.push(`caution: PTA at or above ${L.pta_high}%`);
    }
    return r;
  }
  function erss(topo, rsb, age, ct, mrse) {
    let p = { normal: 0, abt: 1, steep_sra: 3, ffkc: 4 }[topo]; const m = -mrse;
    p += rsb > 300 ? 0 : rsb >= 280 ? 1 : rsb >= 260 ? 2 : rsb >= 240 ? 3 : 4;
    p += age > 30 ? 0 : age >= 26 ? 1 : age >= 22 ? 2 : 3;
    p += ct > 510 ? 0 : ct > 480 ? 2 : ct > 450 ? 3 : 4;
    p += m <= 8 ? 0 : m <= 10 ? 1 : m <= 12 ? 2 : m <= 14 ? 3 : 4;
    return [p, p <= 2 ? 'low' : p === 3 ? 'moderate' : 'high'];
  }

  // ---------- K calculations ----------
  const RATIO = { default: .80, lasik: .84, prk: .78, smile: .71 };
  const netk = (rf, rb) => 376 / rf - 40 / rb, corneal = (rx, v = 12) => rx / (1 - v / 1000 * rx);
  const koch = k => 1.114 * k - 6.1, shammas = k => 1.14 * k - 6.8;
  const expected = (km, se, proc = 'default') => round(km + (se < 0 ? RATIO[proc] * se : se), 1);
  const history = (kmPre, sePre, sePost, v = 12) => round(kmPre - (corneal(sePost, v) - corneal(sePre, v)), 2);
  const achieved = (kmPre, kmPost, sePre, sePost) => { const d = sePost - sePre; return [round(kmPre - kmPost, 2), Math.abs(d) >= 1 ? round((kmPre - kmPost) / d, 2) : null]; };
  function sia(k1a, k2a, sa, k1b, k2b, sb) {
    const ca = k2a - k1a, cb = k2b - k1b;
    const x = cb * Math.cos(rad(2 * sb)) - ca * Math.cos(rad(2 * sa)), y = cb * Math.sin(rad(2 * sb)) - ca * Math.sin(rad(2 * sa));
    return [round(Math.hypot(x, y), 2), round(mod(deg(Math.atan2(y, x)) / 2, 180))];
  }

  // ---------- ablation ----------
  const depth = (se, oz, perD) => round(se * (perD ? perD : oz ** 2 / 3), 1);
  const postK = (km, se) => round(km + (se < 0 ? .8 * se : se), 1);
  function mismatch(rc, ra, cc, ca) {
    let d = mod(Math.abs(ra - ca), 180); d = Math.min(d, 180 - d);
    const x = Math.abs(rc) * Math.cos(rad(2 * ra)) - Math.abs(cc) * Math.cos(rad(2 * ca)), y = Math.abs(rc) * Math.sin(rad(2 * ra)) - Math.abs(cc) * Math.sin(rad(2 * ca));
    return [round(d, 1), round(Math.hypot(x, y), 2), round(mod(deg(Math.atan2(y, x)) / 2, 180))];
  }

  // ---------- wavefront ----------
  const rms = v => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
  function wave(z, zone, hoa, loa, tol = .01) {    // z: {"n,m": um}
    const e = Object.entries(z).map(([k, c]) => [...k.split(',').map(Number), c]), g = (n, m) => z[`${n},${m}`] || 0, f = [];
    const hi = e.filter(q => q[0] >= 3).map(q => q[2]), lo = e.filter(q => q[0] === 1 || q[0] === 2).map(q => q[2]), l2 = e.filter(q => q[0] === 2).map(q => q[2]);
    if (ok(hoa) && Math.abs(rms(hi) - hoa) > tol) f.push(`RMS HOA: printed ${hoa}, from coefficients ${fix(rms(hi), 3)}`);
    if (ok(loa) && Math.abs(rms(lo) - loa) > tol && Math.abs(rms(l2) - loa) > tol) f.push(`RMS LOA: printed ${loa}, from coefficients ${fix(rms(lo), 3)}`);
    return [{ HOA: round(rms(hi), 3), coma: round(Math.hypot(g(3, -1), g(3, 1)), 3), coma_axis: round(mod(deg(Math.atan2(g(3, -1), g(3, 1))), 360)),
      coma_total: round(rms([g(3, -1), g(3, 1), g(5, -1), g(5, 1)]), 3), trefoil: round(Math.hypot(g(3, -3), g(3, 3)), 3), SA: g(4, 0),
      defocus_eq: round(4 * Math.sqrt(3) * rms(hi) / (zone / 2) ** 2, 2) }, f];
  }
  const siriusWave = { HOA: over2(.40, .65), coma: over2(.20, .57), trefoil: over2(.20, .34) };
  function over2(b, a) { return v => v > a ? 'abnormal' : v > b ? 'borderline' : 'normal'; }

  return { round, fix, ok, P, X, SIR, DOMAINS, flagOf, classFlag, check, screen, pair, stage, severity, boundaries, change, LIMITS, plan, erss, RATIO, netk, corneal, koch, shammas, expected, history, achieved, sia, depth, postK, mismatch, wave, siriusWave };
})();
if (typeof module !== 'undefined') module.exports = ZRS;
