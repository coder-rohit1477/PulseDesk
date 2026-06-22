import Link from "next/link"
import { BookOpen } from "lucide-react"

type Article = { id: string; title: string; slug: string; category: { slug: string } | null }

export function KBRecommendations({ articles }: { articles: Article[] }) {
  if (articles.length === 0) return null

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-2 flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-muted-foreground" />
        <h3 className="text-sm font-medium">Related Articles</h3>
      </div>
      <div className="space-y-2">
        {articles.map((article) => (
          <Link
            key={article.id}
            href={`/kb/${article.category?.slug ?? "general"}/${article.slug}`}
            target="_blank"
            className="block rounded border px-3 py-2 text-sm hover:bg-accent"
          >
            {article.title}
          </Link>
        ))}
      </div>
    </div>
  )
}
