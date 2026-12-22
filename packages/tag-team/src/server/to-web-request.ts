import type { IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { HttpError } from "../utils/http-error.js";

// The host doesn't matter here, and what a visitor sends as one may not parse.
const BASE_URL = "http://preview.invalid";

const SUPPORTED_METHODS: readonly (string | undefined)[] = ["GET", "POST"];

export const toWebRequest = (request: IncomingMessage): Request => {
  if (!SUPPORTED_METHODS.includes(request.method)) throw new HttpError(405, "Use GET or POST.");
  const headers = new Headers();
  for (const [headerName, headerValue] of Object.entries(request.headers)) {
    if (typeof headerValue === "string") headers.set(headerName, headerValue);
  }
  return new Request(new URL(request.url ?? "/", BASE_URL), {
    method: request.method,
    headers,
    body: request.method === "POST" ? Readable.toWeb(request) : undefined,
    duplex: "half",
  });
};
