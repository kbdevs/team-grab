import { requireProjectKey } from "../project/require-project-key.js";
import { requireProjectSettings } from "../project/require-project-settings.js";

// Nothing else, so it can go straight into a host's command line.
export const printKey = (): void => {
  console.log(requireProjectKey(requireProjectSettings().server));
};
