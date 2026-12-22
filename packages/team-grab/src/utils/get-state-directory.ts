import fs from "node:fs";
import path from "node:path";
import { PROJECT_HASH_LENGTH_CHARS } from "../constants.js";
import { getStateRoot } from "./get-state-root.js";
import { hashText } from "./hash-text.js";

const findProjectDirectory = (startDirectory: string): string => {
  let directory = startDirectory;
  while (!fs.existsSync(path.join(directory, ".git"))) {
    const parentDirectory = path.dirname(directory);
    if (parentDirectory === directory) return startDirectory;
    directory = parentDirectory;
  }
  return directory;
};

// Keyed by project but kept in the home folder: a file inside the project could
// be committed and replayed to the next agent, and saving a comment there would
// trigger the dev server's file watcher.
export const getStateDirectory = (): string => {
  const projectDirectory = findProjectDirectory(fs.realpathSync(process.cwd()));
  const projectHash = hashText(projectDirectory, PROJECT_HASH_LENGTH_CHARS);
  return path.join(getStateRoot(), `${path.basename(projectDirectory) || "root"}-${projectHash}`);
};
