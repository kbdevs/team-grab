import type {} from "../../react-grab/src/team-grab/preview-global.js";

// Next.js replaces the variable with what withTeamGrab() put there. Bundlers only
// drop the overlay from a production build when the condition names it directly.
if (process.env.TEAM_GRAB_PREVIEW) {
  window.__TEAM_GRAB_PREVIEW__ = JSON.parse(process.env.TEAM_GRAB_PREVIEW);
  // Loaded on the side, so a preview starts as fast as production does.
  import("./overlay.js").catch((error: unknown) => {
    console.warn("Team Grab couldn’t load.", error);
  });
}
