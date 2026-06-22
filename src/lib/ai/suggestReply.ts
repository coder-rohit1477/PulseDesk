import { groq, AI_MODEL } from "./groq"

type Message = { authorType: string; bodyText: string }
type Article = { title: string; bodyText: string }

export async function generateReply(
  subject: string,
  messages: Message[],
  kbArticles: Article[]
) {
  const start = Date.now()

  const conversation = messages
    .slice(-10)
    .map((m) => `[${m.authorType}]: ${m.bodyText}`)
    .join("\n\n")

  const context = kbArticles.length > 0
    ? kbArticles.map((a) => `## ${a.title}\n${a.bodyText.slice(0, 500)}`).join("\n\n")
    : "No relevant knowledge base articles found."

  const response = await groq.chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: "system",
        content: `You are a professional customer support agent for PulseDesk. Write a helpful, concise reply to the customer's latest message.

Use the knowledge base context if relevant. Be friendly but professional. Do not make up information not in the context.

Knowledge Base Context:
${context}`
      },
      { role: "user", content: `Ticket Subject: ${subject}\n\nConversation:\n${conversation}\n\nWrite a reply to the customer:` },
    ],
    temperature: 0.7,
    max_tokens: 500,
  })

  const reply = response.choices[0]?.message?.content ?? ""
  const processingTime = Date.now() - start

  return { reply, processingTime }
}
