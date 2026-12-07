# Reach Dog plugin for Claude

This plugin connects Claude to Reach Dog and adds ready-made workflows for ecommerce teams. Reach Dog reads product titles and catalogs and returns structured data: product types, attributes, catalog groups, keyword opportunities, buyer questions and market research. The skills in this plugin take that data, check it against your own products, and turn it into finished work.

## What's inside

**Connector.** The plugin adds the hosted Reach Dog connector (`https://mcp.reach.dog/mcp`). The first time you use it, sign in to your Reach Dog account and set a daily spending limit. You can revoke access at any time.

**Skills.**

| Skill | What it does |
|---|---|
| `run-catalog-job` | Sends your catalog to Reach Dog and collects catalog groups, keywords, a summary and more |
| `collection-pages` | Turns catalog groups into collection pages and breadcrumbs |
| `seo-keyword-plan` | Screens keyword opportunities and builds SEO titles, meta descriptions and FAQ topics |
| `marketing-calendar` | Plans 12 months of themes, emails and social posts from the catalog summary |
| `product-content` | Writes product copy and social posts grounded in one product's data |
| `market-research` | Researches demand, competition and gaps for a product type, brand or product |

Every skill checks Reach Dog's output against your catalog before writing anything, marks what it needs from you in [brackets], and makes no health or safety claims.

## Spending

Reach Dog requests use tokens from your Reach Dog account. Every paid step shows its cost first, and Claude asks you before running it. Nothing is spent until you say yes, and never more than the daily limit you set when you connected.

## Install

**claude.ai and the Claude apps:** Customize > Plugins > Add > Add marketplace, then enter `reachdog/reachdog-mcp` and install **Reach Dog**.

**Claude Code:**

```
/plugin marketplace add reachdog/reachdog-mcp
/plugin install reach-dog@reachdog
```

Then run `/mcp` and sign in to Reach Dog.

## Try it

Attach your product CSV and ask: "Use Reach Dog to build collection pages for my catalog." Claude runs the catalog job (after you approve the quote), checks the groups against your products, and writes the pages.

## Support

Report bugs in [GitHub issues](https://github.com/reachdog/reachdog-mcp/issues). Keep API keys and private product data out of reports. MIT licensed.
