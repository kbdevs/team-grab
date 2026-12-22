import { formatComments } from "../../../react-grab/src/team-grab/format-comments.js";
import { TEAM_GRAB_VISITOR_HEADER } from "../../../react-grab/src/team-grab/protocol.js";
import { VISITOR_ID_LENGTH_CHARS } from "../constants.js";
import { hashText } from "../utils/hash-text.js";
import { HttpError } from "../utils/http-error.js";
import type { CommentLog } from "./create-comment-log.js";
import { canDeleteComment, createSnapshot } from "./create-snapshot.js";
import type { WriteLimiter } from "./create-write-limiter.js";
import { parseCommentAction } from "./parse-comment-action.js";
import { parseCommentDraft } from "./parse-comment-draft.js";
import { parseMessageDraft } from "./parse-message-draft.js";
import { readJsonBody } from "./read-json-body.js";

interface CommentRequestContext {
  // What comes after the endpoint, like "/comments/3/resolve".
  path: string;
  // Public address of this preview's comments.
  endpoint: string;
  // Public address of the page. Left out when there can be several.
  previewUrl?: string;
  log: CommentLog;
  writeLimiter: WriteLimiter;
  visitorAddress: string;
}

const COMMENTS_PATH = "/comments";
const AGENT_PATH = "/agent";
const COMMENT_ACTION_PATTERN = /^\/comments\/(\d+)\/(\w+)$/;

const createTextResponse = (status: number, contentType: string, body: string): Response =>
  new Response(body, {
    status,
    headers: {
      "cache-control": "no-store",
      "content-type": `${contentType}; charset=utf-8`,
      "x-content-type-options": "nosniff",
    },
  });

const createJsonResponse = (status: number, body: unknown): Response =>
  createTextResponse(status, "application/json", JSON.stringify(body));

// Only the hash is stored, and the hash is never sent out, so nobody can read
// another visitor's key from the comment list and delete their comments.
const getVisitorId = (request: Request): string => {
  const visitorKey = request.headers.get(TEAM_GRAB_VISITOR_HEADER);
  return visitorKey ? hashText(visitorKey, VISITOR_ID_LENGTH_CHARS) : "";
};

// Browsers name the page a comment was sent from. Tools like curl don't.
const getPageOrigin = (request: Request): string | undefined => {
  const origin = request.headers.get("origin") ?? "";
  return URL.canParse(origin) ? new URL(origin).origin : undefined;
};

const handleRead = (request: Request, context: CommentRequestContext): Response => {
  const { path, endpoint, previewUrl, log } = context;
  if (path === COMMENTS_PATH) {
    const knownRevision = new URL(request.url).searchParams.get("revision");
    if (knownRevision === String(log.getRevision())) {
      return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
    }
    return createJsonResponse(200, createSnapshot(log, getVisitorId(request)));
  }
  if (path === AGENT_PATH) {
    const comments = createSnapshot(log, "").comments.filter((comment) => !comment.isResolved);
    return createTextResponse(
      200,
      "text/plain",
      formatComments({ comments, previewUrl, endpoint }),
    );
  }
  throw new HttpError(404, "Not found.");
};

const handleWrite = async (request: Request, context: CommentRequestContext): Promise<Response> => {
  const { path, log, writeLimiter, visitorAddress } = context;
  if (!writeLimiter.isAllowed(visitorAddress)) {
    throw new HttpError(429, "That’s a lot of comments at once. Wait a minute and try again.");
  }

  const body = await readJsonBody(request);
  const visitorId = getVisitorId(request);
  if (path === COMMENTS_PATH) {
    log.addComment({ draft: parseCommentDraft(body), visitorId, origin: getPageOrigin(request) });
    return createJsonResponse(201, createSnapshot(log, visitorId));
  }

  const actionMatch = COMMENT_ACTION_PATTERN.exec(path);
  const action = actionMatch && parseCommentAction(actionMatch[2]);
  if (!action) throw new HttpError(404, "Not found.");
  const number = Number(actionMatch[1]);
  const message = parseMessageDraft(body);
  if (action === "reply" && !message.text) {
    throw new HttpError(400, "Write something before replying.");
  }
  if (action === "delete") {
    const comment = log.read()[number - 1];
    const messageCount = comment?.messages.length ?? 0;
    if (!canDeleteComment({ ownerId: comment?.visitorId ?? "", visitorId, messageCount })) {
      throw new HttpError(403, "You can only delete your own comment, before anyone replies.");
    }
  }
  log.applyAction(number, action, message);
  return createJsonResponse(200, createSnapshot(log, visitorId));
};

export const createErrorResponse = (error: unknown): Response => {
  const isExpected = error instanceof HttpError;
  if (!isExpected) console.error("team-grab:", error);
  return createJsonResponse(isExpected ? error.status : 500, {
    error: isExpected ? error.message : "The comment server hit a problem.",
  });
};

// The whole comment API, on standard requests and responses, so the preview
// server (Node) and the comment server (Cloudflare Workers) behave the same.
export const handleCommentRequest = async (
  request: Request,
  context: CommentRequestContext,
): Promise<Response> => {
  try {
    if (request.method === "POST") return await handleWrite(request, context);
    if (request.method === "GET") return handleRead(request, context);
    throw new HttpError(405, "Use GET or POST.");
  } catch (error) {
    return createErrorResponse(error);
  }
};
