import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StoredRun, RunSummary } from "./types";

const RUNS_DIR = path.join(process.env.STUDIO_DATA_DIR || path.join(process.cwd(), "data"), "runs");

/** UUIDs only — guards `getRun` against path traversal. */
const RUN_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newRunId(): string {
  return randomUUID();
}

export function isValidRunId(id: string): boolean {
  return RUN_ID_RE.test(id);
}

/**
 * Persist a paused or finished run to `data/runs/<id>.json`, writing to a temp file first
 * and renaming into place so a reader never sees a half-written file. Throws on
 * failure — callers decide whether that's fatal (it isn't: the run still ran).
 */
export async function saveRun(result: StoredRun): Promise<void> {
  await mkdir(RUNS_DIR, { recursive: true });
  if (!isValidRunId(result.runId)) throw new Error("Invalid run id");
  const finalPath = path.join(RUNS_DIR, `${result.runId}.json`);
  const tmpPath = `${finalPath}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmpPath, JSON.stringify(result, null, 2), { mode: 0o600, flag: "wx" });
    await rename(tmpPath, finalPath);
  } finally {
    await rm(tmpPath, { force: true });
  }
}

/** Returns run summaries, newest first. Missing dir / corrupt files are skipped. */
export async function listRuns(limit?: number): Promise<RunSummary[]> {
  let files: string[];
  try {
    files = await readdir(RUNS_DIR);
  } catch {
    return [];
  }

  const summaries: RunSummary[] = [];
  for (const file of files) {
    if (!file.endsWith(".json")) continue;
    try {
      const raw = await readFile(path.join(RUNS_DIR, file), "utf8");
      const result = JSON.parse(raw) as StoredRun;
      summaries.push(summarizeRun(result));
    } catch {
      // Skip unreadable / corrupt run files rather than failing the whole list.
    }
  }

  summaries.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return typeof limit === "number" ? summaries.slice(0, limit) : summaries;
}

/** Loads a full run by id, or null if the id is invalid / not found. */
export async function getRun(id: string): Promise<StoredRun | null> {
  if (!isValidRunId(id)) return null;
  try {
    const raw = await readFile(path.join(RUNS_DIR, `${id}.json`), "utf8");
    return JSON.parse(raw) as StoredRun;
  } catch {
    return null;
  }
}

export function summarizeRun(result: StoredRun): RunSummary {
  const design = result.designV2 ?? result.designV1;
  return {
    runId: result.runId,
    parentRunId: result.parentRunId,
    requestCount: result.usage?.length,
    title: design?.metadata.title ?? result.request.brief.slice(0, 36),
    tagline: design?.metadata.tagline ?? "",
    status: result.status,
    brief: result.request.brief,
    minPlayers: design?.audience.minPlayers ?? 0,
    maxPlayers: design?.audience.maxPlayers ?? 0,
    estimatedMinutes: design?.audience.estimatedMinutes ?? 0,
    complexity: design?.audience.complexity ?? "light",
    score: result.validation?.score ?? 0,
    createdAt: "updatedAt" in result ? result.updatedAt : (result.completedAt ?? result.createdAt),
  };
}
