import { ArrowUpRight, Check, Download, FileJson, FileSpreadsheet, Info, KeyRound, X } from 'lucide-react'
import type { ProofPage } from '../../../src/types/index.ts'
import { LogoMark } from '@/components/shell/logo'
import { CallerTest } from '@/components/switchboard/caller-test'
import { RowsTable } from './rows-table'
import { CodeTabs } from './code-tabs'
import { formatDate } from '@/lib/utils'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n: number) => WORDS[n] ?? String(n)

/** "Agent knowledge from a real estate website, for …" → "real estate". Null when the use case does not say. */
function verticalOf(useCase: string): string | null {
  return /from an? (.+?) website/i.exec(useCase)?.[1] ?? null
}

/**
 * The shareable deliverable. Server component; used by the public route (approved pages only) and by the
 * operator's private preview. Shows only sanitized proof content: no keys, no personal contacts, no raw logs.
 */
export function ProofDocument({ page, rows, sourcePages, downloads, runKey }: { page: ProofPage; rows: Array<Record<string, unknown>>; sourcePages: number; downloads: { json: string; csv: string }; runKey: string }) {
  const c = page.content
  const demo = c.agentDemo ?? null
  const answered = demo?.answers.filter((a) => a.answered).length ?? 0
  const checksPassed = c.validation.filter((v) => v.passed).length
  const vertical = verticalOf(c.useCase)
  const contributing = new Set(rows.map((r) => String(r.sourceUrl ?? ''))).size
  const first = c.company.split(' ')[0]
  const sentence = demo
    ? `We turned ${word(sourcePages)} public ${vertical ? `${vertical} ` : ''}website pages into a source-linked knowledge sample for an AI calling agent.`
    : c.sampleWork
  const stats: Array<[string, string]> = [
    [String(rows.length), 'verified knowledge sections'],
    [String(sourcePages), sourcePages === contributing ? 'public pages read' : `public pages read · ${contributing} contributed sections`],
    demo ? [`${answered} of ${demo.answers.length}`, 'caller questions answered'] : [`${checksPassed} of ${c.validation.length}`, 'checks passed'],
    demo ? [demo.unsupported.answered ? 'Answered' : 'Declined', 'when the site has no answer'] : [String(c.sourceUrls.length), 'sources'],
  ]
  return (
    <div className="min-h-dvh bg-canvas" data-testid="proof-document">
      <div className="bg-forest text-white">
        <header className="mx-auto flex h-16 w-[92%] max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <LogoMark onDark />
            <span className="font-display text-[17px] font-bold tracking-[-0.02em]">SwitchSignal</span>
            <span className="hidden text-[13px] text-white/60 sm:inline">· Prepared for {c.company}</span>
          </div>
          <a href={c.cta.url} target="_blank" rel="noreferrer noopener" className="text-[13px] text-white/70 hover:text-white">
            Built with <span className="font-semibold text-lime">Olostep</span>
          </a>
        </header>

        <section className="mx-auto w-[92%] max-w-6xl pb-12 pt-10 sm:pb-16 sm:pt-14">
          <p className="font-mono text-[12.5px] uppercase tracking-[0.12em] text-lime">Proof of work · {formatDate(c.executedAt)}</p>
          <h1 className="mt-4 max-w-4xl font-display text-[36px] font-bold leading-[1.04] tracking-[-0.035em] sm:text-[52px]">
            Here&rsquo;s what we built for {first}.
          </h1>
          <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-white/80">{sentence}</p>
          {c.illustrativeNotice && (
            <div className="mt-6 flex max-w-3xl gap-2.5 rounded-xl border border-lime/40 bg-forest-dark px-4 py-3 text-[13.5px] leading-relaxed text-white/85" data-testid="illustrative-notice">
              <Info className="mt-0.5 size-4 shrink-0 text-lime" />
              <p>{c.illustrativeNotice}</p>
            </div>
          )}
          <dl className="mt-9 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/12 lg:grid-cols-4" aria-label="Sample results">
            {stats.map(([v, l]) => (
              <div key={l} className="bg-forest px-5 py-4">
                <dd className="font-display text-[30px] font-bold tabular tracking-[-0.03em] text-lime">{v}</dd>
                <dt className="mt-0.5 text-[13px] text-white/70">{l}</dt>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <main className="mx-auto w-[92%] max-w-6xl space-y-14 py-12 sm:py-16">
        {demo && (
          <section aria-labelledby="demo-h" className="space-y-4">
            <div>
              <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-muted">Try it</p>
              <h2 id="demo-h" className="mt-1 font-display text-[28px] font-bold tracking-[-0.03em] text-ink sm:text-[34px]">Can this voice agent answer a customer&rsquo;s question?</h2>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">Pick a question a caller might ask. Answers are quoted from the website with their source. When the website does not say, the agent declines instead of guessing. These are saved text examples: no call, no audio, no live chatbot.</p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface-warm shadow-[0_1px_0_#deded2]">
              <CallerTest answers={demo.answers} unsupported={demo.unsupported} run={runKey} notice={null} allowCustom={false} />
            </div>
          </section>
        )}

        <section className="grid gap-10 md:grid-cols-2">
          <div className="min-w-0">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-ink">Why this matters to {first}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Your own website describes what you do:</p>
            <ul className="mt-3 space-y-2">
              {c.evidence.map((e) => (
                <li key={e} className="border-l-[3px] border-lime pl-3 text-[14.5px] leading-relaxed text-ink-2">&ldquo;{e}&rdquo;</li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-ink">What we did</h2>
            <ol className="mt-3 space-y-3">
              {[
                ['Read', 'the public pages with Olostep.'],
                ['Structured', 'them into sections, each linked to the exact page it came from.'],
                ['Checked', 'every section against its source and removed anything repeated, outdated or personal.'],
                ...(demo ? [['Asked', 'realistic caller questions, answered only from those sections.']] : []),
              ].map(([v, t], i) => (
                <li key={v} className="flex gap-3 text-[15px] leading-relaxed text-ink-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-forest font-mono text-[12px] text-lime">{i + 1}</span>
                  <span><span className="font-semibold text-ink">{v}</span> {t}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="space-y-4" aria-labelledby="records-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="records-h" className="font-display text-[22px] font-bold tracking-[-0.025em] text-ink">The dataset</h2>
              <p className="mt-1 text-[14px] text-muted">All {rows.length} sections. Open one to read the full text; follow the link to the page it came from.</p>
            </div>
            <div className="flex gap-2">
              <a href={downloads.json} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface-warm px-4 text-[13.5px] font-medium text-ink hover:bg-subtle" download>
                <FileJson className="size-3.5" /> JSON
              </a>
              <a href={downloads.csv} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line-strong bg-surface-warm px-4 text-[13.5px] font-medium text-ink hover:bg-subtle" download>
                <FileSpreadsheet className="size-3.5" /> CSV
              </a>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <RowsTable
              rows={rows}
              expandKey="content"
              limit={10}
              columns={[
                { key: 'title', label: 'Section', className: 'min-w-[200px]' },
                { key: 'category', label: 'Topic', kind: 'badge' },
                { key: 'excerpt', label: 'Excerpt', kind: 'long', className: 'min-w-[300px]' },
                { key: 'sourceUrl', label: 'Source', kind: 'url' },
              ]}
            />
          </div>
          <div>
            <h3 className="text-[14px] font-semibold text-ink">Sources</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {c.sourceUrls.map((u) => (
                <li key={u}>
                  <a href={u} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-3 py-1 font-mono text-[12px] text-ink-2 hover:border-forest/50">
                    {u.replace(/^https?:\/\/(www\.)?/, '')} <ArrowUpRight className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="min-w-0">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-ink">Verification</h2>
            <p className="mt-1 text-[14px] text-muted">{checksPassed} of {c.validation.length} checks passed.</p>
            <ul className="mt-3 space-y-2.5">
              {c.validation.map((v) => (
                <li key={v.id} className="flex gap-2.5 text-[14px] leading-relaxed text-ink-2">
                  <span className={v.passed ? 'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-ok-soft text-ok' : 'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-bad-soft text-bad'}>
                    {v.passed ? <Check className="size-3" strokeWidth={2.5} /> : <X className="size-3" strokeWidth={2.5} />}
                  </span>
                  {v.detail}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0" id="run-it-yourself">
            <h2 className="font-display text-[22px] font-bold tracking-[-0.025em] text-ink">Run it yourself</h2>
            <p className="mt-1 text-[14px] text-muted">The exact Olostep requests behind this page.</p>
            <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-line bg-surface-warm px-3.5 py-3 text-[13.5px] text-ink-2">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-forest" />
              <p>Set your own key first: <code className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[12.5px]">export OLOSTEP_API_KEY=&quot;your-key&quot;</code>. No key is included here. <a href="https://www.olostep.com" target="_blank" rel="noreferrer noopener" className="font-medium text-forest underline underline-offset-2">Get a key at olostep.com</a></p>
            </div>
            <div className="mt-3">
              <CodeTabs curl={c.reproducibleCode.curl} node={c.reproducibleCode.node} />
            </div>
          </div>
        </section>

        <section className="flex flex-col items-start justify-between gap-5 rounded-2xl bg-forest p-7 text-white sm:flex-row sm:items-center sm:p-9">
          <div>
            <h2 className="font-display text-[26px] font-bold tracking-[-0.03em]">Turn any website into data your product can use.</h2>
            <p className="mt-1.5 text-[15px] text-white/75">Olostep reads public web pages at scale and returns clean, structured content.</p>
          </div>
          <a href={c.cta.url} target="_blank" rel="noreferrer noopener" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-lime px-5 text-[15px] font-semibold text-forest-dark hover:bg-[#cdf05a]">
            {c.cta.label} <ArrowUpRight className="size-4" />
          </a>
        </section>

        <footer className="space-y-2 border-t border-line pt-6 text-[13px] leading-relaxed text-muted">
          {c.illustrativeNotice && <p>{c.illustrativeNotice}</p>}
          <p>Prepared with SwitchSignal using public web pages read through Olostep on {formatDate(c.executedAt)}. A point-in-time sample: the website may have changed since. <Download className="inline size-3" /> Data downloads contain the same sanitized sections shown above.</p>
        </footer>
      </main>
    </div>
  )
}
