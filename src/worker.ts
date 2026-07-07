import type { AppConfig } from "./config.js";
import { DraftingService } from "./drafting.js";
import { log } from "./logger.js";
import { RedditClient } from "./redditClient.js";
import { SupabaseStore } from "./supabaseStore.js";
import { extractPostSignals } from "./textSignals.js";
import type { RunStats } from "./types.js";

export class CommunitySignalWorker {
  private readonly reddit: RedditClient;
  private readonly drafting: DraftingService;
  private readonly store: SupabaseStore;

  constructor(private readonly config: AppConfig) {
    this.reddit = new RedditClient(config.reddit);
    this.drafting = new DraftingService(config);
    this.store = new SupabaseStore(config.supabase);
  }

  async runOnce(): Promise<RunStats> {
    const stats: RunStats = {
      scannedCount: 0,
      draftedCount: 0,
      skippedCount: 0
    };
    const runId = await this.store.startRun();

    try {
      const queries = await this.store.loadSearchQueries(this.config.searchSeeds);
      if (queries.length === 0) {
        log.warn("No search queries configured. Add rows to reddit_search_queries or set SEARCH_QUERIES.");
      }

      for (const query of queries) {
        log.info("Searching Reddit", {
          query: query.query,
          subreddit: query.subreddit ?? "all",
          sort: query.sort,
          timeWindow: query.timeWindow
        });

        const posts = await this.reddit.search(query);
        stats.scannedCount += posts.length;

        for (const post of posts) {
          const existing = await this.store.findOpportunity(post.fullname);
          if (existing?.draftCount) {
            await this.store.touchOpportunity(existing.id);
            stats.skippedCount += 1;
            continue;
          }

          const decision = await this.drafting.assessAndDraft(post, query);
          const signals = extractPostSignals(post, query, this.config.org.keywords);
          const opportunityId = await this.store.saveOpportunity(post, query, decision, signals);

          if (decision.relevant && decision.suggestedAction === "draft_reply" && decision.draft.trim()) {
            await this.store.saveDraft(opportunityId, decision);
            stats.draftedCount += 1;
            log.info("Draft queued for review", {
              subreddit: post.subreddit,
              title: post.title,
              relevanceScore: decision.relevanceScore
            });
          } else {
            stats.skippedCount += 1;
          }
        }
      }

      await this.store.finishRun(runId, "completed", stats);
      return stats;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.store.finishRun(runId, "failed", stats, message);
      throw error;
    }
  }
}
