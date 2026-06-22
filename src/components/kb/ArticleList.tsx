"use client"

import Link from "next/link"
import { useTransition } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { publishArticle, unpublishArticle, deleteArticle } from "@/actions/kb"
import type { KbArticleSummary } from "@/types/kb"

export function ArticleList({ articles }: { articles: KbArticleSummary[] }) {
  const [isPending, startTransition] = useTransition()

  function handlePublish(id: string) {
    startTransition(async () => { await publishArticle(id) })
  }
  function handleUnpublish(id: string) {
    startTransition(async () => { await unpublishArticle(id) })
  }
  function handleDelete(id: string) {
    if (!confirm("Delete this article permanently?")) return
    startTransition(async () => { await deleteArticle(id) })
  }

  if (articles.length === 0) {
    return <p className="py-8 text-center text-muted-foreground">No articles yet. Create your first article.</p>
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Title</TableHead>
          <TableHead className="w-[120px]">Category</TableHead>
          <TableHead className="w-[90px]">Status</TableHead>
          <TableHead className="w-[80px]">Views</TableHead>
          <TableHead className="w-[100px]">Helpful</TableHead>
          <TableHead className="w-[180px]">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {articles.map((article) => (
          <TableRow key={article.id}>
            <TableCell>
              <Link href={`/kb-admin/${article.id}/edit`} className="font-medium hover:text-primary">
                {article.title}
              </Link>
            </TableCell>
            <TableCell className="text-sm text-muted-foreground">{article.category?.name ?? "—"}</TableCell>
            <TableCell>
              <Badge className={article.status === "published" ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"}>
                {article.status}
              </Badge>
            </TableCell>
            <TableCell className="tabular-nums">{article.viewCount}</TableCell>
            <TableCell className="text-sm">
              👍 {article.helpfulCount} / 👎 {article.notHelpfulCount}
            </TableCell>
            <TableCell>
              <div className="flex gap-1">
                <Link href={`/kb-admin/${article.id}/edit`}>
                  <Button variant="ghost" size="sm" disabled={isPending}>Edit</Button>
                </Link>
                {article.status === "draft" ? (
                  <Button variant="ghost" size="sm" onClick={() => handlePublish(article.id)} disabled={isPending}>Publish</Button>
                ) : (
                  <Button variant="ghost" size="sm" onClick={() => handleUnpublish(article.id)} disabled={isPending}>Unpublish</Button>
                )}
                <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(article.id)} disabled={isPending}>Del</Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
