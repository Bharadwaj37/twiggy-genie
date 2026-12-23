/**
 * Load local .env files for development convenience.
 *
 * Variables already present in the host environment (Render, Docker, shell)
 * always win: Node's loadEnvFile never overwrites existing process.env values.
 * Files are gitignored and optional, so production is unaffected.
 */
import fs from "node:fs";
import path from "node:path";

const candidates = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "server/.env"),
  path.resolve(process.cwd(), "../.env"),
];

const loadEnvFile = (
  process as NodeJS.Process & { loadEnvFile?: (file: string) => void }
).loadEnvFile;

if (typeof loadEnvFile === "function") {
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) loadEnvFile.call(process, file);
    } catch {
      // Ignore unreadable or malformed .env files; env vars remain optional.
    }
  }
}
