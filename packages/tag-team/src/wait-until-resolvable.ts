import { setTimeout as sleep } from "node:timers/promises";
import { DNS_CHECK_INTERVAL_MS, DNS_CHECK_TIMEOUT_MS, DNS_HEAD_START_MS } from "./constants.js";
import { isRecord } from "./utils/is-record.js";

const DNS_LOOKUP_URL = "https://cloudflare-dns.com/dns-query";

const isResolvable = async (hostname: string, signal: AbortSignal): Promise<boolean> => {
  const response = await fetch(`${DNS_LOOKUP_URL}?name=${hostname}&type=A`, {
    headers: { accept: "application/dns-json" },
    signal,
  });
  const result: unknown = await response.json();
  return isRecord(result) && Array.isArray(result.Answer);
};

// Cloudflare hands out a link a moment before its name exists. Opening it in
// that window makes the visitor's machine remember "no such site" for a minute,
// so hold the link back until it works. The head start matters because public
// resolvers remember an early miss too, and asking Cloudflare over HTTPS keeps
// the question out of this machine's own DNS cache.
export const waitUntilResolvable = async (hostname: string): Promise<void> => {
  await sleep(DNS_HEAD_START_MS);
  const signal = AbortSignal.timeout(DNS_CHECK_TIMEOUT_MS);
  try {
    while (!(await isResolvable(hostname, signal))) {
      await sleep(DNS_CHECK_INTERVAL_MS, undefined, { signal });
    }
  } catch {
    // Too slow, or a network that blocks the lookup. The link may still work.
  }
};
