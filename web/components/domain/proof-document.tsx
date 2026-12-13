import { ArrowUpRight, Check, Download, FileJson, FileSpreadsheet, Info, KeyRound, X } from 'lucide-react'
import { OlostepLink } from '@/components/analytics/olostep-link'
import type { ProofPage } from '../../../src/types/index.ts'
import { Logo } from '@/components/shell/logo'
import { SignalArt } from '@/components/ice/signal-hero'
import { CallerPanel } from '@/components/ice/review-workspace'
import { RowsTable } from './rows-table'
import { CodeTabs } from './code-tabs'
import { formatDate } from '@/lib/utils'

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']
const word = (n: number) => WORDS[n] ?? String(n)
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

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
    ? `${cap(word(sourcePages))} ${vertical ? `${vertical} ` : ''}website pages turned into ${rows.length} source-linked knowledge sections.`
    : c.sampleWork
  const stats: Array<[string, string]> = [
    [String(rows.length), 'verified knowledge sections'],
    [String(sourcePages), sourcePages === contributing ? 'pages read' : `pages read · ${contributing} used`],
    demo ? [`${answered} of ${demo.answers.length}`, 'caller questions answered'] : [`${checksPassed} of ${c.validation.length}`, 'checks passed'],
    demo ? [demo.unsupported.answered ? 'Answered' : 'Declined', 'when the site has no answer'] : [String(c.sourceUrls.length), 'sources'],
  ]
  return (
    <div className="min-h-dvh bg-white" data-testid="proof-document">
      <header className="border-b border-[#e7eff7] bg-white">
        <div className="mx-auto flex h-16 w-[90%] max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Logo />
            <span className="hidden text-[13px] text-muted sm:inline">· Prepared for {c.company}</span>
          </div>
          <OlostepLink to="website" from="proof-header" className="text-[13px] text-muted hover:text-ink">
            Built with <span className="font-bold text-[#0c528d]">Olostep</span>
          </OlostepLink>
        </div>
      </header>

      <div className="mx-auto w-[90%] max-w-6xl pt-7">
        <section className="relative isolate overflow-hidden rounded-[22px] bg-[linear-gradient(110deg,#06142f_30%,#0c264e_100%)] px-6 py-8 text-white sm:px-10 sm:py-11 max-[600px]:pb-[70px]">
          <SignalArt className="-z-10" />
          <p className="text-[11px] font-bold uppercase tracking-[2px] text-[#95daff]">Proof of work &nbsp; / &nbsp; {formatDate(c.executedAt)}</p>
          <h1 className="mt-3 max-w-[62%] font-display text-[34px] font-bold leading-[1.05] tracking-[-0.06em] max-[940px]:max-w-none sm:text-[52px]">Built for {c.company}.</h1>
          <p className="mt-3 max-w-[52%] text-[17px] leading-relaxed text-[#c9d9ee] max-[940px]:max-w-none">{sentence}</p>
          <dl className="mt-7 grid max-w-[58%] grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4 max-[940px]:max-w-none" aria-label="Sample results">
            {stats.map(([v, l]) => (
              <div key={l}>
                <dd className="font-display text-[26px] font-bold tabular tracking-[-0.03em] text-ice">{v}</dd>
                <dt className="text-[12.5px] text-[#9fb6d3]">{l}</dt>
              </div>
            ))}
          </dl>
        </section>
        {c.illustrativeNotice && (
          <div className="mt-3 flex gap-2.5 rounded-[14px] border border-[#dfedfa] bg-[#f0f8ff] px-4 py-3 text-[13px] leading-relaxed text-ink-2" data-testid="illustrative-notice">
            <Info className="mt-0.5 size-4 shrink-0 text-[#189bff]" />
            <p>{c.illustrativeNotice}</p>
          </div>
        )}
      </div>

      <main className="mx-auto w-[90%] max-w-6xl space-y-12 py-10 sm:py-12">
        {demo && (
          <section aria-labelledby="demo-h" className="grid gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] md:items-start">
            <div>
              <h2 id="demo-h" className="font-display text-[28px] font-bold tracking-[-0.04em] text-ink sm:text-[32px]">Ask what a caller would ask.</h2>
              <p className="mt-2 text-[15px] text-muted">Quoted from the website, or declined. Text only.</p>
            </div>
            <div className="rounded-[20px] border border-line bg-white p-5 shadow-[0_8px_28px_#0a3a7110]">
              <CallerPanel answers={demo.answers} unsupported={demo.unsupported} run={runKey} allowCustom={false} />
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
          <OlostepLink to="signup" from="proof-run-yourself" className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-lime px-5 text-[15px] font-semibold text-forest-dark hover:bg-[#e3f5ff]">
            Run this yourself with Olostep <ArrowUpRight className="size-4" />
          </OlostepLink>
        </section>

        <footer className="space-y-2 border-t border-line pt-6 text-[13px] leading-relaxed text-muted">
          {c.illustrativeNotice && <p>{c.illustrativeNotice}</p>}
          <p>Prepared with SwitchSignal using public web pages read through Olostep on {formatDate(c.executedAt)}. A point-in-time sample: the website may have changed since. <Download className="inline size-3" /> Data downloads contain the same sanitized sections shown above.</p>
        </footer>
      </main>
    </div>
  )
}
