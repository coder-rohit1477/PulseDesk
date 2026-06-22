import { db } from "@/lib/db"

/**
 * Embedding and similarity search.
 * 
 * Current implementation: text-based similarity using Prisma contains.
 * When pgvector is installed, swap to vector cosine distance queries.
 * The interface remains the same either way.
 */

export async function findSimilarArticles(ticketSubject: string, ticketBody: string, limit = 3) {
  // Extract keywords from ticket for relevance matching
  const words = `${ticketSubject} ${ticketBody}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 3)
    .slice(0, 5)

  if (words.length === 0) return []

  // Search published articles matching any keyword
  const articles = await db.kbArticle.findMany({
    where: {
      status: "published",
      OR: words.map((word) => ({
        OR: [
          { title: { contains: word, mode: "insensitive" as const } },
          { bodyText: { contains: word, mode: "insensitive" as const } },
        ],
      })),
    },
    select: { id: true, title: true, slug: true, bodyText: true, category: { select: { slug: true } } },
    take: limit * 3, // Fetch more, then rank
  })

  // Simple relevance scoring: count keyword matches in title+body
  const scored = articles.map((article) => {
    const text = `${article.title} ${article.bodyText}`.toLowerCase()
    const score = words.reduce((sum, word) => sum + (text.includes(word) ? 1 : 0), 0)
    return { ...article, score }
  })

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ score, ...article }) => article)
}
