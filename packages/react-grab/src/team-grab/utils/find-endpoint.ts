import type {} from "../preview-global.js";
import { getCommentEndpoint } from "../get-comment-endpoint.js";
import { TEAM_GRAB_PATH_PREFIX, TEAM_GRAB_SCRIPT_NAME, type TeamGrabPreview } from "../protocol.js";

const SCRIPT_SUFFIX = `/${TEAM_GRAB_SCRIPT_NAME}`;

// For pages this isn't bundled into. The tag points at the preview's link, with
// the name of the script behind it.
const readScriptTag = (): TeamGrabPreview | null => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement) || !script.src) return null;
  const { origin, pathname } = new URL(script.src);
  if (!pathname.endsWith(SCRIPT_SUFFIX)) return null;
  return {
    link: `${origin}${pathname.slice(0, -SCRIPT_SUFFIX.length)}`,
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
  return getCommentEndpoint(preview.link, host);
};
