---
name: seo-keyword-plan
description: Build an SEO keyword plan for the user's product pages from Reach Dog keyword opportunities, screening every keyword against the user's catalog first, then writing SEO titles, meta descriptions and FAQ or blog topics. Use when the user asks for SEO keywords, page titles, meta descriptions or a keyword plan for their products.
---

# Keyword opportunities to an SEO keyword plan

Reach Dog finds the real searches behind a catalog: the search term, monthly searches, a category and how competitive each one is. This skill screens that list against the user's products before using any of it.

## What you need

- The user's catalog (product titles).
- Reach Dog catalog results with `catalog_keyword_opportunities`. If the user doesn't have them, use the run-catalog-job skill first with that output.

## Step 1: screen the keywords

Drop any keyword that:

- names another brand
- is about making the product yourself (the do-it-yourself version of what the store sells)
- is about buying in bulk or wholesale, unless the store sells that way
- doesn't match anything the store sells

Show the dropped keywords in groups, with a one-line reason per group, and merge duplicates. Ask the user about anything that's a judgment call for their store.

## Step 2: build the plan

1. For each product, pick one main keyword and up to two supporting keywords from what's left, with their monthly searches. Give each keyword to only one product, so the store's own pages don't compete with each other.
2. Write an SEO title under 60 characters and a meta description under 155 characters per product. Show the character counts.
3. Flag any product with no good keyword.
4. List the question keywords that would make good FAQ or blog posts, and the product each should link to. Set aside safety and health questions rather than answering them.

## Rules

- Use only keywords from the Reach Dog results. Don't make up search volumes.
- Put anything you'd need from the user in [brackets].
- Make no health or safety claims, even where a keyword asks about safety.
- Tell the user to review the plan before publishing anything.
