# Reach Dog MCP server

[![Reach Dog MCP on Glama](https://glama.ai/mcp/servers/reachdog/reachdog-mcp/badges/score.svg)](https://glama.ai/mcp/servers/reachdog/reachdog-mcp)

Classify products, group catalogs, research markets and create content from an MCP client.

## Hosted connector

You can use Reach Dog without installing anything. Add `https://mcp.reach.dog/mcp` as a custom connector in Claude or ChatGPT, sign in to your Reach Dog account, and set a daily limit for what the assistant may spend. You can revoke access at any time. Operator notes are in [docs/HOSTED.md](docs/HOSTED.md).

## Install and run locally

Use Node.js 24 or newer. Sign in to the [Reach Dog developer console](https://platform.reach.dog/keys), create your account's API key, and use your existing tokens. The console documents the scopes enabled on your key.

Add this to the MCP configuration in Claude Desktop or Cursor, replacing the API key and account label with your own values.

```json
{
  "mcpServers": {
    "reachdog": {
      "command": "npx",
      "args": ["--yes", "@reachdognpm/mcp@0.1.2"],
      "env": {
        "REACHDOG_API_URL": "https://api.reach.dog",
        "REACHDOG_API_KEY": "YOUR_API_KEY",
        "REACHDOG_ACCOUNT_LABEL": "my-application"
      }
    }
  }
}
```

For VS Code, put the `reachdog` object under `servers` in `.vscode/mcp.json` and add `"type": "stdio"` to that object.

The tools are `get_usage`, `list_parameters`, `estimate_cost`, `enrich_title`, `research_market`, `generate_content`, `enrich_catalog`, and `get_catalog_status`. If a catalog payment is refused, add tokens in the Reach Dog console, then submit the catalog again with a new `run_label` to get a fresh quote.

The npm package used to be `@reachdog/mcp`. That name no longer gets updates, so replace it with `@reachdognpm/mcp` in your configuration. Your API key and settings stay the same.

## First request

Ask your client to enrich one of your product titles with `product_type`. Review the estimate and approve the request through the client's approval dialog. Catalog enrichment first returns a quote, then requires acceptance of that exact quote. Each request uses your Reach Dog account's tokens.

The session budget counts Reach Dog billing tokens. Set REACHDOG_MAX_TOKENS_PER_SESSION to a whole number to limit estimated spending across the process. A client with elicitation prompts for each payment. In a client without elicitation, configuring a cap authorizes spending up to the cap when the model confirms. With neither approval mechanism only previews are available.

## Claude plugin

The [`plugin`](plugin) folder is a Claude plugin that adds the hosted connector plus ready-made skills: catalog jobs, collection pages, SEO keyword plans, marketing calendars, product content and market research. In Claude Code, run `/plugin marketplace add reachdog/reachdog-mcp`, then `/plugin install reach-dog@reachdog`. In claude.ai, add the marketplace `reachdog/reachdog-mcp` from Customize > Plugins. See [plugin/README.md](plugin/README.md).

## Build from source

Run `npm ci`, `npm run build`, and `npm pack` from this repository. To use a source build, configure the MCP command as `node` with the absolute path to `dist/server.js` as its argument. `npm test` runs the offline client and tool checks.

## Try it on Glama

Our [Glama listing](https://glama.ai/mcp/servers/reachdog/reachdog-mcp) shows every tool with its quality score. You can also test the server online with the [MCP Inspector](https://glama.ai/mcp/inspector) before you install it.

## Support

Use [GitHub issues](https://github.com/reachdog/reachdog-mcp/issues) for bugs. Include the version and error code, keeping API keys and private product records out of the report. See the [API reference](https://platform.reach.dog/docs/api-reference) for request fields, scopes and errors.

MIT licensed. API usage uses your Reach Dog account and its available tokens.
