import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { fetchAnalytics } from "@/actions/analytics"
import { MetricCard } from "@/components/analytics/MetricCard"
import { VolumeChart } from "@/components/analytics/VolumeChart"
import { StatusChart } from "@/components/analytics/StatusChart"
import { PriorityChart } from "@/components/analytics/PriorityChart"
import { CategoryChart } from "@/components/analytics/CategoryChart"
import { AgentLeaderboard } from "@/components/analytics/AgentLeaderboard"
import { AIMetrics } from "@/components/analytics/AIMetrics"

export default async function AnalyticsPage() {
  const session = await auth()
  if (!session || session.user.role !== "admin") redirect("/dashboard")

  const data = await fetchAnalytics(30)
  const { summary } = data

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard label="Total Tickets" value={summary.totalTickets} />
        <MetricCard label="Open Tickets" value={summary.openTickets} />
        <MetricCard label="Resolved" value={summary.resolvedTickets} />
        <MetricCard label="Avg Resolution" value={`${summary.avgResolutionHours.toFixed(1)}h`} />
        <MetricCard label="Avg Response" value={`${summary.avgResponseMinutes.toFixed(0)}m`} />
        <MetricCard label="CSAT" value={summary.csatAverage > 0 ? `${summary.csatAverage.toFixed(1)}/5` : "—"} />
        <MetricCard label="AI Usage" value={`${(summary.aiUsageRate * 100).toFixed(0)}%`} />
        <MetricCard label="AI Acceptance" value={`${(summary.aiAcceptanceRate * 100).toFixed(0)}%`} />
      </div>

      <VolumeChart data={data.volumeOverTime} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatusChart data={data.statusDistribution} />
        <PriorityChart data={data.priorityDistribution} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CategoryChart data={data.categoryDistribution} />
        <AIMetrics data={data.aiMetrics} />
      </div>

      <AgentLeaderboard agents={data.agentPerformance} />
    </div>
  )
}
