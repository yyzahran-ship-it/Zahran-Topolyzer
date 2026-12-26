/* Android side of the suite: gives app.js the same services it has inside Claude, backed by the phone. */
{
const MODEL = 'claude-opus-5-6', nat = window.ZrsNative, wait = new Map(); let asked = 0, seq = 0, draft = null, timer = 0;
const call = (send, signal) => new Promise((res, rej) => {
  const id = ++seq; if (signal?.aborted) return rej({ code: 'cancelled' });
  wait.set(id, (status, body) => res({ status, body })); signal?.addEventListener('abort', () => nat.stop(id)); send(id);
});
const b64 = async blob => { const b = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const MSG = {
  401: 'The API key is missing or was refused. Tap "Claude API key" at the bottom and enter it again.', 403: 'This API key is not allowed to do this. Check it at platform.claude.com.',
  413: 'The page image is too large. Take the photo again at a smaller size.', 429: 'The API limit was reached. Wait a few minutes and try again.', 529: 'Claude is busy at the moment. Try again shortly.',
  0: 'No connection to Claude. Check the internet connection and try again, or type the values.' };
function parse(status, body) {                      // the streamed answer, event by event
  if (status === -1) throw { code: 'cancelled' };
  if (status !== 200) { let m = ''; try { m = JSON.parse(body).error.message; } catch {} throw { code: 'api', note: MSG[status] || (/credit|billing/i.test(m) ? 'Your API account has no credit. Add credit at platform.claude.com.' : `The reading failed (error ${status}). ${m.slice(0, 200)}`) }; }
  let text = '', stop = null, ended = false;
  for (const l of body.split(/\r?\n/)) if (l.startsWith('data:')) {
    let e; try { e = JSON.parse(l.slice(5)); } catch { continue; }
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') text += e.delta.text;
    else if (e.type === 'message_delta') stop = e.delta?.stop_reason ?? stop; else if (e.type === 'message_stop') ended = true;
    else if (e.type === 'error') throw { code: 'api', note: MSG[e.error?.type === 'overloaded_error' ? 529 : 0] };
  }
  if (stop === 'refusal') throw { code: 'api', note: 'Claude declined to read this page. Type the values instead.' };
  const a = text.indexOf('{'), z = text.lastIndexOf('}');
  if (!ended || stop !== 'end_turn' || a < 0) throw { code: 'invalid_json' };
  try { return JSON.parse(text.slice(a, z + 1)); } catch { throw { code: 'invalid_json' }; }
}
const sample = async () => { throw { code: 'none' }; };
sample.limits = async () => ({ images: { maxCount: 7, edge: 1900 } });
sample.json = async (prompt, { images, signal }) => {
  if (!nat.hasKey()) { if (Date.now() - asked > 2000) { asked = Date.now(); nat.askKey(); } throw { code: 'api', note: 'Reading a page needs your Claude API key. Enter it, then tap "Read this page" again. You can also type the values.' }; }
  const content = []; for (const i of images) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await b64(i) } }); content.push({ type: 'text', text: prompt });
  const r = await call(id => nat.ask(id, JSON.stringify({ model: MODEL, max_tokens: 32000, stream: true, output_config: { effort: 'high' }, messages: [{ role: 'user', content }] })), signal);
  return parse(r.status, r.body);
};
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
  use: async n => n === 'sample' ? sample : n === 'downloads' ? { save } : n === 'user' ? { id: async () => 'phone' } : n === 'db' && cases ? { collection: () => store } : null };   // unreadable cases file: saving is off, so it is never overwritten
window.ZRSA = { async share(images, text) { if (!nat.shareStart()) throw 0; for (const i of images) if (!nat.shareAdd(await b64(i))) throw 0; nat.shareSend(text); }, paste: async () => (await call(id => nat.paste(id))).body,
  done(id, s, b) { const f = wait.get(id); wait.delete(id); f?.(s, b); }, keep, parse,
  keySaved(ok) { const m = document.getElementById('msg'); if (m) m.innerHTML = `<div class="warn" role="status">${ok === null ? 'API key deleted from this phone.' : ok ? 'API key saved on this phone.' : 'The key could not be saved. Copy it again from platform.claude.com.'}</div>`; } };
document.getElementById('key').onclick = () => nat.askKey();
}
