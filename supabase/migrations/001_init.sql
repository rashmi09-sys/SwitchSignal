-- SwitchSignal schema for Supabase Postgres. STATUS: written, not yet applied or wired to a Store adapter.
-- Mirrors src/types/index.ts. Large nested objects stay JSONB so the engine contract can evolve.

create table if not exists prospects (
  id text primary key,
  domain text not null unique,
  website text not null,
  name text,
  discovery_source text not null,
  discovered_at timestamptz not null,
  listing_rank int
);

create table if not exists opportunities (
  id text primary key,
  prospect_id text not null references prospects(id),
  state text not null check (state in ('DISCOVERED','RESEARCHING','RECIPE_SELECTED','PROOF_RUNNING','VERIFIED','PARTIAL','REJECTED','INSUFFICIENT_EVIDENCE','READY_FOR_REVIEW','ERROR')),
  history jsonb not null default '[]',
  research jsonb,
  selection jsonb,
  proof jsonb,
  signals jsonb not null default '[]',
  rejection jsonb,
  outreach jsonb,
  score jsonb,
  explanation jsonb,
  proof_page_token text,
  updated_at timestamptz not null default now()
);
create index if not exists opportunities_state_idx on opportunities(state);

create table if not exists proof_pages (
  token text primary key check (length(token) >= 32),
  opportunity_id text not null references opportunities(id),
  status text not null check (status in ('draft','approved','revoked')),
  approved_by text,
  approved_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null,
  content jsonb not null,
  constraint approved_needs_approver check (status <> 'approved' or approved_by is not null)
);

create table if not exists queue_entries (
  prospect_id text primary key references prospects(id),
  status text not null check (status in ('pending','done','skipped','error')),
  opportunity_id text references opportunities(id),
  note text,
  position serial
);

create table if not exists credit_events (
  id bigserial primary key,
  run_id text not null,
  prospect_id text,
  method text not null,
  endpoint text not null,
  requested_at timestamptz not null,
  duration_ms int not null,
  status text not null,
  actual_credits numeric,          -- null = Olostep did not report. Never coerce to 0.
  estimated_credits numeric,
  estimate_basis text not null,
  retry_count int not null,
  cache text not null,
  error_class text,
  request_id text
);
create index if not exists credit_events_prospect_idx on credit_events(prospect_id);

-- Public reads only see approved proof pages. Everything else is server-side with the service role.
alter table proof_pages enable row level security;
create policy "approved proof pages are readable" on proof_pages for select using (status = 'approved');
alter table opportunities enable row level security;
alter table prospects enable row level security;
alter table queue_entries enable row level security;
alter table credit_events enable row level security;
