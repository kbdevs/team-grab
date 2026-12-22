import fs from "node:fs";
import path from "node:path";
import { PACKAGE_NAME } from "../constants.js";

const CLI_NAME = "tag-team";
const PROJECT_BINARIES = path.join("node_modules", ".bin");

const isInstalledIn = (directory: string): boolean => fs.existsSync(path.join(directory, CLI_NAME));

const isInstalledInProject = (): boolean => {
  let directory = process.cwd();
  while (true) {
    if (isInstalledIn(path.join(directory, PROJECT_BINARIES))) return true;
    const parentDirectory = path.dirname(directory);
    if (parentDirectory === directory) return false;
    directory = parentDirectory;
  }
};

// What to tell an agent to type. npx puts a project's own binaries on the PATH
// of whatever it runs, but they aren't there in the agent's shell. And
// `npx tag-team` would fetch a stranger's package where this one isn't installed.
export const getCliCommand = (): string => {
  const searchDirectories = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const isGlobal = searchDirectories.some(
    (directory) => !directory.includes(PROJECT_BINARIES) && isInstalledIn(directory),
  );
  if (isGlobal) return CLI_NAME;
  const scriptPath = path.resolve(process.argv[1]);
  const isRunByNpx = scriptPath.split(path.sep).includes("_npx");
  return isInstalledInProject() || isRunByNpx
    ? `npx ${PACKAGE_NAME}`
    : `node ${JSON.stringify(scriptPath)}`;
};
