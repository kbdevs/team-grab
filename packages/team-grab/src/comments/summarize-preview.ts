import { needsAgent } from "../../../react-grab/src/team-grab/needs-agent.js";
import type { TeamGrabPreviewSummary } from "../../../react-grab/src/team-grab/protocol.js";
import type { CommentLog } from "./create-comment-log.js";
import { createSnapshot } from "./create-snapshot.js";

export const summarizePreview = (name: string, log: CommentLog): TeamGrabPreviewSummary => {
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
