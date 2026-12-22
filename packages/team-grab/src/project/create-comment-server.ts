import { randomBytes } from "node:crypto";
import { MAX_SERVER_APP_NAME_LENGTH_CHARS, SERVER_SUFFIX_LENGTH_BYTES } from "../constants.js";
import { createProjectKey } from "./create-project-key.js";
import { deployCommentServer } from "./deploy-comment-server.js";
import { saveKey } from "./saved-keys.js";

const getServerName = (appName: string): string => {
  const slug = appName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, MAX_SERVER_APP_NAME_LENGTH_CHARS)
    .replace(/^-+|-+$/g, "");
  // Deploying under a name that's in use replaces that Worker without asking.
  const suffix = randomBytes(SERVER_SUFFIX_LENGTH_BYTES).toString("hex");
  return ["team-grab", slug, suffix].filter(Boolean).join("-");
};

// Returns the address. The key stays on this machine.
export const createCommentServer = async (appName: string): Promise<string> => {
  const projectKey = createProjectKey();
  const serverAddress = await deployCommentServer({ name: getServerName(appName), projectKey });
  saveKey(serverAddress, projectKey);
  return serverAddress;
};
