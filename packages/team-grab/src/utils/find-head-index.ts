const HEAD_PATTERN = /<head(?:\s[^>]*)?>/i;

// latin1 maps every byte to one character, so match indexes are byte offsets
// even when the page contains multi-byte text.
export const findHeadIndex = (contents: Buffer): number | null => {
  const headMatch = HEAD_PATTERN.exec(contents.toString("latin1"));
  return headMatch ? headMatch.index + headMatch[0].length : null;
};
