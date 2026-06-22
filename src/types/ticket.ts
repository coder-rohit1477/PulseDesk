import type { Ticket, Message, User, Customer, Attachment, ActivityLog } from "@prisma/client"

export type TicketStatus = "new" | "open" | "pending" | "resolved" | "closed"
export type TicketPriority = "urgent" | "high" | "medium" | "low"
export type TicketChannel = "portal" | "email" | "manual"

export type TicketListItem = Ticket & {
  customer: Pick<Customer, "id" | "name" | "email">
  assignee: Pick<User, "id" | "name"> | null
}

export type TicketWithRelations = Ticket & {
  customer: Customer
  assignee: User | null
  messages: MessageWithAuthor[]
  activityLogs: ActivityLog[]
}

export type MessageWithAuthor = Message & {
  attachments: Attachment[]
  author?: { name: string }
}

export type ActionResult<T = void> =
  | { success: true; data: T }
  | { success: false; error: string }
