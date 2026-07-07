import { loadSupabaseConfig } from "./config.js";
import { log } from "./logger.js";
import { SupabaseStore } from "./supabaseStore.js";
import { extractHashtags } from "./textSignals.js";

const usage = `Usage:
npm run record-comment -- --opportunity-id=<uuid> --url=<reddit-comment-url> --body="posted comment text"

Optional:
  --draft-id=<uuid>
  --comment-fullname=t1_xxxxx
  --posted-by=<name-or-handle>
  --hashtags="#ai,#automation"`;

const args = new Map<string, string>();

for (const arg of process.argv.slice(2)) {
  if (!arg.startsWith("--")) {
    continue;
  }

  const equalsAt = arg.indexOf("=");
  if (equalsAt === -1) {
    args.set(arg.slice(2), "true");
    continue;
  }

  args.set(arg.slice(2, equalsAt), arg.slice(equalsAt + 1));
}

const requiredArg = (name: string): string => {
  const value = args.get(name)?.trim();
  if (!value) {
    throw new Error(`Missing --${name}`);
  }
  return value;
};

try {
  const store = new SupabaseStore(loadSupabaseConfig());
  const body = requiredArg("body");
  const explicitTags = (args.get("hashtags") ?? "")
    .split(",")
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);

  await store.recordManualComment({
    opportunityId: requiredArg("opportunity-id"),
    draftId: args.get("draft-id"),
    redditCommentUrl: requiredArg("url"),
    redditCommentFullname: args.get("comment-fullname"),
    body,
    postedBy: args.get("posted-by"),
    hashtags: [...new Set([...extractHashtags(body), ...explicitTags])]
  });

  log.info("Manual Reddit comment recorded in Supabase.");
} catch (error) {
  log.error(error instanceof Error ? error.message : String(error));
  console.error(usage);
  process.exit(1);
}
