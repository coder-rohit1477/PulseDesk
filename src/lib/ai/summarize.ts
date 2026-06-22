import { groq, AI_MODEL } from "./groq"

type Message = { authorType: string; bodyText: string; isInternalNote: boolean }

export async function summarizeThread(subject: string, messages: Message[]) {
  const start = Date.now()

  const conversation = messages
    .filter((m) => !m.isInternalNote)
    .map((m) => `[${m.authorType}]: ${m.bodyText}`)
    .join("\n\n")

  const response = await groq.chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: "system",
        content: `Summarize this support ticket conversation. Respond in JSON:
{"problem": "...", "actionsTaken": "...", "currentStatus": "...", "suggestedNextStep": "...", "sentiment": "positive|neutral|negative"}`
      },
      { role: "user", content: `Subject: ${subject}\n\nConversation:\n${conversation}` },
    ],
    temperature: 0.3,
    max_tokens: 300,
  })

  const content = response.choices[0]?.message?.content ?? ""
  const processingTime = Date.now() - start

  try {
    const parsed = JSON.parse(content)
    return {
      problem: parsed.problem ?? "Unable to determine",
      actionsTaken: parsed.actionsTaken ?? "None recorded",
      currentStatus: parsed.currentStatus ?? "Unknown",
      suggestedNextStep: parsed.suggestedNextStep ?? "Review ticket",
      sentiment: ["positive", "neutral", "negative"].includes(parsed.sentiment) ? parsed.sentiment : "neutral",
      processingTime,
    }
  } catch {
    return { problem: "Unable to summarize", actionsTaken: "", currentStatus: "", suggestedNextStep: "", sentiment: "neutral" as const, processingTime }
  }
}
