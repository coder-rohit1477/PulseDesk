"use server"

import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { ArticleSchema, CategorySchema } from "@/lib/validations/kb"
import type { ActionResult } from "@/types/ticket"

async function requireAgent() {
  const session = await auth()
  if (!session?.user || session.user.role === "customer") throw new Error("Unauthorized")
  return session.user
}

function generateSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
}

// --- Articles ---

export async function createArticle(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAgent()
  const parsed = ArticleSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { title, bodyHtml, bodyText, categoryId } = parsed.data
  const slug = parsed.data.slug || generateSlug(title)

  // Ensure slug uniqueness
  const existing = await db.kbArticle.findUnique({ where: { slug } })
  if (existing) return { success: false, error: "An article with this slug already exists" }

  const article = await db.kbArticle.create({
    data: { title, slug, bodyHtml, bodyText, categoryId: categoryId ?? null, authorId: user.id, status: "draft" },
  })

  revalidatePath("/kb-admin")
  return { success: true, data: { id: article.id } }
}

export async function updateArticle(articleId: string, input: unknown): Promise<ActionResult> {
  await requireAgent()
  const parsed = ArticleSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const article = await db.kbArticle.findUnique({ where: { id: articleId } })
  if (!article) return { success: false, error: "Article not found" }

  const { title, bodyHtml, bodyText, categoryId } = parsed.data
  const slug = parsed.data.slug || generateSlug(title)

  // Check slug uniqueness (excluding self)
  const existing = await db.kbArticle.findFirst({ where: { slug, NOT: { id: articleId } } })
  if (existing) return { success: false, error: "An article with this slug already exists" }

  await db.kbArticle.update({
    where: { id: articleId },
    data: { title, slug, bodyHtml, bodyText, categoryId: categoryId ?? null },
  })

  revalidatePath("/kb-admin")
  revalidatePath(`/kb`)
  return { success: true, data: undefined }
}

export async function publishArticle(articleId: string): Promise<ActionResult> {
  await requireAgent()
  const article = await db.kbArticle.findUnique({ where: { id: articleId } })
  if (!article) return { success: false, error: "Article not found" }

  await db.kbArticle.update({
    where: { id: articleId },
    data: { status: "published", publishedAt: new Date() },
  })

  // Embedding generation will be wired in Phase 4
  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

export async function unpublishArticle(articleId: string): Promise<ActionResult> {
  await requireAgent()
  await db.kbArticle.update({
    where: { id: articleId },
    data: { status: "draft", publishedAt: null },
  })

  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

export async function deleteArticle(articleId: string): Promise<ActionResult> {
  const user = await requireAgent()
  if (user.role !== "admin") return { success: false, error: "Only admins can delete articles" }

  await db.kbArticle.delete({ where: { id: articleId } })
  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

export async function voteOnArticle(articleId: string, isHelpful: boolean): Promise<ActionResult> {
  if (isHelpful) {
    await db.kbArticle.update({ where: { id: articleId }, data: { helpfulCount: { increment: 1 } } })
  } else {
    await db.kbArticle.update({ where: { id: articleId }, data: { notHelpfulCount: { increment: 1 } } })
  }
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

// --- Categories ---

export async function createCategory(input: unknown): Promise<ActionResult<{ id: string }>> {
  const user = await requireAgent()
  if (user.role !== "admin") return { success: false, error: "Only admins can manage categories" }

  const parsed = CategorySchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { name, parentId, sortOrder } = parsed.data
  const slug = parsed.data.slug || generateSlug(name)

  // Max 2 levels deep
  if (parentId) {
    const parent = await db.kbCategory.findUnique({ where: { id: parentId } })
    if (parent?.parentId) return { success: false, error: "Categories can only be 2 levels deep" }
  }

  const existing = await db.kbCategory.findUnique({ where: { slug } })
  if (existing) return { success: false, error: "A category with this slug already exists" }

  const category = await db.kbCategory.create({
    data: { name, slug, parentId: parentId ?? null, sortOrder },
  })

  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: { id: category.id } }
}

export async function updateCategory(categoryId: string, input: unknown): Promise<ActionResult> {
  const user = await requireAgent()
  if (user.role !== "admin") return { success: false, error: "Only admins can manage categories" }

  const parsed = CategorySchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { name, parentId, sortOrder } = parsed.data
  const slug = parsed.data.slug || generateSlug(name)

  const existing = await db.kbCategory.findFirst({ where: { slug, NOT: { id: categoryId } } })
  if (existing) return { success: false, error: "A category with this slug already exists" }

  await db.kbCategory.update({
    where: { id: categoryId },
    data: { name, slug, parentId: parentId ?? null, sortOrder },
  })

  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

export async function deleteCategory(categoryId: string): Promise<ActionResult> {
  const user = await requireAgent()
  if (user.role !== "admin") return { success: false, error: "Only admins can delete categories" }

  // Prevent deletion if articles exist in this category
  const articleCount = await db.kbArticle.count({ where: { categoryId } })
  if (articleCount > 0) return { success: false, error: "Move or delete articles before removing this category" }

  await db.kbCategory.delete({ where: { id: categoryId } })
  revalidatePath("/kb-admin")
  revalidatePath("/kb")
  return { success: true, data: undefined }
}

// --- Search (text-based for now, semantic via pgvector in Phase 4) ---

export async function searchArticles(query: string) {
  if (!query.trim()) return []
  return db.kbArticle.findMany({
    where: {
      status: "published",
      OR: [
        { title: { contains: query, mode: "insensitive" } },
        { bodyText: { contains: query, mode: "insensitive" } },
      ],
    },
    select: { id: true, title: true, slug: true, categoryId: true, viewCount: true, publishedAt: true, category: { select: { slug: true, name: true } } },
    orderBy: { viewCount: "desc" },
    take: 20,
  })
}
