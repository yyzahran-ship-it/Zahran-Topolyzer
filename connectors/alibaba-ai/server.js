#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { chat, generateImage, listModels, loadConfig, vision } from './alibaba.js';

const config = loadConfig();
const server = new McpServer({ name: 'alibaba-ai', version: '1.0.0' });

const model = z.string().optional().describe('Model ID. Omit for the default; qwen_list_models shows the others.');
const PRIVACY = 'Everything passed in is sent to Alibaba Cloud: never include patient-identifying information.';

function tool(name, description, inputSchema, readOnlyHint, run) {
  server.registerTool(
    name,
    { description, inputSchema, annotations: { readOnlyHint, openWorldHint: true } },
    async (args) => {
      try {
        return { content: [{ type: 'text', text: await run(args) }] };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message }] };
      }
    },
  );
}

function formatCompletion({ model, text, finishReason, usage }) {
  const notes = [`model: ${model}`];
  if (usage) notes.push(`tokens: ${usage.prompt_tokens} in, ${usage.completion_tokens} out`);
  if (finishReason !== 'stop') notes.push(`stopped early: ${finishReason}`);
  return `${text}\n\n[${notes.join('; ')}]`;
}

tool(
  'qwen_chat',
  `Ask an Alibaba Qwen model a question, for example for a second opinion or a translation. Each call is independent: include all context. ${PRIVACY}`,
  {
    prompt: z.string().min(1),
    system: z.string().optional().describe('System instructions'),
    model,
    temperature: z.number().min(0).lt(2).optional(),
    maxTokens: z.number().int().positive().optional(),
    thinking: z.boolean().optional().describe('Turn deep thinking on or off. Omit for the model default; some models allow only one setting.'),
  },
  true,
  async (args) => formatCompletion(await chat(config, args)),
);

tool(
  'qwen_vision',
  `Ask an Alibaba Qwen model about one or more images. ${PRIVACY} Names, dates of birth and IDs printed on a scan must be cropped out first.`,
  {
    images: z.array(z.string().min(1)).min(1).max(10).describe('Absolute paths of PNG, JPEG or WebP files up to 7 MB, or public image URLs'),
    prompt: z.string().min(1),
    model,
  },
  true,
  async (args) => formatCompletion(await vision(config, args)),
);

tool(
  'qwen_generate_image',
  `Generate an image from text with an Alibaba Qwen image model. Returns a URL that expires after 24 hours. ${PRIVACY}`,
  {
    prompt: z.string().min(1),
    negativePrompt: z.string().optional().describe('What to keep out of the image'),
    size: z.string().regex(/^\d+[x*]\d+$/).optional().describe('WIDTHxHEIGHT, from 512x512 to 2048x2048 total pixels'),
    model,
  },
  false,
  async (args) => `${(await generateImage(config, args)).join('\n')}\n\n[links expire after 24 hours]`,
);

tool(
  'qwen_list_models',
  'List the model IDs available to this Alibaba Cloud API key.',
  {},
  true,
  async () => (await listModels(config)).join('\n') || 'No models returned.',
);

await server.connect(new StdioServerTransport());
