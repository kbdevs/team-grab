import type { TeamGrabPreview } from "./protocol.js";

declare global {
  interface Window {
    // Set by the installed package before it loads the overlay.
    __TEAM_GRAB_PREVIEW__?: TeamGrabPreview;
  }
}
