import type {} from "../preview-global.js";
import { encodePreviewName } from "../encode-preview-name.js";
import { TEAM_GRAB_PATH_PREFIX, TEAM_GRAB_SCRIPT_NAME, type TeamGrabPreview } from "../protocol.js";

// For pages this isn't bundled into. The tag points at <server>/<key>/<branch>/team-grab.js,
// or leaves the branch out when whoever added it couldn't know.
const readScriptTag = (): TeamGrabPreview | null => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement) || !script.src) return null;
  const { origin, pathname } = new URL(script.src);
  const [key, ...segments] = pathname.slice(1).split("/");
  if (segments.pop() !== TEAM_GRAB_SCRIPT_NAME) return null;
  return {
    server: `${origin}/${key}`,
    name: decodeURIComponent(segments.join("/")),
    hosts: script.dataset.hosts?.split(" "),
  };
};

// Where this page keeps its comments, or null when the page turns out not to be
// a preview. A page shared through the preview server names nothing: its
// comments are on the same address.
export const findEndpoint = (): string | null => {
  const preview = window.__TEAM_GRAB_PREVIEW__ ?? readScriptTag();
  if (!preview) return TEAM_GRAB_PATH_PREFIX;
  const { host, hostname } = window.location;
  const isPreviewAddress =
    preview.hosts?.some((allowedHost) =>
      allowedHost.startsWith(".") ? hostname.endsWith(allowedHost) : hostname === allowedHost,
    ) ?? true;
  if (!isPreviewAddress) return null;
  return `${preview.server}/${encodePreviewName(preview.name || host)}`;
};
