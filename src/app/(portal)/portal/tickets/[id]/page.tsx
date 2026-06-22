import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { StatusBadge } from "@/components/shared/StatusBadge"
import { PriorityBadge } from "@/components/shared/PriorityBadge"
import { MessageComposer } from "@/components/tickets/MessageComposer"
import Link from "next/link"

export default async function PortalTicketPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")

  const { id } = await params

  const ticket = await db.ticket.findUnique({
    where: { id },
    include: {
      messages: {
        where: { isInternalNote: false }, // Customer cannot see internal notes
        orderBy: { createdAt: "asc" },
        include: { attachments: true },
      },
    },
  })

  if (!ticket) notFound()
  // Authorization: customer can only see their own tickets
  if (ticket.customerId !== session.user.id) notFound()

  // Resolve author names
  const agentIds = [...new Set(ticket.messages.filter((m) => m.authorType !== "customer").map((m) => m.authorId))]
  const agents = await db.user.findMany({ where: { id: { in: agentIds } }, select: { id: true, name: true } })
  const agentMap = Object.fromEntries(agents.map((a) => [a.id, a.name]))

  return (
    <div className="space-y-6">
      <Link href="/portal" className="text-sm text-muted-foreground hover:text-foreground">← Back to tickets</Link>

      <div>
        <div className="flex items-center gap-3">
          <span className="font-mono text-sm text-muted-foreground">#{ticket.ticketNumber}</span>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
        <h1 className="mt-2 text-xl font-bold">{ticket.subject}</h1>
      </div>

      <div className="space-y-4">
        {ticket.messages.map((msg) => (
          <div key={msg.id} className={`rounded-lg border p-4 ${msg.authorType === "customer" ? "bg-muted/30" : "bg-card"}`}>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium">
                {msg.authorType === "customer" ? "You" : (agentMap[msg.authorId] ?? "Support Agent")}
              </span>
              <time className="text-xs text-muted-foreground">
                {new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(msg.createdAt))}
              </time>
            </div>
            <div className="prose prose-sm dark:prose-invert max-w-none" dangerouslySetInnerHTML={{ __html: msg.bodyHtml }} />
            {msg.attachments.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                {msg.attachments.map((att) => (
                  <span key={att.id} className="rounded border px-2 py-1 text-xs">📎 {att.filename}</span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {ticket.status !== "closed" && (
        <MessageComposer ticketId={ticket.id} isCustomer />
      )}
    </div>
  )
}
