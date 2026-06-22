import { cn } from "@/lib/utils"
import type { MessageWithAuthor } from "@/types/ticket"

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }).format(new Date(date))
}

export function MessageThread({
  messages,
  currentUserId,
}: {
  messages: MessageWithAuthor[]
  currentUserId: string
}) {
  return (
    <div className="space-y-4">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={cn(
            "rounded-lg border p-4",
            msg.isInternalNote && "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950",
            !msg.isInternalNote && msg.authorType === "customer" && "bg-muted/30",
            !msg.isInternalNote && msg.authorType !== "customer" && "bg-card"
          )}
        >
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium">
                {msg.author?.name ?? (msg.authorType === "customer" ? "Customer" : "Agent")}
              </span>
              {msg.isInternalNote && (
                <span className="rounded bg-amber-200 px-1.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-800 dark:text-amber-200">
                  Internal Note
                </span>
              )}
              {msg.aiGenerated && (
                <span className="rounded bg-violet-200 px-1.5 py-0.5 text-xs font-medium text-violet-800 dark:bg-violet-800 dark:text-violet-200">
                  AI Generated
                </span>
              )}
            </div>
            <time className="text-xs text-muted-foreground">{formatDate(msg.createdAt)}</time>
          </div>
          <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: msg.bodyHtml }} />
          {msg.attachments.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
              {msg.attachments.map((att) => (
                <a
                  key={att.id}
                  href={`/api/attachments/${att.id}`}
                  className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-accent"
                >
                  📎 {att.filename}
                  <span className="text-muted-foreground">({Math.round(att.sizeBytes / 1024)}KB)</span>
                </a>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
