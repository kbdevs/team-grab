import { needsAgent } from "../../../react-grab/src/tag-team/needs-agent.js";
import type { TagTeamPreviewSummary } from "../../../react-grab/src/tag-team/protocol.js";
import type { CommentLog } from "./create-comment-log.js";
import { createSnapshot } from "./create-snapshot.js";

export const summarizePreview = (name: string, log: CommentLog): TagTeamPreviewSummary => {
  const origins = log
    .read()
    .map((comment) => comment.origin)
    .filter(Boolean)
    .reverse();
  return {
    name,
    openCount: createSnapshot(log, "").comments.filter(needsAgent).length,
    origins: [...new Set(origins)],
  };
};
