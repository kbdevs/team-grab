import type { TagTeamCommentAction } from "../../../react-grab/src/tag-team/protocol.js";

export const parseCommentAction = (value: string): TagTeamCommentAction | null => {
  switch (value) {
    case "reply":
    case "resolve":
    case "reopen":
    case "delete":
      return value;
    default:
      return null;
  }
};
