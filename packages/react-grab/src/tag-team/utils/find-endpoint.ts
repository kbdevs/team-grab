import type {} from "../preview-global.js";
import { encodePreviewName } from "../encode-preview-name.js";
import { TAG_TEAM_PATH_PREFIX, TAG_TEAM_SCRIPT_NAME, type TagTeamPreview } from "../protocol.js";

// <script src="<project link>/tag-team.js">, for sites without a build step.
const readScriptTag = (): TagTeamPreview | null => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement) || !script.src) return null;
  const { origin, pathname } = new URL(script.src);
  const scriptPath = `/${TAG_TEAM_SCRIPT_NAME}`;
  if (!pathname.endsWith(scriptPath)) return null;
  return {
    server: `${origin}${pathname.slice(0, -scriptPath.length)}`,
    name: script.dataset.branch ?? "",
  };
};

// Where this page keeps its comments, or null when the page turns out not to be
// a preview. A page shared through the preview server names nothing: its
// comments are on the same address.
export const findEndpoint = (): string | null => {
  const preview = window.__TAG_TEAM_PREVIEW__ ?? readScriptTag();
  if (!preview) return TAG_TEAM_PATH_PREFIX;
  const { host, hostname } = window.location;
  const isPreviewAddress =
    preview.hosts?.some((allowedHost) =>
      allowedHost.startsWith(".") ? hostname.endsWith(allowedHost) : hostname === allowedHost,
    ) ?? true;
  if (!isPreviewAddress) return null;
  return `${preview.server}/${encodePreviewName(preview.name || host)}`;
};
