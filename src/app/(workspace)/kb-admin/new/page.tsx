import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"
import { ArticleEditor } from "@/components/kb/ArticleEditor"

export default async function NewArticlePage() {
  const session = await auth()
  if (!session || session.user.role === "customer") redirect("/login")

  const categories = await db.kbCategory.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  })

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-bold">New Article</h1>
      <ArticleEditor article={null} categories={categories} />
    </div>
  )
}
