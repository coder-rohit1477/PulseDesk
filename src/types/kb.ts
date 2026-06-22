import type { KbArticle, KbCategory } from "@prisma/client"

export type KbCategoryWithChildren = KbCategory & {
  children: KbCategory[]
  articles: { id: string }[]
}

export type ArticleWithCategory = KbArticle & {
  category: KbCategory | null
  author: { id: string; name: string }
}

export type KbArticleSummary = Pick<KbArticle, "id" | "title" | "slug" | "status" | "viewCount" | "helpfulCount" | "notHelpfulCount" | "publishedAt" | "updatedAt"> & {
  category: Pick<KbCategory, "id" | "name" | "slug"> | null
}
