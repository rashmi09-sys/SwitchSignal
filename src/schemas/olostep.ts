import { z } from 'zod'

// Response shapes from docs.olostep.com API reference (checked 2026-12-12).
// Fields we do not rely on are left open with passthrough so new fields don't break us.

export const scrapeResponse = z
  .object({
    id: z.string().nullable().optional(),
    url_to_scrape: z.string().optional(),
    result: z
      .object({
        html_content: z.string().nullable().optional(),
        markdown_content: z.string().nullable().optional(),
        text_content: z.string().nullable().optional(),
        json_content: z.string().nullable().optional(),
        links_on_page: z.array(z.string()).nullable().optional(),
        page_metadata: z
          .object({ status_code: z.number().nullable().optional(), title: z.string().nullable().optional() })
          .passthrough()
          .nullable()
          .optional(),
      })
      .passthrough(),
    credits_consumed: z.number().nullable().optional(),
  })
  .passthrough()
export type ScrapeResponse = z.infer<typeof scrapeResponse>

export const mapResponse = z
  .object({
    id: z.string().nullable().optional(),
    urls_count: z.number().optional(),
    urls: z.array(z.string()),
    cursor: z.string().nullable().optional(),
    credits_consumed: z.number().nullable().optional(),
  })
  .passthrough()
export type MapResponse = z.infer<typeof mapResponse>

export const batchResponse = z
  .object({
    id: z.string(),
    status: z.string(),
    total_urls: z.number().optional(),
    completed_urls: z.number().optional(),
    credits_consumed: z.number().nullable().optional(),
  })
  .passthrough()
export type BatchResponse = z.infer<typeof batchResponse>

export const batchItemsResponse = z
  .object({
    batch_id: z.string().optional(),
    status: z.string().optional(),
    items: z.array(
      z.object({ custom_id: z.string(), retrieve_id: z.string().nullable().optional(), url: z.string() }).passthrough(),
    ),
    items_count: z.number().optional(),
    cursor: z.union([z.number(), z.string()]).nullable().optional(),
  })
  .passthrough()

export const retrieveResponse = z
  .object({
    html_content: z.string().nullable().optional(),
    markdown_content: z.string().nullable().optional(),
    json_content: z.string().nullable().optional(),
    size_exceeded: z.boolean().optional(),
  })
  .passthrough()

export const creditsInfoResponse = z
  .object({
    credits: z.number(),
    allow_usage: z.boolean().optional(),
    breakdown: z
      .array(
        z
          .object({
            purchase_kind: z.string().optional(),
            remaining_units: z.number().optional(),
            expiry_date: z.string().nullable().optional(),
          })
          .passthrough(),
      )
      .optional(),
  })
  .passthrough()
