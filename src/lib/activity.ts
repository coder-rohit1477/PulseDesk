import { db } from "@/lib/db"

type ActorType = "agent" | "admin" | "customer" | "system"
type Action = "created" | "assigned" | "status_changed" | "resolved"

export async function logActivity(
  ticketId: string,
  actorId: string | null,
  actorType: ActorType,
  action: Action
) {
  await db.activityLog.create({
    data: { ticketId, actorId, actorType, action },
  })
}
