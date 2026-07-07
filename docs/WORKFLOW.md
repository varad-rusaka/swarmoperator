# Community Signal Workflow

## Intent

Build recognition for Rusaka through useful technical community participation, not through karma farming or mass promotion.

The worker finds Reddit posts that look related to Rusaka's technical marketing themes, scores them, creates a review-only draft response, and stores the full audit trail in Supabase.

Rusaka's public site positions the company around AI consulting, automation, software engineering, and product engineering. The initial query set should focus on people asking for help with AI implementation, workflow automation, MVP/product buildouts, and technical operating problems.

## Platform Boundary

This project intentionally avoids automatic posting. Reddit's own policy says repeated or unsolicited mass engagement is spam, including repeated actions for rapidly gaining karma and bots that continuously promote products or services. The safe workflow is:

1. Listen for relevant public posts through Reddit OAuth.
2. Draft helpful responses with clear affiliation.
3. Store the opportunity and draft.
4. Let a human review subreddit rules and decide whether to post manually.

## Data Flow

1. Scheduler starts every two minutes.
2. Queries load from `reddit_search_queries`; if none are enabled, the worker uses `SEARCH_QUERIES` from the environment.
3. Reddit search runs with OAuth and the configured query, subreddit, sort, time window, and limit.
4. Existing opportunities are skipped to avoid re-drafting the same thread.
5. OpenAI evaluates each new post for relevance and creates a concise draft only when the post is a real fit.
6. Supabase stores:
   - the search run in `scheduler_runs`
   - the source thread metadata in `reddit_opportunities`
   - hashtags and topic terms found in the post/query
   - the suggested reply in `reply_drafts`
   - any manually posted follow-up in `manual_comment_records`

## Response Rules

Drafts should:

- solve or clarify the user's problem before mentioning Rusaka
- include affiliation when Rusaka is mentioned
- use at most one organisation link, and only when directly useful
- avoid hype, keyword stuffing, hashtags, and repeated boilerplate
- stay under 120 words by default
- be skipped when the post is off-topic, sensitive, or likely against subreddit rules

## Human Review Loop

The worker stops at `pending_review`. A human reviewer should:

1. Open the Reddit permalink.
2. Check subreddit rules, the thread tone, and whether a brand mention would be welcome.
3. Edit the draft so it is specific to the post.
4. Post manually only when the response is useful without the link.
5. Record the posted comment URL and body with `npm run record-comment`.

## Environment

Required:

- `OPENAI_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `REDDIT_CLIENT_ID`
- `REDDIT_CLIENT_SECRET`
- `REDDIT_USER_AGENT`

One Reddit auth path is required:

- Preferred: `REDDIT_REFRESH_TOKEN`
- Fallback for script apps: `REDDIT_USERNAME` and `REDDIT_PASSWORD`

Organisation/search context:

- `ORG_NAME`
- `ORG_DESCRIPTION`
- `ORG_KEYWORDS`
- `ORG_LINKS`
- `ORG_DISCLOSURE`
- `SEARCH_QUERIES`
- `SEARCH_SUBREDDITS`
- `SEARCH_SORT`
- `SEARCH_TIME_WINDOW`
- `SEARCH_LIMIT`
- `SCHEDULER_INTERVAL_MS`

## Supabase Review Queries

Pending drafts:

```sql
select
  rd.id,
  ro.subreddit,
  ro.title,
  ro.permalink,
  ro.relevance_score,
  rd.draft_text,
  rd.status,
  rd.created_at
from reply_drafts rd
join reddit_opportunities ro on ro.id = rd.opportunity_id
where rd.status = 'pending_review'
order by rd.created_at desc;
```

Mark a draft reviewed:

```sql
update reply_drafts
set status = 'approved_manual_post'
where id = '<draft-id>';
```

Manually posted comments:

```sql
select
  mcr.id,
  ro.subreddit,
  ro.title,
  mcr.reddit_comment_url,
  mcr.body,
  mcr.hashtags,
  mcr.posted_at
from manual_comment_records mcr
join reddit_opportunities ro on ro.id = mcr.opportunity_id
order by mcr.posted_at desc;
```

## Future Safe Extensions

- Add a small internal dashboard for reviewing drafts.
- Add subreddit allowlists and per-subreddit posting guidelines.
- Add analytics for which topics produce useful conversations.
- Add per-subreddit outcome reporting from `manual_comment_records`.

Do not add an automatic Reddit comment publisher unless the workflow has explicit platform permission, opt-in community rules, strict rate limits, and human approval before every post.
