import { TrackOnMount } from '@/components/analytics/site-analytics'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { entryForDomain, prospectRows, runById } from '@/lib/data'
import { outreachAllowed } from '../../../../src/lib/qualification/qualify.ts'
import { PageHeader } from '@/components/ui/panel'
import { OutreachWorkspace, type OutreachProspect } from '@/components/domain/outreach-workspace'

export const metadata: Metadata = { title: 'Outreach' }

export default function OutreachPage() {
  const prospects: OutreachProspect[] = prospectRows().map((r) => {
    const e = entryForDomain(r.domain)!
    const o = e.opportunity
    const gate = outreachAllowed(o)
    return {
      key: e.key,
      domain: r.domain,
      name: r.name,
      runLabel: runById(e.runId)!.label,
      proofStatus: o.proof?.status ?? 'NOT_RUN',
      eligible: gate.allowed && !!o.outreach?.eligible,
      reason: o.outreach?.reason ?? o.rejection?.explanation ?? gate.reason,
      drafts: (o.outreach?.drafts ?? []).map((d) => ({ channel: d.channel, subject: d.subject, body: d.body, validation: d.validation, claims: d.claims })),
      relevance: { level: o.assessment?.businessRelevance.level ?? 'none', why: o.assessment?.businessRelevance.why ?? '' },
      intent: { level: o.assessment?.buyingIntent.level ?? 'none', note: o.assessment?.buyingIntent.note ?? '' },
      technical: o.assessment?.technicalProof.status ?? 'NOT_RUN',
      proofPageToken: o.proofPageToken,
      illustrativeNotice: o.proof?.illustrative?.notice ?? null,
      proofSummary: o.proof?.summary ?? null,
    }
  })
  prospects.sort((a, b) => Number(b.eligible) - Number(a.eligible))
  return (
    <div className="space-y-6">
      <TrackOnMount event="Outreach generated" props={{ data: 'saved', where: 'outreach' }} />
      <PageHeader
        eyebrow="Outreach"
        title="Every sentence, backed by evidence."
        description="Click a sentence to see its evidence. Nothing is sent from here."
      />
      <Suspense>
        <OutreachWorkspace prospects={prospects} />
      </Suspense>
      <p className="text-xs text-muted">Review status is kept in this browser. Blocked prospects stay blocked until a verified, relevant proof exists.</p>
    </div>
  )
}
