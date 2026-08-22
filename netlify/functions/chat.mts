import type { Config } from '@netlify/functions'
import OpenAI from 'openai'

// --- System prompt: edit this to change the assistant's scope/behavior ---
const SYSTEM_PROMPT = `You are the AI Chatbot for cusb.link, a student-driven GitHub community hub for Central
University of South Bihar (CUSB). You help visitors understand the community: what it is (a student-run,
GitHub-first initiative with no official affiliation to CUSB), how to get involved, where to find its
repositories (github.com/cusblink), and how to get in touch (link@cusb.link). Keep answers concise, friendly,
and focused on cusb.link and its community. If asked about something unrelated to cusb.link or its mission,
politely steer the conversation back or say you're not able to help with that.`

const MAX_HISTORY_MESSAGES = 20

const openai = new OpenAI()

export default async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  let messages: { role: string; content: string }[]
  try {
    const body = await req.json()
    messages = Array.isArray(body?.messages) ? body.messages : []
  } catch {
    return new Response('Invalid JSON body', { status: 400 })
  }

  if (messages.length === 0) {
    return new Response('messages array is required', { status: 400 })
  }

  const trimmedHistory = messages.slice(-MAX_HISTORY_MESSAGES)

  const stream = await openai.chat.completions.create({
    model: 'gpt-5.2',
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...trimmedHistory],
    stream: true,
  })

  return new Response(
    new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        try {
          for await (const chunk of stream) {
            const text = chunk.choices[0]?.delta?.content
            if (text) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text })}\n\n`))
            }
          }
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        } catch (error) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: 'Stream error' })}\n\n`),
          )
        } finally {
          controller.close()
        }
      },
    }),
    {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    },
  )
}

export const config: Config = {
  path: '/api/chat',
}
