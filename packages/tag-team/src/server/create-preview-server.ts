import http, { type Server } from "node:http";
import { TAG_TEAM_PATH_PREFIX } from "../../../react-grab/src/tag-team/protocol.js";
import type { CommentLog } from "../comments/comment-log.js";
import { OVERLAY_HASH_LENGTH_CHARS } from "../constants.js";
import { getPathname } from "../utils/get-pathname.js";
import { hashText } from "../utils/hash-text.js";
import { isBlockedDevServerPath } from "../utils/is-blocked-dev-server-path.js";
import { createCommentRequestHandler } from "./create-comment-request-handler.js";
import { proxyRequest } from "./proxy-request.js";
import { proxyUpgrade } from "./proxy-upgrade.js";

interface PreviewServerOptions {
  target: URL;
  log: CommentLog;
  overlaySource: string;
}

export const createPreviewServer = ({
  target,
  log,
  overlaySource,
}: PreviewServerOptions): Server => {
  const overlayHash = hashText(overlaySource, OVERLAY_HASH_LENGTH_CHARS);
  const overlayPath = `${TAG_TEAM_PATH_PREFIX}/overlay.${overlayHash}.js`;
  const handleCommentRequest = createCommentRequestHandler({ log, overlayPath, overlaySource });

  const server = http.createServer((request, response) => {
    const pathname = getPathname(request.url);
    if (pathname.startsWith(`${TAG_TEAM_PATH_PREFIX}/`)) {
      void handleCommentRequest(request, response);
      return;
    }
    if (isBlockedDevServerPath(pathname)) {
      response.writeHead(403, { "content-type": "text/plain; charset=utf-8" });
      response.end("Only the person running this preview can do that.\n");
      return;
    }
    void proxyRequest({ request, response, target, overlayPath });
  });
  server.on("upgrade", (request, socket, head) => {
    if (isBlockedDevServerPath(getPathname(request.url))) {
      socket.destroy();
      return;
    }
    proxyUpgrade({ request, socket, head, target });
  });
  return server;
};
