import fs from "node:fs";
import http, { type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { onTestFinished } from "vite-plus/test";
import type { CommentLog } from "../src/comments/create-comment-log.js";
import { openCommentFile } from "../src/comments/open-comment-file.js";
import { createPreviewServer } from "../src/server/create-preview-server.js";

export const OVERLAY_SOURCE = "/* overlay */";

const listen = async (server: Server): Promise<string> => {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
};

export const createStateDirectory = (): string => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "team-grab-test-"));
  onTestFinished(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
};

export const startApp = (listener: RequestListener): Promise<string> =>
  listen(http.createServer(listener));

interface StartedPreview {
  previewUrl: string;
  log: CommentLog;
  stateDirectory: string;
  server: Server;
}

export const startPreview = async (appUrl: string): Promise<StartedPreview> => {
  const stateDirectory = createStateDirectory();
  const log = openCommentFile(stateDirectory);
  const server = createPreviewServer({
    target: new URL(appUrl),
    log,
    overlaySource: OVERLAY_SOURCE,
  });
  return { previewUrl: await listen(server), log, stateDirectory, server };
};

interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}

// fetch() hides or rewrites Host, Origin and compression, so tests that care
// about headers go through the plain client.
export const sendRequest = (
  url: string,
  options: http.RequestOptions = {},
  body?: string,
): Promise<RawResponse> =>
  new Promise((resolve, reject) => {
    const request = http.request(url, options, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("end", () => {
        resolve({
          status: response.statusCode ?? 0,
          headers: response.headers,
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
      response.on("error", reject);
    });
    request.on("error", reject);
    request.end(body);
  });

export const PAGE_HEADERS = { "sec-fetch-dest": "document", accept: "text/html" };
