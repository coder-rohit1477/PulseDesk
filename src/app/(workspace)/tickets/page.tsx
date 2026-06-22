import { Suspense } from "react"
import { db } from "@/lib/db"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { TicketTable } from "@/components/tickets/TicketTable"
import { TicketFilters } from "@/components/tickets/TicketFilters"
import { Skeleton } from "@/components/ui/skeleton"
import type { TicketListItem } from "@/types/ticket"

async function getTickets(status?: string, priority?: string): Promise<TicketListItem[]> {
  const where: Record<string, unknown> = {}
  if (status) where.status = status
  if (priority) where.priority = priority

  return db.ticket.findMany({
    where,
    include: {
      customer: { select: { id: true, name: true, email: true } },
      assignee: { select: { id: true, name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  }) as unknown as TicketListItem[]
}

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ status?: string; priority?: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")

  const params = await searchParams
  const tickets = await getTickets(params.status, params.priority)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Tickets</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-[400px] w-full" />}>
        <TicketFilters />
        <TicketTable tickets={tickets} />
      </Suspense>
    </div>
  )
}
