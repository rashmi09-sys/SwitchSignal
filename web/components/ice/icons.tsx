// Thin geometric line icons and small state illustrations for the Ice Edition.
// Company marks are illustrative placeholders, never official logos.
import { cn } from '@/lib/utils'

const TOPIC_PATHS: Record<string, string> = {
  areas: 'M12 22Q4 14 4 9A8 8 0 1 1 20 9Q20 14 12 22ZM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  repairs: 'M21 5l-5 5-3-3 5-5Q9 1 10 11L3 18q-2 4 3 3l7-7Q23 15 21 5Z',
  military: 'M12 2l9 4v5q0 6-9 11Q3 17 3 11V6ZM8 10l4 4 4-4',
  office: 'M2 21h20M5 21V3h10v18M15 10h5v11M8 7h4m-4 4h4m-4 4h4',
  hours: 'M3 5h18v16H3ZM3 10h18M7 3v4m10-4v4M8 15l3 3 5-5',
  fees: 'M5 20L19 4M9 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0M21 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  question: 'M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.5V14M12 18h.01M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
}

/** Topic for a saved caller question, chosen from its wording. Falls back to a generic question mark. */
export function topicOf(question: string): { key: string; label: string } {
  const rules: Array<[RegExp, string, string]> = [
    [/areas?.*serve|serve|area/i, 'areas', 'Areas'],
    [/repair/i, 'repairs', 'Repairs'],
    [/military|pcs/i, 'military', 'Military'],
    [/office/i, 'office', 'Office'],
    [/weekend|hours|open/i, 'hours', 'Hours'],
    [/commission|fee|rate|price|cost/i, 'fees', 'Fees'],
  ]
  const r = rules.find(([re]) => re.test(question))
  return r ? { key: r[1], label: r[2] } : { key: 'question', label: 'Question' }
}

export function TopicIcon({ topic, className }: { topic: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className={cn('size-[21px]', className)} aria-hidden="true">
      <path d={TOPIC_PATHS[topic] ?? TOPIC_PATHS.question} />
    </svg>
  )
}

const MARKS = [
  <path key="0" d="M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4" />,
  <path key="1" d="M2 15L10 3l4 6M4 19h17L14 8l-7 11" />,
  <path key="2" d="M12 1v22M1 12h22M4 4l16 16M4 20L20 4M8 2l8 20M2 8l20 8M16 2L8 22M2 16L22 8" />,
  <g key="3"><circle cx="12" cy="12" r="9" /><ellipse cx="12" cy="12" rx="4" ry="9" transform="rotate(35 12 12)" /></g>,
  <path key="4" d="M2 5l9 15L22 4M7 4l5 9 6-9" />,
  <path key="5" d="M4 12h4l2-6 4 12 2-6h4" />,
  <g key="6"><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M9 4v16M15 4v16" /></g>,
  <g key="7"><path d="M12 3l8 5v8l-8 5-8-5V8Z" /><path d="M12 3v18" /></g>,
]

