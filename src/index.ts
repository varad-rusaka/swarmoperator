import { loadConfig } from "./config.js";
import { log } from "./logger.js";
import { CommunitySignalWorker } from "./worker.js";

const config = loadConfig();
const worker = new CommunitySignalWorker(config);
const runOnceMode = process.argv.includes("--once");

let running = false;

const guardedRun = async (): Promise<void> => {
  if (running) {
    log.warn("Previous run is still active; skipping this tick.");
    return;
  }

  running = true;
  try {
    const stats = await worker.runOnce();
    log.info("Run completed", stats);
  } catch (error) {
    log.error("Run failed", error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
};

await guardedRun();

if (runOnceMode) {
  process.exit(0);
}

log.info(`Scheduler active every ${config.scheduler.intervalMs / 1000} seconds.`);
setInterval(() => {
  void guardedRun();
}, config.scheduler.intervalMs);
