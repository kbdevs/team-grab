import type { TagTeamPreview } from "./protocol.js";

declare global {
  interface Window {
    // Set by the installed package before it loads the overlay.
    __TAG_TEAM_PREVIEW__?: TagTeamPreview;
  }
}
