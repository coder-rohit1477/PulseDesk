"use server"

import { revalidatePath } from "next/cache"
import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { logActivity } from "@/lib/activity"
import { CreateTicketSchema, UpdateTicketSchema, SendReplySchema } from "@/lib/validations/ticket"
import type { ActionResult } from "@/types/ticket"

async function requireSession() {
  const session = await auth()
  if (!session?.user) throw new Error("Unauthorized")
  return session.user
}

export async function createTicket(input: unknown): Promise<ActionResult<{ id: string; ticketNumber: number }>> {
  const user = await requireSession()
  const parsed = CreateTicketSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { subject, body, priority, channel } = parsed.data

  // Determine customer ID
  let customerId: string
  if (user.role === "customer") {
    customerId = user.id
  } else if (parsed.data.customerId) {
    customerId = parsed.data.customerId
  } else {
    return { success: false, error: "Customer ID is required for agent-created tickets" }
  }

  // Get next ticket number from sequence
  const [{ nextval }] = await db.$queryRaw<[{ nextval: bigint }]>`SELECT nextval('ticket_number_seq')`

  const ticket = await db.ticket.create({
    data: {
      ticketNumber: Number(nextval),
      subject,
      status: "new",
      priority,
      channel,
      customerId,
    },
  })

  // Create initial message
  await db.message.create({
    data: {
      ticketId: ticket.id,
      authorType: user.role === "customer" ? "customer" : "agent",
      authorId: user.id,
      bodyHtml: `<p>${body.replace(/\n/g, "</p><p>")}</p>`,
      bodyText: body,
    },
  })

  // Log activity
  await logActivity(ticket.id, user.id, user.role === "customer" ? "customer" : (user.role as "agent" | "admin"), "created")

  revalidatePath("/tickets")
  revalidatePath("/portal")
  return { success: true, data: { id: ticket.id, ticketNumber: ticket.ticketNumber } }
}

export async function updateTicket(input: unknown): Promise<ActionResult> {
  const user = await requireSession()
  if (user.role === "customer") return { success: false, error: "Unauthorized" }

  const parsed = UpdateTicketSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { ticketId, status, priority, assigneeId, category, tags } = parsed.data

  const ticket = await db.ticket.findUnique({ where: { id: ticketId } })
  if (!ticket) return { success: false, error: "Ticket not found" }

  const updateData: Record<string, unknown> = {}
  if (status !== undefined) updateData.status = status
  if (priority !== undefined) updateData.priority = priority
  if (assigneeId !== undefined) updateData.assigneeId = assigneeId
  if (category !== undefined) updateData.category = category
  if (tags !== undefined) updateData.tags = tags
  if (status === "resolved") updateData.resolvedAt = new Date()
  if (status === "closed") updateData.closedAt = new Date()

  await db.ticket.update({ where: { id: ticketId }, data: updateData })

  // Log activity
  if (status && status !== ticket.status) {
    const action = status === "resolved" ? "resolved" : "status_changed"
    await logActivity(ticketId, user.id, user.role as "agent" | "admin", action)
  }
  if (assigneeId !== undefined && assigneeId !== ticket.assigneeId) {
    await logActivity(ticketId, user.id, user.role as "agent" | "admin", "assigned")
    // Auto-transition new → open on assignment
    if (ticket.status === "new" && assigneeId) {
      await db.ticket.update({ where: { id: ticketId }, data: { status: "open" } })
    }
  }

  revalidatePath(`/tickets/${ticketId}`)
  revalidatePath("/tickets")
  return { success: true, data: undefined }
}

export async function sendReply(input: unknown): Promise<ActionResult> {
  const user = await requireSession()
  const parsed = SendReplySchema.safeParse(input)
  if (!parsed.success) return { success: false, error: parsed.error.errors[0].message }

  const { ticketId, bodyHtml, bodyText, isInternalNote, attachments } = parsed.data

  const ticket = await db.ticket.findUnique({ where: { id: ticketId } })
  if (!ticket) return { success: false, error: "Ticket not found" }

  // Customer authorization: can only reply to own tickets, no internal notes
  if (user.role === "customer") {
    if (ticket.customerId !== user.id) return { success: false, error: "Unauthorized" }
    if (isInternalNote) return { success: false, error: "Customers cannot create internal notes" }
  }

  const message = await db.message.create({
    data: {
      ticketId,
      authorType: user.role === "customer" ? "customer" : "agent",
      authorId: user.id,
      bodyHtml,
      bodyText,
      isInternalNote,
    },
  })

  // Create attachment records linked to the message
  if (attachments.length > 0) {
    await db.attachment.createMany({
      data: attachments.map((att) => ({
        messageId: message.id,
        filename: att.filename,
        contentType: att.contentType,
        sizeBytes: att.sizeBytes,
        storageKey: att.storageKey,
      })),
    })
  }

  // Update ticket state based on who replied
  if (user.role === "customer") {
    // Customer reply → reopen if pending
    if (ticket.status === "pending") {
      await db.ticket.update({ where: { id: ticketId }, data: { status: "open" } })
    }
    // Fire-and-forget sentiment analysis on customer messages
    import("@/actions/ai").then(({ aiAnalyzeSentiment }) => aiAnalyzeSentiment(ticketId, bodyText)).catch(() => {})
  } else if (!isInternalNote) {
    // Agent reply → set first response, move to pending
    const updates: Record<string, unknown> = {}
    if (!ticket.firstResponseAt) updates.firstResponseAt = new Date()
    if (ticket.status === "new" || ticket.status === "open") updates.status = "pending"
    if (Object.keys(updates).length > 0) {
      await db.ticket.update({ where: { id: ticketId }, data: updates })
    }
  }

  revalidatePath(`/tickets/${ticketId}`)
  revalidatePath(`/portal/tickets/${ticketId}`)
  return { success: true, data: undefined }
}

export async function autoAssign(ticketId: string): Promise<ActionResult> {
  const user = await requireSession()
  if (user.role === "customer") return { success: false, error: "Unauthorized" }

  // Find agent with fewest open tickets
  const agents = await db.user.findMany({
    where: { role: "agent", status: "active" },
    include: {
      assignedTickets: {
        where: { status: { in: ["new", "open", "pending"] } },
      },
    },
  })

  if (agents.length === 0) return { success: false, error: "No available agents" }

  const sorted = agents.sort((a, b) => a.assignedTickets.length - b.assignedTickets.length)
  const assigneeId = sorted[0].id

  await db.ticket.update({
    where: { id: ticketId },
    data: { assigneeId, status: "open" },
  })

  await logActivity(ticketId, user.id, user.role as "agent" | "admin", "assigned")

  revalidatePath(`/tickets/${ticketId}`)
  revalidatePath("/tickets")
  return { success: true, data: undefined }
}

export async function getActivityLog(ticketId: string) {
  return db.activityLog.findMany({
    where: { ticketId },
    orderBy: { createdAt: "asc" },
  })
}
