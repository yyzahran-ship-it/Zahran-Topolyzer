/* Android side of the suite: text recognition, saved cases and files, all on the phone. The app has no internet permission. */
{
const nat = window.ZrsNative, wait = new Map(); let seq = 0, draft = null, timer = 0;
const call = send => new Promise(res => { const id = ++seq; wait.set(id, (status, body) => res({ status, body })); send(id); });
const b64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const ocr = async cv => { const r = await call(id => nat.ocr(id, cv.toDataURL('image/jpeg', .95).split(',')[1])); if (r.status !== 200) throw { code: 'ocr' }; return JSON.parse(r.body); };
const save = async ({ filename, data }) => {
  const type = /\.pdf$/.test(filename) ? 'application/pdf' : 'text/csv', r = await call(async (id) => nat.saveFile(id, filename, type, await b64(data instanceof Blob ? data : new Blob([data]))));
  if (r.status === -1) throw { code: 'declined' }; if (r.status !== 200) throw { code: 'the phone could not write the file' }; return { status: 'saved' };
};
let cases = null, told; const raw = nat.loadCases(); try { cases = raw === null ? null : raw ? JSON.parse(raw) : {}; } catch { cases = null; }
const emit = () => told?.({ docs: Object.entries(cases).map(([id, v]) => ({ id, data: () => v })) });
const put = next => { if (!nat.saveCases(JSON.stringify(next))) throw { code: 'the phone could not write the case' }; cases = next; emit(); };
const store = { onSnapshot(f) { told = f; emit(); }, doc: k => ({ set: async v => put({ ...cases, [k]: v }), delete: async () => { const n = { ...cases }; delete n[k]; put(n); } }) };
let shot = null; const keep = () => { clearTimeout(timer); timer = 0; if (shot) nat.saveDraft(JSON.stringify(shot())); };
try { draft = JSON.parse(nat.loadDraft() || 'null'); if (draft?.S) draft.S.verified = false; } catch { draft = null; }
window.claude = { hot: { data: draft, snapshot(f) { shot = f; timer ||= setTimeout(keep, 800); } },
  use: async n => n === 'downloads' ? { save } : n === 'user' ? { id: async () => 'phone' } : n === 'db' && cases ? { collection: () => store } : null };   // unreadable cases file: saving is off, so it is never overwritten
window.ZRSA = { ocr, view: share => nat.viewPdf(share), async pdf(name, bytes) { const data = await b64(new Blob([bytes])), r = await call(id => nat.savePdf(id, name, data)); if (r.status === -1) throw { code: 'declined' }; if (r.status !== 200 && r.status !== 201) throw { code: 'the phone could not write the file' }; return r.status; }, keep, done(id, st, b) { const f = wait.get(id); wait.delete(id); f?.(st, b); } };
}
