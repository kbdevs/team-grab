import { KEY_VARIABLE, PACKAGE_NAME } from "../constants.js";
import { readSavedKey } from "./saved-keys.js";

export const KEY_HINT = `Set it as ${KEY_VARIABLE}. On the computer that set this up, npx ${PACKAGE_NAME} key prints it.`;

// From the settings of whatever runs this, or from the computer that set the
// project up. Empty when neither has it.
export const readProjectKey = (serverAddress: string): string =>
  process.env[KEY_VARIABLE]?.trim() || readSavedKey(serverAddress);
