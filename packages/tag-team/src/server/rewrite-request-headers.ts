import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";
import { isLocalTarget } from "../utils/is-local-target.js";

const HOP_BY_HOP_HEADERS: readonly string[] = [
  "connection",
  "expect",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "upgrade",
];

// Cloudflare rejects requests that already carry its own headers, which is what
// proxying a tunnel to a pages.dev or workers.dev preview would send.
const isTunnelHeader = (headerName: string): boolean =>
  headerName.startsWith("cf-") ||
  headerName.startsWith("x-forwarded-") ||
  headerName === "cdn-loop" ||
  headerName === "x-real-ip";

// Null for other sites. Those stay as they are, so the app's own cross-site
// checks still work.
const getPreviewPath = (
  headerValue: string | undefined,
  publicHost: string | undefined,
): string | null => {
  if (!headerValue || !URL.canParse(headerValue)) return null;
  const { host, pathname, search } = new URL(headerValue);
  return host === publicHost ? `${pathname}${search}` : null;
};

interface RewriteRequestHeadersOptions {
  headers: IncomingHttpHeaders;
  target: URL;
  isPage: boolean;
}

// Presents the request as if it came straight to the app. Dev servers reject
// unknown hosts (Vite's allowedHosts, Next's allowedDevOrigins) and server
// actions compare Origin with Host, so both have to name the target.
export const rewriteRequestHeaders = ({
  headers,
  target,
  isPage,
}: RewriteRequestHeadersOptions): OutgoingHttpHeaders => {
  const rewrittenHeaders: OutgoingHttpHeaders = { ...headers, host: target.host };
  for (const headerName of HOP_BY_HOP_HEADERS) delete rewrittenHeaders[headerName];
  if (!isLocalTarget(target)) {
    for (const headerName of Object.keys(rewrittenHeaders)) {
      if (isTunnelHeader(headerName)) delete rewrittenHeaders[headerName];
    }
  }

  if (getPreviewPath(headers.origin, headers.host) !== null) {
    rewrittenHeaders.origin = target.origin;
  }
  const refererPath = getPreviewPath(headers.referer, headers.host);
  if (refererPath !== null) rewrittenHeaders.referer = `${target.origin}${refererPath}`;

  // Pages are edited on the way through, so ask for them uncompressed.
  if (isPage) delete rewrittenHeaders["accept-encoding"];
  return rewrittenHeaders;
};
