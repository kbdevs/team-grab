import fs from "node:fs";
import path from "node:path";
import { KEYS_DIRECTORY_NAME, PRIVATE_DIRECTORY_MODE, PRIVATE_FILE_MODE } from "../constants.js";
import { getStateRoot } from "../utils/get-state-root.js";

// By server and not by folder, so every clone and worktree finds the key.
const getKeyPath = (serverAddress: string): string =>
  path.join(getStateRoot(), KEYS_DIRECTORY_NAME, new URL(serverAddress).host.replace(":", "-"));

export const readSavedKey = (serverAddress: string): string => {
  const keyPath = getKeyPath(serverAddress);
  return fs.existsSync(keyPath) ? fs.readFileSync(keyPath, "utf8").trim() : "";
};

export const saveKey = (serverAddress: string, projectKey: string): void => {
  const keyPath = getKeyPath(serverAddress);
  fs.mkdirSync(path.dirname(keyPath), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  fs.writeFileSync(keyPath, `${projectKey}\n`, { mode: PRIVATE_FILE_MODE });
};
