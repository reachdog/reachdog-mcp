---
name: run-catalog-job
description: Run a Reach Dog catalog job on the user's product catalog (CSV, spreadsheet or pasted list) and get back catalog groups, keyword opportunities, a catalog summary, buyer questions and other catalog outputs. Use when the user wants Reach Dog to analyze, group or enrich a whole catalog, or when another Reach Dog workflow needs catalog results that don't exist yet.
---

# Run a Reach Dog catalog job

This skill turns the user's catalog into Reach Dog catalog outputs with the `enrich_catalog` and `get_catalog_status` tools. Other skills in this plugin (collection pages, SEO keyword plan, marketing calendar) start from these outputs.

If the user already has a Reach Dog results file or a batch id from an earlier job, skip the run: read the results with `get_catalog_status` (it is free and changes nothing) or from the file.

## 1. Build the records

Read the user's catalog and map each product to a record:

- `client_product_id` (required): the SKU, handle or product id. If the file has none, use the row number and tell the user.
- `title` (required): the product title, exactly as the store shows it.
- Optional, include whatever the file has: `product_type`, `tags`, `description`, `price` with `currency` (3-letter code), `brand`, `sku`, `url`, `image_url`.
- `language` is `"en"`. Reach Dog catalog jobs are English only, so say so if the catalog is in another language.

A batch holds up to 500 records. For a larger catalog, split it and run one batch per 500 products, telling the user how many batches that makes.

Don't invent values. Leave a field out when the file doesn't have it.

## 2. Choose the outputs

A batch can ask for up to 10 outputs. Pick them from the user's goal:

| Goal | Outputs |
|---|---|
| Collection pages, navigation, "shop by" menus | `catalog_groups`, `group_members`, `ungrouped_items` |
| SEO keywords for product pages | `catalog_keyword_opportunities` |
| Marketing calendar, audiences, seasons | `catalog_summary` |
| FAQ and buyer questions | `catalog_questions` |
| Content ideas | `catalog_content_ideas` |
| Gaps: things buyers look for that the catalog doesn't sell | `catalog_ghost_opportunities` |
| A short written overview | `catalog_briefing` |
| Per-product detail | `catalog_products` |

Call `list_parameters` if the user asks what else is available.

## 3. Get a quote, then wait for a yes

1. Call `get_usage` and note the token balance.
2. Call `enrich_catalog` with `body` = `{"workflow": "catalog_local_v1", "records": [...], "parameters": [...]}` and no `confirm`. This returns a quote and spends nothing.
3. Show the user the quote: number of products, outputs and the token cost, next to their balance. Ask whether to run it.
4. Only after a clear yes, call `enrich_catalog` again with the quote's `batch_id`, its `acceptance` value and `confirm: true`. Never confirm on your own, and never reuse a quote the user didn't see.

If the payment is refused (not enough tokens, or over the daily limit set when the account was connected), tell the user. They can add tokens in the Reach Dog console at https://platform.reach.dog, then you submit the catalog again with a new `run_label` to get a fresh quote.

## 4. Collect the results

Call `get_catalog_status` with the `batch_id`. If the batch is still running, tell the user and check again when they ask or after a short pause; don't call it in a tight loop. When it has settled, summarize what came back (how many groups, keywords and so on) and keep the `batch_id` so the user can read the results again later at no cost.

Then offer the next step that fits the outputs: collection pages, an SEO keyword plan or a marketing calendar.
