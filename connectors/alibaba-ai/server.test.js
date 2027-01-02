import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { loadConfig } from './alibaba.js';

const KEY = 'test-key';
let api, origin, client, dir, last, reply;

async function connect(env) {
  const c = new Client({ name: 'test', version: '1.0.0' });
  await c.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./server.js', import.meta.url))],
    env,
  }));
  return c;
}

const call = async (name, args = {}, c = client) => {
  const result = await c.callTool({ name, arguments: args });
  return { error: result.isError ?? false, text: result.content[0].text };
};

const sse = (...events) => (res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const bytes = Buffer.from(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n');
  // Tiny chunks split both lines and multi-byte characters.
  for (let i = 0; i < bytes.length; i += 5) res.write(bytes.subarray(i, i + 5));
  res.end();
};
const json = (body, status = 200) => (res) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};
const answer = (content, finish_reason = 'stop') => sse(
  { choices: [{ delta: { reasoning_content: 'hidden reasoning' } }] },
  { choices: [{ delta: { content } }] },
  { choices: [{ delta: {}, finish_reason }] },
  { choices: [], usage: { prompt_tokens: 3, completion_tokens: 2 } },
);

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'alibaba-ai-'));
  api = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    last = { method: req.method, url: req.url, auth: req.headers.authorization, body: body && JSON.parse(body) };
    reply(res);
  });
  await new Promise((resolve) => api.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${api.address().port}`;
  client = await connect({ DASHSCOPE_API_KEY: KEY, DASHSCOPE_BASE_URL: `${origin}/compatible-mode/v1` });
});

after(async () => {
  await client?.close();
  api?.close();
  await rm(dir, { recursive: true, force: true });
});

test('config falls back to defaults for empty values and accepts full base URLs', () => {
  assert.equal(loadConfig({ DASHSCOPE_BASE_URL: '' }).origin, 'https://dashscope-intl.aliyuncs.com');
  assert.equal(loadConfig({ DASHSCOPE_BASE_URL: 'https://x.example/api/v1/' }).origin, 'https://x.example');
});

test('chat streams text, sends auth and leaves reasoning out', async () => {
  reply = answer('مرحبا');
  const result = await call('qwen_chat', { prompt: 'hi', system: 'be brief', thinking: false });
  assert.match(result.text, /^مرحبا\n/);
  assert.match(result.text, /3 in, 2 out/);
  assert.doesNotMatch(result.text, /hidden reasoning|stopped early/);
  assert.equal(last.url, '/compatible-mode/v1/chat/completions');
  assert.equal(last.auth, `Bearer ${KEY}`);
  assert.equal(last.body.enable_thinking, false);
  assert.deepEqual(last.body.messages.map((m) => m.role), ['system', 'user']);
});

test('chat flags truncated answers and rejects cut-off streams', async () => {
  reply = answer('partial', 'length');
  assert.match((await call('qwen_chat', { prompt: 'hi' })).text, /stopped early: length/);
  reply = sse({ choices: [{ delta: { content: 'par' } }] });
  assert.equal((await call('qwen_chat', { prompt: 'hi' })).error, true);
});

test('API errors are reported with a region hint and without the key', async () => {
  reply = json({ error: { message: 'Incorrect API key' } }, 401);
  const result = await call('qwen_chat', { prompt: 'hi' });
  assert.equal(result.error, true);
  assert.match(result.text, /401: Incorrect API key.*region/);
  assert.ok(!result.text.includes(KEY));
});

test('vision sends URLs as they are and local images as data URLs', async () => {
  const png = join(dir, 'scan.png');
  await writeFile(png, Buffer.from('89504e470d0a1a0a', 'hex'));
  reply = answer('ok');
  await call('qwen_vision', { images: [png, 'https://example.com/a.jpg'], prompt: 'describe' });
  const [local, remote, text] = last.body.messages[0].content;
  assert.equal(local.image_url.url, 'data:image/png;base64,iVBORw0KGgo=');
  assert.equal(remote.image_url.url, 'https://example.com/a.jpg');
  assert.equal(text.text, 'describe');
});

test('vision refuses to upload files that are not images', async () => {
  const secret = join(dir, 'secret.png');
  await writeFile(secret, 'PASSWORD=x');
  last = undefined;
  assert.match((await call('qwen_vision', { images: [secret], prompt: 'x' })).text, /Not a PNG/);
  assert.equal(last, undefined);
});

test('image generation returns URLs', async () => {
  reply = json({ output: { choices: [{ message: { content: [{ image: 'https://cdn.example/1.png' }] } }] } });
  const result = await call('qwen_generate_image', { prompt: 'an eye', size: '1024x768' });
  assert.match(result.text, /^https:\/\/cdn\.example\/1\.png/);
  assert.equal(last.url, '/api/v1/services/aigc/multimodal-generation/generation');
  assert.equal(last.body.parameters.size, '1024*768');
});

test('models are listed', async () => {
  reply = json({ data: [{ id: 'b' }, { id: 'a' }] });
  assert.equal((await call('qwen_list_models')).text, 'a\nb');
  assert.equal(last.method, 'GET');
});

test('a missing key gives a clear error instead of a crash', async () => {
  const c = await connect({ DASHSCOPE_API_KEY: '' });
  const result = await call('qwen_chat', { prompt: 'hi' }, c);
  await c.close();
  assert.equal(result.error, true);
  assert.match(result.text, /DASHSCOPE_API_KEY is not set/);
});
