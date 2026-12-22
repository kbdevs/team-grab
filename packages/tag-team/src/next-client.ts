import type {} from "../../react-grab/src/tag-team/preview-global.js";

// Next.js replaces the variable with what withTagTeam() put there. Bundlers only
// drop the overlay from a production build when the condition names it directly.
if (process.env.TAG_TEAM_PREVIEW) {
  window.__TAG_TEAM_PREVIEW__ = JSON.parse(process.env.TAG_TEAM_PREVIEW);
  // Loaded on the side, so a preview starts as fast as production does.
  import("./overlay.js").catch((error: unknown) => {
    console.warn("Tag Team couldn’t load.", error);
  });
}
