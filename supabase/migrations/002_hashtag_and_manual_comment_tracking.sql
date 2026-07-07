alter table reddit_opportunities
  add column if not exists hashtags text[] not null default '{}';

create index if not exists reddit_opportunities_hashtags_idx
  on reddit_opportunities using gin (hashtags);

create table if not exists manual_comment_records (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references reddit_opportunities(id) on delete cascade,
  draft_id uuid references reply_drafts(id) on delete set null,
  reddit_comment_url text not null,
  reddit_comment_fullname text,
  body text not null,
  posted_by text,
  posted_at timestamptz not null default now(),
  hashtags text[] not null default '{}',
  status text not null default 'posted',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists manual_comment_records_opportunity_idx
  on manual_comment_records (opportunity_id, posted_at desc);
