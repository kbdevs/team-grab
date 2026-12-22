import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { requestTarget } from "./request-target.js";
import { rewriteRequestHeaders } from "./rewrite-request-headers.js";

interface ProxyUpgradeOptions {
  request: IncomingMessage;
  socket: Duplex;
  head: Buffer;
  target: URL;
}

const formatResponseHead = (response: IncomingMessage): string => {
  const lines = [`HTTP/1.1 ${response.statusCode} ${response.statusMessage}`];
  for (let index = 0; index < response.rawHeaders.length; index += 2) {
    lines.push(`${response.rawHeaders[index]}: ${response.rawHeaders[index + 1]}`);
  }
  return `${lines.join("\r\n")}\r\n\r\n`;
};

const forwardUpgrade = ({ request, socket, head, target }: ProxyUpgradeOptions): void => {
  const targetRequest = requestTarget({
    target,
    method: request.method,
    path: request.url,
    headers: {
      ...rewriteRequestHeaders({ headers: request.headers, target, isPage: false }),
      connection: "Upgrade",
      upgrade: request.headers.upgrade,
    },
  });

  targetRequest.on("upgrade", (targetResponse, targetSocket, targetHead) => {
    const closeBoth = (): void => {
      socket.destroy();
      targetSocket.destroy();
    };
    socket.on("error", closeBoth).on("close", closeBoth);
    targetSocket.on("error", closeBoth).on("close", closeBoth);

    socket.write(formatResponseHead(targetResponse));
    if (targetHead.length > 0) socket.write(targetHead);
    if (head.length > 0) targetSocket.write(head);
    targetSocket.pipe(socket);
    socket.pipe(targetSocket);
  });
  targetRequest.on("response", (targetResponse) => {
    targetResponse.resume();
    socket.end(`HTTP/1.1 ${targetResponse.statusCode} ${targetResponse.statusMessage}\r\n\r\n`);
  });
  targetRequest.on("error", () => socket.destroy());
  socket.on("error", () => targetRequest.destroy());
  targetRequest.end();
};

// Carries WebSockets, so hot reload keeps working through the link: reviewers
// see the agent's edits land without refreshing.
export const proxyUpgrade = (options: ProxyUpgradeOptions): void => {
  try {
    forwardUpgrade(options);
  } catch {
    options.socket.destroy();
  }
};
