const FALLBACK_PATTERN = /<html(?:\s[^>]*)?>|<!doctype[^>]*>/gi;

// For pages that leave out <head>, which HTML allows.
export const findFallbackIndex = (contents: Buffer): number => {
  const lastMatch = [...contents.toString("latin1").matchAll(FALLBACK_PATTERN)].at(-1);
  return lastMatch ? lastMatch.index + lastMatch[0].length : 0;
};
