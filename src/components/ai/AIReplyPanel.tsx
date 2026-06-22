"use client"

import { useState, useTransition } from "react"
import { aiSuggestReply, recordAIFeedback } from "@/actions/ai"
import { Button } from "@/components/ui/button"
import { Sparkles, Check, X } from "lucide-react"

export function AIReplyPanel({ ticketId, onAccept }: { ticketId: string; onAccept: (text: string) => void }) {
  const [reply, setReply] = useState("")
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")

  function handleGenerate() {
    setError("")
    setReply("")
    startTransition(async () => {
      const result = await aiSuggestReply(ticketId)
      if (result.success) setReply(result.data.reply)
      else setError(result.error)
    })
  }

  function handleAccept() {
    onAccept(reply)
    setReply("")
    startTransition(async () => { await recordAIFeedback(ticketId, true) })
  }

  function handleDiscard() {
    setReply("")
    startTransition(async () => { await recordAIFeedback(ticketId, false) })
  }

  if (!reply && !isPending) {
    return (
      <Button variant="outline" size="sm" onClick={handleGenerate} className="gap-1">
        <Sparkles className="h-3.5 w-3.5" />
        AI Suggest Reply
      </Button>
    )
  }

  return (
    <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 dark:border-violet-800 dark:bg-violet-950">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-violet-600" />
        <span className="text-xs font-medium text-violet-700 dark:text-violet-300">AI Suggestion</span>
      </div>
      {isPending && <p className="text-sm text-muted-foreground animate-pulse">Generating reply...</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {reply && (
        <>
          <p className="whitespace-pre-wrap text-sm">{reply}</p>
          <div className="mt-3 flex gap-2">
            <Button size="sm" onClick={handleAccept} className="gap-1">
              <Check className="h-3.5 w-3.5" /> Accept
            </Button>
            <Button size="sm" variant="ghost" onClick={handleDiscard} className="gap-1">
              <X className="h-3.5 w-3.5" /> Discard
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
