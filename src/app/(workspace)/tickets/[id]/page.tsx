import { notFound, redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { StatusBadge } from "@/components/shared/StatusBadge"
import { PriorityBadge } from "@/components/shared/PriorityBadge"
import { SLABadge } from "@/components/shared/SLABadge"
import { MessageThread } from "@/components/tickets/MessageThread"
import { TicketProperties } from "@/components/tickets/TicketProperties"
import { ActivityFeed } from "@/components/tickets/ActivityFeed"
import { MessageComposer } from "@/components/tickets/MessageComposer"
import Link from "next/link"

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")

  const { id } = await params

  const ticket = await db.ticket.findUnique({
    where: { id },
    include: {
      customer: true,
      assignee: true,
      messages: {
        orderBy: { createdAt: "asc" },
        include: { attachments: true },
      },
      activityLogs: { orderBy: { createdAt: "asc" } },
    },
  })

  if (!ticket) notFound()

  // Resolve author names for messages
  const userIds = [...new Set(ticket.messages.filter((m) => m.authorType !== "customer").map((m) => m.authorId))]
  const users = await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]))

  const messagesWithAuthors = ticket.messages.map((m) => ({
    ...m,
    author: { name: m.authorType === "customer" ? ticket.customer.name : (userMap[m.authorId] ?? "Agent") },
  }))

  // Get all agents for assignment dropdown
  const agents = await db.user.findMany({
    where: { role: { in: ["agent", "admin"] }, status: "active" },
    select: { id: true, name: true },
  })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Link href="/tickets" className="text-sm text-muted-foreground hover:text-foreground">← Back</Link>
        <span className="font-mono text-sm text-muted-foreground">#{ticket.ticketNumber}</span>
      </div>

      <div className="flex items-start gap-3">
        <h1 className="flex-1 text-xl font-bold">{ticket.subject}</h1>
        <StatusBadge status={ticket.status} />
        <PriorityBadge priority={ticket.priority} />
        <SLABadge
          createdAt={ticket.createdAt.toISOString()}
          priority={ticket.priority}
          firstResponseAt={ticket.firstResponseAt?.toISOString() ?? null}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
        {/* Main content - thread + composer */}
        <div className="space-y-4">
          <MessageThread messages={messagesWithAuthors} currentUserId={session.user.id} />
          {ticket.status !== "closed" && (
            <MessageComposer ticketId={ticket.id} />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          <div className="rounded-lg border p-4">
            <h3 className="mb-3 text-sm font-medium">Customer</h3>
            <p className="text-sm font-medium">{ticket.customer.name}</p>
            <p className="text-xs text-muted-foreground">{ticket.customer.email}</p>
          </div>

          <div className="rounded-lg border p-4">
            <h3 className="mb-3 text-sm font-medium">Properties</h3>
            <TicketProperties
              ticketId={ticket.id}
              status={ticket.status}
              priority={ticket.priority}
              assigneeId={ticket.assigneeId}
              agents={agents}
            />
          </div>

          {ticket.category && (
            <div className="rounded-lg border p-4">
              <h3 className="mb-2 text-sm font-medium">Category</h3>
              <p className="text-sm">{ticket.category}</p>
            </div>
          )}

          <div className="rounded-lg border p-4">
            <ActivityFeed logs={ticket.activityLogs} />
          </div>
        </div>
      </div>
    </div>
  )
}
