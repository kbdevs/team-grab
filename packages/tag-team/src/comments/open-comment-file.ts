import fs from "node:fs";
import path from "node:path";
import { COMMENT_LOG_FILE_NAME, PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "../constants.js";
import type { CommentEvent } from "./comment-events.js";
import { createCommentLog, type CommentLog } from "./create-comment-log.js";

const parseEvents = (contents: string): CommentEvent[] => {
  const events: CommentEvent[] = [];
  for (const line of contents.split("\n")) {
    if (!line) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // A line cut short by a crash; every complete line is still good.
    }
  }
  return events;
};

// The preview server and the CLI both write to this file, so an agent can
// resolve comments whether or not the preview is still running.
export const openCommentFile = (directory: string): CommentLog => {
  const filePath = path.join(directory, COMMENT_LOG_FILE_NAME);
  const getSizeBytes = (): number => fs.statSync(filePath, { throwIfNoEntry: false })?.size ?? 0;
  return createCommentLog({
    // Lines are only ever added, so the size says whether anything changed.
    getRevision: getSizeBytes,
    getSizeBytes,
    readEvents: () => (getSizeBytes() > 0 ? parseEvents(fs.readFileSync(filePath, "utf8")) : []),
    append: (event) => {
      fs.mkdirSync(directory, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
      // The newline in front keeps an earlier half-written line from swallowing
      // this one.
      fs.appendFileSync(filePath, `\n${JSON.stringify(event)}\n`, { mode: PRIVATE_FILE_MODE });
    },
  });
};
