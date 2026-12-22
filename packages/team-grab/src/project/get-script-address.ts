import { TEAM_GRAB_SCRIPT_NAME } from "../../../react-grab/src/team-grab/protocol.js";

export const getScriptAddress = (previewLink: string): string =>
  `${previewLink}/${TEAM_GRAB_SCRIPT_NAME}`;
