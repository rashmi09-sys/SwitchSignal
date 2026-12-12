import { ArrowUpRight, Check, Download, FileJson, FileSpreadsheet, Info, X } from 'lucide-react'
import type { ProofPage } from '../../../src/types/index.ts'
import { LogoMark } from '@/components/shell/logo'
import { CallerDemo } from './caller-demo'
import { RowsTable } from './rows-table'
import { CodeTabs } from './code-tabs'
import { formatDate } from '@/lib/utils'

/**
 * The shareable deliverable. Server component; used by the public route (approved pages only) and by the
 * operator's private preview. Shows only sanitized proof content: no keys, no personal contacts, no raw logs.
 */
export function ProofDocument({ page, rows, sourcePages, downloads, runKey }: { page: ProofPage; rows: Array<Record<string, unknown>>; sourcePages: number; downloads: { json: string; csv: string }; runKey: string }) {
  const c = page.content
  const demo = c.agentDemo ?? null
  const answered = demo?.answers.filter((a) => a.answered).length ?? 0
  const checksPassed = c.validation.filter((v) => v.passed).length
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-surface/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-5">
          <div className="flex items-center gap-2.5">
            <LogoMark />
            <span className="text-[13px] text-muted">Prepared for <span className="font-medium text-ink">{c.company}</span></span>
          </div>
          <a href={c.cta.url} target="_blank" rel="noreferrer noopener" className="text-xs text-muted hover:text-ink">
            Powered by <span className="font-semibold text-ink">Olostep</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-5 py-10 sm:py-14">
        <section className="space-y-4">
          <p className="text-xs font-medium uppercase tracking-[0.08em] text-accent">Proof of work · {formatDate(c.executedAt)}</p>
          <h1 className="max-w-3xl text-[28px] font-semibold leading-[1.15] tracking-[-0.025em] text-ink sm:text-[34px]">{c.useCase}</h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-ink-2">{c.sampleWork}</p>
          {c.illustrativeNotice && (
            <div className="flex max-w-3xl gap-2.5 rounded-md border border-warn-line bg-warn-soft px-3.5 py-3 text-[13px] leading-relaxed text-[#7a4205]">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>{c.illustrativeNotice}</p>
            </div>
          )}
        </section>

        <section className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4" aria-label="Sample results">
          {[
            [String(rows.length), 'verified knowledge records'],
            [String(sourcePages), 'public pages read'],
            demo ? [`${answered} of ${demo.answers.length}`, 'caller questions answered'] : [`${checksPassed} of ${c.validation.length}`, 'checks passed'],
            demo ? [demo.unsupported.answered ? 'Answered' : 'Declined', 'when the site has no answer'] : [String(c.sourceUrls.length), 'sources'],
          ].map(([v, l]) => (
            <div key={l} className="bg-surface px-5 py-4">
              <p className="text-2xl font-semibold tabular tracking-[-0.02em] text-ink">{v}</p>
              <p className="mt-0.5 text-[13px] text-muted">{l}</p>
            </div>
          ))}
        </section>

        <section className="grid gap-8 md:grid-cols-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">Why this matters to {c.company}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ink-2">Your own website describes what you do:</p>
            <ul className="mt-2 space-y-1.5">
              {c.evidence.map((e) => (
                <li key={e} className="border-l-2 border-line-strong pl-3 text-[13.5px] leading-relaxed text-ink-2">&ldquo;{e}&rdquo;</li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">What we built</h2>
            <ol className="mt-2 space-y-2 text-[14px] leading-relaxed text-ink-2">
              <li><span className="font-medium text-ink">1. Read</span> the public pages with Olostep.</li>
              <li><span className="font-medium text-ink">2. Structured</span> them into records, each linked to the exact page it came from.</li>
              <li><span className="font-medium text-ink">3. Checked</span> every record against its source and removed anything repeated, outdated or personal.</li>
              {demo && <li><span className="font-medium text-ink">4. Asked</span> realistic caller questions, answered only from those records.</li>}
            </ol>
          </div>
        </section>

        {demo && (
          <section className="space-y-4" aria-labelledby="demo-h">
            <div>
              <h2 id="demo-h" className="text-[15px] font-semibold text-ink">Caller demonstration</h2>
              <p className="mt-1 max-w-2xl text-[13.5px] text-muted">Select a question. Answers are quoted from the website with their source. When the website does not say, the agent declines instead of guessing. These are saved examples, not a live chatbot.</p>
            </div>
            <div className="rounded-lg border border-line bg-surface p-4 sm:p-5">
              <CallerDemo answers={demo.answers} unsupported={demo.unsupported} run={runKey} allowCustom={false} />
            </div>
          </section>
        )}

        <section className="space-y-4" aria-labelledby="records-h">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="records-h" className="text-[15px] font-semibold text-ink">Source-linked records</h2>
              <p className="mt-1 text-[13.5px] text-muted">All {rows.length} records. Open one to read the full text; follow the link to the page it came from.</p>
            </div>
            <div className="flex gap-2">
              <a href={downloads.json} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-subtle" download>
                <FileJson className="size-3.5" /> Download JSON
              </a>
              <a href={downloads.csv} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink hover:bg-subtle" download>
                <FileSpreadsheet className="size-3.5" /> Download CSV
              </a>
            </div>
          </div>
          <div className="overflow-hidden rounded-lg border border-line bg-surface">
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
        </section>

        <section className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">Verification</h2>
            <p className="mt-1 text-[13.5px] text-muted">{checksPassed} of {c.validation.length} checks passed.</p>
            <ul className="mt-3 space-y-2">
              {c.validation.map((v) => (
                <li key={v.id} className="flex gap-2 text-[13px] leading-relaxed text-ink-2">
                  {v.passed ? <Check className="mt-0.5 size-3.5 shrink-0 text-ok" /> : <X className="mt-0.5 size-3.5 shrink-0 text-bad" />}
                  {v.detail}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-ink">Run it yourself</h2>
            <p className="mt-1 text-[13.5px] text-muted">The exact Olostep requests behind this page. Use your own API key.</p>
            <div className="mt-3">
              <CodeTabs curl={c.reproducibleCode.curl} node={c.reproducibleCode.node} />
            </div>
          </div>
        </section>

        <section className="flex flex-col items-start justify-between gap-4 rounded-lg border border-line bg-surface p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-[16px] font-semibold text-ink">Turn any website into data your product can use</h2>
            <p className="mt-1 text-[13.5px] text-muted">Olostep reads public web pages at scale and returns clean, structured content.</p>
          </div>
          <a href={c.cta.url} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-ink px-4 text-[13.5px] font-medium text-white hover:bg-ink-2">
            {c.cta.label} <ArrowUpRight className="size-3.5" />
          </a>
        </section>

        <footer className="space-y-2 border-t border-line pt-6 text-xs leading-relaxed text-muted">
          {c.illustrativeNotice && <p>{c.illustrativeNotice}</p>}
          <p>Prepared with SwitchSignal using public web pages read through Olostep on {formatDate(c.executedAt)}. A point-in-time sample: the website may have changed since. <Download className="inline size-3" /> Data downloads contain the same sanitized records shown above.</p>
        </footer>
      </main>
    </div>
  )
}
