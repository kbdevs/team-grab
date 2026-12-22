import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PROJECT_FILE_NAME } from "../constants.js";
import { CliError } from "../utils/cli-error.js";
import { isRecord } from "../utils/is-record.js";
import { parseServerLink } from "./parse-server-link.js";

export interface ProjectSettings {
  // The project's link on its comment server.
  server: string;
  // Never gets comments, like main and master. Only matters on Cloudflare, which
  // doesn't tell a build whether it's for production.
  productionBranch?: string;
}

const findAbove = (startDirectory: string): string | null => {
  let directory = path.resolve(startDirectory);
  while (true) {
    const filePath = path.join(directory, PROJECT_FILE_NAME);
    if (fs.existsSync(filePath)) return filePath;
    const parentDirectory = path.dirname(directory);
    const isRepositoryRoot = fs.existsSync(path.join(directory, ".git"));
    if (isRepositoryRoot || parentDirectory === directory) return null;
    directory = parentDirectory;
  }
};

// Agents often sit at the root of a monorepo while the app is further down.
const findBelow = (directory: string): string | null => {
  try {
    const output = execFileSync("git", ["ls-files", "-z", "--", `:(glob)**/${PROJECT_FILE_NAME}`], {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const filePaths = output.split("\0").filter(Boolean);
    if (filePaths.length > 1) {
      throw new CliError(
        `There are ${filePaths.length} apps with Team Grab here. Run this in the folder of the one you mean:\n${filePaths.map((filePath) => `  ${path.dirname(filePath)}`).join("\n")}`,
      );
    }
    return filePaths.length === 1 ? path.join(directory, filePaths[0]) : null;
  } catch (error) {
    if (error instanceof CliError) throw error;
    return null;
  }
};

export const parseProjectSettings = (filePath: string): ProjectSettings => {
  let settings: unknown;
  try {
    settings = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    throw new CliError(`${filePath} isn’t valid JSON.`);
  }
  const { server, productionBranch } = isRecord(settings) ? settings : {};
  return {
    server: parseServerLink(typeof server === "string" ? server : ""),
    productionBranch: typeof productionBranch === "string" ? productionBranch : undefined,
  };
};

export const readProjectSettings = (startDirectory: string): ProjectSettings | null => {
  // Lets an open-source project keep the link out of its repository.
  const server = process.env.TEAM_GRAB_SERVER;
  if (server) return { server: parseServerLink(server) };
  const filePath = findAbove(startDirectory) ?? findBelow(startDirectory);
  return filePath ? parseProjectSettings(filePath) : null;
};
