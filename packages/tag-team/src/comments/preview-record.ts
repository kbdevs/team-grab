import fs from "node:fs";
import path from "node:path";
import {
  PREVIEW_RECORD_FILE_NAME,
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
} from "../constants.js";
import { getStateDirectory } from "../utils/get-state-directory.js";
import { isLocalTarget } from "../utils/is-local-target.js";
import { isRecord } from "../utils/is-record.js";

export interface PreviewRecord {
  previewUrl: string;
  logDirectory: string;
}

// A local app keeps its comments even if it moves to another port. Every
// deployed preview has its own address and its own comments.
export const getLogDirectory = (target: URL): string =>
  path.join(getStateDirectory(), isLocalTarget(target) ? "local" : target.host.replace(":", "-"));

// Remembers what was last shared from this project, so an agent asking for
// comments gets the right ones and knows where to look at the page.
export const savePreviewRecord = (record: PreviewRecord): void => {
  const directory = getStateDirectory();
  fs.mkdirSync(directory, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  fs.writeFileSync(path.join(directory, PREVIEW_RECORD_FILE_NAME), JSON.stringify(record), {
    mode: PRIVATE_FILE_MODE,
  });
};

export const readPreviewRecord = (): PreviewRecord | null => {
  try {
    const recordPath = path.join(getStateDirectory(), PREVIEW_RECORD_FILE_NAME);
    const record: unknown = JSON.parse(fs.readFileSync(recordPath, "utf8"));
    if (!isRecord(record)) return null;
    const { previewUrl, logDirectory } = record;
    if (typeof previewUrl !== "string" || typeof logDirectory !== "string") return null;
    return { previewUrl, logDirectory };
  } catch {
    return null;
  }
};
