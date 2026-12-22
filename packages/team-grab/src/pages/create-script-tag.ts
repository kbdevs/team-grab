import { encodePreviewName } from "../../../react-grab/src/team-grab/encode-preview-name.js";
import {
  TEAM_GRAB_SCRIPT_NAME,
  type TeamGrabPreview,
} from "../../../react-grab/src/team-grab/protocol.js";

// Loads the button from the comment server, for pages it isn't bundled into.
export const createScriptTag = ({ server, name, hosts }: TeamGrabPreview): string => {
  const address = name ? `${server}/${encodePreviewName(name)}` : server;
  const hostList = hosts ? ` data-hosts="${hosts.join(" ")}"` : "";
  return `<script async src="${address}/${TEAM_GRAB_SCRIPT_NAME}"${hostList}></script>`;
};
