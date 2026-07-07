import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import type { AppConfig } from "./config.js";
import type { DraftDecision, RedditPost, SearchQuery } from "./types.js";

const DraftDecisionSchema = z.object({
  relevant: z.boolean(),
  relevanceScore: z.number().min(0).max(1),
  reason: z.string(),
  matchedTerms: z.array(z.string()),
  suggestedAction: z.enum(["ignore", "draft_reply", "save_for_manual_research"]),
  draft: z.string(),
  disclosure: z.string(),
  toneNotes: z.array(z.string()),
  policyFlags: z.array(z.string()),
  helpfulnessScore: z.number().min(0).max(1)
});

export class DraftingService {
  private readonly client: OpenAI;

  constructor(private readonly config: AppConfig) {
    this.client = new OpenAI({
      apiKey: config.openai.apiKey
    });
  }

  async assessAndDraft(post: RedditPost, query: SearchQuery): Promise<DraftDecision> {
    const postBody = post.selftext.trim().slice(0, 1200);
    const orgLinks = this.config.org.links.length > 0 ? this.config.org.links.join(", ") : "No links provided";

    const response = await this.client.responses.parse({
      model: this.config.openai.model,
      reasoning: { effort: "low" },
      input: [
        {
          role: "system",
          content:
            "You are a review-queue assistant for ethical technical community engagement. Create drafts only for human review. Do not write spam, do not optimize for karma, do not hide affiliation, and do not imply you personally experienced something you did not. A good reply is specific, useful, concise, and transparent."
        },
        {
          role: "user",
          content: JSON.stringify(
            {
              outcome:
                "Decide whether this Reddit post is relevant to the organisation. If relevant, draft one helpful reply for a human teammate to review and manually post.",
              responseRules: [
                "Draft under 120 words.",
                "Solve or clarify the user's issue before mentioning the organisation.",
                "Use at most one organisation link, only if directly useful.",
                "Include the provided disclosure if the organisation is mentioned.",
                "Skip if the thread looks off-topic, sensitive, hostile, or likely to reject promotion.",
                "Do not add hashtags unless the original post already uses them naturally.",
                "No generic hype, no repeated boilerplate, no sales pitch."
              ],
              organisation: {
                name: this.config.org.name,
                description: this.config.org.description,
                keywords: this.config.org.keywords,
                links: orgLinks,
                disclosure: this.config.org.disclosure
              },
              search: query,
              redditPost: {
                title: post.title,
                bodyExcerpt: postBody,
                subreddit: post.subreddit,
                permalink: post.permalink,
                over18: post.over18,
                score: post.score,
                commentCount: post.commentCount
              }
            },
            null,
            2
          )
        }
      ],
      text: {
        format: zodTextFormat(DraftDecisionSchema, "draft_decision")
      }
    });

    return response.output_parsed as DraftDecision;
  }
}
