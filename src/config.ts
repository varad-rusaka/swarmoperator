import "dotenv/config";

export type SearchSeed = {
  query: string;
  subreddit: string | null;
  sort: string;
  timeWindow: string;
};

export type AppConfig = {
  openai: {
    apiKey: string;
    model: string;
  };
  supabase: {
    url: string;
    serviceRoleKey: string;
  };
  reddit: {
    clientId: string;
    clientSecret: string;
    refreshToken?: string;
    username?: string;
    password?: string;
    userAgent: string;
    searchLimit: number;
  };
  org: {
    name: string;
    description: string;
    keywords: string[];
    links: string[];
    disclosure: string;
  };
  scheduler: {
    intervalMs: number;
  };
  searchSeeds: SearchSeed[];
};

const required = (name: string): string => {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
};

const optional = (name: string): string | undefined => {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
};

const csv = (name: string, fallback = ""): string[] => {
  const raw = process.env[name] ?? fallback;
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

const intEnv = (name: string, fallback: number, min: number, max: number): number => {
  const raw = process.env[name];
  const parsed = raw ? Number.parseInt(raw, 10) : fallback;
  if (Number.isNaN(parsed)) {
    return fallback;
  }
  return Math.min(Math.max(parsed, min), max);
};

const buildSearchSeeds = (): SearchSeed[] => {
  const queries = csv("SEARCH_QUERIES");
  const subreddits = csv("SEARCH_SUBREDDITS");
  const sort = optional("SEARCH_SORT") ?? "new";
  const timeWindow = optional("SEARCH_TIME_WINDOW") ?? "day";

  if (queries.length === 0) {
    return [];
  }

  if (subreddits.length === 0) {
    return queries.map((query) => ({
      query,
      subreddit: null,
      sort,
      timeWindow
    }));
  }

  return queries.flatMap((query) =>
    subreddits.map((subreddit) => ({
      query,
      subreddit,
      sort,
      timeWindow
    }))
  );
};

export const loadSupabaseConfig = (): AppConfig["supabase"] => ({
  url: required("SUPABASE_URL"),
  serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY")
});

export const loadConfig = (): AppConfig => {
  const refreshToken = optional("REDDIT_REFRESH_TOKEN");
  const username = optional("REDDIT_USERNAME");
  const password = optional("REDDIT_PASSWORD");

  if (!refreshToken && (!username || !password)) {
    throw new Error(
      "Missing Reddit auth. Provide REDDIT_REFRESH_TOKEN or both REDDIT_USERNAME and REDDIT_PASSWORD."
    );
  }

  const orgName = optional("ORG_NAME") ?? "Rusaka";

  return {
    openai: {
      apiKey: required("OPENAI_API_KEY"),
      model: optional("OPENAI_MODEL") ?? "gpt-5.5"
    },
    supabase: loadSupabaseConfig(),
    reddit: {
      clientId: required("REDDIT_CLIENT_ID"),
      clientSecret: required("REDDIT_CLIENT_SECRET"),
      refreshToken,
      username,
      password,
      userAgent: required("REDDIT_USER_AGENT"),
      searchLimit: intEnv("SEARCH_LIMIT", 10, 1, 25)
    },
    org: {
      name: orgName,
      description: required("ORG_DESCRIPTION"),
      keywords: csv("ORG_KEYWORDS"),
      links: csv("ORG_LINKS"),
      disclosure: optional("ORG_DISCLOSURE") ?? `I work with ${orgName}.`
    },
    scheduler: {
      intervalMs: intEnv("SCHEDULER_INTERVAL_MS", 120_000, 120_000, 3_600_000)
    },
    searchSeeds: buildSearchSeeds()
  };
};
