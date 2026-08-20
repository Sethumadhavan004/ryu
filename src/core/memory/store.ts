import { mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

// All memory lives as human-readable JSON under data/memory/ — inspectable
// and diffable while the evaluator is being tuned. Migrate to SQLite only if
// scale ever demands it (it currently doesn't, by design).

const MEMORY_DIR = join(process.cwd(), "data", "memory");
export const SESSIONS_DIR = join(MEMORY_DIR, "sessions");
export const REPORTS_DIR = join(MEMORY_DIR, "reports");
export const LTM_FILE = join(MEMORY_DIR, "ltm.json");

export function writeJson(path: string, value: unknown): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2), "utf8");
}

export function readJson<T>(path: string): T | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as T;
  } catch {
    return null;
  }
}

/** JSON file names (without extension) in a directory, newest first. */
export function listJsonIds(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => name.slice(0, -".json".length))
    .sort()
    .reverse();
}
