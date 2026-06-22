"use server"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { revalidatePath } from "next/cache"
import { categorizeTicket, generateReply, summarizeThread, analyzeSentiment, findSimilarArticles } from "@/lib/ai"
import type { ActionResult } from "@/types/ticket"

async function requireAgent() {
  const session = await auth()
  if (!session?.user || session.user.role === "customer") throw new Error("Unauthorized")
  return session.user
}

// --- Categorization ---

export async function aiCategorize(ticketId: string): Promise<ActionResult<{ category: string; priority: string; confidence: number }>> {
  await requireAgent()

  const ticket = await db.ticket.findUnique({ where: { id: ticketId }, include: { messages: { take: 1, orderBy: { createdAt: "asc" } } } })
  if (!ticket) return { success: false, error: "Ticket not found" }

  const body = ticket.messages[0]?.bodyText ?? ""

  try {
    const result = await categorizeTicket(ticket.subject, body)

    // Log interaction
    await db.aiInteraction.create({
      data: {
        ticketId,
        interactionType: "categorization",
        inputContext: { subject: ticket.subject, body: body.slice(0, 500) },
        output: result,
        confidenceScore: result.confidence,
        accepted: result.confidence >= 0.8 ? true : null,
      },
    })

    // Auto-apply if high confidence
    if (result.confidence >= 0.8) {
      await db.ticket.update({ where: { id: ticketId }, data: { category: result.category, aiConfidence: result.confidence } })
    } else {
      await db.ticket.update({ where: { id: ticketId }, data: { aiConfidence: result.confidence } })
    }

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: result }
  } catch (e) {
    return { success: false, error: "AI service unavailable" }
  }
}

export async function acceptAISuggestion(ticketId: string, category: string, priority: string): Promise<ActionResult> {
  await requireAgent()

  await db.ticket.update({ where: { id: ticketId }, data: { category, priority, aiConfidence: null } })

  // Mark the AI interaction as accepted
  const interaction = await db.aiInteraction.findFirst({
    where: { ticketId, interactionType: "categorization", accepted: null },
    orderBy: { createdAt: "desc" },
  })
  if (interaction) {
    await db.aiInteraction.update({ where: { id: interaction.id }, data: { accepted: true } })
  }

  revalidatePath(`/tickets/${ticketId}`)
  return { success: true, data: undefined }
}

// --- Reply Suggestion ---

export async function aiSuggestReply(ticketId: string): Promise<ActionResult<{ reply: string }>> {
  await requireAgent()

  const ticket = await db.ticket.findUnique({
    where: { id: ticketId },
    include: { messages: { orderBy: { createdAt: "asc" }, take: 10 } },
  })
  if (!ticket) return { success: false, error: "Ticket not found" }

  try {
    // Find similar KB articles
    const body = ticket.messages[0]?.bodyText ?? ""
    const kbArticles = await findSimilarArticles(ticket.subject, body)

    const result = await generateReply(
      ticket.subject,
      ticket.messages.map((m) => ({ authorType: m.authorType, bodyText: m.bodyText })),
      kbArticles.map((a) => ({ title: a.title, bodyText: a.bodyText }))
    )

    // Log interaction
    await db.aiInteraction.create({
      data: {
        ticketId,
        interactionType: "suggestion",
        inputContext: { messageCount: ticket.messages.length, kbArticles: kbArticles.map((a) => a.title) },
        output: { reply: result.reply.slice(0, 1000) },
        accepted: null,
      },
    })

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: { reply: result.reply } }
  } catch (e) {
    return { success: false, error: "AI service unavailable" }
  }
}

export async function recordAIFeedback(ticketId: string, accepted: boolean): Promise<ActionResult> {
  await requireAgent()

  const interaction = await db.aiInteraction.findFirst({
    where: { ticketId, interactionType: "suggestion", accepted: null },
    orderBy: { createdAt: "desc" },
  })
  if (interaction) {
    await db.aiInteraction.update({ where: { id: interaction.id }, data: { accepted } })
  }
  return { success: true, data: undefined }
}

// --- Summarization ---

export async function aiSummarize(ticketId: string): Promise<ActionResult<{ problem: string; actionsTaken: string; currentStatus: string; suggestedNextStep: string; sentiment: string }>> {
  await requireAgent()

  const ticket = await db.ticket.findUnique({
    where: { id: ticketId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  })
  if (!ticket) return { success: false, error: "Ticket not found" }

  try {
    const result = await summarizeThread(
      ticket.subject,
      ticket.messages.map((m) => ({ authorType: m.authorType, bodyText: m.bodyText, isInternalNote: m.isInternalNote }))
    )

    await db.aiInteraction.create({
      data: {
        ticketId,
        interactionType: "summary",
        inputContext: { messageCount: ticket.messages.length },
        output: result,
      },
    })

    return { success: true, data: result }
  } catch (e) {
    return { success: false, error: "AI service unavailable" }
  }
}

// --- Sentiment ---

export async function aiAnalyzeSentiment(ticketId: string, messageText: string): Promise<ActionResult> {
  try {
    const result = await analyzeSentiment(messageText)

    await db.ticket.update({ where: { id: ticketId }, data: { sentimentScore: result.score } })

    await db.aiInteraction.create({
      data: {
        ticketId,
        interactionType: "sentiment",
        inputContext: { text: messageText.slice(0, 200) },
        output: result,
        confidenceScore: Math.abs(result.score),
      },
    })

    revalidatePath(`/tickets/${ticketId}`)
    return { success: true, data: undefined }
  } catch {
    return { success: false, error: "AI service unavailable" }
  }
}

// --- KB Recommendations (used in RSC, not a form action) ---

export async function getKBRecommendations(ticketSubject: string, ticketBody: string) {
  return findSimilarArticles(ticketSubject, ticketBody, 3)
}
