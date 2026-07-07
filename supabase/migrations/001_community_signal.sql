create extension if not exists pgcrypto;

create table if not exists reddit_search_queries (
  id uuid primary key default gen_random_uuid(),
  query text not null,
  subreddit text not null default '',
  enabled boolean not null default true,
  sort text not null default 'new',
  time_window text not null default 'day',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (query, subreddit)
);

create table if not exists reddit_opportunities (
  id uuid primary key default gen_random_uuid(),
  reddit_fullname text not null unique,
  reddit_id text not null,
  kind text not null default 'post',
  subreddit text not null,
  author text,
  title text not null,
  body_excerpt text,
  url text,
  permalink text not null,
  source_query text not null,
  hashtags text[] not null default '{}',
  matched_terms text[] not null default '{}',
  reddit_score integer,
  reddit_comment_count integer,
  reddit_created_at timestamptz,
  discovered_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  relevance_score numeric(4, 3),
  relevance_reason text,
  status text not null default 'monitoring',
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists reddit_opportunities_status_idx
  on reddit_opportunities (status, discovered_at desc);

create index if not exists reddit_opportunities_subreddit_idx
  on reddit_opportunities (subreddit, discovered_at desc);

create index if not exists reddit_opportunities_hashtags_idx
  on reddit_opportunities using gin (hashtags);

create table if not exists reply_drafts (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references reddit_opportunities(id) on delete cascade,
  draft_text text not null,
  disclosure text,
  tone_notes text[] not null default '{}',
  policy_flags text[] not null default '{}',
  helpfulness_score numeric(4, 3),
  status text not null default 'pending_review',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reply_drafts_status_idx
  on reply_drafts (status, created_at desc);

create table if not exists scheduler_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running',
  scanned_count integer not null default 0,
  drafted_count integer not null default 0,
  skipped_count integer not null default 0,
  error text
);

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
