import * as cheerio from 'cheerio'
import { z } from 'zod'
import type { CompanyResearch, RecipeId, RecipeSelection, SourceCapture } from '../../types/index.ts'
import { boardProvider } from '../recipes/jobs.ts'
import { isTestFixtureHost, sameSite } from '../security/url.ts'
import { untrusted, type LLM } from '../llm/provider.ts'

const t = (s: string | undefined | null) => (s ?? '').replace(/\s+/g, ' ').trim()

/** Deterministic research from one homepage capture. Every evidence string is copied from the page. */
export function researchFromCapture(prospectId: string, c: SourceCapture): CompanyResearch {
  const $ = cheerio.load(c.html ?? '')
  const title = t($('title').first().text()) || null
  const description = t($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content')) || null
  const headings = $('h1, h2').toArray().map((h) => t($(h).text())).filter((s) => s.length >= 4 && s.length <= 160).slice(0, 8)
  const links = $('a[href]')
    .toArray()
    .map((a) => {
      try {
        return new URL($(a).attr('href')!, c.url).toString()
      } catch {
        return null
      }
    })
    .filter((u): u is string => !!u && /^https?:/.test(u))
  const uniq = (xs: string[]) => [...new Set(xs)]
  const docsUrls = uniq(
    links.filter((u) => {
      const x = new URL(u)
      return (sameSite(u, c.url) || x.hostname.startsWith('docs.')) && (/^docs\./.test(x.hostname) || /^\/(docs|documentation|guides?|reference|help|developers)(\/|$)/.test(x.pathname))
    }),
  ).slice(0, 5)
  const jobBoardUrls = uniq(links.filter((u) => boardProvider(u) !== 'unknown').map((u) => {
    const x = new URL(u)
    return `${x.origin}/${x.pathname.split('/').filter(Boolean)[0] ?? ''}`
  })).slice(0, 3)
  const catalogUrls = uniq(links.filter((u) => sameSite(u, c.url) && /^\/(shop|store|products?|collections?|catalog(ue)?)(\/|$)/.test(new URL(u).pathname))).slice(0, 3)
  const evidence = [title, description, ...headings].filter((s): s is string => !!s)
  return {
    prospectId,
    homepageUrl: c.url,
    title,
    description,
    evidence,
    docsUrls,
    jobBoardUrls,
    catalogUrls,
    isTestFixture: isTestFixtureHost(new URL(c.url).hostname),
    method: 'deterministic',
  }
}

const SIGNALS: Record<RecipeId, RegExp[]> = {
  // Live finding (2026-12-12): YC agent startups say "AI voice agent", "builds agents", "coordinate agents".
  knowledge: [/\bai agents?\b/i, /\b(?:voice|autonomous|coding|browser|support|sales)\s+agents?\b/i, /\b(?:build|builds|building|coordinate|coordinates|deploy|deploys|orchestrate|orchestrates)\s+(?:ai\s+)?agents\b/i, /\bagentic\b/i, /\bassistants?\b/i, /\bcopilot/i, /\bchatbot/i, /\bLLMs?\b/, /\bRAG\b/, /\bknowledge (base|graph|management)\b/i, /\b(ai|semantic|enterprise) search\b/i, /\bdocumentation\b/i, /\bsupport automation\b/i, /\bweb data\b/i],
  jobs: [/\brecruit(ing|ment|ers?)\b/i, /\bhiring\b/i, /\btalent\b/i, /\bjob (board|listings?|postings?|search)\b/i, /\bapplicant tracking\b|\bATS\b/, /\bstaffing\b/i, /\bcandidates?\b/i],
  pricing: [/\be-?commerce\b/i, /\bpric(e|ing) (intelligence|monitoring|tracking)\b/i, /\bcompetitor pric/i, /\bretail(ers)?\b/i, /\bmarketplaces?\b/i, /\bproduct catalog/i, /\bmerchants?\b/i, /\bshopify\b/i, /\bassortment\b/i],
}

export interface SelectionConfig {
  sampleJobBoards: string[]
  sampleCatalogs: string[]
}

export function selectionConfigFromEnv(env: NodeJS.ProcessEnv = process.env): SelectionConfig {
  const list = (v: string | undefined) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return { sampleJobBoards: list(env.SWITCHSIGNAL_SAMPLE_JOB_BOARDS), sampleCatalogs: list(env.SWITCHSIGNAL_SAMPLE_CATALOGS) }
}

function targetsFor(recipe: RecipeId, r: CompanyResearch, cfg: SelectionConfig): string[] {
  if (recipe === 'knowledge') return r.docsUrls.length ? r.docsUrls.slice(0, 1) : [r.homepageUrl]
  if (recipe === 'jobs') return r.jobBoardUrls.length ? r.jobBoardUrls : cfg.sampleJobBoards
  return r.catalogUrls.length ? r.catalogUrls : cfg.sampleCatalogs
}

/** Keyword evidence from the site's own words decides the recipe. Ties prefer knowledge, which works on any docs. */
export function selectRecipe(r: CompanyResearch, cfg: SelectionConfig): RecipeSelection {
  const text = r.evidence.join(' \n ')
  const scores = { knowledge: 0, jobs: 0, pricing: 0 } as Record<RecipeId, number>
  const hits: Record<RecipeId, string[]> = { knowledge: [], jobs: [], pricing: [] }
  for (const id of Object.keys(SIGNALS) as RecipeId[]) {
    for (const re of SIGNALS[id]) {
      const m = re.exec(text)
      if (m) {
        scores[id]++
        hits[id].push(m[0])
      }
    }
  }
  if (r.docsUrls.length) scores.knowledge += 1
  const ranked = (Object.keys(scores) as RecipeId[]).sort((a, b) => scores[b] - scores[a] || (a === 'knowledge' ? -1 : b === 'knowledge' ? 1 : 0))
  for (const id of ranked) {
    if (scores[id] === 0) break
    const targets = targetsFor(id, r, cfg)
    if (!targets.length) continue
    const why = hits[id].length ? `the site describes itself with "${hits[id].slice(0, 3).join('", "')}"` : 'the site links to public documentation'
    return { recipe: id, targets, rationale: `Selected ${id} because ${why}.`, method: 'deterministic', scores }
  }
  const best = ranked[0]!
  const rationale =
    scores[best] === 0
      ? 'Nothing on the homepage matches a supported use case (AI and knowledge products, recruiting, or e-commerce intelligence).'
      : `The site matches ${best}, but no public ${best === 'jobs' ? 'job board' : best === 'pricing' ? 'catalog' : 'documentation'} was found to run a sample on.`
  return { recipe: null, targets: [], rationale, method: 'deterministic', scores }
}

const llmChoice = z.object({
  recipe: z.enum(['knowledge', 'jobs', 'pricing']).nullable(),
  rationale: z.string().min(10).max(400),
  quotes: z.array(z.string().min(4).max(200)).min(1).max(3),
})

/**
 * Optional LLM recipe choice. Accepted only if every quote it cites is verbatim homepage evidence
 * and the chosen recipe has targets. Otherwise the deterministic choice stands.
 */
export async function selectRecipeWithLlm(llm: LLM | null, r: CompanyResearch, cfg: SelectionConfig): Promise<RecipeSelection> {
  const base = selectRecipe(r, cfg)
  if (!llm) return base
  const out = await llm.json({
    system:
      'Choose which sample web-data job would be most useful to this company: "knowledge" (source-linked dataset from docs, for AI and knowledge products), "jobs" (structured job listings, for recruiting products) or "pricing" (product price snapshot, for e-commerce intelligence). Use null if none fits. Quote 1 to 3 exact phrases from the page that justify the choice. Return {"recipe","rationale","quotes"}.',
    user: untrusted('HOMEPAGE EVIDENCE', r.evidence.join('\n')),
    schema: llmChoice,
  })
  if (!out) return base
  const evidence = r.evidence.join('\n')
  if (!out.quotes.every((q) => evidence.includes(q))) return base
  if (out.recipe === null) return { ...base, recipe: null, targets: [], rationale: out.rationale, method: 'llm' }
  const targets = targetsFor(out.recipe, r, cfg)
  if (!targets.length) return base
  return { recipe: out.recipe, targets, rationale: `${out.rationale} (cited: "${out.quotes.join('", "')}")`, method: 'llm', scores: base.scores }
}
