import type { AppConfig } from "./config.js";
import type { RedditPost, SearchQuery } from "./types.js";

type RedditListingChild = {
  kind: string;
  data: {
    id?: string;
    name?: string;
    subreddit?: string;
    author?: string;
    title?: string;
    selftext?: string;
    url?: string;
    permalink?: string;
    score?: number;
    num_comments?: number;
    created_utc?: number;
    over_18?: boolean;
  };
};

type RedditListingResponse = {
  data?: {
    children?: RedditListingChild[];
  };
};

type TokenResponse = {
  access_token?: string;
  expires_in?: number;
  error?: string;
  message?: string;
};

export class RedditClient {
  private accessToken: string | null = null;
  private tokenExpiresAt = 0;

  constructor(private readonly config: AppConfig["reddit"]) {}

  async search(query: SearchQuery): Promise<RedditPost[]> {
    const token = await this.getAccessToken();
    const path = query.subreddit
      ? `/r/${encodeURIComponent(query.subreddit)}/search`
      : "/search";
    const params = new URLSearchParams({
      q: query.query,
      sort: query.sort,
      t: query.timeWindow,
      limit: String(this.config.searchLimit),
      type: "link",
      raw_json: "1"
    });

    if (query.subreddit) {
      params.set("restrict_sr", "true");
    }

    const response = await fetch(`https://oauth.reddit.com${path}?${params.toString()}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "User-Agent": this.config.userAgent
      }
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Reddit search failed (${response.status}): ${body.slice(0, 300)}`);
    }

    const payload = (await response.json()) as RedditListingResponse;
    return (payload.data?.children ?? [])
      .filter((child) => child.kind === "t3")
      .map((child) => this.mapPost(child))
      .filter((post): post is RedditPost => post !== null);
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now();
    if (this.accessToken && now < this.tokenExpiresAt - 30_000) {
      return this.accessToken;
    }

    const body = new URLSearchParams();
    if (this.config.refreshToken) {
      body.set("grant_type", "refresh_token");
      body.set("refresh_token", this.config.refreshToken);
    } else {
      body.set("grant_type", "password");
      body.set("username", this.config.username ?? "");
      body.set("password", this.config.password ?? "");
    }

    const credentials = Buffer.from(
      `${this.config.clientId}:${this.config.clientSecret}`,
      "utf8"
    ).toString("base64");

    const response = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": this.config.userAgent
      },
      body
    });

    const payload = (await response.json()) as TokenResponse;
    if (!response.ok || !payload.access_token) {
      throw new Error(
        `Reddit OAuth failed (${response.status}): ${payload.error ?? payload.message ?? "unknown error"}`
      );
    }

    this.accessToken = payload.access_token;
    this.tokenExpiresAt = now + (payload.expires_in ?? 3600) * 1000;
    return this.accessToken;
  }

  private mapPost(child: RedditListingChild): RedditPost | null {
    const data = child.data;
    if (!data.id || !data.name || !data.title || !data.subreddit || !data.permalink) {
      return null;
    }

    return {
      id: data.id,
      fullname: data.name,
      subreddit: data.subreddit,
      author: data.author ?? null,
      title: data.title,
      selftext: data.selftext ?? "",
      url: data.url ?? null,
      permalink: `https://www.reddit.com${data.permalink}`,
      score: data.score ?? null,
      commentCount: data.num_comments ?? null,
      createdUtc: data.created_utc ?? null,
      over18: data.over_18 ?? false
    };
  }
}
