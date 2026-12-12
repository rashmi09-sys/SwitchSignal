import type { KnowledgeRow } from '../../types/index.ts'

/**
 * How a calling agent would use the extracted knowledge: answer only from verified sections, quote the source,
 * and decline when the site does not say. Deterministic retrieval, so every answer is reproducible and checkable.
 * This is a demonstration of the data's usefulness, not a production agent.
 */

export interface AgentAnswer {
  question: string
  answered: boolean
  /** Sentences copied word for word from one verified section; "…" marks skipped text. Empty when declined. */
  answer: string
  citations: Array<{ sourceUrl: string; section: string; quote: string }>
  /** Share of the question's key terms found in the cited section, weighted by how rare each term is (0..1). */
  coverage: number
  /** Why it answered or declined, in plain words. */
  reason: string
}

const STOP = new Set(
  'a an the and or but if is are was were be been am do does did can could would should will shall may might must you your yours we our us i me my it its this that these those there their they them of to in on at for from by with about as into over after before up out how what when where which who whom why any some all have has had not no yes just also so than then too very more most own same such only please tell know want need'.split(' '),
)

/**
 * A small, general vocabulary for caller questions to a property or home-services business.
 * Each group lists words that mean the same thing for retrieval. Not tuned to any one site.
 */
const GROUPS: string[][] = [
  ['weekend', 'weekends', 'saturday', 'sunday', 'seven days a week'],
  ['repair', 'repairs', 'renovation', 'renovations', 'improvement', 'improvements', 'fix', 'painting', 'flooring'],
  ['cost', 'cover', 'pay', 'funds', 'fund', 'fronts', 'advance', 'advancing', 'out-of-pocket'],
  ['office', 'offices', 'home base', 'located', 'location'],
  ['main', 'home base', 'headquarters', 'primary'],
  ['area', 'region', 'neighborhood'],
  ['serve', 'service area', 'reach'],
  ['house', 'home', 'property', 'condo'],
  ['military', 'pcs', 'service families', 'va loans'],
  ['move', 'moving', 'relocate', 'relocating', 'relocation'],
  ['family', 'families'],
  ['sell', 'seller', 'sale'],
  ['buy', 'buyer', 'purchase'],
  ['commission', 'fee'],
  ['rate', 'percent', 'percentage'],
  ['available', 'availability', 'open'],
  ['private', 'off-market', 'without listing'],
]

