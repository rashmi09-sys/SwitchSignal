import { NextResponse } from 'next/server'
import { answer } from '../../../../src/lib/agent/answer.ts'
import { followUpEntries } from '@/lib/data'
import type { KnowledgeRow } from '../../../../src/types/index.ts'

export const dynamic = 'force-dynamic'

/**
 * Answers a caller question from the verified sections of a customer-site proof, using the same deterministic
 * retrieval as the saved demonstration. No language model and no Olostep call: it can only quote what was verified,
 * and it declines when the sections do not cover the question.
 */
export async function POST(req: Request) {
  let body: { run?: unknown; question?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Expected JSON.' }, { status: 400 })
  }
  const question = typeof body.question === 'string' ? body.question.trim() : ''
  if (question.length < 3 || question.length > 200) return NextResponse.json({ error: 'Ask a question between 3 and 200 characters.' }, { status: 400 })
  const entry = followUpEntries().find((e) => e.runId === body.run)
  const rows = entry?.opportunity.proof?.rows as KnowledgeRow[] | undefined
  if (!rows?.length) return NextResponse.json({ error: 'No verified knowledge for that run.' }, { status: 404 })
  return NextResponse.json(answer(question, rows))
}
