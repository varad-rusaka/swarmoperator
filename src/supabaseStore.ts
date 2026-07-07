import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig, SearchSeed } from "./config.js";
import type {
  DraftDecision,
  ExistingOpportunity,
  ManualCommentInput,
  RedditPost,
  RunStats,
  SearchQuery
} from "./types.js";
import type { PostSignals } from "./textSignals.js";
import { mergeTerms } from "./textSignals.js";

type QueryRow = {
  id: string;
  query: string;
  subreddit: string;
  sort: string;
  time_window: string;
};

type OpportunityRow = {
  id: string;
  status: string;
};

export class SupabaseStore {
  private readonly client: SupabaseClient;

  constructor(config: AppConfig["supabase"]) {
    this.client = createClient(config.url, config.serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false
      }
    });
  }

  async loadSearchQueries(seeds: SearchSeed[]): Promise<SearchQuery[]> {
    await this.seedSearchQueries(seeds);

    const { data, error } = await this.client
      .from("reddit_search_queries")
      .select("id, query, subreddit, sort, time_window")
      .eq("enabled", true)
      .order("created_at", { ascending: true });

    if (error) {
      throw new Error(`Could not load search queries: ${error.message}`);
    }

    return ((data ?? []) as QueryRow[]).map((row) => ({
      id: row.id,
      query: row.query,
      subreddit: row.subreddit || null,
      sort: row.sort,
      timeWindow: row.time_window
    }));
  }

  async findOpportunity(fullname: string): Promise<ExistingOpportunity | null> {
    const { data, error } = await this.client
      .from("reddit_opportunities")
      .select("id, status")
      .eq("reddit_fullname", fullname)
      .maybeSingle();

    if (error) {
      throw new Error(`Could not find opportunity: ${error.message}`);
    }

    if (!data) {
      return null;
    }

    const row = data as OpportunityRow;
    const { count, error: draftError } = await this.client
      .from("reply_drafts")
      .select("id", { count: "exact", head: true })
      .eq("opportunity_id", row.id);

    if (draftError) {
      throw new Error(`Could not count drafts: ${draftError.message}`);
    }

    return {
      id: row.id,
      status: row.status,
      draftCount: count ?? 0
    };
  }

  async touchOpportunity(id: string): Promise<void> {
    const { error } = await this.client
      .from("reddit_opportunities")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", id);

    if (error) {
      throw new Error(`Could not update opportunity timestamp: ${error.message}`);
    }
  }

  async saveOpportunity(
    post: RedditPost,
    query: SearchQuery,
    decision: DraftDecision,
    signals: PostSignals
  ): Promise<string> {
    const status =
      decision.suggestedAction === "draft_reply"
        ? "drafted"
        : decision.suggestedAction === "save_for_manual_research"
          ? "manual_research"
          : "ignored";

    const { data, error } = await this.client
      .from("reddit_opportunities")
      .upsert(
        {
          reddit_fullname: post.fullname,
          reddit_id: post.id,
          kind: "post",
          subreddit: post.subreddit,
          author: post.author,
          title: post.title,
          body_excerpt: post.selftext.trim().slice(0, 500) || null,
          url: post.url,
          permalink: post.permalink,
          source_query: query.query,
          hashtags: signals.hashtags,
          matched_terms: mergeTerms(decision.matchedTerms, signals.matchedTerms),
          reddit_score: post.score,
          reddit_comment_count: post.commentCount,
          reddit_created_at: post.createdUtc
            ? new Date(post.createdUtc * 1000).toISOString()
            : null,
          last_seen_at: new Date().toISOString(),
          relevance_score: decision.relevanceScore,
          relevance_reason: decision.reason,
          status,
          metadata: {
            query,
            over18: post.over18,
            searchSignals: signals,
            policyFlags: decision.policyFlags
          }
        },
        { onConflict: "reddit_fullname" }
      )
      .select("id")
      .single();

    if (error) {
      throw new Error(`Could not save opportunity: ${error.message}`);
    }

    return (data as { id: string }).id;
  }

  async saveDraft(opportunityId: string, decision: DraftDecision): Promise<void> {
    const { error } = await this.client.from("reply_drafts").insert({
      opportunity_id: opportunityId,
      draft_text: decision.draft,
      disclosure: decision.disclosure,
      tone_notes: decision.toneNotes,
      policy_flags: decision.policyFlags,
      helpfulness_score: decision.helpfulnessScore,
      status: "pending_review"
    });

    if (error) {
      throw new Error(`Could not save draft: ${error.message}`);
    }
  }

  async recordManualComment(input: ManualCommentInput): Promise<void> {
    const { error } = await this.client.from("manual_comment_records").insert({
      opportunity_id: input.opportunityId,
      draft_id: input.draftId ?? null,
      reddit_comment_url: input.redditCommentUrl,
      reddit_comment_fullname: input.redditCommentFullname ?? null,
      body: input.body,
      posted_by: input.postedBy ?? null,
      hashtags: input.hashtags,
      status: "posted"
    });

    if (error) {
      throw new Error(`Could not record manual comment: ${error.message}`);
    }
  }

  async startRun(): Promise<string> {
    const { data, error } = await this.client
      .from("scheduler_runs")
      .insert({ status: "running" })
      .select("id")
      .single();

    if (error) {
      throw new Error(`Could not start scheduler run: ${error.message}`);
    }

    return (data as { id: string }).id;
  }

  async finishRun(id: string, status: "completed" | "failed", stats: RunStats, errorText?: string): Promise<void> {
    const { error } = await this.client
      .from("scheduler_runs")
      .update({
        status,
        finished_at: new Date().toISOString(),
        scanned_count: stats.scannedCount,
        drafted_count: stats.draftedCount,
        skipped_count: stats.skippedCount,
        error: errorText ?? null
      })
      .eq("id", id);

    if (error) {
      throw new Error(`Could not finish scheduler run: ${error.message}`);
    }
  }

  private async seedSearchQueries(seeds: SearchSeed[]): Promise<void> {
    if (seeds.length === 0) {
      return;
    }

    const { error } = await this.client.from("reddit_search_queries").upsert(
      seeds.map((seed) => ({
        query: seed.query,
        subreddit: seed.subreddit ?? "",
        sort: seed.sort,
        time_window: seed.timeWindow,
        enabled: true,
        updated_at: new Date().toISOString()
      })),
      { onConflict: "query,subreddit" }
    );

    if (error) {
      throw new Error(`Could not seed search queries: ${error.message}`);
    }
  }
}
