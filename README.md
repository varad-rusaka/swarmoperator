# Rusaka Community Signal

This is a compliant Reddit listening and reply-drafting worker for technical marketing. It searches Reddit for relevant problems, uses OpenAI to decide whether the thread is a good fit, drafts a helpful transparent reply, and saves the opportunity plus draft in Supabase for a human to review.

It does not auto-comment, farm karma, hide affiliation, or try to make generated text look human. That boundary is intentional.

Rusaka's starting positioning is AI consulting, automation, software engineering, and product engineering. The `.env.example` file includes starter keywords and Reddit searches based on that public positioning.

## Setup

1. Create the Supabase tables from [supabase/migrations/001_community_signal.sql](./supabase/migrations/001_community_signal.sql).
2. Copy `.env.example` to `.env` and fill in your keys.
3. Install dependencies:

```powershell
npm install
```

4. Run one scan:

```powershell
npm run once
```

5. Run the two-minute scheduler:

```powershell
npm run dev
```

## What You Need To Provide

- `OPENAI_API_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- Reddit OAuth app credentials: `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`, and preferably `REDDIT_REFRESH_TOKEN`
- If you do not have a refresh token yet: `REDDIT_USERNAME` and `REDDIT_PASSWORD` for a Reddit script app
- `REDDIT_USER_AGENT` with your app name and Reddit username
- `ORG_DESCRIPTION`, `ORG_KEYWORDS`, `ORG_LINKS`, and `SEARCH_QUERIES`

## Review Queue

Drafts are saved in `reply_drafts` with `status = 'pending_review'`. A teammate should review, edit, and manually post only when the reply is relevant, useful, transparent about affiliation, and allowed by the target subreddit rules.

After a teammate manually posts a reviewed reply, record it back into Supabase:

```powershell
npm run record-comment -- --opportunity-id=<opportunity-id> --draft-id=<draft-id> --url=<reddit-comment-url> --body="The exact comment that was posted" --posted-by=<reviewer>
```

Manual comments are saved in `manual_comment_records`, including any hashtags found in the comment body or passed through `--hashtags`.
