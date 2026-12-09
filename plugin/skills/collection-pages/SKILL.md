---
name: collection-pages
description: Turn Reach Dog catalog groups into collection pages and breadcrumbs for the user's store, after checking every group against the user's own product titles. Use when the user wants collection pages, category pages, "shop by season/occasion/use" navigation or breadcrumbs built from their catalog.
---

# Catalog groups to collection pages

Reach Dog sorts a catalog into groups by season, occasion and use. This skill checks those groups against the user's real products, then writes a collection page and a breadcrumb for each group.

## What you need

- The user's catalog (a CSV or list with product titles).
- Reach Dog catalog results with `catalog_groups` and `group_members` (and ideally `ungrouped_items`). If the user doesn't have them, use the run-catalog-job skill first with those outputs.

## Step 1: check each group

For every group, make a table of its members. Mark each one **keep** if its title supports the group, or **question** with a one-line reason. List products from the catalog that seem to belong but are missing. Don't skip this step: Reach Dog's groups are a strong starting point, but the user's own titles are the source of truth.

## Step 2: write the pages

For each group, using only the **keep** products:

- an H1
- a meta description under 155 characters
- a 2 to 3 sentence intro
- the product list
- a breadcrumb built from the group's family (Shop by Season, Shop by Occasion, Shop by Use), as HTML and as schema.org `BreadcrumbList` JSON-LD

Use the user's domain in the JSON-LD. If you don't know it, use `[your-domain]`.

## Ungrouped items

If `ungrouped_items` came back, end with a short list of those products and a suggestion for where each could live (an existing group, a new group, or a general page).

## Rules

- Put anything you'd need from the user (materials, scent notes, store name, URLs) in [brackets]. Don't guess.
- Make no health or safety claims.
- Tell the user to review the pages before publishing.
