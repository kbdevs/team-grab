import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { COMMON_PRODUCTION_BRANCHES, PACKAGE_NAME, PROJECT_FILE_NAME } from "../constants.js";
import { connectApp } from "../install/connect-app.js";
import { describeTurborepoSetup } from "../install/describe-turborepo-setup.js";
import { findApp } from "../install/find-app.js";
import { installPackage } from "../install/install-package.js";
import { createCommentServer } from "../project/create-comment-server.js";
import { parseServerLink } from "../project/parse-server-link.js";
import { parseProjectSettings, type ProjectSettings } from "../project/project-settings.js";
import { CliError } from "../utils/cli-error.js";
import { confirm } from "../utils/confirm.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { getPackageSpecifier } from "../utils/get-package-specifier.js";

interface InitOptions {
  // Use a comment server that is already there.
  server: string | undefined;
  // Put one on the user's Cloudflare account without asking first.
  isDeployAllowed: boolean;
  // What to call it there, when the name in package.json says little.
  name: string | undefined;
}

const chooseServer = async (options: InitOptions, appName: string): Promise<string> => {
  if (options.server) return parseServerLink(options.server);
  if (options.isDeployAllowed) return createCommentServer(appName);
  if (!process.stdin.isTTY) {
    throw new CliError(
      [
        "Comments need a place to live. Choose one:",
        `  ${getCliCommand()} init --deploy`,
        "    Puts a small comment server on your Cloudflare account. It fits the free plan.",
        `  ${getCliCommand()} init --server <link>`,
        "    Uses one that is already there.",
      ].join("\n"),
    );
  }
  console.log(
    "Comments need a place to live, so this puts a small comment server on your Cloudflare account. It fits the free plan.",
  );
  if (!(await confirm("Continue?"))) throw new CliError("Nothing was changed.");
  return createCommentServer(appName);
};

const findDefaultBranch = (directory: string): string => {
  try {
    return execFileSync("git", ["symbolic-ref", "--short", "--quiet", "refs/remotes/origin/HEAD"], {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .replace(/^origin\//, "");
  } catch {
    return "";
  }
};

const createSettings = async (
  options: InitOptions,
  appName: string,
  directory: string,
): Promise<ProjectSettings> => {
  const server = await chooseServer(options, appName);
  const defaultBranch = findDefaultBranch(directory);
  const isUnusual = defaultBranch && !COMMON_PRODUCTION_BRANCHES.includes(defaultBranch);
  return isUnusual ? { server, productionBranch: defaultBranch } : { server };
};

export const init = async (options: InitOptions): Promise<void> => {
  const directory = process.cwd();
  const app = findApp(directory);
  const settingsPath = path.join(directory, PROJECT_FILE_NAME);
  const isNew = Boolean(options.server) || !fs.existsSync(settingsPath);
  const settings = isNew
    ? await createSettings(options, options.name ?? app.name, directory)
    : parseProjectSettings(settingsPath);

  const changedFiles: string[] = [];
  if (app.hasPackageJson && !app.isPackageInstalled) {
    installPackage({
      directory,
      packageSpecifier: `${PACKAGE_NAME}@${getPackageSpecifier()}`,
      // A Next.js server reads its config again when it starts, after some
      // deployments have thrown the development packages out.
      isDevelopmentOnly: app.framework !== "next",
    });
    changedFiles.push(path.join(directory, "package.json"));
  }
  if (isNew) {
    fs.writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);
    changedFiles.push(settingsPath);
  }
  const result = connectApp(app, directory, settings.server);
  changedFiles.push(...result.changedFiles);

  const turborepoInstructions =
    app.framework === "other" ? null : describeTurborepoSetup(directory);

  const fileNames = changedFiles.map((filePath) => `  ${path.relative(directory, filePath)}`);
  const sections = [
    fileNames.length > 0
      ? ["Changed:", ...fileNames].join("\n")
      : "Team Grab was already set up here, so nothing changed.",
    result.instructions,
    turborepoInstructions,
    result.instructions || turborepoInstructions
      ? "Then commit it and push a branch, and its preview gets a Comment button."
      : "Commit this and push a branch. Its preview gets a Comment button, and production stays as it is.",
    `Then have your agent run this on that branch and make the changes:\n  ${getCliCommand()} comments`,
  ];
  console.log(`\n${sections.filter(Boolean).join("\n\n")}`);
};
