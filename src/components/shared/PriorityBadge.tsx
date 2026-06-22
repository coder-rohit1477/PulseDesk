import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { TicketPriority } from "@/types/ticket"

const priorityConfig: Record<TicketPriority, { label: string; className: string }> = {
  urgent: { label: "Urgent", className: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" },
  high: { label: "High", className: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200" },
  medium: { label: "Medium", className: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200" },
  low: { label: "Low", className: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200" },
}

export function PriorityBadge({ priority }: { priority: string }) {
  const config = priorityConfig[priority as TicketPriority] ?? priorityConfig.medium
  return <Badge className={cn("text-xs font-medium", config.className)}>{config.label}</Badge>
}
