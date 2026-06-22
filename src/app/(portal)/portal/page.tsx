import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { redirect } from "next/navigation"
import Link from "next/link"
import { StatusBadge } from "@/components/shared/StatusBadge"
import { PriorityBadge } from "@/components/shared/PriorityBadge"

export default async function PortalPage() {
  const session = await auth()
  if (!session) redirect("/login")

  const tickets = await db.ticket.findMany({
    where: { customerId: session.user.id },
    orderBy: { createdAt: "desc" },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Tickets</h1>
        <Link href="/portal/new" className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
          New Ticket
        </Link>
      </div>

      {tickets.length === 0 ? (
        <p className="text-muted-foreground">You have no tickets yet.</p>
      ) : (
        <div className="space-y-3">
          {tickets.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/portal/tickets/${ticket.id}`}
              className="block rounded-lg border p-4 transition-colors hover:bg-accent"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-muted-foreground">#{ticket.ticketNumber}</span>
                <div className="flex gap-2">
                  <StatusBadge status={ticket.status} />
                  <PriorityBadge priority={ticket.priority} />
                </div>
              </div>
              <p className="mt-1 font-medium">{ticket.subject}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Created {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(ticket.createdAt)}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
