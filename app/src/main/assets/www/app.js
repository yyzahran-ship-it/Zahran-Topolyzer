/* Zahran Refractive Suite: screens and state. Calculations are in engine.js, the PDF in report.js, page reading in reader.js. */
{
const VERSION = '2.1.0 (Android)', E2 = ['OD', 'OS'], $ = s => document.querySelector(s), { ok, fix, round, P, X } = ZRS;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const eye0 = () => ({ quality: 'OK', surgery: false, together: 'unsure', fellowKC: false, values: {}, given: {}, doubt: {} });
const blank = () => ({ id: null, device: 'Pentacam', date: '', study: '', verified: false, comment: '', eyes: { OD: eye0(), OS: eye0() }, rx: { OD: {}, OS: {} },
  stage: { OD: {}, OS: {} }, prog: { date: '', sev: 'moderate', poor: false, cxl: false, OD: {}, OS: {} }, surg: { L: { ...ZRS.LIMITS }, mine: false, OD: {}, OS: {} }, k: { OD: {}, OS: {} }, abl: { OD: {}, OS: {} }, wave: { OD: { z: {} }, OS: { z: {} } } });
let S = blank(), pages = [], cases = {}, store = null, saver, msg = '', making = false, made = false, snip = { OD: {}, OS: {} };   // snip: small pictures of the printed values, kept in memory only
const get = p => p.split('/').reduce((o, k) => o?.[k], S), set = (p, v) => { const a = p.split('/'), k = a.pop(), o = a.reduce((q, i) => q[i] ??= {}, S); if (v === '' || v === null) delete o[k]; else o[k] = v; };
const N = v => typeof v === 'number', has = e => Object.values(S.eyes[e].values).some(ok) || Object.keys(S.eyes[e].doubt).length > 0;
const sirius = () => S.device === 'Sirius', dmy = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
const vis = k => sirius() ? P[k][0] === ZRS.SIR || ['K1', 'K2', 'Kmax', 'astig', 'thin', 'thin_dist', 'ACD', 'angle'].includes(k) : P[k][0] !== ZRS.SIR;
const xvis = k => !sirius() || !['K1b', 'K2b', 'Rfb', 'Rsb', 'ARTavg', 'Rf', 'Rs'].includes(k);
const V = e => Object.fromEntries(Object.entries(S.eyes[e].values).filter(([k]) => P[k] ? vis(k) : xvis(k)));   // values of this device only
const VU = e => ({ ...V(e), ...Object.fromEntries(Object.keys(S.eyes[e].doubt).filter(k => P[k] ? vis(k) : xvis(k)).map(k => [k, 'unreadable'])) });   // open doubts count as unreadable
const scr = e => ZRS.screen({ ...S.eyes[e], values: VU(e), fellowKC: S.eyes[e].fellowKC || other(e) }, S.device);
const other = e => { const f = e === 'OD' ? 'OS' : 'OD', q = S.eyes[f]; return has(f) && ZRS.screen({ ...q, values: VU(f) }, S.device).category === 'Consistent with ectasia'; };
const SE = e => N(S.rx[e].sph) ? S.rx[e].sph + (S.rx[e].cyl || 0) / 2 : null;

// ---------- input helpers ----------
const inp = (p, label, unit = '', x = '') => `<label>${label}${unit ? ` (${unit})` : ''}<input id="${p}" data-p="${p}" data-n inputmode="text" autocomplete="off" value="${esc(get(p))}" ${x}></label>`;
const sel = (p, label, o) => `<label>${label}<select id="${p}" data-p="${p}">${o.map(([v, t]) => `<option value="${v}" ${String(get(p) ?? '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
const chk = (p, label) => `<label class="chk"><input type="checkbox" id="${p}" data-p="${p}" ${get(p) ? 'checked' : ''}><span>${label}</span></label>`;
const dat = (p, label) => `<label>${label}<input type="date" id="${p}" data-p="${p}" value="${esc(get(p))}"></label>`;
const both = f => `<div class="two">${E2.map(e => `<section class="eye"><b>${e}${has(e) ? '' : ' <span class="soft">no values entered</span>'}</b>${f(e)}</section>`).join('')}</div>`;
const rxs = () => `<h3>Refraction, minus cylinder</h3>${both(e => `<div class="fs">${inp(`rx/${e}/sph`, 'Sphere', 'D')}${inp(`rx/${e}/cyl`, 'Cylinder', 'D')}${inp(`rx/${e}/axis`, 'Axis', '°')}</div>`)}`;
const cell = v => { v = v && typeof v === 'object' ? v : { value: v }; const f = v.flag && v.flag !== 'none' && v.flag !== 'normal' ? v.flag : ''; return `<td class="${f}">${esc(v.value ?? '')}</td>`; };
const tab = x => `<h3>${esc(x.title)}</h3><div class="scroll"><table class="out"><thead><tr><th>Item</th><th>OD</th><th>OS</th><th>Limit or note</th></tr></thead><tbody>${x.rows.map(r => `<tr><td>${esc(r.label)}</td>${cell(r.OD)}${cell(r.OS)}<td class="soft">${esc(r.reference || '')}</td></tr>`).join('')}</tbody></table></div>`;
const show = m => m.extra.map(tab).join('') + (m.notes.length ? `<ul>${m.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '') || '<p class="soft">Enter the values above and the result appears here.</p>';
/* rows builder: r(label, eye, value, flag, reference) collects both eyes under one label */
const book = title => { const m = new Map(); return { put(l, e, value, flag = 'none', reference = '') { const r = m.get(l) || { label: l, reference }; r[e] = { value, flag }; if (reference) r.reference = reference; m.set(l, r); }, get out() { return m.size ? [{ title, rows: [...m.values()] }] : []; } }; };

// ---------- modules: each returns {extra, notes} for the screen and the PDF ----------
const M = {
  stage() {
    const t = book('Belin ABCD stage'), notes = [];
    for (const e of E2) {
      const v = V(e), q = S.stage[e]; if (!has(e)) continue; const known = q.known || scr(e).category === 'Consistent with ectasia';
      if (!known) { if (q.BDVA || N(v.ARC) || N(v.PRC)) t.put('Stage', e, 'not staged: ectasia not established'); continue; }
      const c = { ARC: N(v.ARC) ? v.ARC : null, PRC: N(v.PRC) ? v.PRC : null, thin: N(v.thin) ? v.thin : null, BDVA: N(q.BDVA) ? q.BDVA : null }, r = ZRS.stage(c), s = ZRS.severity(r), g = Object.values(r).filter(x => x !== null);
      const w = (n, k, d, u) => t.put({ A: 'A: ARC', B: 'B: PRC', C: 'C: thinnest', D: 'D: BDVA' }[n], e, r[n] === null ? 'not available' : `${fix(c[k], d)}${u} (${n}${r[n]})`);
      w('A', 'ARC', 2, ' mm'); w('B', 'PRC', 2, ' mm'); w('C', 'thin', 0, ' µm'); w('D', 'BDVA', 2, '');
      t.put('Stage', e, ['A', 'B', 'C', 'D'].map(n => r[n] === null ? `${n}: n/a` : n + r[n]).join(' ') + (q.scar ? ' ' + q.scar : ''));
      t.put('Severity', e, s || (g.filter(x => x > 0).length > 1 || g.some(x => x > 1) ? 'at least moderate' : 'severity not available'), 'none', 'Global Consensus 2026');
      ZRS.boundaries(c).forEach(b => notes.push(`${e} close to a boundary. ${b}`));
      if (S.eyes[e].surgery) notes.push(`${e}: after corneal surgery or crosslinking, thickness and front radius also reflect the procedure.`);
    }
    if (notes.length) notes.push('A change of grade is not progression; only the comparison of visits can show that.');
    return { extra: t.out, notes };
  },
  prog() {
    const q = S.prog, extra = [], notes = [], mo = q.date && S.date ? round((new Date(S.date) - new Date(q.date)) / 864e5 / 30.4375, 1) : null;
    for (const e of E2) {
      const a = Object.fromEntries(Object.entries(q[e]).filter(([, v]) => N(v))), b = Object.fromEntries(Object.entries(V(e)).filter(([, v]) => N(v)));
      if (S.eyes[e].surgery) delete b.BAD_D; if (!Object.keys(a).length) continue;
      if (mo === null || mo <= 0) { notes.push(`${e}: enter both exam dates, the earlier one first.`); continue; }
      const cat = `${dmy(q.date)} to ${dmy(S.date)}, ${mo} months`, dec = { ARC: 2, PRC: 2, BAD_D: 2, thin: 0, ARTmax: 0 }, lab = { ARC: 'ARC (mm)', PRC: 'PRC (mm)', K1: 'K1 (D)', K2: 'K2 (D)', Kmax: 'Kmax (D)', thin: 'Thinnest (µm)', ARTmax: 'ARTmax (µm)', BAD_D: 'BAD-D' }, f = (k, v) => fix(v, dec[k] ?? 1), sg = (k, d) => (d > 0 ? '+' : '') + f(k, d);
      if (sirius()) {
        const rows = ['K1', 'K2', 'Kmax', 'thin'].filter(k => N(a[k]) && N(b[k])).map(k => ({ label: lab[k], [e]: `${f(k, a[k])} to ${f(k, b[k])} (${sg(k, b[k] - a[k])})`, reference: 'no Sirius noise limit set' }));
        if (rows.length) { extra.push({ title: `Change between visits, ${e}: ${cat}`, rows }); notes.push(`${e}: the suite has no Sirius noise limits, so progression is not judged. The changes are listed only.`); } continue;
      }
      const [rows, res, dom] = ZRS.change(a, b, mo, q.sev, !!q.poor, !!q.cxl), rf = { 'Worse beyond noise': 'abnormal', 'Possible progression': 'borderline' }[res] || 'none';
      if (!rows.length) { notes.push(`${e}: no value is present at both visits.`); continue; }
      extra.push({ title: `Change between visits, ${e}: ${cat}`, rows: [{ label: 'Result', [e]: { value: res, flag: rf }, reference: dom.length ? `Domains worse: ${dom.join(', ')}` : 'No domain worse beyond noise' },
        ...rows.map(([k, x, y, d, l, fl, yr]) => ({ label: lab[k], [e]: { value: `${f(k, x)} to ${f(k, y)} (${sg(k, d)})`, flag: fl === 'worse beyond noise' ? 'abnormal' : 'none' }, reference: `limit ${l}; ${fl}${yr !== null ? `; ${sg(k, yr)} per year` : ''}` }))] });
      const r = Object.fromEntries(rows.map(w => [w[0], w])), kd = r.Kmax?.[3], td = r.thin?.[3];
      if (N(kd) && r.Kmax[5] === 'within noise' && kd > (a.Kmax < 49 ? .67 : 1.42)) notes.push(`${e}: the Kmax rise is within the suite's limit but beyond the tighter published limit (${a.Kmax < 49 ? .67 : 1.42} D).`);
      if (N(td) && r.thin[5] === 'within noise' && -td > 13) notes.push(`${e}: the thinning is within the suite's limit but beyond the tighter published limit (13 µm).`);
      if (N(kd) && (kd >= 1 && mo <= 12 || kd >= .5 && mo <= 6)) notes.push(`${e}: the 1 D in 12 months or 0.5 D in 6 months rule is met on Kmax${r.Kmax[5] === 'within noise' ? ', but the change is within measurement noise: repeat scans' : ''}.`);
      if (dom.length === 1 && dom[0] !== 'front') notes.push(`${e}: only the ${dom[0]} domain is worse. The 2026 consensus accepts this as sufficient to consider CXL without front-surface change.`);
      if (rows.some(w => w[5] === 'better beyond noise')) notes.push(`${e}: some values improved beyond the limit. Without treatment this points to warpage, dry eye or alignment.`);
      notes.push(`${e}: two visits only; a third scan is what confirms a trend. Limits used: Pentacam, ${q.sev} column (Amsler-Krumeich).`);
      if (q.cxl) notes.push(`${e}: after crosslinking, thickness is not used as evidence of progression. Judge from about 12 months against a settled baseline.`);
    }
    return { extra, notes };
  },
  surg() {
    const Q = S.surg, L = Q.L, t = book('Surgery planning'), notes = []; let any = false;
    for (const e of E2) {
      const q = Q[e], v = V(e), se = SE(e), th = N(v.thin) ? v.thin : null, sc = scr(e), jobs = [];
      let abl = q.abl, prk = q.prk, est = '';
      if (q.est && N(se) && se < 0 && N(q.oz)) { const d = ZRS.depth(-se, q.oz); if (!N(abl)) { abl = d; est = 'L'; } if (!N(prk)) { prk = d; est += 'P'; } }
      if (N(abl)) jobs.push(['lasik', abl, 'LASIK']); if (N(q.lent)) jobs.push(['smile', q.lent, 'SMILE']); if (N(prk)) jobs.push(['prk', prk, 'PRK']);
      if (!jobs.length) continue; any = true;
      t.put('Tomography', e, sc.category, { 'Consistent with ectasia': 'abnormal', 'No tomographic signs': 'none', 'Provisional': 'unreadable', 'Cannot be judged': 'unreadable' }[sc.category] || 'borderline', 'comes before any calculation');
      if (['Consistent with ectasia', 'Cannot be judged'].includes(sc.category)) { notes.push(`${e}: not calculated for elective laser surgery, because tomography is ${sc.category.toLowerCase()}.`); continue; }
      if (sc.category === 'Suspicious' || sc.leaning === 'Suspicious') { notes.push(`${e}: tomography is suspicious. Acceptable tissue numbers do not reduce this risk.`); if (!Q.calcS) { notes.push(`${e}: tick "Calculate although suspicious" to see the arithmetic.`); continue; } }
      if (/repeat/.test(sc.category)) notes.push(`${e}: provisional until the repeat scan.`); if (sc.category === 'Provisional') notes.push(`${e}: provisional, screening is incomplete.`);
      if (!th) { notes.push(`${e}: thinnest point is missing.`); continue; }
      for (const [p, rem, n] of jobs) {
        const isE = p === 'lasik' && est.includes('L') || p === 'prk' && est.includes('P');
        const r = ZRS.plan(p, th, rem, { central: N(q.cct) ? q.cct : N(v.apex) ? v.apex : undefined, flap: q.flap, cap: q.cap, epi: q.epi }, L), bed = r.flags.find(f => /residual/.test(f));
        const lo = L[p + '_rsb_min'], ca = L[p + '_rsb_caution'], n1 = x => fix(x, x % 1 ? 1 : 0);
        t.put(`${n} removal`, e, `${n1(rem)} µm${isE ? ' (estimate, not the laser plan)' : ''}`);
        t.put(`${n} residual bed`, e, `${n1(r.rsb)} µm`, !bed ? 'none' : /OUT/.test(bed) ? 'abnormal' : 'borderline', `outside below ${lo}, caution below ${ca}`);
        notes.push(`${e} ${n}: ${th} - ${r.top} - ${n1(rem)} = ${n1(r.rsb)} µm${p === 'prk' && !ok(q.epi) ? ` (estimate, epithelium assumed ${L.epi} µm)` : ''}.${[lo, ca].some(x => Math.abs(r.rsb - x) <= 20) ? ' Close to a limit: flap or cap variation and scan variation matter.' : ''}`);
        if (p === 'lasik') {
          const pt = Math.max(r.pta_thinnest, r.pta_central || 0); t.put('LASIK tissue altered', e, `${r.pta_central ? fix(r.pta_central, 1) + '% central, ' : ''}${fix(r.pta_thinnest, 1)}% thinnest`, pt >= L.pta_high ? 'borderline' : 'none', `caution from ${L.pta_high}%`);
          if (q.topo && N(q.age) && N(se)) { const [pts, k] = ZRS.erss(q.topo, r.rsb, q.age, th, se); t.put('LASIK ectasia risk score', e, `${pts}, ${k}`, k === 'high' ? 'abnormal' : k === 'moderate' ? 'borderline' : 'none', '0-2 low, 3 moderate, 4+ high; thinnest point used'); } else notes.push(`${e}: ectasia risk score needs age, refraction and topography pattern.`);
        }
        if (p === 'prk') { t.put('PRK total thickness left', e, `${n1(r.total_left)} µm`); t.put('PRK tissue altered', e, `${fix(r.pta_no_limit, 1)}%`, 'none', 'no cut-off exists for PRK'); prkNotes(e, q, v, rem, th).forEach(x => notes.push(x)); }
      }
      t.put('Thinnest point', e, `${th} µm`, jobs.some(j => j[0] === 'prk') && th < L.prk_thin_min ? 'abnormal' : th < L.thin_caution ? 'borderline' : 'none', `caution below ${L.thin_caution}; PRK outside below ${L.prk_thin_min}`);
    }
    if (any) notes.push(`Limits used: ${Q.mine ? "the surgeon's own" : "published starting values, not yet confirmed by the surgeon"}.`, 'Missing before a decision, unless known: refraction stability, contact lens time out, eye rubbing, family history, dry eye, epithelial map, biomechanics.');
    return { extra: t.out, notes };
  },
  k() {
    const t = book('K calculations'), notes = [];
    for (const e of E2) {
      const q = S.k[e], v = V(e), se = SE(e), km = N(v.Km) ? v.Km : N(v.K1) && N(v.K2) ? (v.K1 + v.K2) / 2 : null, all = (...k) => k.every(x => N(q[x]));
      if (km && N(se) && se) {
        const d = ZRS.expected(km, se), pr = q.proc && se < 0 ? ZRS.expected(km, se, q.proc) : null;
        t.put('Expected Km after laser (estimate)', e, `${fix(d, 1)} D${pr !== null ? `; ${fix(pr, 1)} D with the ${q.proc.toUpperCase()} ratio` : ''}`, d < 35 ? 'borderline' : 'none', 'caution below 35 D');
        notes.push(`${e} expected: ${fix(km, 2)} ${se < 0 ? '- 0.80 x' : '+ 1.00 x'} ${fix(Math.abs(se), 2)} = ${fix(d, 1)} D (SimK Km, estimate).`);
      }
      if (all('km1', 'km2', 'se1', 'se2')) { const [c, r] = ZRS.achieved(q.km1, q.km2, q.se1, q.se2); t.put('Achieved change in Km', e, `${fix(c, 2)} D${r !== null ? `, ratio ${fix(r, 2)}` : ', no ratio under 1 D'}`, 'none', 'usual ratio 0.71 to 0.84, myopia'); }
      if (all('k1a', 'k2a', 'sa', 'k1b', 'k2b', 'sb')) { const [d, a] = ZRS.sia(q.k1a, q.k2a, q.sa, q.k1b, q.k2b, q.sb); t.put('Induced astigmatism (vector)', e, `${fix(d, 2)} D, steep axis ${a}°`); }
      const vals = [], my = q.type === 'myopic';
      if (all('km1', 'se1', 'se2')) { const h = ZRS.history(q.km1, q.se1, q.se2, q.vtx || 12); vals.push(h); t.put('True power: clinical history', e, `${fix(h, 2)} D`, 'none', `vertex ${q.vtx || 12} mm`); }
      if (N(q.km2) && my) { const a = round(ZRS.koch(q.km2), 2), b = round(ZRS.shammas(q.km2), 2); vals.push(a, b); t.put('True power: Koch-Maloney', e, `${fix(a, 2)} D`, 'none', 'after myopic LASIK or PRK only'); t.put('True power: Shammas', e, `${fix(b, 2)} D`, 'none', 'after myopic LASIK or PRK only'); }
      if (all('rf', 'rb')) t.put('Net power (different scale)', e, `${fix(ZRS.netk(q.rf, q.rb), 2)} D`, 'none', '376/Rfront - 40/Rback');
      if (vals.length > 1 && Math.max(...vals) - Math.min(...vals) > 1) notes.push(`${e}: the comparable methods differ by more than 1 D, so an input is doubtful.`);
      if (vals.length || all('rf', 'rb')) notes.push(`${e}: for the IOL use a post-refractive formula (Barrett True-K, Haigis-L, Shammas-PL or the ASCRS calculator). Many want the uncorrected measured K; entering a corrected K corrects twice.`);
      if (all('kmNow', 'treated')) { const m = q.treated < 0; const r = m ? [.71, .84].map(x => fix(q.kmNow - x * q.treated, 1)) : [fix(q.kmNow - q.treated, 1)]; t.put('K before surgery (reconstructed, not measured)', e, r.join(' to ') + ' D', 'none', 'not for screening or history K'); }
    }
    return { extra: t.out, notes };
  },
  abl() {
    const t = book('Ablation profile'), notes = [];
    for (const e of E2) {
      const q = S.abl[e], v = V(e), x = S.rx[e], se = SE(e), km = N(v.Km) ? v.Km : N(v.K1) && N(v.K2) ? (v.K1 + v.K2) / 2 : null; if (!N(se) || !has(e)) continue;
      if (/Suspicious|Consistent/.test(scr(e).category + scr(e).leaning)) notes.push(`${e}: tomography is not clear of ectasia. No profile makes a suspicious cornea suitable.`);
      t.put('Refraction', e, `${fix(x.sph, 2)} / ${fix(x.cyl || 0, 2)}${N(x.axis) ? ' x ' + x.axis : ''}, SE ${fix(se, 2)} D`);
      const ca = N(v.astig) ? Math.abs(v.astig) : N(v.K1) && N(v.K2) ? round(v.K2 - v.K1, 2) : null;
      if (N(ca) && N(v.ax1)) t.put('Corneal astigmatism (flat axis)', e, `${fix(ca, 1)} D at ${v.ax1}°`);
      if (N(ca) && N(v.ax1) && N(x.cyl) && N(x.axis)) {
        const [d, r] = ZRS.mismatch(x.cyl, x.axis, ca, v.ax1), low = Math.min(ca, Math.abs(x.cyl)) < .75; t.put('Axis difference / residual', e, `${fix(d, 1)}° / ${fix(r, 2)} D`, d > 20 && !low ? 'borderline' : 'none', 'above 20°: settle first');
        notes.push(`${e}: ${low ? 'cylinder below 0.75 D, so the axis is unstable; give the residual more weight.' : d <= 5 ? 'refraction and cornea agree on axis.' : d <= 20 ? 'axis difference 5 to 20°: repeat both measurements; the choice of axis is debated.' : 'large axis difference: repeat refraction and topography and look for a cause before any plan.'}`);
      }
      if (se < 0) for (const o of [...new Set([q.oz, 6, 6.5])].filter(N)) t.put(`Depth at ${fix(o, 1)} mm`, e, `${fix(ZRS.depth(-se, o, o === q.oz ? q.perd : undefined), 0)} µm`, 'none', 'estimate, not the laser plan');
      if (km) { const f = ZRS.postK(km, se); t.put('Expected final K', e, `about ${fix(f, 1)} D`, f < 35 ? 'borderline' : 'none', 'caution below 35 D'); }
      if (N(q.oz) && N(q.pupil)) { t.put('Optical zone / mesopic pupil', e, `${fix(q.oz, 1)} / ${fix(q.pupil, 1)} mm`, q.oz < q.pupil ? 'borderline' : 'none', 'zone smaller than pupil: night symptoms'); } else notes.push(`${e}: mesopic pupil or optical zone missing.`);
      if (N(v.Q)) t.put('Q before treatment', e, fix(v.Q, 2));
    }
    if (t.out.length) notes.push("Enter the laser's own maximum depth under Surgery for any residual bed decision.");
    return { extra: t.out, notes };
  },
  wave() {
    const extra = [], notes = [];
    for (const e of E2) {
      const q = S.wave[e], z = Object.fromEntries(Object.entries(q.z || {}).filter(([, v]) => N(v))); if (!Object.keys(z).length || !N(q.zone)) continue;
      const [r, f] = ZRS.wave(z, q.zone, q.part ? null : q.hoa, q.part ? null : q.loa), cut = sirius() && q.surface === 'front' && q.zone === 6, F = (k, v) => cut ? ZRS.siriusWave[k](v) : 'none', nm = { front: 'front surface', back: 'back surface', cornea: 'whole cornea' }[q.surface] || 'surface not stated';
      const c = (l, v, k, ref) => ({ label: l, [e]: { value: v, flag: k ? F(k, r[k]) : 'none' }, reference: ref }), m = !sirius() && q.surface === 'cornea' && q.zone === 6;
      extra.push({ title: `Corneal wavefront, ${e}, ${nm}, ${q.zone} mm`, rows: [
        c('RMS HOA', `${fix(N(q.hoa) ? q.hoa : r.HOA, 3)} µm`, 'HOA', cut ? 'above 0.40 / 0.65' : m ? 'mean, young healthy: 0.29 to 0.46' : 'no cut-off for this surface and zone'), c('Coma, size and direction', `${fix(r.coma, 3)} µm at ${r.coma_axis}°`, 'coma', cut ? 'above 0.20 / 0.57' : m ? 'mean 0.15 to 0.36 (3rd and 5th order)' : ''),
        c('Coma, 3rd and 5th order', `${fix(r.coma_total, 3)} µm`), c('Trefoil', `${fix(r.trefoil, 3)} µm`, 'trefoil', cut ? 'above 0.20 / 0.34' : m ? 'mean 0.08 to 0.13' : ''), c('Spherical Z(4,0)', `${r.SA > 0 ? '+' : ''}${fix(r.SA, 3)} µm`, null, m ? 'mean 0.18 to 0.29' : ''), c('HOA as defocus, for scale only', `${fix(r.defocus_eq, 2)} D`)] });
      notes.push(...f.map(x => `${e}: ${x}. Re-read the pyramid.`)); if (q.part) notes.push(`${e}: only some coefficients were entered, so the RMS check was skipped and totals are partial.`); else if (!N(q.hoa)) notes.push(`${e}: printed RMS HOA not entered, so the coefficients were not checked.`); else if (!f.length) notes.push(`${e}: the coefficients rebuild the printed RMS. The sign is not checked by this.`);
      if ((z['3,-1'] || 0) < 0 && r.coma > .15) notes.push(`${e}: negative vertical coma, the usual direction with a steeper lower cornea. It supports a cone only if Kmax, back elevation and the thinnest point agree.`);
    }
    return { extra, notes };
  },
};
function prkNotes(e, q, v, rem) {
  const x = S.rx[e], se = SE(e), o = [], km = N(v.Km) ? v.Km : N(v.K1) && N(v.K2) ? (v.K1 + v.K2) / 2 : null, c = Math.abs(x.cyl || 0), a = s => o.push(`${e} PRK: ${s}`);
  if (N(se)) { if (se <= -6) a('myopia of 6.0 D or more, above the usual ESCRS range.'); if (se >= 3) a('hyperopia of 3.0 D or more, outside the ESCRS range.'); else if (se > 0) a('hyperopia is an exceptional indication: more haze and regression.'); if (km && se < 0 && km < 38) a('K below 38 D before myopic treatment, relative contraindication.'); if (km && se > 0 && km > 46) a('K above 46 D before hyperopic treatment, relative contraindication.'); }
  if (c >= 4) a('astigmatism of 4.0 D or more, outside the ESCRS range.'); else if (c >= 3) a('astigmatism 3.0 to 3.9 D, limited evidence.');
  if (N(q.age) && q.age < 18) a('age under 18, relative contraindication.');
  const h = [[rem > 50 || se < -3 || se > 0, 'ESCRS 2026'], [rem > 55, 'Polish society'], [rem > 75, 'AAO article'], [se <= -6, 'review 2020']].filter(q => q[0]).map(q => q[1]);
  a(h.length ? `mitomycin C thresholds crossed: ${h.join(', ')}. The choice is the surgeon's.` : 'no published mitomycin C threshold crossed.'); return o;
}

// ---------- report data ----------
const dropAfterSurgery = k => P[k] && (P[k][4] || k === 'Class');
function reportData() {
  const d = { study_id: S.study || '', exam_date: dmy(S.date) || (S.dateText ? `printed as ${S.dateText}` : ''), device: S.device, version: VERSION, eyes: {}, extra: [], sections: [], unchecked: !S.verified }, sec = { a: [], b: [], w: [], s: [], m: [], v: [] };
  for (const e of E2) {
    const q = S.eyes[e]; if (!has(e)) { d.eyes[e] = { quality: 'not supplied', category: 'Cannot be judged', reason: 'No page supplied for this eye', values: {}, given: {} }; sec.m.push(`${e}: page not supplied.`); continue; }
    const v = V(e), r = scr(e), vals = Object.fromEntries(Object.entries(v).filter(([k]) => P[k] && !(q.surgery && dropAfterSurgery(k)))), dv = Object.keys(q.doubt).filter(k => P[k] ? vis(k) : xvis(k));
    if (!ok(vals.thin_dist) && N(v.thin_x) && N(v.thin_y)) vals.thin_dist = Math.hypot(v.thin_x, v.thin_y);
    for (const k of dv) if (P[k]) vals[k] = 'unreadable';
    const given = { ...q.given }; if (ok(vals.Class) && !given.Class) given.Class = ZRS.classFlag(vals.Class);
    d.eyes[e] = { quality: q.quality, category: r.category, reason: r.reason, values: vals, given, snip: snip[e], doubt: Object.fromEntries(dv.map(k => [k, q.doubt[k]])) };
    const nm = k => (P[k] ? P[k][1] : X[k][0]).replace(' *', '');
    if (q.surgery) sec.w.push(`${e}: previous corneal surgery or crosslinking. BAD-D and similar indices do not apply and were left out.`);
    else if (r.category !== 'Cannot be judged') for (const [n, o] of Object.entries(r.domains)) {
      if (['abnormal', 'borderline'].includes(o.state)) sec.a.push(`${e} ${n.toLowerCase()} ${o.state}: ${o.drivers.map(c => `${nm(c.k)} ${c.text}`).join(', ')}.`);
      else if (o.state === 'normal') sec.b.push(`${e} ${n.toLowerCase()}: normal on the values supplied.`); else sec.m.push(`${e} ${n.toLowerCase()}: ${sirius() && n === 'Thickness profile' ? 'thinnest point reported, but no cut-off is set for Sirius' : 'no value supplied'}.`);
      const ur = o.unread.filter(k => !dv.includes(k)); if (ur.length) sec.v.push(`${e}: ${ur.map(nm).join(', ')} unreadable.`);
    }
    if (['abnormal', 'borderline'].includes(r.main.flag) && !q.surgery) sec.a.push(`${e} ${sirius() ? 'device class' : 'BAD-D'}: ${r.main.text}.`);
    r.notes.forEach(n => sec.w.push(`${e}: ${n}.`)); if (q.fellowKC) sec.w.push(`${e}: the fellow eye is reported to have keratoconus or ectasia.`);
    if (/repeat/.test(r.category)) sec.s.push(`${e}: repeat scan on the same device. If the borderline value returns to normal, the eye has no tomographic signs; if it persists, follow up.`);
    if (r.category === 'Provisional') sec.s.push(`${e}: the ${sirius() ? 'keratoconus screening block' : 'Belin/Ambrósio page'} would settle the category.`);
    if (/Suspicious/.test(r.category)) sec.s.push(`${e}: epithelial thickness map and corneal biomechanics; repeat tomography at an interval chosen by the surgeon.`);
    for (const k of dv) sec.v.push(`${e} ${nm(k)}: ${q.doubt[k][0] === 'not seen' ? 'not read, type it from the printout' : `not clear, read as ${q.doubt[k].join(' or ')}`}.`);
    ZRS.check(v, S.device).forEach(c => sec.v.push(`${e} check failed: ${c}.`));
    if (S.auto && !S.verified) { const el = ['front_elev_thin', 'back_elev_thin'].filter(k => N(vals[k]) && !given[k]); if (!sirius() && el.length && !q.surgery) sec.v.push(`${e}: no yellow or red was detected beside ${el.map(nm).join(' and ').toLowerCase()}. If the printout shows one, set it under Values, because it can change the category.`); if (sirius()) { const tr = ['SIf', 'SIb', 'BCVf', 'BCVb'].filter(k => N(vals[k]) && !given[k]); sec.v.push(`${e}: RMS/A is not read automatically.${tr.length ? ` No warning triangle was detected for ${tr.join(', ')}.` : ''}`); } }
  }
  if (has('OD') && has('OS')) { const p = ZRS.pair(V('OD'), V('OS')); if (p.length) d.extra.push({ title: 'Between eyes', rows: pairRows() }); p.filter(x => /nasal; confirm/.test(x)).forEach(x => sec.v.push(x + '.')); }
  for (const k of ['stage', 'prog', 'surg', 'k', 'abl', 'wave']) { const m = M[k](); d.extra.push(...m.extra); if (m.extra.length && m.notes.length) (sec['x' + k] = m.notes); }
  if ([...E2].some(e => has(e) && !S.eyes[e].surgery)) sec.w.push('Normal indices do not exclude early ectasia.');
  d.sections = [['Points toward ectasia', sec.a], ['Points against', sec.b], ['Points to watch', sec.w], ['Staging notes', sec.xstage || []], ['Progression notes', sec.xprog || []], ['Surgery planning notes', sec.xsurg || []], ['K notes', sec.xk || []], ['Ablation notes', sec.xabl || []], ['Wavefront notes', sec.xwave || []], ['What would settle it', sec.s], ['Missing', sec.m], ['Verify on the printout', sec.v], ["Surgeon's comment", S.comment.split('\n').map(x => x.trim()).filter(Boolean)]].map(([title, items]) => ({ title, items }));
  return d;
}
const pairRows = () => { const a = V('OD'), b = V('OS'), lab = { K1: 'K1 (D)', K2: 'K2 (D)', Km: 'Km (D)', Kmax: 'Kmax (D)', thin: 'Thinnest (µm)', ARTmax: 'ARTmax (µm)', BAD_D: 'BAD-D', back_elev_thin: 'Back elevation at thinnest (µm)', SIb: 'SIb (D)', KVb: 'KVb (µm)' }; return Object.keys(lab).filter(k => N(a[k]) && N(b[k]) && !(S.eyes.OD.surgery || S.eyes.OS.surgery) | 0).map(k => ({ label: lab[k], OD: String(a[k]), OS: String(b[k]), reference: `difference ${fix(Math.abs(a[k] - b[k]), 2)}` })); };
const fileName = () => { const one = E2.filter(has); return ['Topography report', S.study, one.length === 1 ? one[0] : '', dmy(S.date)].filter(Boolean).join(' ').replace(/[^\p{L}\p{N} ._-]/gu, '') + '.pdf'; };

// ---------- screens ----------
const conc = () => `<div class="concl">${E2.map(e => { const r = has(e) ? scr(e) : { category: 'Not supplied', reason: 'No values for this eye' }; const f = { 'Consistent with ectasia': 'abnormal', 'Suspicious': 'borderline', 'No tomographic signs, repeat advised': 'borderline', 'Provisional': 'unreadable', 'Cannot be judged': 'unreadable' }[r.category] || ''; return `<div class="${f}">${e}<b>${r.category}</b>${esc(r.reason)}</div>`; }).join('')}</div>`;
function cornea(e) {
  const v = V(e), s = 13, r = 95, dir = e === 'OD' ? ['T', 'N'] : ['N', 'T']; let g = [1, 2, 3, 4, 5, 6, 7].map(i => `<circle cx="110" cy="110" r="${i * s}" fill="none" stroke="var(--line)"/>`).join('');
  const ax = (a, c, d) => { const x = Math.cos(a * Math.PI / 180) * r, y = Math.sin(a * Math.PI / 180) * r; return `<line x1="${110 - x}" y1="${110 + y}" x2="${110 + x}" y2="${110 - y}" stroke="${c}" stroke-width="2.5" ${d ? 'stroke-dasharray="5 4"' : ''}/>`; };
  if (N(v.ax1)) g += ax(v.ax1, '#1b6fd0', 1); if (N(v.ax2)) g += ax(v.ax2, '#d92d20');
  if (N(v.thin_x) && N(v.thin_y)) g += `<circle cx="${110 + v.thin_x * s}" cy="${110 - v.thin_y * s}" r="6" fill="#ff8a1f" stroke="#fff" stroke-width="2"/>`;
  return `<svg viewBox="0 0 220 240" role="img" aria-label="${e} thinnest point and axes">${g}<text x="4" y="114" fill="var(--soft)" font-size="13">${dir[0]}</text><text x="207" y="114" fill="var(--soft)" font-size="13">${dir[1]}</text><text x="110" y="234" text-anchor="middle" fill="var(--ink)" font-size="14" font-weight="700">${e}</text></svg>`;
}
const vcell = (e, k) => { const p = `eyes/${e}/values/${k}`, g = S.eyes[e].given[k] || '', mk = P[k] && k !== 'Class' && (P[k][4] || /elev/.test(k)); return `<td class="${P[k] ? cls(e, k) : ''}" data-c="${e}/${k}"><div class="vi"><input id="${p}" data-p="${p}" data-n aria-label="${e} ${esc((P[k]?.[1] || X[k][0]))}" autocomplete="off" value="${esc(S.eyes[e].values[k])}">${mk ? `<select id="eyes/${e}/given/${k}" data-p="eyes/${e}/given/${k}" data-f="${g}" aria-label="${e} ${esc(P[k][1])}, colour on the printout">${[['', 'No colour printed'], ['normal', 'Printed green or normal'], ['borderline', 'Printed yellow'], ['abnormal', 'Printed red']].map(([a, b]) => `<option value="${a}" ${a === g ? 'selected' : ''}>${b}</option>`).join('')}</select>` : ''}</div><div class="pick">${pick(e, k)}</div>${snip[e][k] ? `<img class="snip" src="${snip[e][k]}" alt="As printed on the page">` : ''}</td>`; };
const cls = (e, k) => { const f = ZRS.flagOf(k, S.eyes[e].values[k], S.eyes[e].given[k] || (k === 'Class' && S.eyes[e].values.Class ? ZRS.classFlag(S.eyes[e].values.Class) : undefined)).flag; return ['none', 'normal'].includes(f) ? '' : f; };
const pick = (e, k) => (S.eyes[e].doubt[k] || []).filter(x => x !== 'not seen').map(x => `<button data-a="pick" data-e="${e}" data-k="${k}" data-v="${esc(x)}">${esc(x)}?</button>`).join('');
const checks = () => { const o = E2.flatMap(e => [...(has(e) ? ZRS.check(V(e), S.device).map(c => `${e}: ${c}`) : []), ...Object.keys(S.eyes[e].doubt).map(k => `${e} ${(P[k]?.[1] || X[k][0]).replace(' *', '')}: not clear, choose or type the printed value`)]); return o.length ? `<div class="warn"><b>Go back to the printout for these</b><ul>${o.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : E2.some(has) ? '<p class="soft">All consistency checks passed. This does not prove that every digit is right.</p>' : ''; };
const T = {
  pages: ['Pages', () => `<h2>Page to PDF</h2><p>Choose the photo of a Pentacam or Sirius page, then tap the large button. For one patient you can choose several pages together. The PDF is saved and opens by itself. Everything stays on this phone.</p>
    <div class="row"><input type="file" id="file" accept="image/*" multiple style="max-width:340px"></div><div id="go"></div><div id="msg">${note()}</div><div id="pgs"></div><div class="row"><button data-a="tab" data-v="values">Type the values instead</button><button data-a="demo">Load an example</button></div>`,
    () => { $('#go').innerHTML = pages.length ? `<div class="row"><button class="go big" data-a="make">${making ? 'Stop' : pages.length > 1 ? `Read ${pages.length} pages and make PDF` : 'Read and make PDF'}</button></div>` : made ? `<div class="row"><button class="go" data-a="openpdf">Open the PDF</button><button data-a="sharepdf">Share</button><button data-a="tab" data-v="values">Correct a value</button></div>` : ''; }],
  values: ['Values', () => { let g; const gr = Object.keys(P).filter(vis), xs = Object.keys(X).filter(xvis);
    return `<h2>Confirm the values</h2><div class="fs">${sel('device', 'Device', [['Pentacam', 'Pentacam'], ['Sirius', 'Sirius']])}${dat('date', 'Exam date')}${`<label>Study ID, never a name<input id="study" data-p="study" value="${esc(S.study)}" autocomplete="off"></label>`}</div>
    <div id="o1"></div><p class="soft">The small picture under a value is how it is printed on your page: check that they match, including the minus sign and the decimal point. Type ? for a digit you cannot read. The small box beside a value is the colour printed by the device: tap it to set yellow, red or green.</p>
    <table id="vals"><thead><tr><th>Parameter</th><th>OD</th><th>OS</th><th>Normal range</th></tr></thead><tbody>${gr.map(k => (P[k][0] !== g ? `<tr><td class="g" colspan="3">${g = P[k][0]}</td><td class="g ref"></td></tr>` : '') + `<tr><td>${P[k][1]}${P[k][2] ? ` <span class="soft">${P[k][2]}</span>` : ''}</td>${vcell('OD', k)}${vcell('OS', k)}<td class="ref soft">${P[k][5]}</td></tr>`).join('')}<tr><td class="g" colspan="3">Used for checks, staging and planning</td><td class="g ref"></td></tr>${xs.map(k => `<tr><td>${X[k][0]} <span class="soft">${X[k][1]}</span></td>${vcell('OD', k)}${vcell('OS', k)}<td class="ref"></td></tr>`).join('')}</tbody></table>
    ${sirius() ? '<p class="soft">* Provisional or single-source limit. The device triangle comes first when you set it.</p>' : ''}<div class="row"><button class="go" data-a="tab" data-v="screen">Go to screening</button></div>`; }, () => { $('#o1').innerHTML = checks() + `<div class="maps">${E2.map(cornea).join('')}</div><p class="soft">Orange: thinnest point. Red: steep axis. Blue dashed: flat axis. Rings are 1 mm apart.</p>`; }],
  screen: ['Screening', () => `<h2>Ectasia screening</h2><div id="o1"></div><h3>What only you can see</h3>${both(e => sel(`eyes/${e}/quality`, 'Scan quality', [['OK', 'OK'], ['borderline', 'Borderline, usable'], ['poor', 'Poor']]) + sel(`eyes/${e}/together`, 'Do Kmax, back elevation peak and thinnest point coincide on the maps?', [['unsure', 'Not confirmed'], ['yes', 'Yes, same location'], ['no', 'No']]) + chk(`eyes/${e}/surgery`, 'Previous LASIK, PRK, SMILE or crosslinking') + chk(`eyes/${e}/fellowKC`, 'Fellow eye has known keratoconus or ectasia'))}<div id="o2"></div>`,
    () => { $('#o1').innerHTML = conc(); const r = Object.fromEntries(E2.map(e => [e, scr(e)])), names = Object.keys(r.OD.domains); const dc = (e, n) => { const o = r[e].domains[n]; return has(e) ? { value: o.state + (o.drivers.length ? ': ' + o.drivers.map(c => `${P[c.k][1].replace(' *', '')} ${c.text}`).join(', ') : ''), flag: o.state === 'not available' ? 'unreadable' : o.state } : ''; };
      $('#o2').innerHTML = tab({ title: 'Evidence by domain', rows: [{ label: sirius() ? 'Device class' : 'BAD-D', ...Object.fromEntries(E2.map(e => [e, { value: has(e) ? r[e].main.text || 'not available' : '', flag: r[e].main.flag }])), reference: 'reported on its own' }, ...names.map(n => ({ label: n, OD: dc('OD', n), OS: dc('OS', n) }))] }) + `<ul>${E2.flatMap(e => has(e) ? r[e].notes.map(n => `<li>${e}: ${esc(n)}.</li>`) : []).join('')}<li>These are working tomographic categories, not a diagnosis or a probability. Normal indices do not exclude early ectasia.</li></ul>` + (has('OD') && has('OS') ? tab({ title: 'Between eyes', rows: pairRows() }) : ''); }],
  stage: ['Staging', () => `<h2>Keratoconus staging</h2><p>ABCD grades known disease. An eye is staged only when screening is consistent with ectasia or you confirm the diagnosis. ARC, PRC and thickness come from Values.</p>${both(e => chk(`stage/${e}/known`, 'Keratoconus or ectasia is established') + `<div class="fs">${inp(`stage/${e}/BDVA`, 'BDVA', 'decimal')}${sel(`stage/${e}/scar`, 'Scarring', [['', 'Not given'], ['-', '- none'], ['+', '+ visible'], ['++', '++ iris obscured']])}</div>`)}<div id="o1"></div>`, () => { $('#o1').innerHTML = show(M.stage()); }],
  prog: ['Progression', () => `<h2>Change between visits</h2><p>The current case is the latest visit. Enter the earlier visit here, or open Cases and choose "Use as earlier visit". Same eye, same device only.</p><div class="fs">${dat('prog/date', 'Earlier exam date')}${dat('date', 'Latest exam date')}${sel('prog/sev', 'Severity at first visit', [['mild', 'Mild (AK 1)'], ['moderate', 'Moderate (AK 2), or unknown'], ['severe', 'Severe (AK 3-4)']])}</div>${chk('prog/poor', 'One of the scans is poor quality')}${chk('prog/cxl', 'Crosslinking between or before the visits')}${both(e => `<div class="fs">${['ARC', 'PRC', 'K1', 'K2', 'Kmax', 'thin', 'ARTmax', 'BAD_D'].filter(k => !sirius() || /^(K|thin)/.test(k)).map(k => inp(`prog/${e}/${k}`, 'Earlier ' + (k === 'thin' ? 'thinnest point' : P[k]?.[1] || k), P[k]?.[2] ?? 'mm')).join('')}</div>`)}<div id="o1"></div>`, () => { $('#o1').innerHTML = show(M.prog()); }],
  surg: ['Surgery', () => `<h2>Surgery planning</h2><p>Enter the planned removal from the laser plan. Leave a procedure blank to skip it.</p>${rxs()}<h3>Planned treatment</h3>${both(e => `<div class="fs">${inp(`surg/${e}/age`, 'Age')}${inp(`surg/${e}/cct`, 'Central thickness', 'µm')}${sel(`surg/${e}/topo`, 'Front topography pattern', [['', 'Choose'], ['normal', 'Normal or symmetric bow tie'], ['abt', 'Asymmetric bow tie'], ['steep_sra', 'Inferior steep or skewed'], ['ffkc', 'Forme fruste']])}${inp(`surg/${e}/abl`, 'LASIK ablation', 'µm')}${inp(`surg/${e}/flap`, 'Flap', 'µm', 'placeholder="110"')}${inp(`surg/${e}/lent`, 'SMILE lenticule', 'µm')}${inp(`surg/${e}/cap`, 'Cap', 'µm', 'placeholder="120"')}${inp(`surg/${e}/prk`, 'PRK ablation', 'µm')}${inp(`surg/${e}/epi`, 'Epithelium', 'µm', 'placeholder="50"')}${inp(`surg/${e}/oz`, 'Optical zone', 'mm')}</div>${chk(`surg/${e}/est`, 'Estimate a missing LASIK or PRK depth from refraction and zone')}`)}${chk('surg/calcS', 'Calculate although suspicious')}<div id="o1"></div>
    <h3>Your limits</h3><div class="fs">${[['lasik_rsb_min', 'LASIK bed, outside below'], ['lasik_rsb_caution', 'LASIK bed, caution below'], ['smile_rsb_min', 'SMILE bed, outside below'], ['smile_rsb_caution', 'SMILE bed, caution below'], ['prk_rsb_min', 'PRK bed, outside below'], ['prk_rsb_caution', 'PRK bed, caution below'], ['prk_thin_min', 'PRK thinnest, outside below'], ['thin_caution', 'Thinnest, caution below'], ['pta_high', 'Tissue altered %, caution from']].map(([k, l]) => inp('surg/L/' + k, l)).join('')}</div>${chk('surg/mine', 'These are my confirmed limits')}`, () => { $('#o1').innerHTML = show(M.surg()); }],
  k: ['K', () => `<h2>K calculations</h2>${rxs()}${both(e => `<div class="fs">${sel(`k/${e}/proc`, 'Planned procedure', [['', 'Default ratio only'], ['lasik', 'LASIK'], ['prk', 'PRK'], ['smile', 'SMILE']])}</div><h3>Already operated</h3><div class="fs">${sel(`k/${e}/type`, 'Previous surgery', [['', 'Choose'], ['myopic', 'Myopic LASIK or PRK'], ['smile', 'SMILE'], ['hyper', 'Hyperopic laser'], ['rk', 'Radial keratotomy']])}${inp(`k/${e}/km1`, 'Km before', 'D')}${inp(`k/${e}/se1`, 'SE before', 'D')}${inp(`k/${e}/km2`, 'SimK Km after', 'D')}${inp(`k/${e}/se2`, 'Stable SE after', 'D')}${inp(`k/${e}/vtx`, 'Vertex', 'mm', 'placeholder="12"')}${inp(`k/${e}/rf`, 'Front radius now', 'mm')}${inp(`k/${e}/rb`, 'Back radius now', 'mm')}</div><h3>Induced astigmatism</h3><div class="fs">${[['k1a', 'K1 before'], ['k2a', 'K2 before'], ['sa', 'Steep axis before'], ['k1b', 'K1 after'], ['k2b', 'K2 after'], ['sb', 'Steep axis after']].map(([k, l]) => inp(`k/${e}/${k}`, l)).join('')}</div><h3>Original K lost</h3><div class="fs">${inp(`k/${e}/kmNow`, 'Km now', 'D')}${inp(`k/${e}/treated`, 'SE treated, minus for myopia', 'D')}</div>`)}<div id="o1"></div>`, () => { $('#o1').innerHTML = show(M.k()); }],
  abl: ['Ablation', () => `<h2>Ablation profile</h2><p>Corneal astigmatism and its flat axis come from Values. This never gives treatment entries for a laser.</p>${rxs()}${both(e => `<div class="fs">${inp(`abl/${e}/oz`, 'Optical zone', 'mm')}${inp(`abl/${e}/pupil`, 'Mesopic pupil', 'mm')}${inp(`abl/${e}/perd`, "Platform's µm per D")}</div>`)}<div id="o1"></div>`, () => { $('#o1').innerHTML = show(M.abl()); }],
  wave: ['Wavefront', () => `<h2>Corneal wavefront</h2>${E2.map(e => `<h3>${e}</h3><div class="fs">${sel(`wave/${e}/surface`, 'Surface', [['', 'Choose'], ['front', 'Cornea front'], ['back', 'Cornea back'], ['cornea', 'Whole cornea']])}${inp(`wave/${e}/zone`, 'Zone', 'mm')}${inp(`wave/${e}/hoa`, 'Printed RMS HOA', 'µm')}${inp(`wave/${e}/loa`, 'Printed RMS LOA', 'µm')}</div>${chk(`wave/${e}/part`, 'The page shows only some coefficients')}<div class="scroll"><div class="pyr">${[1, 2, 3, 4, 5, 6].map(n => `<div>${Array.from({ length: n + 1 }, (_, i) => 2 * i - n).map(m => inp(`wave/${e}/z/${n},${m}`, `Z(${n},${m})`)).join('')}</div>`).join('')}</div></div>`).join('')}<div id="o1"></div>`, () => { $('#o1').innerHTML = show(M.wave()); }],
  report: ['Report', () => `<h2>Report</h2><div id="o1"></div><label class="soft" for="comment">Your comment, printed at the end. No patient name.</label><textarea id="comment" data-p="comment" rows="3">${esc(S.comment)}</textarea>${chk('verified', 'I have checked every value against the original printout. Without this, the PDF says it is not yet checked')}<div class="row"><button class="go" data-a="pdf" id="pdf">Save PDF report</button><button data-a="save" id="save">Save case</button></div><div id="msg">${note()}</div><div id="o2"></div>`,
    () => { const d = E2.some(has); $('#o1').innerHTML = d ? conc() + checks() : '<p>No values yet. Load a page or type the values first.</p>'; $('#pdf').disabled = !d; $('#save').disabled = !(d && store); $('#o2').innerHTML = d ? reportData().sections.filter(s => s.items.length).map(s => `<h3>${esc(s.title)}</h3><ul>${s.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('') : ''; }],
  cases: ['Cases', () => `<h2>Saved cases</h2><p>Stored only on this phone, values only, under your study ID. Uninstalling the app deletes them, so download the CSV first. Page images are never saved.</p><div class="row"><button data-a="csv">Download all as CSV</button></div><div id="msg">${note()}</div><div id="o1"></div>`, () => { const l = Object.entries(cases).sort((a, b) => b[1].saved - a[1].saved); $('#o1').innerHTML = !store ? '<p>The saved cases could not be read, so saving is off to protect them.</p>' : l.length ? l.map(([id, c]) => `<div class="pg"><b>${esc(c.study || 'No study ID')}</b>, ${esc(c.device)}, ${esc(dmy(c.date) || 'no date')}<div class="row"><button data-a="open" data-v="${esc(id)}">Open</button><button data-a="base" data-v="${esc(id)}">Use as earlier visit</button><button data-a="del" data-v="${esc(id)}">Delete</button></div></div>`).join('') : '<p>No saved cases yet. Save one from Report.</p>'; }],
};
const note = () => msg ? `<div class="warn" role="status">${msg}</div>` : '';
let cur = 'pages';
function go(t, push = true) { if (!T[t]) t = 'pages'; if (t !== cur) msg = ''; cur = t; if (push && location.hash !== '#' + t) location.hash = t; draw(); scrollTo(0, 0); }
function draw() { $('#nav').innerHTML = Object.entries(T).map(([k, [n]]) => `<a href="#${k}" ${k === cur ? 'aria-current="page"' : ''}>${n}</a>`).join(''); const a = $('#nav [aria-current]'), n = $('#nav'); n.scrollLeft = a.offsetLeft - n.offsetLeft - 40; $('#main').innerHTML = T[cur][1](); if (cur === 'pages') drawPages(); live(); }
function live() { T[cur][2]?.(); $('#sub').textContent = E2.some(has) ? [S.study || 'No study ID', S.device, dmy(S.date)].filter(Boolean).join(', ') : 'No case open'; window.claude?.hot?.snapshot?.(() => ({ S, cur })); }
const say = t => { msg = t; const m = $('#msg'); if (m) { m.innerHTML = note(); if (t && !making) m.scrollIntoView({ block: 'center' }); } };

