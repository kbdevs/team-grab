import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import type { TeamGrabPreview } from "../../react-grab/src/team-grab/protocol.js";
import { resolvePreview, type TeamGrabOptions } from "./plugins/resolve-preview.js";

export type { TeamGrabOptions };

const OVERLAY_PATH = fileURLToPath(new URL("./overlay.js", import.meta.url));
const MODULE_ID = "virtual:team-grab";
const RESOLVED_MODULE_ID = `\0${MODULE_ID}`;
const STYLESHEET_PATTERN = /\.(?:css|less|pcss|postcss|sass|scss|sss|styl|stylus)(?:$|\?)/;

const importLine = `\nimport ${JSON.stringify(MODULE_ID)};\n`;

// Loaded on the side, so a preview starts as fast as production does.
const createOverlayModule = (preview: TeamGrabPreview): string =>
  [
    `window.__TEAM_GRAB_PREVIEW__ = ${JSON.stringify(preview)};`,
    `import(${JSON.stringify(OVERLAY_PATH)}).catch((error) => {`,
    `  console.warn("Team Grab couldn’t load.", error);`,
    `});`,
  ].join("\n");

export const teamGrab = (options: TeamGrabOptions = {}): Plugin => {
  let preview: TeamGrabPreview | null = null;
  return {
    name: "team-grab",
    apply: "build",
    // After whatever turns HTML and TypeScript into JavaScript.
    enforce: "post",
    configResolved: (config) => {
      preview = config.build.lib ? null : resolvePreview(options, config.root);
    },
    resolveId: (id) => (id === MODULE_ID ? RESOLVED_MODULE_ID : undefined),
    load: (id) =>
      id === RESOLVED_MODULE_ID && preview
        ? { code: createOverlayModule(preview), moduleSideEffects: true }
        : undefined,
    // Through the entry and not index.html, because frameworks that render on a
    // server don't have one. The import goes last to keep directives first.
    transform(code, id, transformOptions) {
      if (!preview || transformOptions?.ssr || STYLESHEET_PATTERN.test(id)) return;
      if (!this.getModuleInfo(id)?.isEntry) return;
      return { code: `${code}${importLine}`, map: null };
    },
  };
};
