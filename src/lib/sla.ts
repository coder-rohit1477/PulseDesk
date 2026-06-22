import type { TicketPriority } from "@/types/ticket"

export const SLA_MINUTES: Record<TicketPriority, number> = {
  urgent: 60,
  high: 240,
  medium: 1440,
  low: 4320,
}

export function computeDeadline(createdAt: Date, priority: TicketPriority): Date {
  return new Date(createdAt.getTime() + SLA_MINUTES[priority] * 60 * 1000)
}

export function getSLAStatus(createdAt: Date, priority: TicketPriority, firstResponseAt: Date | null) {
  if (firstResponseAt) return { status: "met" as const, remaining: 0 }
  const deadline = computeDeadline(createdAt, priority)
  const now = new Date()
  const remaining = deadline.getTime() - now.getTime()
  const total = SLA_MINUTES[priority] * 60 * 1000
  const percentage = remaining / total

  if (remaining <= 0) return { status: "breached" as const, remaining: 0 }
  if (percentage <= 0.2) return { status: "at_risk" as const, remaining }
  return { status: "ok" as const, remaining }
}
