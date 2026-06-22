import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect, notFound } from "next/navigation"
import { ArticleEditor } from "@/components/kb/ArticleEditor"

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session || session.user.role === "customer") redirect("/login")

  const { id } = await params
  const article = await db.kbArticle.findUnique({ where: { id } })
  if (!article) notFound()

  const categories = await db.kbCategory.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  })

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">Edit Article</h1>
      <ArticleEditor article={article} categories={categories} />
    </div>
  )
}
