---
name: product-content
description: Write product descriptions, social posts, ad copy or blog and email content for one product, grounded in Reach Dog data for that product's title (attributes, search phrases, buyer questions). Use when the user wants copy or content for a specific product and wants it based on what buyers actually search for.
---

# Product content grounded in Reach Dog data

This skill runs two Reach Dog tools in a chain: `enrich_title` reads the product title, and `generate_content` writes content from that result. Each paid step shows its cost first and runs only after the user says yes.

## Step 1: enrich the title

Call `enrich_title` without `confirm`, with `body`:

- `title`: the product title exactly as the store shows it
- `parameters`: pick what the content needs. A good default for copy is `product_type`, `attributes`, `search_phrases`, `buyer_questions`, `use_cases`. Use `list_parameters` to see the rest.
- add `description` if the user has one; it improves the match

The preview shows the token cost. Show it to the user and wait for a clear yes, then call again with the same body and `confirm: true`. Keep the `result_id` it returns.

## Step 2: generate the content

Call `generate_content` without `confirm`, with `body`:

- `source.subject`: `{"type": "title_result", "id": "<result_id>"}`
- `channels`: what the user asked for, from `product`, `blog`, `email`, `sem`, `instagram`, `facebook`, `x`, `pinterest`, `tiktok`, `youtube`
- `parameters`: usually `content_drafts`; add `content_brief`, `ad_topics`, `blog_topics` or `video_topics` if the user wants plans rather than finished copy
- `source.brand_voice` and `source.objective` if the user gave them

Show the preview cost, wait for a yes, then run it with `confirm: true`.

`generate_content` refuses a product name alone. It needs the `result_id` from step 1 (or a catalog group from a catalog job).

## Step 3: check before you hand it over

Read the drafts against what the user told you about the product. Remove or flag any claim the product data doesn't support (materials, sizes, burn times, certifications). Put anything you'd need from the user in [brackets]. Make no health or safety claims. Then give the user the finished copy, one section per channel.
