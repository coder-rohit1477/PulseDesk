"use client"

import { useTransition } from "react"
import { updateTicket } from "@/actions/tickets"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

type Agent = { id: string; name: string }

export function TicketProperties({
  ticketId,
  status,
  priority,
  assigneeId,
  agents,
}: {
  ticketId: string
  status: string
  priority: string
  assigneeId: string | null
  agents: Agent[]
}) {
  const [isPending, startTransition] = useTransition()

  function handleChange(field: string, value: string | null) {
    if (!value) return
    startTransition(async () => {
      await updateTicket({ ticketId, [field]: field === "assigneeId" && value === "unassigned" ? null : value })
    })
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs font-medium text-muted-foreground">Status</label>
        <Select defaultValue={status} onValueChange={(v) => handleChange("status", v)} disabled={isPending}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="open">Open</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="resolved">Resolved</SelectItem>
            <SelectItem value="closed">Closed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Priority</label>
        <Select defaultValue={priority} onValueChange={(v) => handleChange("priority", v)} disabled={isPending}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="urgent">Urgent</SelectItem>
            <SelectItem value="high">High</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="low">Low</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Assignee</label>
        <Select defaultValue={assigneeId ?? "unassigned"} onValueChange={(v) => handleChange("assigneeId", v)} disabled={isPending}>
          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}
