"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import type { AnalyticsData, AgentStat } from "@/types/analytics"

export async function fetchAnalytics(days = 30): Promise<AnalyticsData> {
  const session = await auth()
  if (!session || session.user.role !== "admin") throw new Error("Unauthorized")

  const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000)

  // Summary metrics
  const [totalTickets, openTickets, resolvedTickets] = await Promise.all([
    db.ticket.count(),
    db.ticket.count({ where: { status: { in: ["new", "open", "pending"] } } }),
    db.ticket.count({ where: { status: { in: ["resolved", "closed"] } } }),
  ])

  // Avg resolution time (hours)
  const resolutionData = await db.ticket.findMany({
    where: { resolvedAt: { not: null } },
    select: { createdAt: true, resolvedAt: true },
  })
  const avgResolutionHours = resolutionData.length > 0
    ? resolutionData.reduce((sum, t) => sum + (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 3600000, 0) / resolutionData.length
    : 0

  // Avg first response time (minutes)
  const responseData = await db.ticket.findMany({
    where: { firstResponseAt: { not: null } },
    select: { createdAt: true, firstResponseAt: true },
  })
  const avgResponseMinutes = responseData.length > 0
    ? responseData.reduce((sum, t) => sum + (t.firstResponseAt!.getTime() - t.createdAt.getTime()) / 60000, 0) / responseData.length
    : 0

  // CSAT average
  const csatAgg = await db.csatResponse.aggregate({ _avg: { rating: true } })
  const csatAverage = csatAgg._avg.rating ?? 0

  // AI metrics
  const aiTotal = await db.aiInteraction.count({ where: { interactionType: "suggestion" } })
  const aiAccepted = await db.aiInteraction.count({ where: { interactionType: "suggestion", accepted: true } })
  const aiRejected = await db.aiInteraction.count({ where: { interactionType: "suggestion", accepted: false } })
  const aiUsageRate = totalTickets > 0 ? aiTotal / totalTickets : 0
  const aiAcceptanceRate = aiTotal > 0 ? aiAccepted / aiTotal : 0

  // Volume over time (daily for last N days)
  const tickets = await db.ticket.findMany({
    where: { createdAt: { gte: from } },
    select: { createdAt: true, resolvedAt: true },
  })

  const volumeMap = new Map<string, { created: number; resolved: number }>()
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.now() - (days - 1 - i) * 86400000)
    volumeMap.set(d.toISOString().slice(0, 10), { created: 0, resolved: 0 })
  }
  for (const t of tickets) {
    const day = t.createdAt.toISOString().slice(0, 10)
    const entry = volumeMap.get(day)
    if (entry) entry.created++
    if (t.resolvedAt) {
      const rDay = t.resolvedAt.toISOString().slice(0, 10)
      const rEntry = volumeMap.get(rDay)
      if (rEntry) rEntry.resolved++
    }
  }
  const volumeOverTime = [...volumeMap.entries()].map(([date, data]) => ({ date, ...data }))

  // Status distribution
  const statusGroups = await db.ticket.groupBy({ by: ["status"], _count: true })
  const statusDistribution = statusGroups.map((g) => ({ status: g.status, count: g._count }))

  // Priority distribution
  const priorityGroups = await db.ticket.groupBy({ by: ["priority"], _count: true })
  const priorityDistribution = priorityGroups.map((g) => ({ priority: g.priority, count: g._count }))

  // Category distribution
  const categoryGroups = await db.ticket.groupBy({ by: ["category"], _count: true, where: { category: { not: null } } })
  const categoryDistribution = categoryGroups.map((g) => ({ category: g.category ?? "Uncategorized", count: g._count }))

  // Agent performance
  const agents = await db.user.findMany({
    where: { role: { in: ["agent", "admin"] }, status: "active" },
    select: { id: true, name: true },
  })

  const agentPerformance: AgentStat[] = await Promise.all(
    agents.map(async (agent) => {
      const assigned = await db.ticket.count({ where: { assigneeId: agent.id } })
      const resolvedTickets = await db.ticket.findMany({
        where: { assigneeId: agent.id, resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
      })
      const resolved = resolvedTickets.length
      const avgRes = resolved > 0
        ? resolvedTickets.reduce((sum, t) => sum + (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 3600000, 0) / resolved
        : 0
      return { id: agent.id, name: agent.name, assigned, resolved, avgResolutionHours: avgRes }
    })
  )

  return {
    summary: { totalTickets, openTickets, resolvedTickets, avgResolutionHours, avgResponseMinutes, csatAverage, aiUsageRate, aiAcceptanceRate },
    volumeOverTime,
    statusDistribution,
    priorityDistribution,
    categoryDistribution,
    agentPerformance: agentPerformance.sort((a, b) => b.resolved - a.resolved),
    aiMetrics: { generated: aiTotal, accepted: aiAccepted, rejected: aiRejected, acceptanceRate: aiAcceptanceRate },
  }
}
