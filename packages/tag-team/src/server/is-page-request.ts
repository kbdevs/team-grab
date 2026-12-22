import type { IncomingMessage } from "node:http";

// Only top-level navigations get the overlay. HTML loaded by fetch() (Turbo,
// htmx) or into an iframe passes through untouched, so nothing loads twice.
export const isPageRequest = (request: IncomingMessage): boolean => {
  if (request.method !== "GET") return false;
  const destination = request.headers["sec-fetch-dest"];
  if (destination) return destination === "document";
  return Boolean(request.headers.accept?.includes("text/html"));
};
