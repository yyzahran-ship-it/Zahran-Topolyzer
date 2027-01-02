# Alibaba AI connector for Claude

A local MCP server that lets Claude call Qwen models on
[Alibaba Cloud Model Studio](https://modelstudio.console.alibabacloud.com/).

| Tool | What it does |
| --- | --- |
| `qwen_chat` | Ask a Qwen model a question |
| `qwen_vision` | Ask about local images or image URLs |
| `qwen_generate_image` | Create an image from text |
| `qwen_list_models` | List the models your key can use |

> **Patient data:** everything passed to these tools is sent to Alibaba Cloud.
> Crop names, dates of birth and IDs out of Pentacam or Sirius pages first.

## Setup

Needs Node.js 20 or later.

1. Create an API key in the Model Studio console. Keys work only in the region where they were created.
2. Install the connector: `cd connectors/alibaba-ai && npm install`

### Claude Code

The repository's `.mcp.json` already registers the server. Set the key in your
shell, start `claude` from the repository root, and approve `alibaba-ai`:

```sh
export DASHSCOPE_API_KEY=your-key
claude
```

### Claude Desktop

Open Settings → Developer → Edit Config, add this, then restart the app:

```json
{
  "mcpServers": {
    "alibaba-ai": {
      "command": "node",
      "args": ["/absolute/path/to/Zahran-Topolyzer/connectors/alibaba-ai/server.js"],
      "env": { "DASHSCOPE_API_KEY": "your-key" }
    }
  }
}
```

The claude.ai website and mobile apps accept only remote connectors, so they cannot use this local server.

## Settings

| Variable | Default |
| --- | --- |
| `DASHSCOPE_API_KEY` | required |
| `DASHSCOPE_BASE_URL` | `https://dashscope-intl.aliyuncs.com` (Singapore) |
| `QWEN_CHAT_MODEL` | `qwen3.7-plus` |
| `QWEN_VISION_MODEL` | `qwen3.7-plus` |
| `QWEN_IMAGE_MODEL` | `qwen-image-3.0-pro` |

Alibaba now recommends the workspace address
`https://{WorkspaceId}.ap-southeast-1.maas.aliyuncs.com`; set it as
`DASHSCOPE_BASE_URL`. For a mainland China (Beijing) key, use
`https://dashscope.aliyuncs.com`.

## Tests

`npm test` runs every tool against a fake Alibaba API. No key is needed.
