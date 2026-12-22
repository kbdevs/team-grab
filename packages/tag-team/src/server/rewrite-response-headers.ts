import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";

const HOP_BY_HOP_HEADERS: readonly string[] = [
  "alt-svc",
  "connection",
  "keep-alive",
  "transfer-encoding",
  "upgrade",
];

const COOKIE_DOMAIN_PATTERN = /;\s*domain=[^;]*/gi;

// Compared by host only: behind an https tunnel, local servers often build
// https://localhost:3000 redirects even though they speak plain http.
const makeLocationRelative = (location: string, target: URL): string => {
  if (!URL.canParse(location, target)) return location;
  const url = new URL(location, target);
  return url.host === target.host ? `${url.pathname}${url.search}${url.hash}` : location;
};

export const rewriteResponseHeaders = (
  headers: IncomingHttpHeaders,
  target: URL,
): OutgoingHttpHeaders => {
  const rewrittenHeaders: OutgoingHttpHeaders = { ...headers };
  for (const headerName of HOP_BY_HOP_HEADERS) delete rewrittenHeaders[headerName];
  if (headers.location) {
    rewrittenHeaders.location = makeLocationRelative(headers.location, target);
  }
  if (headers["set-cookie"]) {
    rewrittenHeaders["set-cookie"] = headers["set-cookie"].map((cookie) =>
      cookie.replace(COOKIE_DOMAIN_PATTERN, ""),
    );
  }
  return rewrittenHeaders;
};
