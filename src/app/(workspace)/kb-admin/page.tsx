import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ArticleList } from "@/components/kb/ArticleList"
import { CategoryBrowser } from "@/components/kb/CategoryBrowser"
import type { KbArticleSummary } from "@/types/kb"

export default async function KBAdminPage() {
  const session = await auth()
  if (!session || session.user.role === "customer") redirect("/login")

  const articles = await db.kbArticle.findMany({
    include: { category: { select: { id: true, name: true, slug: true } } },
    orderBy: { updatedAt: "desc" },
  }) as unknown as KbArticleSummary[]

  const categories = await db.kbCategory.findMany({
    where: { parentId: null },
    include: { children: true },
    orderBy: { sortOrder: "asc" },
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Knowledge Base</h1>
        <Link href="/kb-admin/new">
          <Button>New Article</Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_280px]">
        <ArticleList articles={articles} />
        <div className="rounded-lg border p-4">
          <CategoryBrowser categories={categories} />
        </div>
      </div>
    </div>
  )
}
