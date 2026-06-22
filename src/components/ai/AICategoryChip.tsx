"use client"

import { useTransition } from "react"
import { aiCategorize, acceptAISuggestion } from "@/actions/ai"
import { Button } from "@/components/ui/button"
import { Sparkles, Check, RotateCcw } from "lucide-react"
import { useState } from "react"

export function AICategoryChip({ ticketId, currentCategory }: { ticketId: string; currentCategory: string | null }) {
  const [suggestion, setSuggestion] = useState<{ category: string; priority: string; confidence: number } | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleCategorize() {
    startTransition(async () => {
      const result = await aiCategorize(ticketId)
      if (result.success && result.data.confidence < 0.8) {
        setSuggestion(result.data)
      }
    })
  }

  function handleAccept() {
    if (!suggestion) return
    startTransition(async () => {
      await acceptAISuggestion(ticketId, suggestion.category, suggestion.priority)
      setSuggestion(null)
    })
  }

  if (suggestion) {
    return (
      <div className="rounded border border-violet-200 bg-violet-50 p-2 dark:border-violet-800 dark:bg-violet-950">
        <p className="text-xs text-violet-700 dark:text-violet-300">
          <Sparkles className="mr-1 inline h-3 w-3" />
          AI suggests: <strong>{suggestion.category}</strong> / {suggestion.priority}
          <span className="ml-1 text-muted-foreground">({Math.round(suggestion.confidence * 100)}%)</span>
        </p>
        <div className="mt-1 flex gap-1">
          <Button size="sm" variant="ghost" onClick={handleAccept} disabled={isPending} className="h-6 gap-1 px-2 text-xs">
            <Check className="h-3 w-3" /> Accept
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSuggestion(null)} disabled={isPending} className="h-6 px-2 text-xs">
            Dismiss
          </Button>
        </div>
      </div>
    )
  }

  if (!currentCategory) {
    return (
      <Button variant="ghost" size="sm" onClick={handleCategorize} disabled={isPending} className="gap-1 text-xs">
        <RotateCcw className={`h-3 w-3 ${isPending ? "animate-spin" : ""}`} />
        AI Categorize
      </Button>
    )
  }

  return null
}
