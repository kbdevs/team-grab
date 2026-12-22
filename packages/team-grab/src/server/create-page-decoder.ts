import { PassThrough, type Transform } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate } from "node:zlib";

// Pages are requested uncompressed, but some static hosts send their
// precompressed copy anyway. Null means the page can't be edited.
export const createPageDecoder = (contentEncoding: string | undefined): Transform | null => {
  switch (contentEncoding?.toLowerCase()) {
    case undefined:
    case "":
    case "identity":
      return new PassThrough();
    case "gzip":
    case "x-gzip":
      return createGunzip();
    case "br":
      return createBrotliDecompress();
    case "deflate":
      return createInflate();
    default:
      return null;
  }
};
