"use client"

import { useState, useTransition } from "react"
import { createCategory, deleteCategory } from "@/actions/kb"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Trash2 } from "lucide-react"
import type { KbCategory } from "@prisma/client"

type CategoryWithChildren = KbCategory & { children: KbCategory[] }

export function CategoryBrowser({ categories }: { categories: CategoryWithChildren[] }) {
  const [isPending, startTransition] = useTransition()
  const [name, setName] = useState("")
  const [parentId, setParentId] = useState<string | null>(null)
  const [error, setError] = useState("")

  function handleCreate() {
    if (!name.trim()) return
    setError("")
    startTransition(async () => {
      const result = await createCategory({ name, parentId, sortOrder: 0 })
      if (result.success) setName("")
      else setError(result.error)
    })
  }

  function handleDelete(id: string) {
    if (!confirm("Delete this category?")) return
    startTransition(async () => { await deleteCategory(id) })
  }

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium">Categories</h3>

      <div className="space-y-1">
        {categories.map((cat) => (
          <div key={cat.id}>
            <div className="flex items-center justify-between rounded px-2 py-1 hover:bg-accent">
              <button onClick={() => setParentId(parentId === cat.id ? null : cat.id)} className="text-sm font-medium text-left flex-1">
                {cat.name}
              </button>
              <Button variant="ghost" size="sm" onClick={() => handleDelete(cat.id)} disabled={isPending}>
                <Trash2 className="h-3 w-3" />
              </Button>
            </div>
            {cat.children.map((child) => (
              <div key={child.id} className="ml-4 flex items-center justify-between rounded px-2 py-1 hover:bg-accent">
                <span className="text-sm text-muted-foreground">{child.name}</span>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(child.id)} disabled={isPending}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        ))}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex gap-2">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={parentId ? "Sub-category name..." : "New category name..."}
          className="h-8 text-sm"
          onKeyDown={(e) => e.key === "Enter" && handleCreate()}
        />
        <Button size="sm" onClick={handleCreate} disabled={isPending || !name.trim()}>Add</Button>
      </div>
      {parentId && (
        <p className="text-xs text-muted-foreground">
          Adding as sub-category. <button onClick={() => setParentId(null)} className="text-primary underline">Cancel</button>
        </p>
      )}
    </div>
  )
}
