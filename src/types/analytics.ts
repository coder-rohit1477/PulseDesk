export type AnalyticsData = {
  summary: {
    totalTickets: number
    openTickets: number
    resolvedTickets: number
    avgResolutionHours: number
    avgResponseMinutes: number
    csatAverage: number
    aiUsageRate: number
    aiAcceptanceRate: number
  }
  volumeOverTime: { date: string; created: number; resolved: number }[]
  statusDistribution: { status: string; count: number }[]
  priorityDistribution: { priority: string; count: number }[]
  categoryDistribution: { category: string; count: number }[]
  agentPerformance: AgentStat[]
  aiMetrics: { generated: number; accepted: number; rejected: number; acceptanceRate: number }
}

export type AgentStat = {
  id: string
  name: string
  assigned: number
  resolved: number
  avgResolutionHours: number
}
