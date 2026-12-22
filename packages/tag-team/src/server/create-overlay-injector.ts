import { Transform } from "node:stream";
import { HEAD_SEARCH_LIMIT_BYTES } from "../constants.js";

const HEAD_PATTERN = /<head(?:\s[^>]*)?>/i;
const FALLBACK_PATTERN = /<html(?:\s[^>]*)?>|<!doctype[^>]*>/gi;

// latin1 maps every byte to one character, so match indexes are byte offsets
// even when the page contains multi-byte text.
const findHeadIndex = (contents: Buffer): number | null => {
  const headMatch = HEAD_PATTERN.exec(contents.toString("latin1"));
  return headMatch ? headMatch.index + headMatch[0].length : null;
};

const findFallbackIndex = (contents: Buffer): number => {
  const lastMatch = [...contents.toString("latin1").matchAll(FALLBACK_PATTERN)].at(-1);
  return lastMatch ? lastMatch.index + lastMatch[0].length : 0;
};

const insertAt = (contents: Buffer, index: number, insertion: string): Buffer =>
  Buffer.concat([contents.subarray(0, index), Buffer.from(insertion), contents.subarray(index)]);

// React Grab has to hook React before the app loads it, so the tag goes first
// in <head>. Everything after that point streams straight through, which keeps
// streaming server rendering intact.
export const createOverlayInjector = (overlayTag: string): Transform => {
  let pendingContents = Buffer.alloc(0);
  let isInjected = false;

  const injectAt = (index: number): Buffer => {
    isInjected = true;
    return insertAt(pendingContents, index, overlayTag);
  };

  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      if (isInjected) {
        callback(null, chunk);
        return;
      }
      pendingContents = Buffer.concat([pendingContents, chunk]);
      const headIndex = findHeadIndex(pendingContents);
      if (headIndex !== null) {
        callback(null, injectAt(headIndex));
        return;
      }
      if (pendingContents.length < HEAD_SEARCH_LIMIT_BYTES) {
        callback();
        return;
      }
      callback(null, injectAt(findFallbackIndex(pendingContents)));
    },
    flush(callback) {
      if (isInjected || pendingContents.length === 0) {
        callback();
        return;
      }
      callback(null, injectAt(findFallbackIndex(pendingContents)));
    },
  });
};