/** A monochrome geometric placeholder mark. Not the company's logo; the title says so. */
export function CompanyMark({ index, color, size = 39, name }: { index: number; color: string; size?: number; name: string }) {
  return (
    <span
      title={`${name}: illustrative mark, not the company's logo`}
      className="inline-grid shrink-0 place-items-center text-white shadow-[inset_0_0_0_1px_#ffffff33]"
      style={{ width: size, height: size, borderRadius: size * 0.3, background: `linear-gradient(135deg,#ffffff28,transparent), ${color}` }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" style={{ width: size * 0.62, height: size * 0.62 }} aria-hidden="true">
        {MARKS[index % MARKS.length]}
      </svg>
    </span>
  )
}

type Art = 'researching' | 'signals' | 'verified' | 'insufficient' | 'rejected' | 'empty' | 'complete' | 'no-intent' | 'outreach' | 'credits'

/** Small state illustrations in the waveform language: thin blue lines, dots, one ice highlight. */
export function Illustration({ kind, className }: { kind: Art; className?: string }) {
  const wave = 'M4 40 C 18 40, 22 22, 34 22 S 50 52, 62 40 S 82 28, 96 40'
  const base = (
    <>
      <defs>
        <pattern id={`d-${kind}`} width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".7" fill="#b9d6ef" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="100" height="64" rx="12" fill={`url(#d-${kind})`} opacity=".7" />
    </>
  )
  const body: Record<Art, React.ReactNode> = {
    researching: (<><path d={wave} stroke="#189bff" strokeWidth="1.6" /><circle cx="50" cy="32" r="12" fill="#fff" stroke="#06142f" strokeWidth="1.6" /><path d="M59 41l8 8" stroke="#06142f" strokeWidth="2" strokeLinecap="round" /></>),
    signals: (<><path d={wave} stroke="#189bff" strokeWidth="1.6" /><path d="M4 46 C 20 46, 26 34, 38 34 S 58 54, 70 46 S 86 38, 96 46" stroke="#73cfff" strokeWidth="1.2" /><circle cx="34" cy="22" r="3.5" fill="#06142f" /><circle cx="62" cy="40" r="3.5" fill="#189bff" /></>),
    verified: (<><path d={wave} stroke="#c7edff" strokeWidth="1.4" /><circle cx="50" cy="32" r="15" fill="#eff8ff" stroke="#189bff" strokeWidth="1.6" /><path d="M43 32l5 5 9-10" stroke="#06142f" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" /></>),
    insufficient: (<><path d="M4 40 C 18 40, 22 22, 34 22" stroke="#189bff" strokeWidth="1.6" /><path d="M34 22 S 50 52, 62 40" stroke="#9ab4cf" strokeWidth="1.4" strokeDasharray="3 4" /><circle cx="68" cy="34" r="12" fill="#fff6e0" stroke="#d39a3a" strokeWidth="1.5" /><path d="M68 28v7M68 39v.5" stroke="#8a5a0a" strokeWidth="2" strokeLinecap="round" /></>),
    rejected: (<><path d={wave} stroke="#c9d8e8" strokeWidth="1.4" /><circle cx="50" cy="32" r="14" fill="#fff" stroke="#8a9bb3" strokeWidth="1.6" /><path d="M42 32h16" stroke="#536986" strokeWidth="2" strokeLinecap="round" /></>),
    empty: (<><rect x="26" y="16" width="48" height="32" rx="6" fill="#fff" stroke="#9ab4cf" strokeWidth="1.4" /><path d="M34 26h32M34 33h22M34 40h14" stroke="#c7d9eb" strokeWidth="1.6" strokeLinecap="round" /></>),
    complete: (<><path d={wave} stroke="#189bff" strokeWidth="1.6" /><circle cx="96" cy="40" r="4" fill="#06142f" /><circle cx="4" cy="40" r="4" fill="#c7edff" stroke="#189bff" /></>),
    'no-intent': (<><path d="M4 36h92" stroke="#9ab4cf" strokeWidth="1.4" /><path d="M30 36c4-10 8-10 10 0" stroke="#c7d9eb" strokeWidth="1.4" fill="none" /><circle cx="70" cy="36" r="10" fill="#fff" stroke="#8a9bb3" strokeWidth="1.4" /><path d="M66 36h8" stroke="#536986" strokeWidth="1.8" strokeLinecap="round" /></>),
    outreach: (<><path d={wave} stroke="#c7edff" strokeWidth="1.4" /><rect x="32" y="18" width="36" height="26" rx="4" fill="#fff" stroke="#06142f" strokeWidth="1.6" /><path d="M32 22l18 12 18-12" stroke="#189bff" strokeWidth="1.6" fill="none" /></>),
    credits: (<><path d={wave} stroke="#c7edff" strokeWidth="1.4" /><ellipse cx="50" cy="26" rx="14" ry="5" fill="#eff8ff" stroke="#189bff" strokeWidth="1.5" /><path d="M36 26v10c0 3 6 5 14 5s14-2 14-5V26" stroke="#06142f" strokeWidth="1.5" fill="none" /></>),
  }
  return (
    <svg viewBox="0 0 100 64" fill="none" className={cn('h-16 w-[100px]', className)} aria-hidden="true">
      {base}
      {body[kind]}
    </svg>
  )
}
