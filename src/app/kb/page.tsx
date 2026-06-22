import Link from "next/link"
import { db } from "@/lib/db"
import { KBSearch } from "@/components/kb/KBSearch"

export default async function KBHomePage() {
  const categories = await db.kbCategory.findMany({
    where: { parentId: null },
    include: {
      children: true,
      articles: { where: { status: "published" }, select: { id: true } },
    },
    orderBy: { sortOrder: "asc" },
  })

  return (
    <div className="space-y-8">
      <div className="text-center">
        <h1 className="text-3xl font-bold">How can we help?</h1>
        <p className="mt-2 text-muted-foreground">Browse our knowledge base or search for answers.</p>
        <div className="mx-auto mt-4 max-w-md">
          <KBSearch />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((cat) => (
          <Link key={cat.id} href={`/kb/${cat.slug}/index`} className="rounded-lg border p-5 transition-colors hover:bg-accent">
            <h2 className="font-semibold">{cat.name}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{cat.articles.length} article{cat.articles.length !== 1 ? "s" : ""}</p>
            {cat.children.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {cat.children.map((child) => (
                  <span key={child.id} className="rounded bg-muted px-2 py-0.5 text-xs">{child.name}</span>
                ))}
              </div>
            )}
          </Link>
        ))}
      </div>
    </div>
  )
}
