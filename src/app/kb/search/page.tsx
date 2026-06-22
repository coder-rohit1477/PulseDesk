import Link from "next/link"
import { searchArticles } from "@/actions/kb"
import { KBSearch } from "@/components/kb/KBSearch"

export default async function KBSearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams
  const results = q ? await searchArticles(q) : []

  return (
    <div className="space-y-6">
      <div className="mx-auto max-w-md">
        <KBSearch />
      </div>

      {q && (
        <div>
          <p className="text-sm text-muted-foreground">
            {results.length} result{results.length !== 1 ? "s" : ""} for &ldquo;{q}&rdquo;
          </p>

          <div className="mt-4 space-y-3">
            {results.map((article) => (
              <Link
                key={article.id}
                href={`/kb/${article.category?.slug ?? "general"}/${article.slug}`}
                className="block rounded-lg border p-4 transition-colors hover:bg-accent"
              >
                <p className="font-medium">{article.title}</p>
                {article.category && (
                  <p className="mt-1 text-xs text-muted-foreground">{article.category.name}</p>
                )}
              </Link>
            ))}
            {results.length === 0 && (
              <p className="py-8 text-center text-muted-foreground">No articles found. Try different search terms.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
