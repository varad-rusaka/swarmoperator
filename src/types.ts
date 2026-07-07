export type RedditPost = {
  id: string;
  fullname: string;
  subreddit: string;
  author: string | null;
  title: string;
  selftext: string;
  url: string | null;
  permalink: string;
  score: number | null;
  commentCount: number | null;
  createdUtc: number | null;
  over18: boolean;
};

export type SearchQuery = {
  id?: string;
  query: string;
  subreddit: string | null;
  sort: string;
  timeWindow: string;
};

export type DraftDecision = {
  relevant: boolean;
  relevanceScore: number;
  reason: string;
  matchedTerms: string[];
  suggestedAction: "ignore" | "draft_reply" | "save_for_manual_research";
  draft: string;
  disclosure: string;
  toneNotes: string[];
  policyFlags: string[];
  helpfulnessScore: number;
};

export type ExistingOpportunity = {
  id: string;
  status: string;
  draftCount: number;
};

export type RunStats = {
  scannedCount: number;
  draftedCount: number;
  skippedCount: number;
};

export type ManualCommentInput = {
  opportunityId: string;
  draftId?: string;
  redditCommentUrl: string;
  redditCommentFullname?: string;
  body: string;
  postedBy?: string;
  hashtags: string[];
};
