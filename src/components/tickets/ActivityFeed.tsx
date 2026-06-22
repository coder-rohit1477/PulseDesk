import type { ActivityLog } from "@prisma/client"

const actionLabels: Record<string, string> = {
  created: "Ticket created",
  assigned: "Ticket assigned",
  status_changed: "Status changed",
  resolved: "Ticket resolved",
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(date))
}

export function ActivityFeed({ logs }: { logs: ActivityLog[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-muted-foreground">Activity</h3>
      <div className="space-y-2">
        {logs.map((log) => (
          <div key={log.id} className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
            <span>{actionLabels[log.action] ?? log.action}</span>
            <span className="ml-auto">{formatDate(log.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
