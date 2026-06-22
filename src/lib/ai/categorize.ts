import { groq, AI_MODEL } from "./groq"

const CATEGORIES = ["Billing", "Technical", "Account", "Feature Request", "Bug Report", "How-To", "Integration", "Security"]

export async function categorizeTicket(subject: string, body: string) {
  const start = Date.now()

  const response = await groq.chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: "system",
        content: `You are a support ticket classifier. Classify the ticket into exactly one category from: ${CATEGORIES.join(", ")}.
Also suggest a priority: urgent, high, medium, or low.
Respond in JSON format only: {"category": "...", "priority": "...", "confidence": 0.0-1.0}`
      },
      { role: "user", content: `Subject: ${subject}\n\nBody: ${body}` },
    ],
    temperature: 0.1,
    max_tokens: 100,
  })

  const content = response.choices[0]?.message?.content ?? ""
  const processingTime = Date.now() - start

  try {
    const parsed = JSON.parse(content)
    return {
      category: CATEGORIES.includes(parsed.category) ? parsed.category : "Technical",
      priority: ["urgent", "high", "medium", "low"].includes(parsed.priority) ? parsed.priority : "medium",
      confidence: Math.min(1, Math.max(0, Number(parsed.confidence) || 0.5)),
      processingTime,
    }
  } catch {
    return { category: "Technical", priority: "medium", confidence: 0.3, processingTime }
  }
}
