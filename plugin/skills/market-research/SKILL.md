---
name: market-research
description: Research a market with Reach Dog data (demand trends, search phrases, seller concentration, listing density, demand and supply gaps) for a product type, category, brand or one specific product, and write it up as a short brief such as "what to launch next". Use when the user asks about demand, competition or opportunities in a product market.
---

# Market research with Reach Dog

`research_market` returns market data for a subject. This skill picks the subject and outputs, runs the request after the user approves the cost, and writes the findings up as a short brief.

## Step 1: pick the subject

| The user asks about | `subject` |
|---|---|
| A kind of product ("camping tents") | `{"type": "product_type", "value": "camping tent"}` |
| A category | `{"type": "category", "value": "..."}` |
| A brand | `{"type": "brand", "value": "..."}` |
| A season, occasion, audience or use | `{"type": "dimension", "dimension": "season", "value": "winter"}` (dimension is `season`, `demographic`, `occasion` or `use_case`) |
| One specific product | run `enrich_title` first (preview, user's yes, then `confirm: true`) and use `{"type": "title_result", "id": "<result_id>"}` |

Broad product types work best. If a narrow phrase comes back thin, try the broader type and tell the user.

## Step 2: pick the outputs

Choose `parameters` from the question:

- demand: `demand_trend`, `geographic_demand`, `weekly_market_presence`
- what buyers search: `search_phrases`, `intent_dimension_profile`
- competition: `seller_concentration`, `listing_density`, `brand_presence`, `comparable_listings`, `merchant_type_assortment`
- gaps: `demand_supply_opportunities`, `market_coverage`, `dimension_cooccurrence`, `segment_attribute_distribution`

Use `estimate_cost` or the preview to show the cost before running.

## Step 3: run it

Call `research_market` without `confirm`, show the user the token cost, and wait for a clear yes. Then call again with the same body and `confirm: true`.

## Step 4: write the brief

Keep it to one page:

1. The answer to the user's question, in two or three sentences.
2. The numbers that back it up, each tied to the output it came from.
3. Opportunities and risks.
4. What you'd do next.

Use only what the data shows. Say where the data is thin instead of filling the gap, and make no health or safety claims.
