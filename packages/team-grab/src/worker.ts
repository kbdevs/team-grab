import { encodePreviewName } from "../../react-grab/src/team-grab/encode-preview-name.js";
import {
  TEAM_GRAB_SCRIPT_NAME,
  TEAM_GRAB_VISITOR_HEADER,
} from "../../react-grab/src/team-grab/protocol.js";
import { createWriteLimiter } from "./comments/create-write-limiter.js";
import { createErrorResponse, handleCommentRequest } from "./comments/handle-comment-request.js";
import { isPreviewName } from "./comments/is-preview-name.js";
import { summarizePreview } from "./comments/summarize-preview.js";
import { KEY_VARIABLE, PREVIEWS_PATH } from "./constants.js";
import { ANY_PREVIEW, getPreviewKey } from "./project/get-preview-key.js";
import { HttpError } from "./utils/http-error.js";
import {
  createCommentTable,
  listPreviewNames,
  openCommentTable,
} from "./worker/open-comment-table.js";
import overlaySource from "./overlay.txt";
import type { DurableObjectNamespace, DurableObjectState, SqlStorage } from "./worker/runtime.js";

interface Environment {
  PROJECT_KEY: string;
  COMMENTS: DurableObjectNamespace;
}

// Previews live on other addresses than this server, and the key in the path is
// what lets a request in, so any page may ask.
const CROSS_ORIGIN_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": `content-type, ${TEAM_GRAB_VISITOR_HEADER}`,
  "access-control-max-age": "86400",
};

const allowCrossOrigin = (response: Response): Response => {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CROSS_ORIGIN_HEADERS)) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
};

interface ServerPath {
  key: string;
  // One of the names below, or a preview's name as it is written in a link.
  segment: string;
  rest: string;
}

const parsePath = (request: Request): ServerPath => {
  const [, key = "", segment = "", ...rest] = new URL(request.url).pathname.split("/");
  return { key, segment, rest: rest.length > 0 ? `/${rest.join("/")}` : "" };
};

const decodePreviewName = (segment: string): string => {
  try {
    const name = decodeURIComponent(segment);
    if (isPreviewName(name)) return name;
  } catch {
    // Not valid percent-encoding either.
  }
  throw new HttpError(404, "Not found.");
};

// One per project, so all of its previews share a database.
export class ProjectComments {
  private readonly sql: SqlStorage;
  private readonly writeLimiter = createWriteLimiter();

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    createCommentTable(this.sql);
  }

  fetch(request: Request): Promise<Response> {
    // Caught in here: an error loses its status on the way out of this object.
    return this.respond(request).catch(createErrorResponse);
  }

  private async respond(request: Request): Promise<Response> {
    const { key, segment, rest } = parsePath(request);
    if (segment === PREVIEWS_PATH && !rest) {
      const previews = listPreviewNames(this.sql).map((name) =>
        summarizePreview(name, openCommentTable(this.sql, name)),
      );
      return Response.json(previews, { headers: { "cache-control": "no-store" } });
    }
    const name = decodePreviewName(segment);
    return handleCommentRequest(request, {
      path: rest,
      endpoint: `${new URL(request.url).origin}/${key}/${encodePreviewName(name)}`,
      log: openCommentTable(this.sql, name),
      writeLimiter: this.writeLimiter,
      visitorAddress: request.headers.get("cf-connecting-ip") ?? "",
    });
  }
}

// Below the project, or below one of its previews.
const isScriptPath = ({ segment, rest }: ServerPath): boolean =>
  rest ? rest === `/${TEAM_GRAB_SCRIPT_NAME}` : segment === TEAM_GRAB_SCRIPT_NAME;

// The project's own key opens everything. The ones in pages open one preview, or
// any preview whose name they already know, but never the list.
const isKeyAccepted = (path: ServerPath, projectKey: string): boolean => {
  const { key, segment, rest } = path;
  if (!projectKey) return false;
  if (key === projectKey) return true;
  if (!rest && !isScriptPath(path)) return false;
  const names = rest ? [ANY_PREVIEW, decodePreviewName(segment)] : [ANY_PREVIEW];
  return names.some((name) => key === getPreviewKey(projectKey, name));
};

const respond = async (request: Request, environment: Environment): Promise<Response> => {
  const path = parsePath(request);
  if (!isKeyAccepted(path, environment.PROJECT_KEY)) {
    throw new HttpError(
      404,
      `This key doesn’t open any comments. If it’s a preview’s, build that again with the project’s current ${KEY_VARIABLE}.`,
    );
  }
  if (isScriptPath(path)) {
    return new Response(overlaySource, {
      headers: {
        "cache-control": "public, max-age=300",
        "content-type": "text/javascript; charset=utf-8",
      },
    });
  }
  const comments = environment.COMMENTS.get(environment.COMMENTS.idFromName("project"));
  return comments.fetch(request);
};

export default {
  fetch: async (request: Request, environment: Environment): Promise<Response> => {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CROSS_ORIGIN_HEADERS });
    }
    return allowCrossOrigin(await respond(request, environment).catch(createErrorResponse));
  },
};
