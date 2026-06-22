import { groq, AI_MODEL } from "./groq"

export async function analyzeSentiment(text: string) {
  const start = Date.now()

  const response = await groq.chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: "system",
        content: `Analyze the sentiment of this customer message. Respond in JSON only:
{"sentiment": "positive|neutral|negative", "score": -1.0 to 1.0}`
      },
      { role: "user", content: text },
    ],
    temperature: 0.1,
    max_tokens: 50,
  })

  const content = response.choices[0]?.message?.content ?? ""
  const processingTime = Date.now() - start

  try {
    const parsed = JSON.parse(content)
    const score = Math.min(1, Math.max(-1, Number(parsed.score) || 0))
    const sentiment = ["positive", "neutral", "negative"].includes(parsed.sentiment) ? parsed.sentiment : "neutral"
    return { sentiment, score, processingTime }
  } catch {
    return { sentiment: "neutral" as const, score: 0, processingTime }
  }
}
