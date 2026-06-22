import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

export function SentimentBadge({ score }: { score: number | null }) {
  if (score === null) return null

  const config = score > 0.3
    ? { label: "Positive", emoji: "😊", className: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200" }
    : score < -0.3
      ? { label: "Negative", emoji: "😠", className: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200" }
      : { label: "Neutral", emoji: "😐", className: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200" }

  return (
    <Badge className={cn("text-xs", config.className)}>
      {config.emoji} {config.label}
    </Badge>
  )
}
