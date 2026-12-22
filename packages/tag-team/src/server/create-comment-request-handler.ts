import type { IncomingMessage, ServerResponse } from "node:http";
import { formatComments } from "../../../react-grab/src/tag-team/format-comments.js";
import {
  TAG_TEAM_PATH_PREFIX,
  TAG_TEAM_VISITOR_HEADER,
} from "../../../react-grab/src/tag-team/protocol.js";
import type { CommentLog } from "../comments/comment-log.js";
import { canDeleteComment, createSnapshot } from "../comments/create-snapshot.js";
import { parseCommentAction } from "../comments/parse-comment-action.js";
import { parseCommentDraft } from "../comments/parse-comment-draft.js";
import { parseMessageDraft } from "../comments/parse-message-draft.js";
import { VISITOR_ID_LENGTH_CHARS } from "../constants.js";
import { getPathname } from "../utils/get-pathname.js";
import { hashText } from "../utils/hash-text.js";
import { HttpError } from "../utils/http-error.js";
import { createWriteLimiter } from "./create-write-limiter.js";
import { readJsonBody } from "./read-json-body.js";

interface CommentRequestHandlerOptions {
  log: CommentLog;
  overlayPath: string;
  overlaySource: string;
}

interface CommentRequestHandler {
  (request: IncomingMessage, response: ServerResponse): Promise<void>;
}

const OVERLAY_PATH_PATTERN = new RegExp(`^${TAG_TEAM_PATH_PREFIX}/overlay\\.\\w+\\.js$`);
const COMMENTS_PATH = `${TAG_TEAM_PATH_PREFIX}/comments`;
const COMMENT_ACTION_PATTERN = new RegExp(`^${COMMENTS_PATH}/(\\d+)/(\\w+)$`);

const getHeader = (request: IncomingMessage, headerName: string): string => {
  const headerValue = request.headers[headerName];
  return typeof headerValue === "string" ? headerValue : "";
};

// Only the hash is stored, and the hash is never sent out, so nobody can read
// another visitor's key from the comment list and delete their comments.
const getVisitorId = (request: IncomingMessage): string => {
  const visitorKey = getHeader(request, TAG_TEAM_VISITOR_HEADER);
  return visitorKey ? hashText(visitorKey, VISITOR_ID_LENGTH_CHARS) : "";
};

const getVisitorAddress = (request: IncomingMessage): string =>
  getHeader(request, "cf-connecting-ip") || request.socket.remoteAddress || "";

const getPreviewUrl = (request: IncomingMessage): string => {
  const protocol = getHeader(request, "x-forwarded-proto") === "https" ? "https" : "http";
  return `${protocol}://${request.headers.host}`;
};

// Stops other websites from posting comments through a visitor's browser.
// Tools like curl send no Origin and are fine.
const assertSameOrigin = (request: IncomingMessage): void => {
  const { origin, host } = request.headers;
  if (!origin) return;
  if (!URL.canParse(origin) || new URL(origin).host !== host) {
    throw new HttpError(403, "Comments can only be posted from the preview itself.");
  }
};

const sendText = (response: ServerResponse, status: number, contentType: string, body: string) => {
  response.writeHead(status, {
    "cache-control": "no-store",
    "content-type": `${contentType}; charset=utf-8`,
    "x-content-type-options": "nosniff",
  });
  response.end(body);
};

const sendJson = (response: ServerResponse, status: number, body: unknown): void =>
  sendText(response, status, "application/json", JSON.stringify(body));

export const createCommentRequestHandler = ({
  log,
  overlayPath,
  overlaySource,
}: CommentRequestHandlerOptions): CommentRequestHandler => {
  const writeLimiter = createWriteLimiter();

  const sendOverlay = (response: ServerResponse, pathname: string): void => {
    // A browser may hold a page that names an older overlay, so any version
    // gets the current one, and only the exact match is cached for good.
    const cacheControl =
      pathname === overlayPath ? "public, max-age=31536000, immutable" : "no-store";
    response.writeHead(200, {
      "cache-control": cacheControl,
      "content-type": "text/javascript; charset=utf-8",
    });
    response.end(overlaySource);
  };

  const handleRead = (request: IncomingMessage, response: ServerResponse): void => {
    const pathname = getPathname(request.url);
    if (OVERLAY_PATH_PATTERN.test(pathname)) {
      sendOverlay(response, pathname);
      return;
    }
    if (pathname === COMMENTS_PATH) {
      const snapshot = createSnapshot(log, getVisitorId(request));
      const knownRevision = new URLSearchParams(request.url?.split("?")[1]).get("revision");
      if (knownRevision === String(snapshot.revision)) {
        response.writeHead(204, { "cache-control": "no-store" });
        response.end();
        return;
      }
      sendJson(response, 200, snapshot);
      return;
    }
    if (pathname === `${TAG_TEAM_PATH_PREFIX}/agent`) {
      const comments = createSnapshot(log, "").comments.filter((comment) => !comment.isResolved);
      const previewUrl = getPreviewUrl(request);
      sendText(response, 200, "text/plain", formatComments({ comments, previewUrl }));
      return;
    }
    throw new HttpError(404, "Not found.");
  };

  const handleWrite = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    assertSameOrigin(request);
    if (!writeLimiter.isAllowed(getVisitorAddress(request))) {
      throw new HttpError(429, "That’s a lot of comments at once. Wait a minute and try again.");
    }

    const pathname = getPathname(request.url);
    const body = await readJsonBody(request);
    const visitorId = getVisitorId(request);
    if (pathname === COMMENTS_PATH) {
      log.addComment(parseCommentDraft(body), visitorId);
      sendJson(response, 201, createSnapshot(log, visitorId));
      return;
    }

    const actionMatch = COMMENT_ACTION_PATTERN.exec(pathname);
    const action = actionMatch && parseCommentAction(actionMatch[2]);
    if (!action) throw new HttpError(404, "Not found.");
    const number = Number(actionMatch[1]);
    const message = parseMessageDraft(body);
    if (action === "reply" && !message.text) {
      throw new HttpError(400, "Write something before replying.");
    }
    if (action === "delete") {
      const comment = log.read().comments[number - 1];
      const messageCount = comment?.messages.length ?? 0;
      if (!canDeleteComment({ ownerId: comment?.visitorId ?? "", visitorId, messageCount })) {
        throw new HttpError(403, "You can only delete your own comment, before anyone replies.");
      }
    }
    log.applyAction(number, action, message);
    sendJson(response, 200, createSnapshot(log, visitorId));
  };

  return async (request, response) => {
    try {
      if (request.method === "POST") await handleWrite(request, response);
      else if (request.method === "GET") handleRead(request, response);
      else throw new HttpError(405, "Use GET or POST.");
    } catch (error) {
      if (response.destroyed) return;
      const isExpected = error instanceof HttpError;
      if (!isExpected) console.error("tag-team:", error);
      sendJson(response, isExpected ? error.status : 500, {
        error: isExpected ? error.message : "The preview server hit a problem.",
      });
    }
  };
};
