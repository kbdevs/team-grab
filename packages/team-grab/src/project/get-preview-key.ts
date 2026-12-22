import { createHmac } from "node:crypto";
import { PREVIEW_KEY_LENGTH_CHARS } from "../constants.js";

// For pages that only learn their name in the browser, from their address. No
// branch can be called this.
export const ANY_PREVIEW = "*";

// What goes into a preview's page instead of the project's own key. It opens the
// comments of that preview and nothing else, so someone who was sent one link
// can't find the other branches or where they are deployed.
export const getPreviewKey = (projectKey: string, previewName: string): string =>
  createHmac("sha256", projectKey)
    .update(previewName)
    .digest("base64url")
    .slice(0, PREVIEW_KEY_LENGTH_CHARS);
