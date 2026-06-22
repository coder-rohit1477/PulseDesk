import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import Link from "next/link"
import { HelpfulnessVote } from "@/components/kb/HelpfulnessVote"

export default async function KBArticlePage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { slug } = await params

  // Handle the "index" pseudo-slug for category pages
  if (slug === "index") {
    const { category } = await params
    const cat = await db.kbCategory.findUnique({
      where: { slug: category },
      include: { articles: { where: { status: "published" }, orderBy: { title: "asc" } } },
    })
    if (!cat) notFound()

    return (
      <div className="space-y-4">
        <Link href="/kb" className="text-sm text-muted-foreground hover:text-foreground">← Back</Link>
        <h1 className="text-2xl font-bold">{cat.name}</h1>
        <div className="space-y-2">
          {cat.articles.map((article) => (
            <Link key={article.id} href={`/kb/${category}/${article.slug}`} className="block rounded-lg border p-4 hover:bg-accent">
              <p className="font-medium">{article.title}</p>
            </Link>
          ))}
          {cat.articles.length === 0 && <p className="text-muted-foreground">No articles in this category yet.</p>}
        </div>
      </div>
    )
  }

  const article = await db.kbArticle.findFirst({
    where: { slug, status: "published" },
    include: { category: true },
  })
  if (!article) notFound()

  // Increment view count
  await db.kbArticle.update({ where: { id: article.id }, data: { viewCount: { increment: 1 } } })

  return (
    <div className="space-y-6">
      <div>
        <Link href="/kb" className="text-sm text-muted-foreground hover:text-foreground">← Back to Help Center</Link>
        {article.category && (
          <span className="ml-2 text-sm text-muted-foreground">/ {article.category.name}</span>
        )}
      </div>

      <h1 className="text-2xl font-bold">{article.title}</h1>

      <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: article.bodyHtml }} />

      <div className="border-t pt-4">
        <HelpfulnessVote articleId={article.id} helpfulCount={article.helpfulCount} notHelpfulCount={article.notHelpfulCount} />
      </div>
    </div>
  )
}
