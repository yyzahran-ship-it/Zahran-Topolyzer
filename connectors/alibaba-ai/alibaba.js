import { readFile, stat } from 'node:fs/promises';

const DEFAULT_ORIGIN = 'https://dashscope-intl.aliyuncs.com';
const MAX_IMAGE_BYTES = 7 * 1024 * 1024; // stays under 10 MB once base64-encoded
const TIMEOUT_MS = 5 * 60 * 1000;

// `||` rather than `??`: MCP clients pass unset variables through as "".
export function loadConfig(env = process.env) {
  return {
    apiKey: (env.DASHSCOPE_API_KEY || '').trim(),
    // Accept the host alone or either full base URL shown in the Alibaba console.
    origin: (env.DASHSCOPE_BASE_URL || DEFAULT_ORIGIN)
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/(compatible-mode\/v1|api\/v1)$/, ''),
    chatModel: env.QWEN_CHAT_MODEL || 'qwen3.7-plus',
    visionModel: env.QWEN_VISION_MODEL || 'qwen3.7-plus',
    imageModel: env.QWEN_IMAGE_MODEL || 'qwen-image-3.0-pro',
  };
}

async function request(config, path, body) {
  if (!config.apiKey) {
    throw new Error('DASHSCOPE_API_KEY is not set. Create a key in the Alibaba Cloud Model Studio console and add it to the connector environment.');
  }
  let response;
  try {
    response = await fetch(config.origin + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    throw new Error(`Could not reach ${config.origin}: ${e.cause?.message ?? e.message}`);
  }
  if (!response.ok) {
    const text = await response.text();
    let detail = text.slice(0, 500);
    try {
      const parsed = JSON.parse(text);
      detail = parsed.error?.message ?? parsed.message ?? detail;
    } catch { /* not JSON: keep the raw text */ }
    const hint = response.status === 401
      ? ' (API keys are region-specific: check that DASHSCOPE_BASE_URL matches the region of the key)'
      : '';
    throw new Error(`Alibaba API error ${response.status}: ${detail}${hint}`);
  }
  return response;
}

async function* sseEvents(stream) {
  const decoder = new TextDecoder();
  let buffer = '';
  const parse = (line) => {
    const data = line.startsWith('data:') ? line.slice(5).trim() : '';
    return data && data !== '[DONE]' ? JSON.parse(data) : null;
  };
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) {
      const event = parse(line);
      if (event) yield event;
    }
  }
  const last = parse(buffer);
  if (last) yield last;
}

// Streams because thinking models can run for minutes, and some reject non-streaming calls.
async function complete(config, { model, messages, temperature, maxTokens, thinking }) {
  const response = await request(config, '/compatible-mode/v1/chat/completions', {
    model,
    messages,
    temperature,
    max_tokens: maxTokens,
    enable_thinking: thinking,
    stream: true,
    stream_options: { include_usage: true },
  });
  let text = '';
  let finishReason;
  let usage;
  for await (const event of sseEvents(response.body)) {
    if (event.error) throw new Error(`Alibaba API error: ${event.error.message}`);
    const choice = event.choices?.[0];
    text += choice?.delta?.content ?? '';
    finishReason = choice?.finish_reason ?? finishReason;
    usage = event.usage ?? usage;
  }
  if (!finishReason) throw new Error('The Alibaba response ended before it was complete.');
  return { model, text, finishReason, usage };
}

export function chat(config, { prompt, system, model, ...options }) {
  const messages = [{ role: 'user', content: prompt }];
  if (system) messages.unshift({ role: 'system', content: system });
  return complete(config, { ...options, model: model || config.chatModel, messages });
}

function imageType(bytes) {
  if (bytes.subarray(0, 4).toString('hex') === '89504e47') return 'image/png';
  if (bytes.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// Identifies images by content, so other local files can't be uploaded by mistake.
async function resolveImage(image) {
  if (/^https?:\/\//i.test(image)) return image;
  const info = await stat(image);
  if (!info.isFile()) throw new Error(`Not a file: ${image}`);
  if (info.size > MAX_IMAGE_BYTES) throw new Error(`Image is larger than 7 MB: ${image}`);
  const bytes = await readFile(image);
  const type = imageType(bytes);
  if (!type) throw new Error(`Not a PNG, JPEG or WebP image: ${image}`);
  return `data:${type};base64,${bytes.toString('base64')}`;
}

export async function vision(config, { images, prompt, model }) {
  const urls = await Promise.all(images.map(resolveImage));
  const content = urls.map((url) => ({ type: 'image_url', image_url: { url } }));
  content.push({ type: 'text', text: prompt });
  return complete(config, {
    model: model || config.visionModel,
    messages: [{ role: 'user', content }],
  });
}

export async function generateImage(config, { prompt, negativePrompt, size, model }) {
  const response = await request(config, '/api/v1/services/aigc/multimodal-generation/generation', {
    model: model || config.imageModel,
    input: { messages: [{ role: 'user', content: [{ text: prompt }] }] },
    parameters: {
      negative_prompt: negativePrompt,
      size: size?.replace('x', '*'),
      watermark: false,
    },
  });
  const result = await response.json();
  const urls = (result.output?.choices ?? [])
    .flatMap((choice) => choice.message?.content ?? [])
    .map((part) => part.image)
    .filter(Boolean);
  if (!urls.length) throw new Error(`Alibaba returned no image: ${result.message ?? 'unknown reason'}`);
  return urls;
}

export async function listModels(config) {
  const response = await request(config, '/compatible-mode/v1/models');
  return ((await response.json()).data ?? []).map((model) => model.id).sort();
}
