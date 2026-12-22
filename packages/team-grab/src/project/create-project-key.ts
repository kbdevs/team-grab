import { randomBytes } from "node:crypto";
import { PROJECT_KEY_LENGTH_BYTES } from "../constants.js";

export const createProjectKey = (): string =>
  randomBytes(PROJECT_KEY_LENGTH_BYTES).toString("base64url");
