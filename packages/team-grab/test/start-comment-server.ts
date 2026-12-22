import fs from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { createWorkerConfig } from "../src/project/create-worker-config.js";
import type { CommentProject } from "../src/project/get-preview-link.js";

const PROJECT_KEY = "test-project-key";

interface CommentServerOptions {
  overlaySource: string;
  port?: number;
}

interface StartedCommentServer {
  project: CommentProject;
  stop: () => Promise<void>;
}

// The built Worker in Cloudflare's own runtime, set up the way it is deployed.
export const startCommentServer = async ({
  overlaySource,
  port,
}: CommentServerOptions): Promise<StartedCommentServer> => {
  const config = createWorkerConfig("team-grab-test");
  const [binding] = config.durable_objects.bindings;
  const options = convertV4MiniflareOptions({
    port,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    bindings: { PROJECT_KEY },
    durableObjects: { [binding.name]: { className: binding.class_name, useSQLite: true } },
    modules: [
      {
        type: "ESModule",
        path: config.main,
        contents: fs.readFileSync(new URL("../dist/worker.js", import.meta.url), "utf8"),
      },
      { type: "Text", path: "overlay.txt", contents: overlaySource },
    ],
  });
  const miniflare = new Miniflare(options);
  const { origin: server } = await miniflare.ready;
  return { project: { server, projectKey: PROJECT_KEY }, stop: () => miniflare.dispose() };
};
