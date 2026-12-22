import { getPreviewLink } from "../project/get-preview-link.js";
import { getScriptAddress } from "../project/get-script-address.js";
import { requireProjectKey } from "../project/require-project-key.js";
import { requireProjectSettings } from "../project/require-project-settings.js";

export const printScriptAddress = (): void => {
  const { server } = requireProjectSettings();
  const projectKey = requireProjectKey(server);
  console.log(getScriptAddress(getPreviewLink({ server, projectKey }, "")));
};
