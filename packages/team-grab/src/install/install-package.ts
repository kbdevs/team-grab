import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CliError } from "../utils/cli-error.js";

type PackageManager = "bun" | "npm" | "pnpm" | "yarn";

const PACKAGE_MANAGER_BY_LOCKFILE: ReadonlyArray<[string, PackageManager]> = [
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["package-lock.json", "npm"],
];

const detectPackageManager = (startDirectory: string): PackageManager => {
  let directory = startDirectory;
  while (true) {
    for (const [lockfile, packageManager] of PACKAGE_MANAGER_BY_LOCKFILE) {
      if (fs.existsSync(path.join(directory, lockfile))) return packageManager;
    }
    const parentDirectory = path.dirname(directory);
    if (parentDirectory === directory) return "npm";
    directory = parentDirectory;
  }
};

interface InstallPackageOptions {
  directory: string;
  packageSpecifier: string;
  isDevelopmentOnly: boolean;
}

export const installPackage = (options: InstallPackageOptions): void => {
  const { directory, packageSpecifier, isDevelopmentOnly } = options;
  const packageManager = detectPackageManager(directory);
  const packageArguments = [packageManager === "npm" ? "install" : "add"];
  if (isDevelopmentOnly) packageArguments.push("-D");
  // pnpm wants to hear it twice before it adds something to a workspace root.
  const isWorkspaceRoot = fs.existsSync(path.join(directory, "pnpm-workspace.yaml"));
  if (packageManager === "pnpm" && isWorkspaceRoot) packageArguments.push("-w");
  packageArguments.push(packageSpecifier);

  const { status } = spawnSync(packageManager, packageArguments, {
    cwd: directory,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (status !== 0) {
    throw new CliError(
      `Couldn’t install the package. Run this, then team-grab init again:\n  ${packageManager} ${packageArguments.join(" ")}`,
    );
  }
};
