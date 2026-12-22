import { resolve4, Resolver, resolveNs } from "node:dns/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { DNS_CHECK_INTERVAL_MS, DNS_CHECK_TIMEOUT_MS, DNS_QUERY_TIMEOUT_MS } from "./constants.js";

const isKnown = async (nameServer: Resolver, hostname: string): Promise<boolean> => {
  try {
    return (await nameServer.resolve4(hostname)).length > 0;
  } catch {
    return false;
  }
};

// Each entry is one name server with the addresses it can be reached at.
export const waitUntilKnown = async (
  hostname: string,
  nameServerAddresses: string[][],
): Promise<boolean> => {
  const nameServers = nameServerAddresses.map((addresses) => {
    const nameServer = new Resolver({ timeout: DNS_QUERY_TIMEOUT_MS, tries: 1 });
    nameServer.setServers(addresses);
    return nameServer;
  });
  const deadline = Date.now() + DNS_CHECK_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const answers = await Promise.all(
      nameServers.map((nameServer) => isKnown(nameServer, hostname)),
    );
    if (answers.length > 0 && answers.every(Boolean)) return true;
    await sleep(DNS_CHECK_INTERVAL_MS);
  }
  return false;
};

// Cloudflare hands out a link a few seconds before its name exists. Whoever asks
// for the name in that window gets "no such site", and their resolver repeats
// that to everyone behind it for a minute. So hold the link back, and ask
// Cloudflare's own name servers, which don't pass through any resolver.
export const waitUntilResolvable = async (hostname: string): Promise<boolean> => {
  try {
    const domain = hostname.slice(hostname.indexOf(".") + 1);
    const nameServerNames = await resolveNs(domain);
    const addresses = await Promise.all(nameServerNames.map((name) => resolve4(name)));
    return await waitUntilKnown(hostname, addresses);
  } catch {
    // Offline, or a network that keeps DNS to itself.
    return false;
  }
};
