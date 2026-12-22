const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "0.0.0.0"]);

export const isLocalTarget = (target: URL): boolean =>
  LOCAL_HOSTNAMES.has(target.hostname) || target.hostname.endsWith(".localhost");
