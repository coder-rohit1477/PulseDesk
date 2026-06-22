import { z } from "zod"

export const ArticleSchema = z.object({
  title: z.string().min(3, "Title must be at least 3 characters").max(500),
  slug: z.string().min(3).max(300).regex(/^[a-z0-9-]+$/, "Slug must be lowercase with hyphens only").optional(),
  bodyHtml: z.string().min(1, "Article body is required"),
  bodyText: z.string().min(1, "Article body is required"),
  categoryId: z.string().uuid().nullable().optional(),
})

export const CategorySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(255),
  slug: z.string().min(2).max(200).regex(/^[a-z0-9-]+$/, "Slug must be lowercase with hyphens only").optional(),
  parentId: z.string().uuid().nullable().optional(),
  sortOrder: z.number().int().default(0),
})

export type ArticleInput = z.infer<typeof ArticleSchema>
export type CategoryInput = z.infer<typeof CategorySchema>
