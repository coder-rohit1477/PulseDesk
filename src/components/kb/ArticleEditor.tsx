"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { createArticle, updateArticle, publishArticle } from "@/actions/kb"
import { RichTextEditor } from "@/components/shared/RichTextEditor"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Category = { id: string; name: string }
type ArticleData = { id: string; title: string; slug: string; bodyHtml: string; categoryId: string | null; status: string } | null

export function ArticleEditor({ article, categories }: { article: ArticleData; categories: Category[] }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")
  const [title, setTitle] = useState(article?.title ?? "")
  const [bodyHtml, setBodyHtml] = useState(article?.bodyHtml ?? "")
  const [bodyText, setBodyText] = useState("")
  const [categoryId, setCategoryId] = useState<string | null>(article?.categoryId ?? null)

  function handleSave() {
    setError("")
    startTransition(async () => {
      const data = { title, bodyHtml, bodyText, categoryId }
      let result
      if (article) {
        result = await updateArticle(article.id, data)
      } else {
        result = await createArticle(data)
      }
      if (result.success) {
        router.push("/kb-admin")
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  function handlePublish() {
    if (!article) return
    startTransition(async () => {
      const result = await publishArticle(article.id)
      if (result.success) {
        router.push("/kb-admin")
        router.refresh()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <div className="space-y-4">
      {error && <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

      <div className="space-y-2">
        <label className="text-sm font-medium">Title</label>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Article title" />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Category</label>
        <Select value={categoryId ?? "none"} onValueChange={(v) => setCategoryId(v === "none" ? null : v)}>
          <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No category</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">Content</label>
        <RichTextEditor
          content={bodyHtml}
          onChange={(html, text) => { setBodyHtml(html); setBodyText(text) }}
          placeholder="Write your article..."
          className="min-h-[300px]"
        />
      </div>

      <div className="flex gap-2">
        <Button onClick={handleSave} disabled={isPending}>
          {isPending ? "Saving..." : article ? "Save Changes" : "Create Draft"}
        </Button>
        {article && article.status === "draft" && (
          <Button variant="outline" onClick={handlePublish} disabled={isPending}>Publish</Button>
        )}
      </div>
    </div>
  )
}
