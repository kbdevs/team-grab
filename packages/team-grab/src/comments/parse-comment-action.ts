import type { TeamGrabCommentAction } from "../../../react-grab/src/team-grab/protocol.js";

export const parseCommentAction = (value: string): TeamGrabCommentAction | null => {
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
