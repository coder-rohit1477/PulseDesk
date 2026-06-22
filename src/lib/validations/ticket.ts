import { z } from "zod"

export const CreateTicketSchema = z.object({
  subject: z.string().min(3, "Subject must be at least 3 characters").max(500),
  body: z.string().min(10, "Message must be at least 10 characters"),
  priority: z.enum(["urgent", "high", "medium", "low"]).default("medium"),
  channel: z.enum(["portal", "email", "manual"]).default("portal"),
  customerId: z.string().uuid().optional(),
})

export const UpdateTicketSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(["new", "open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["urgent", "high", "medium", "low"]).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  category: z.string().max(100).nullable().optional(),
  tags: z.array(z.string()).optional(),
})

export const SendReplySchema = z.object({
  ticketId: z.string().uuid(),
  bodyHtml: z.string().min(1, "Message cannot be empty"),
  bodyText: z.string().min(1, "Message cannot be empty"),
  isInternalNote: z.boolean().default(false),
  attachments: z.array(z.object({
    filename: z.string(),
    storageKey: z.string(),
    sizeBytes: z.number(),
    contentType: z.string(),
  })).default([]),
})

export type CreateTicketInput = z.infer<typeof CreateTicketSchema>
export type UpdateTicketInput = z.infer<typeof UpdateTicketSchema>
export type SendReplyInput = z.infer<typeof SendReplySchema>
