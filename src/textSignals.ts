import type { RedditPost, SearchQuery } from "./types.js";

const HASHTAG_REGEX = /(^|\s)(#[A-Za-z][A-Za-z0-9_]{1,50})\b/g;

const unique = (items: string[]): string[] => {
  return [...new Set(items.map((item) => item.trim()).filter(Boolean))];
};

const normalizeTerm = (term: string): string => term.toLowerCase().replace(/\s+/g, " ").trim();

export type PostSignals = {
  hashtags: string[];
  matchedTerms: string[];
};

export const mergeTerms = (...groups: string[][]): string[] => {
  return unique(groups.flat().map(normalizeTerm));
};

export const extractHashtags = (...texts: Array<string | null | undefined>): string[] => {
  const tags: string[] = [];

  for (const text of texts) {
    if (!text) {
      continue;
    }

    for (const match of text.matchAll(HASHTAG_REGEX)) {
      const tag = match[2];
      if (tag) {
        tags.push(tag.toLowerCase());
      }
    }
  }

  return unique(tags);
};

export const extractPostSignals = (
  post: RedditPost,
  query: SearchQuery,
  orgKeywords: string[]
): PostSignals => {
  const searchableText = normalizeTerm(`${post.title} ${post.selftext} ${query.query}`);
  const matchedKeywords = orgKeywords.filter((keyword) => searchableText.includes(normalizeTerm(keyword)));
  const queryTerms = query.query
    .split(/\s+/)
    .map((term) => term.replace(/["'()+\-]/g, ""))
    .filter((term) => term.length > 2);

  return {
    hashtags: extractHashtags(post.title, post.selftext, query.query),
    matchedTerms: mergeTerms(matchedKeywords, queryTerms)
  };
};
