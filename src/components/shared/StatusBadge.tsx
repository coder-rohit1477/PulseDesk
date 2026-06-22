import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { TicketStatus } from "@/types/ticket"

const statusConfig: Record<TicketStatus, { label: string; className: string }> = {
  new: { label: "New", className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
  open: { label: "Open", className: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200" },
  pending: { label: "Pending", className: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200" },
  resolved: { label: "Resolved", className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" },
  closed: { label: "Closed", className: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200" },
}

export function StatusBadge({ status }: { status: string }) {
  const config = statusConfig[status as TicketStatus] ?? statusConfig.new
  return <Badge className={cn("text-xs font-medium", config.className)}>{config.label}</Badge>
}
