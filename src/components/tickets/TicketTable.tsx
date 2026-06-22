import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/shared/StatusBadge"
import { PriorityBadge } from "@/components/shared/PriorityBadge"
import { SLABadge } from "@/components/shared/SLABadge"
import { SentimentBadge } from "@/components/ai/SentimentBadge"
import type { TicketListItem } from "@/types/ticket"

function timeAgo(date: Date) {
  const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000)
  if (seconds < 60) return "just now"
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export function TicketTable({ tickets }: { tickets: TicketListItem[] }) {
  if (tickets.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <p className="text-lg font-medium">No tickets found</p>
        <p className="text-sm text-muted-foreground">Adjust your filters or create a new ticket.</p>
      </div>
    )
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-[80px]">#</TableHead>
          <TableHead>Subject</TableHead>
          <TableHead className="w-[100px]">Status</TableHead>
          <TableHead className="w-[90px]">Priority</TableHead>
          <TableHead className="w-[140px]">Customer</TableHead>
          <TableHead className="w-[120px]">Assignee</TableHead>
          <TableHead className="w-[80px]">SLA</TableHead>
          <TableHead className="w-[70px]">Mood</TableHead>
          <TableHead className="w-[90px]">Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tickets.map((ticket) => (
          <TableRow key={ticket.id} className="cursor-pointer hover:bg-muted/50">
            <TableCell className="font-mono text-sm text-muted-foreground">
              <Link href={`/tickets/${ticket.id}`} className="block">
                {ticket.ticketNumber}
              </Link>
            </TableCell>
            <TableCell>
              <Link href={`/tickets/${ticket.id}`} className="block font-medium hover:text-primary">
                {ticket.subject}
              </Link>
              {ticket.category && (
                <span className="text-xs text-muted-foreground">{ticket.category}</span>
              )}
            </TableCell>
            <TableCell><StatusBadge status={ticket.status} /></TableCell>
            <TableCell><PriorityBadge priority={ticket.priority} /></TableCell>
            <TableCell className="text-sm">{ticket.customer.name}</TableCell>
            <TableCell className="text-sm text-muted-foreground">{ticket.assignee?.name ?? "Unassigned"}</TableCell>
            <TableCell>
              <SLABadge
                createdAt={ticket.createdAt.toISOString()}
                priority={ticket.priority}
                firstResponseAt={ticket.firstResponseAt?.toISOString() ?? null}
              />
            </TableCell>
            <TableCell><SentimentBadge score={ticket.sentimentScore} /></TableCell>
            <TableCell className="text-xs text-muted-foreground">{timeAgo(ticket.createdAt)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
