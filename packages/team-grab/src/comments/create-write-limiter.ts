import { MAX_WRITES_PER_WINDOW, WRITE_WINDOW_MS } from "../constants.js";

export interface WriteLimiter {
  isAllowed: (visitorAddress: string) => boolean;
}

export const createWriteLimiter = (): WriteLimiter => {
  const writesByAddress = new Map<string, number>();
  let windowStartedAt = 0;

  return {
    isAllowed: (visitorAddress) => {
      const now = Date.now();
      if (now - windowStartedAt > WRITE_WINDOW_MS) {
        writesByAddress.clear();
        windowStartedAt = now;
      }
      const writeCount = (writesByAddress.get(visitorAddress) ?? 0) + 1;
      writesByAddress.set(visitorAddress, writeCount);
      return writeCount <= MAX_WRITES_PER_WINDOW;
    },
  };
};
