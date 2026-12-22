import type { CommentEvent } from "../comments/comment-events.js";
import { createCommentLog, type CommentLog } from "../comments/create-comment-log.js";
import { MAX_LISTED_PREVIEWS, MAX_PROJECT_BYTES } from "../constants.js";
import { HttpError } from "../utils/http-error.js";
import type { SqlStorage } from "./runtime.js";

export const createCommentTable = (sql: SqlStorage): void => {
  sql.exec(`
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      preview TEXT NOT NULL,
      event TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS events_by_preview ON events (preview, id);
  `);
};

// Every preview of the project shares one table, so listing them is one query.
export const openCommentTable = (sql: SqlStorage, preview: string): CommentLog =>
  createCommentLog({
    getRevision: () =>
      sql
        .exec<{ revision: number }>(
          "SELECT COALESCE(MAX(id), 0) AS revision FROM events WHERE preview = ?",
          preview,
        )
        .one().revision,
    getSizeBytes: () =>
      sql
        .exec<{ size: number }>(
          "SELECT COALESCE(SUM(LENGTH(event)), 0) AS size FROM events WHERE preview = ?",
          preview,
        )
        .one().size,
    readEvents: () =>
      sql
        .exec<{ event: string }>("SELECT event FROM events WHERE preview = ? ORDER BY id", preview)
        .toArray()
        .map((row): CommentEvent => JSON.parse(row.event)),
    append: (event) => {
      if (sql.databaseSize > MAX_PROJECT_BYTES) {
        throw new HttpError(507, "This project has no room for more comments.");
      }
      sql.exec("INSERT INTO events (preview, event) VALUES (?, ?)", preview, JSON.stringify(event));
    },
  });

export const listPreviewNames = (sql: SqlStorage): string[] =>
  sql
    .exec<{ preview: string }>(
      "SELECT preview FROM events GROUP BY preview ORDER BY MAX(id) DESC LIMIT ?",
      MAX_LISTED_PREVIEWS,
    )
    .toArray()
    .map((row) => row.preview);
