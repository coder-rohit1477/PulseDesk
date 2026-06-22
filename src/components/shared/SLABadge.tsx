"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { SLA_MINUTES } from "@/lib/sla"
import type { TicketPriority } from "@/types/ticket"

function formatRemaining(ms: number) {
  if (ms <= 0) return "Breached"
  const hours = Math.floor(ms / 3600000)
  const mins = Math.floor((ms % 3600000) / 60000)
  if (hours > 24) return `${Math.floor(hours / 24)}d`
  if (hours > 0) return `${hours}h ${mins}m`
  return `${mins}m`
}

export function SLABadge({
  createdAt,
  priority,
  firstResponseAt,
}: {
  createdAt: string
  priority: string
  firstResponseAt: string | null
}) {
  const [remaining, setRemaining] = useState<number | null>(null)

  useEffect(() => {
    if (firstResponseAt) return
    const deadline = new Date(createdAt).getTime() + SLA_MINUTES[priority as TicketPriority] * 60 * 1000
    const update = () => setRemaining(deadline - Date.now())
    update()
    const interval = setInterval(update, 60000)
    return () => clearInterval(interval)
  }, [createdAt, priority, firstResponseAt])

  if (firstResponseAt || remaining === null) return null

  const total = SLA_MINUTES[priority as TicketPriority] * 60 * 1000
  const percentage = remaining / total

  return (
    <Badge
      className={cn(
        "text-xs tabular-nums",
        remaining <= 0 && "bg-red-600 text-white",
        remaining > 0 && percentage <= 0.2 && "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
        remaining > 0 && percentage > 0.2 && "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
      )}
    >
      {formatRemaining(remaining)}
    </Badge>
  )
}
