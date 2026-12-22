import fs from "node:fs";
import path from "node:path";
import { PACKAGE_NAME } from "../constants.js";
import { getPackageSpecifier } from "./get-package-specifier.js";

const PROJECT_BINARIES = path.join("node_modules", ".bin");

const isInstalledIn = (directory: string): boolean =>
  fs.existsSync(path.join(directory, PACKAGE_NAME));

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
// of whatever it runs, but they aren't there in the agent's shell. And where this
// package isn't installed, `npx team-grab` runs whatever npm has by that name.
export const getCliCommand = (): string => {
  const searchDirectories = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const isGlobal = searchDirectories.some(
    (directory) => !directory.includes(PROJECT_BINARIES) && isInstalledIn(directory),
  );
  if (isGlobal) return PACKAGE_NAME;
  if (isInstalledInProject()) return `npx ${PACKAGE_NAME}`;
  const scriptPath = path.resolve(process.argv[1]);
  const isRunByNpx = scriptPath.split(path.sep).includes("_npx");
  return isRunByNpx ? `npx --yes ${getPackageSpecifier()}` : `node ${JSON.stringify(scriptPath)}`;
};