/** Crude singular/base form: enough to match "sells" with "sell" and "areas" with "area". */
function stem(w: string): string {
  const x = w.replace(/’/g, "'").replace(/'s$/, '').toLowerCase()
  if (x.length > 4 && x.endsWith('ing')) return x.slice(0, -3)
  if (x.length > 3 && x.endsWith('ies')) return x.slice(0, -3) + 'y'
  if (x.length > 3 && x.endsWith('s') && !x.endsWith('ss')) return x.slice(0, -1)
  return x
}

/** The question's key terms, each expanded to its group of equivalent words. */
export function keyTerms(question: string): string[][] {
  const words = question.toLowerCase().replace(/[^a-z0-9'’\s-]/g, ' ').split(/\s+/).map(stem).filter((w) => w.length > 2 && !STOP.has(w))
  const out: string[][] = []
  for (const w of [...new Set(words)]) {
    const g = GROUPS.find((grp) => grp.includes(w))
    const group = g ?? GROUPS.find((grp) => grp.some((t) => stem(t) === w)) ?? [w]
    if (!out.some((o) => o === group)) out.push(group)
  }
  return out
}

/** Whole-word match that also accepts common endings: "sell" matches "sells", "selling", "sellers". */
const has = (text: string, term: string) => new RegExp(`(^|[^a-z])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es|ed|ing|ers?)?($|[^a-z])`, 'i').test(text)

function sentences(content: string): string[] {
  return content.split('\n').flatMap((l) => l.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [l]).map((s) => s.trim()).filter(Boolean)
}

export const MIN_COVERAGE = 0.6

export function answer(question: string, rows: KnowledgeRow[]): AgentAnswer {
  const terms = keyTerms(question)
  // Rare terms carry the meaning of a question ("repairs", "commission"); words found in most sections
  // ("sell", "help", "home") do not. Coverage is weighted by rarity so common words cannot carry an answer alone.
  const docs = rows.map((r) => `${r.title}\n${r.content}`)
  const weight = new Map(terms.map((g) => [g, Math.log(1 + docs.length / (1 + docs.filter((d) => g.some((t) => has(d, t))).length))]))
  const total = [...weight.values()].reduce((a, b) => a + b, 0)
  let best: { row: KnowledgeRow; hits: string[][]; coverage: number } | null = null
  for (const row of rows) {
    const text = `${row.title}\n${row.content}`
    const hits = terms.filter((g) => g.some((t) => has(text, t)))
    const coverage = total ? hits.reduce((a, g) => a + weight.get(g)!, 0) / total : 0
    // Ties go to the section whose title matches more terms: titles say what a section is about.
    const titleHits = hits.filter((g) => g.some((t) => has(row.title, t))).length
    const bestTitle = best ? best.hits.filter((g) => g.some((t) => has(best!.row.title, t))).length : -1
    if (!best || coverage > best.coverage || (coverage === best.coverage && titleHits > bestTitle)) best = { row, hits, coverage }
  }
  const decline = (reason: string, coverage = best?.coverage ?? 0): AgentAnswer => ({
    question,
    answered: false,
    answer: "I don't have that information from the business's website, so I won't guess. I can take a message and have someone from the team follow up.",
    citations: [],
    coverage,
    reason,
  })
  if (!best || terms.length === 0) return decline('No key terms in the question')
  // One key term is too little to tell meanings apart ("pool" of listings vs a swimming pool): ask, don't guess.
  if (terms.length < 2) return decline(`Too few key terms to answer reliably (only "${terms[0]![0]}"); a fuller question is needed`)
  if (best.coverage < MIN_COVERAGE || best.hits.length < Math.min(2, terms.length)) {
    const missing = terms.filter((g) => !best!.hits.includes(g)).map((g) => g[0])
    return decline(`No verified section covers the question (best match ${Math.round(best.coverage * 100)}%; not found on the site: ${missing.join(', ')})`)
  }
  // Up to two sentences from the section that carry the most matched terms, in their original order.
  const ss = sentences(best.row.content)
  const scored = ss.map((s, i) => ({ s, i, n: best!.hits.filter((g) => g.some((t) => has(s, t))).length })).filter((x) => x.n > 0)
  const chosen = [...scored].sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 2).sort((a, b) => a.i - b.i)
  // Sentences that are not next to each other on the page are joined with an ellipsis, so each part stays verbatim.
  const pick = chosen.map((x, k) => (k > 0 && x.i !== chosen[k - 1]!.i + 1 ? `… ${x.s}` : x.s))
  // Address lists are lines, not sentences: quote the first entry with its address.
  const quote = best.row.category === 'offices' ? best.row.content.split('\n').slice(0, 2).join('\n') : (pick.length ? pick : ss.slice(0, 2)).join(' ')
  return {
    question,
    answered: true,
    answer: quote.replace(/\n/g, ', '),
    citations: [{ sourceUrl: best.row.sourceUrl, section: best.row.title, quote }],
    coverage: best.coverage,
    reason: `Answered from "${best.row.title}" (${best.hits.length} of ${terms.length} key terms)`,
  }
}

/** Realistic caller questions by vertical, written by us, not taken from any site. The last one is meant to be unanswerable. */
export const DEMO_QUESTIONS: Record<string, { answerable: string[]; unsupported: string }> = {
  'real estate': {
    answerable: [
      'What areas do you serve?',
      'My house needs repairs before I sell. Can you help cover the cost?',
      'Do you work with military families moving on PCS orders?',
      'Where is your main office?',
      'Are you available on weekends?',
    ],
    unsupported: 'What commission rate do you charge sellers?',
  },
}

export interface AgentDemo {
  vertical: string
  answers: AgentAnswer[]
  unsupported: AgentAnswer
  /** True when every answerable question was answered and the unsupported one was declined. */
  passed: boolean
}

export function runAgentDemo(vertical: string, rows: KnowledgeRow[]): AgentDemo | null {
  const q = DEMO_QUESTIONS[vertical]
  if (!q) return null
  const answers = q.answerable.map((x) => answer(x, rows))
  const unsupported = answer(q.unsupported, rows)
  return { vertical, answers, unsupported, passed: answers.every((a) => a.answered) && !unsupported.answered }
}
