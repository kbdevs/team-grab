import { randomBytes } from "node:crypto";
import { once } from "node:events";
import type { IncomingMessage, OutgoingHttpHeaders, ServerResponse } from "node:http";
import { pipeline } from "node:stream/promises";
import { NONCE_LENGTH_BYTES } from "../constants.js";
import { allowOverlayInPolicy } from "./allow-overlay-in-policy.js";
import { createOverlayInjector } from "./create-overlay-injector.js";
import { createPageDecoder } from "./create-page-decoder.js";
import { isPageRequest } from "./is-page-request.js";
import { requestTarget } from "./request-target.js";
import { rewriteRequestHeaders } from "./rewrite-request-headers.js";
import { rewriteResponseHeaders } from "./rewrite-response-headers.js";

interface ProxyRequestOptions {
  request: IncomingMessage;
  response: ServerResponse;
  target: URL;
  overlayPath: string;
}

const createOverlayTag = (overlayPath: string, headers: OutgoingHttpHeaders): string => {
  const policyHeader = headers["content-security-policy"];
  if (!policyHeader) return `<script src="${overlayPath}"></script>`;
  const { policy, nonce } = allowOverlayInPolicy(
    String(policyHeader),
    randomBytes(NONCE_LENGTH_BYTES).toString("base64"),
  );
  headers["content-security-policy"] = policy;
  return `<script src="${overlayPath}" nonce="${nonce}"></script>`;
};

const forwardRequest = async ({
  request,
  response,
  target,
  overlayPath,
}: ProxyRequestOptions): Promise<void> => {
  const isPage = isPageRequest(request);
  const targetRequest = requestTarget({
    target,
    method: request.method,
    path: request.url,
    headers: rewriteRequestHeaders({ headers: request.headers, target, isPage }),
  });
  const stopTargetRequest = (): void => {
    if (!response.writableFinished) targetRequest.destroy();
  };
  // Errors that come after the response has started also end up here, and
  // without a listener they would take the whole server down.
  targetRequest.on("error", stopTargetRequest);
  request.on("error", stopTargetRequest);
  response.on("close", stopTargetRequest);
  request.pipe(targetRequest);

  const [targetResponse]: IncomingMessage[] = await once(targetRequest, "response");
  const headers = rewriteResponseHeaders(targetResponse.headers, target);
  const isHtml = targetResponse.headers["content-type"]?.includes("text/html");
  const decoder =
    isPage && isHtml ? createPageDecoder(targetResponse.headers["content-encoding"]) : null;
  const writeHead = (): void => {
    response.writeHead(targetResponse.statusCode ?? 502, targetResponse.statusMessage, headers);
  };

  if (!decoder) {
    writeHead();
    await pipeline(targetResponse, response);
    return;
  }

  const overlayTag = createOverlayTag(overlayPath, headers);
  delete headers["content-length"];
  delete headers["content-encoding"];
  writeHead();
  await pipeline(targetResponse, decoder, createOverlayInjector(overlayTag), response);
};

export const proxyRequest = async (options: ProxyRequestOptions): Promise<void> => {
  const { response, target } = options;
  try {
    await forwardRequest(options);
  } catch {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    response.writeHead(502, { "content-type": "text/plain; charset=utf-8" });
    response.end(
      `Nothing is answering at ${target.origin}. Start the app, then reload this page.\n`,
    );
  }
};