addEventListener('input', ev => {
  const el = ev.target, p = el.dataset?.p; if (!p) return; let v = el.type === 'checkbox' ? el.checked : el.value;
  if ('n' in el.dataset) { const t = v.trim().replace(',', '.').replace('−', '-'); v = t === '?' ? 'unreadable' : t === '' ? '' : /^[-+]?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : p.endsWith('/Class') ? v : 'bad'; el.setAttribute('aria-invalid', v === 'bad'); el.style.borderColor = v === 'bad' ? '#d92d20' : ''; if (v === 'bad') v = ''; }
  set(p, v); if (p === 'comment' || p === 'study') S[p] = v; if (el.dataset.f !== undefined) el.dataset.f = v;
  const m = p.match(/^eyes\/(O[DS])\/(values|given)\/(.+)$/); if (m) { if (m[2] === 'values') { delete S.eyes[m[1]].doubt[m[3]]; } recell(m[1], m[3]); }
  if (/^(eyes|device|date)/.test(p) && S.verified) S.verified = false; if (p === 'device') return draw(); live();
});
const recell = (e, k) => { const c = document.querySelector(`[data-c="${e}/${k}"]`); if (c) { c.className = P[k] ? cls(e, k) : ''; c.querySelector('.pick').innerHTML = pick(e, k); } };
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (T[h] && h !== cur) go(h, false); });
let armed = null;
const act = {
  tab: b => go(b.dataset.v), pick(b) { const { e, k, v } = b.dataset; S.eyes[e].values[k] = k === 'Class' || v === 'unreadable' ? v : Number(v); delete S.eyes[e].doubt[k]; S.verified = false; const i = document.getElementById(`eyes/${e}/values/${k}`); i.value = v; recell(e, k); live(); },
  demo() { S = blank(); snip = { OD: {}, OS: {} }; S.study = 'EXAMPLE'; S.date = '2026-12-24'; S.eyes.OD.values = { BAD_D: 1.91, Df: 1.12, Db: 1.74, Dp: 1.48, Dt: .62, Da: 1.21, K1: 43.2, K2: 43.9, Km: 43.5, Kmax: 44.2, astig: .7, Rf: 7.81, Rs: 7.69, ax1: 12, ax2: 102, thin: 514, apex: 522, back_elev_thin: 13, PPImax: 1.35, ARTmax: 381, thin_x: -.91, thin_y: -.42 }; S.eyes.OD.given = { back_elev_thin: 'borderline' }; S.eyes.OS.values = { BAD_D: 1.2, Df: .8, Db: .29, K1: 43.1, K2: 43.7, Kmax: 44.1, astig: .6, ax1: 170, ax2: 80, thin: 523, apex: 530, front_elev_thin: 6, back_elev_thin: 9, PPImax: 1.15, ARTmax: 456, thin_x: .88, thin_y: -.47 }; S.eyes.OS.given = { front_elev_thin: 'borderline' }; go('values'); },
  async pdf() { try { const st = await ZRSA.pdf(fileName(), REPORT.build(reportData())); made = true; say(st === 201 ? 'PDF saved in Downloads. No app to open PDF files was found on this phone.' : 'PDF saved in Downloads.'); } catch (x) { if (x.code !== 'declined') say(`The PDF was not saved (${esc(x.code || x.message)}). Try again.`); } },
  async save() { try { await keepCase(); say('Case saved.'); } catch (x) { say(`The case was not saved (${esc(x.code || x.message)}). Try again.`); } },
  open(b) { const c = cases[b.dataset.v]; S = Object.assign(blank(), JSON.parse(c.state)); S.id = b.dataset.v; S.verified = false; pages = []; snip = { OD: {}, OS: {} }; go('values'); },
  base(b) { const c = JSON.parse(cases[b.dataset.v].state); if (c.device !== S.device) return say('That case is from the other device. Pentacam and Sirius values are never compared.'); S.prog.date = c.date; for (const e of E2) S.prog[e] = Object.fromEntries(['ARC', 'PRC', 'K1', 'K2', 'Kmax', 'thin', 'ARTmax', 'BAD_D'].filter(k => N(c.eyes[e].values[k])).map(k => [k, c.eyes[e].values[k]])); go('prog'); },
  async del(b) { if (armed !== b) { armed = b; b.textContent = 'Delete for good?'; return; } try { await store.doc(b.dataset.v).delete(); } catch { say('The case was not deleted. Try again.'); } },
  async csv() { const ks = [...Object.keys(P), ...Object.keys(X)], q = v => { v = String(v ?? ''); if (/^[=+@]|^-\D/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }, rows = [['study_id', 'device', 'exam_date', 'eye', 'quality', 'category', ...ks]], keep = S; for (const c of Object.values(cases)) { S = Object.assign(blank(), JSON.parse(c.state)); for (const e of E2) if (has(e)) rows.push([S.study, S.device, S.date, e, S.eyes[e].quality, scr(e).category, ...ks.map(k => { const v = V(e)[k]; return v === 'unreadable' ? '' : v; })]); } S = keep; try { if (!saver) throw { code: 'unavailable' }; await saver.save({ filename: 'Zahran Refractive Suite cases.csv', data: '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n') }); } catch (x) { if (x.code !== 'declined') say('The CSV could not be saved in this view.'); } },
  cover(b) { const p = pages[b.dataset.v]; p.cov = !p.cov; b.textContent = p.cov ? 'Done covering' : 'Cover details'; p.cv.classList.toggle('cov', p.cov); },
  undo(b) { const p = pages[b.dataset.v], u = p.undo.pop(); if (u) { p.cv.width = u.width; p.cv.height = u.height; p.cv.getContext('2d').drawImage(u, 0, 0); } },
  turn(b) { const p = pages[b.dataset.v], u = keepCopy(p); p.cv.width = u.height; p.cv.height = u.width; const g = p.cv.getContext('2d'); g.translate(u.height, 0); g.rotate(Math.PI / 2); g.drawImage(u, 0, 0); },
  drop(b) { pages[b.dataset.v].halt = true; pages.splice(b.dataset.v, 1); drawPages(); live(); },
  async make(b) {
    if (making) { pages.forEach(p => { p.halt = true; }); return; }
    if (E2.some(has) && !S.id && armed !== b) { armed = b; b.textContent = 'Replace the unsaved case?'; return; }
    armed = null; making = true; made = false; const L = S.surg; S = blank(); S.surg.L = L.L; S.surg.mine = L.mine; snip = { OD: {}, OS: {} }; S.auto = true; live(); let bad = false;
    for (const [i, p] of pages.entries()) { p.halt = false; const at = pages.length > 1 ? `Page ${i + 1} of ${pages.length}, ` : '';
      try { const r = await READER.read(p.cv, ZRSA.ocr, () => p.halt, (n, of) => say(`${at}${at ? 'part' : 'Reading, part'} ${n} of ${of}`)), t = merge(p, r); stat(p, t); if (!/ values agreed/.test(t)) { bad = true; say(`${at}${esc(t)}`); break; } }
      catch (x) { bad = true; const t = x.code === 'cancelled' ? 'Stopped.' : 'The page could not be read. Take a sharper, straighter photo, or type the values.'; stat(p, t); say(t); break; } }
    making = false; if (!bad && !E2.some(e => Object.values(V(e)).some(ok))) { bad = true; say('No value could be read. Take a sharper photo that fills the screen with the page, or type the values.'); }
    if (bad) { S = blank(); snip = { OD: {}, OS: {} }; return live(); }
    try { await keepCase(); } catch { /* the PDF still counts */ }
    await act.pdf(); const n = E2.reduce((t, e) => t + Object.keys(S.eyes[e].doubt).length, 0); if (made) { pages = []; drawPages(); say(`PDF saved in Downloads.${n ? ` ${n} values were not clear and are marked "check" in it.` : ''}`); } live();
  },
  openpdf: () => ZRSA.view(false), sharepdf: () => ZRSA.view(true),
};
async function keepCase() { const id = S.id || (S.id = 'c' + Date.now().toString(36)); await store.doc(id).set({ study: S.study, device: S.device, date: S.date, saved: Date.now(), state: JSON.stringify(S) }); }
const keepCopy = p => { const u = document.createElement('canvas'); u.width = p.cv.width; u.height = p.cv.height; u.getContext('2d').drawImage(p.cv, 0, 0); p.undo.push(u); if (p.undo.length > 4) p.undo.shift(); return u; };
const stat = (p, t) => { p.stat = t; const i = pages.indexOf(p), s = document.getElementById('st' + i); if (s) s.textContent = t; };
function merge(p, r) {
  if (r.stop) return r.stop + ' Nothing was filled in.';
  const e = p.eye || r.eye; if (!e) return (r.eyeClash ? 'The eye labels on this page disagree.' : 'The eye could not be read.') + ' Check the printout, choose OD or OS above, and read again.';
  if (p.eye && r.eye && p.eye !== r.eye) return `You chose ${p.eye}, but the page is labelled ${r.eye}. Nothing was filled in.`;
  if (E2.some(has) && r.device !== S.device) return `This page is from ${r.device}, but the page before it is ${S.device}. Remove one of them and make a PDF for each device.`;
  const head = `${e}, ${r.device}, ${dmy(r.date) || (r.datePrinted ? `date printed as ${r.datePrinted}: day or month first is not certain, check it` : 'date not read')}. `;
  if (p.first) { if (r.device !== S.device) return 'The earlier visit is from the other device.'; if (r.date) S.prog.date = r.date; let n = 0; for (const k of ['ARC', 'PRC', 'K1', 'K2', 'Kmax', 'thin', 'ARTmax', 'BAD_D']) if (N(r.values[k])) { S.prog[e][k] = r.values[k]; n++; } return head + `${n} values filled in under Progression as the earlier visit. Values on which the readings differed were left empty.`; }
  if (S.date && r.date && S.date !== r.date) return `This page is dated ${dmy(r.date)}, but the page before it is ${dmy(S.date)}. Remove one of them and make a PDF for each date.`;
  S.device = r.device; if (r.date) S.date = r.date; else if (r.datePrinted) S.dateText ||= r.datePrinted; const q = S.eyes[e]; Object.assign(snip[e], r.snip); let n = 0, d = 0; S.verified = false;
  for (const [k, v] of Object.entries(r.values)) { if (ok(q.values[k]) && q.values[k] !== v) { if (v === 'unreadable') continue; if (q.values[k] !== 'unreadable') { q.doubt[k] = [q.values[k], v]; delete q.values[k]; d++; continue; } } q.values[k] = v; delete q.doubt[k]; n++; }
  for (const [k, v] of Object.entries(r.doubt)) if (!ok(q.values[k])) { q.doubt[k] = v; d++; }
  for (const [k, c] of Object.entries(r.given)) q.given[k] = c;
  const seen = k => ok(r.values[k]) || r.doubt[k], sets = sirius() ? [['SIf', 'SIb', 'KVf', 'KVb', 'BCVf', 'BCVb']] : [['BAD_D', 'Df', 'Db', 'Dp', 'Dt', 'Da', 'ARTmax', 'PPImax', 'front_elev_thin', 'back_elev_thin'], ['ISV', 'IVA', 'KI', 'CKI', 'IHA', 'IHD']];
  for (const l of sets) if (sirius() || l.filter(seen).length > 1) for (const k of l) if (!seen(k) && !ok(q.values[k]) && !q.doubt[k]) q.doubt[k] = ['not seen'];   // printed on this kind of page but not recognised: never treated as normal
  const lost = (sirius() ? ['SIf', 'SIb', 'KVf', 'KVb', 'BCVf', 'BCVb'] : ['BAD_D', 'ARTmax']).filter(k => !ok(q.values[k]) && (!q.doubt[k] || q.doubt[k][0] === 'not seen')).map(k => P[k][1].replace(' *', ''));
  return head + `${n} values agreed${d ? `, ${d} need your eye` : ''}.${r.quality ? ` Quality printed: ${r.quality}.` : ''}${lost.length ? ` Not found on this page: ${lost.join(', ')}.` : ''}`;
}
function drawPages() {
  $('#pgs').innerHTML = pages.map((p, i) => `<div class="pg"><div class="row"><button data-a="cover" data-v="${i}">${p.cov ? 'Done covering' : 'Cover details'}</button><button data-a="undo" data-v="${i}">Undo</button><button data-a="turn" data-v="${i}">Rotate</button><button data-a="drop" data-v="${i}">Remove</button></div><div class="slot"></div><p class="soft">The page stays on this phone and is not saved. To hide patient details on screen, tap "Cover details" and drag over them.</p><div class="fs"><label>Eye<select id="pe${i}" data-pg="${i}" data-k="eye">${[['', 'Read it from the page'], ['OD', 'OD, right'], ['OS', 'OS, left']].map(([v, t]) => `<option value="${v}" ${p.eye === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Visit<select id="pf${i}" data-pg="${i}" data-k="first"><option value="">This exam</option><option value="1" ${p.first ? 'selected' : ''}>Earlier visit</option></select></label></div><div class="row"></div><p id="st${i}" role="status">${esc(p.stat || '')}</p></div>`).join('');
  document.querySelectorAll('.slot').forEach((s, i) => s.append(pages[i].cv));
}
addEventListener('change', async ev => {
  const el = ev.target; if (el.dataset.pg) { const p = pages[el.dataset.pg]; p[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; return; }
  if (el.id !== 'file') return; const files = [...el.files]; el.value = ''; msg = ''; made = false;
  for (const f of files) try {
    const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), s = Math.min(1, 3200 / Math.max(b.width, b.height)), cv = document.createElement('canvas'); cv.width = b.width * s; cv.height = b.height * s; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, cv.width, cv.height);
    const p = { cv, undo: [], eye: '', first: '', ok: false }; let st = null; const at = q => { const r = cv.getBoundingClientRect(); return [(q.clientX - r.left) * cv.width / r.width, (q.clientY - r.top) * cv.height / r.height]; };
    cv.onpointerdown = q => { if (!p.cov) return; cv.setPointerCapture(q.pointerId); st = [at(q), keepCopy(p)]; }; cv.onpointermove = q => { if (!st) return; const [x, y] = at(q), c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(st[1], 0, 0); c.fillStyle = '#000'; c.fillRect(st[0][0], st[0][1], x - st[0][0], y - st[0][1]); }; cv.onpointerup = cv.onpointercancel = () => { st = null; };
    pages.push(p);
  } catch { say(`${esc(f.name)} could not be opened. Use a JPEG or PNG; for a PDF, take a screenshot of the page.`); }
  if (cur === 'pages') { drawPages(); say(''); live(); }
});
addEventListener('click', ev => { const b = ev.target.closest('button'); if (b?.id === 'neu') { if (E2.some(has) && armed !== b) { armed = b; b.textContent = 'Discard this one?'; setTimeout(() => { b.textContent = 'New case'; armed = null; }, 4000); return; } armed = null; b.textContent = 'New case'; pages.forEach(p => { p.halt = true; }); S = blank(); pages = []; made = false; snip = { OD: {}, OS: {} }; msg = ''; cur = ''; go('pages'); } else if (b?.dataset.a) act[b.dataset.a](b); });

const start = d => { if (d?.S) { S = Object.assign(blank(), d.S); cur = d.cur; } else if (T[location.hash.slice(1)]) cur = location.hash.slice(1); draw(); };
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
(async () => {
  if (!window.claude?.use) return; window.claude.use('downloads').then(d => { saver = d; });
  const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]), id = await user?.id?.(); if (!db || !id) return;
  store = db.collection('data/users/' + id); store.doc ??= k => db.doc(`data/users/${id}/${k}`);
  store.onSnapshot(s => { cases = Object.fromEntries(s.docs.map(q => [q.id, q.data()])); armed = null; if (['cases', 'report'].includes(cur)) live(); }, () => {});
  live();
})();
window.ZRSAPP = { get state() { return S; }, reportData, merge, M };
}
