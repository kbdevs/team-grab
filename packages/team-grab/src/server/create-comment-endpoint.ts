import type { IncomingMessage, ServerResponse } from "node:http";
import { TEAM_GRAB_PATH_PREFIX } from "../../../react-grab/src/team-grab/protocol.js";
import type { CommentLog } from "../comments/create-comment-log.js";
import { createWriteLimiter } from "../comments/create-write-limiter.js";
import { createErrorResponse, handleCommentRequest } from "../comments/handle-comment-request.js";
import { getPathname } from "../utils/get-pathname.js";
import { HttpError } from "../utils/http-error.js";
import { sendWebResponse } from "./send-web-response.js";
import { toWebRequest } from "./to-web-request.js";

interface CommentEndpointOptions {
  log: CommentLog;
  overlayPath: string;
  overlaySource: string;
}

interface CommentEndpoint {
  (request: IncomingMessage, response: ServerResponse): Promise<void>;
}

const OVERLAY_PATH_PATTERN = new RegExp(`^${TEAM_GRAB_PATH_PREFIX}/overlay\\.\\w+\\.js$`);

const getVisitorAddress = (request: IncomingMessage): string => {
  const tunnelAddress = request.headers["cf-connecting-ip"];
  return typeof tunnelAddress === "string" ? tunnelAddress : (request.socket.remoteAddress ?? "");
};

const getPreviewUrl = (request: IncomingMessage): string => {
  const protocol = request.headers["x-forwarded-proto"] === "https" ? "https" : "http";
  return `${protocol}://${request.headers.host}`;
};

// Stops other websites from posting comments through a visitor's browser.
// Tools like curl send no Origin and are fine.
const assertSameOrigin = (request: IncomingMessage): void => {
  const { origin, host } = request.headers;
  if (request.method !== "POST" || !origin) return;
  if (!URL.canParse(origin) || new URL(origin).host !== host) {
    throw new HttpError(403, "Comments can only be posted from the preview itself.");
  }
};

export const createCommentEndpoint = ({
  log,
  overlayPath,
  overlaySource,
}: CommentEndpointOptions): CommentEndpoint => {
  const writeLimiter = createWriteLimiter();

  const createOverlayResponse = (pathname: string): Response =>
    new Response(overlaySource, {
      headers: {
        // A browser may hold a page that names an older overlay, so any version
        // gets the current one, and only the exact match is cached for good.
        "cache-control":
          pathname === overlayPath ? "public, max-age=31536000, immutable" : "no-store",
        "content-type": "text/javascript; charset=utf-8",
      },
    });

  const respond = async (request: IncomingMessage): Promise<Response> => {
    const pathname = getPathname(request.url);
    if (request.method === "GET" && OVERLAY_PATH_PATTERN.test(pathname)) {
      return createOverlayResponse(pathname);
    }
    try {
      assertSameOrigin(request);
      const previewUrl = getPreviewUrl(request);
      return await handleCommentRequest(toWebRequest(request), {
        path: pathname.slice(TEAM_GRAB_PATH_PREFIX.length),
        endpoint: `${previewUrl}${TEAM_GRAB_PATH_PREFIX}`,
        previewUrl,
        log,
        writeLimiter,
        visitorAddress: getVisitorAddress(request),
      });
    } catch (error) {
      return createErrorResponse(error);
    }
  };

  return async (request, response) => sendWebResponse(response, await respond(request));
};
