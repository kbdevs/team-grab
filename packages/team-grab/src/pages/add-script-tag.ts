import { findFallbackIndex } from "../utils/find-fallback-index.js";
import { findHeadIndex } from "../utils/find-head-index.js";
import { insertAt } from "../utils/insert-at.js";

const PAGE_PATTERN = /<(?:!doctype\s+html|html|head|body)\b/i;
const ADDED_TAG_PATTERN = /<script async src="[^"]*\/team-grab\.js"[^>]*><\/script>/g;

// Null for a file that isn't a whole page. Search engines have people put files
// like that next to their pages, and those only count when nothing is added.
export const addScriptTag = (contents: Buffer, scriptTag: string): Buffer | null => {
  // latin1 keeps every byte as it is, whatever the page is encoded in.
  const html = contents.toString("latin1");
  if (!PAGE_PATTERN.test(html)) return null;
  const page = Buffer.from(html.replace(ADDED_TAG_PATTERN, ""), "latin1");
  return insertAt(page, findHeadIndex(page) ?? findFallbackIndex(page), scriptTag);
};
