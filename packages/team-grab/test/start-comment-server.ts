import fs from "node:fs";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { createWorkerConfig } from "../src/project/create-worker-config.js";

export const PROJECT_KEY = "test-project-key";

interface CommentServerOptions {
  overlaySource: string;
  port?: number;
}

interface StartedCommentServer {
  // The link a project keeps in team-grab.json.
  projectLink: string;
  stop: () => Promise<void>;
}

// The built Worker in Cloudflare's own runtime, set up the way it is deployed.
export const startCommentServer = async ({
  overlaySource,
  port,
}: CommentServerOptions): Promise<StartedCommentServer> => {
  const config = createWorkerConfig({ name: "team-grab-test", projectKey: PROJECT_KEY });
  const [binding] = config.durable_objects.bindings;
  const options = convertV4MiniflareOptions({
    port,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags,
    bindings: config.vars,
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
  const { origin } = await miniflare.ready;
  return { projectLink: `${origin}/${PROJECT_KEY}`, stop: () => miniflare.dispose() };
};
