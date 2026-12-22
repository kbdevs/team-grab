import { CliError } from "../utils/cli-error.js";
import { KEY_HINT, readProjectKey } from "./read-project-key.js";

export const requireProjectKey = (serverAddress: string): string => {
  const projectKey = readProjectKey(serverAddress);
  if (projectKey) return projectKey;
  throw new CliError(`This computer doesn’t have the key to ${serverAddress}. ${KEY_HINT}`);
};
