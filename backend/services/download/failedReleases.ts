import { db } from "../../config/db-sqlite.ts";

// Usenet releases whose download failed as a whole (NZBGet FAILURE/HEALTH, a
// DELETED NZB, a download with no audio). A job's own denied sources only stop that
// job, so every other track of the album picked the same broken release again
// and spent an indexer grab on it each time. A release is retried after
// RETRY_AFTER_MS, in case its fault was ours.
const RETRY_AFTER_MS = 30 * 24 * 60 * 60 * 1000;

db.exec(`
  CREATE TABLE IF NOT EXISTS failed_releases (
    source TEXT NOT NULL,
    release_key TEXT NOT NULL,
    failed_at INTEGER NOT NULL,
    PRIMARY KEY (source, release_key)
  ) WITHOUT ROWID;
`);

const upsert = db.prepare<[string, string, number]>(
  `INSERT INTO failed_releases (source, release_key, failed_at) VALUES (?, ?, ?)
   ON CONFLICT (source, release_key) DO UPDATE SET failed_at = excluded.failed_at`,
);
const recent = db
  .prepare<[string, number], string>(
    "SELECT release_key FROM failed_releases WHERE source = ? AND failed_at > ?",
  )
  .pluck();

export function recordFailedRelease(source: string, key: string, now = Date.now()) {
  const safeKey = key.trim().toLowerCase();
  if (source && safeKey) upsert.run(source, safeKey, now);
}

export function failedReleases(source: string, now = Date.now()): string[] {
  return recent.all(source, now - RETRY_AFTER_MS);
}
