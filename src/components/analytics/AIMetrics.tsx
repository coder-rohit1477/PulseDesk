import { MetricCard } from "./MetricCard"

type AIData = { generated: number; accepted: number; rejected: number; acceptanceRate: number }

export function AIMetrics({ data }: { data: AIData }) {
  return (
    <div className="rounded-lg border bg-card p-5">
      <h3 className="mb-4 text-sm font-medium">AI Performance</h3>
      <div className="grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-muted-foreground">Generated</p>
          <p className="text-lg font-semibold tabular-nums">{data.generated}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Accepted</p>
          <p className="text-lg font-semibold tabular-nums text-green-600">{data.accepted}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Acceptance Rate</p>
          <p className="text-lg font-semibold tabular-nums">{(data.acceptanceRate * 100).toFixed(0)}%</p>
        </div>
      </div>
    </div>
  )
}
