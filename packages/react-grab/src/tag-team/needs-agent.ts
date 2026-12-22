import type { TagTeamComment } from "./protocol.js";

// Once an agent has the last word, the ball is with the reviewer.
export const needsAgent = (comment: TagTeamComment): boolean =>
  !comment.isResolved && !comment.messages.at(-1)?.isAgent;
