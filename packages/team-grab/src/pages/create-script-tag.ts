import type { TeamGrabPreview } from "../../../react-grab/src/team-grab/protocol.js";
import { getScriptAddress } from "../project/get-script-address.js";

// Loads the button from the comment server, for pages it isn't bundled into.
export const createScriptTag = ({ link, hosts }: TeamGrabPreview): string => {
  const hostList = hosts ? ` data-hosts="${hosts.join(" ")}"` : "";
  return `<script async src="${getScriptAddress(link)}"${hostList}></script>`;
};
