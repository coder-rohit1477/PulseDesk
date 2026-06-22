"use client"

import { useState, useTransition } from "react"
import { aiSummarize } from "@/actions/ai"
import { Button } from "@/components/ui/button"
import { FileText } from "lucide-react"

type Summary = { problem: string; actionsTaken: string; currentStatus: string; suggestedNextStep: string; sentiment: string }

export function SummaryPanel({ ticketId }: { ticketId: string }) {
  const [summary, setSummary] = useState<Summary | null>(null)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState("")

  function handleSummarize() {
    setError("")
    startTransition(async () => {
      const result = await aiSummarize(ticketId)
      if (result.success) setSummary(result.data)
      else setError(result.error)
    })
  }

  if (!summary && !isPending) {
    return (
      <Button variant="outline" size="sm" onClick={handleSummarize} className="w-full gap-1">
        <FileText className="h-3.5 w-3.5" /> Summarize Thread
      </Button>
    )
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-muted-foreground" />
        <span className="text-xs font-medium">AI Summary</span>
      </div>
      {isPending && <p className="text-sm text-muted-foreground animate-pulse">Summarizing...</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {summary && (
        <dl className="space-y-1.5 text-sm">
          <div><dt className="text-xs font-medium text-muted-foreground">Problem</dt><dd>{summary.problem}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Actions Taken</dt><dd>{summary.actionsTaken}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Status</dt><dd>{summary.currentStatus}</dd></div>
          <div><dt className="text-xs font-medium text-muted-foreground">Next Step</dt><dd>{summary.suggestedNextStep}</dd></div>
        </dl>
      )}
    </div>
  )
}
