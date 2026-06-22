"use client"

import { useState, useTransition } from "react"
import { voteOnArticle } from "@/actions/kb"
import { Button } from "@/components/ui/button"
import { ThumbsUp, ThumbsDown } from "lucide-react"

export function HelpfulnessVote({ articleId, helpfulCount, notHelpfulCount }: { articleId: string; helpfulCount: number; notHelpfulCount: number }) {
  const [voted, setVoted] = useState<"yes" | "no" | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleVote(isHelpful: boolean) {
    if (voted) return
    setVoted(isHelpful ? "yes" : "no")
    startTransition(async () => { await voteOnArticle(articleId, isHelpful) })
  }

  if (voted) {
    return <p className="text-sm text-muted-foreground">Thanks for your feedback!</p>
  }

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-muted-foreground">Was this helpful?</span>
      <Button variant="outline" size="sm" onClick={() => handleVote(true)} disabled={isPending} className="gap-1">
        <ThumbsUp className="h-3.5 w-3.5" /> Yes ({helpfulCount})
      </Button>
      <Button variant="outline" size="sm" onClick={() => handleVote(false)} disabled={isPending} className="gap-1">
        <ThumbsDown className="h-3.5 w-3.5" /> No ({notHelpfulCount})
      </Button>
    </div>
  )
}
