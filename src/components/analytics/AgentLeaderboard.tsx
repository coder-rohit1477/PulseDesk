import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { AgentStat } from "@/types/analytics"

export function AgentLeaderboard({ agents }: { agents: AgentStat[] }) {
  return (
    <div className="rounded-lg border bg-card p-5">
      <h3 className="mb-4 text-sm font-medium">Agent Performance</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Agent</TableHead>
            <TableHead className="text-right">Assigned</TableHead>
            <TableHead className="text-right">Resolved</TableHead>
            <TableHead className="text-right">Avg Resolution</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {agents.map((agent) => (
            <TableRow key={agent.id}>
              <TableCell className="font-medium">{agent.name}</TableCell>
              <TableCell className="text-right tabular-nums">{agent.assigned}</TableCell>
              <TableCell className="text-right tabular-nums">{agent.resolved}</TableCell>
              <TableCell className="text-right tabular-nums">
                {agent.avgResolutionHours > 0 ? `${agent.avgResolutionHours.toFixed(1)}h` : "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
