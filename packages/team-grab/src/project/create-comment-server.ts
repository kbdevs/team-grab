import { randomBytes } from "node:crypto";
import {
  MAX_SERVER_APP_NAME_LENGTH_CHARS,
  PROJECT_KEY_LENGTH_BYTES,
  SERVER_SUFFIX_LENGTH_BYTES,
} from "../constants.js";
import { deployCommentServer } from "./deploy-comment-server.js";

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

export const createCommentServer = (appName: string): Promise<string> =>
  deployCommentServer({
    name: getServerName(appName),
    projectKey: randomBytes(PROJECT_KEY_LENGTH_BYTES).toString("base64url"),
  });
