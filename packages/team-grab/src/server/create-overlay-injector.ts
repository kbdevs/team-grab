import { Transform } from "node:stream";
import { HEAD_SEARCH_LIMIT_BYTES } from "../constants.js";
import { findFallbackIndex } from "../utils/find-fallback-index.js";
import { findHeadIndex } from "../utils/find-head-index.js";
import { insertAt } from "../utils/insert-at.js";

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
