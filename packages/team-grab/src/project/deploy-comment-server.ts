import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  PREVIEWS_PATH,
  SERVER_START_CHECK_INTERVAL_MS,
  SERVER_START_TIMEOUT_MS,
  WRANGLER_PACKAGE,
} from "../constants.js";
import { CliError } from "../utils/cli-error.js";
import { isRecord } from "../utils/is-record.js";
import { createWorkerConfig } from "./create-worker-config.js";

interface CommentServer {
  // The Worker's name on the account.
  name: string;
  projectKey: string;
}

const writeWorkerFolder = (directory: string, server: CommentServer): void => {
  const distDirectory = new URL(".", import.meta.url);
  fs.copyFileSync(new URL("worker.js", distDirectory), path.join(directory, "worker.js"));
  // Wrangler hands .txt files to a Worker as text.
  fs.copyFileSync(new URL("overlay.js", distDirectory), path.join(directory, "overlay.txt"));
  fs.writeFileSync(
    path.join(directory, "wrangler.json"),
    JSON.stringify(createWorkerConfig(server)),
  );
};

const readDeployedAddress = (outputPath: string): string | null => {
  if (!fs.existsSync(outputPath)) return null;
  for (const line of fs.readFileSync(outputPath, "utf8").split("\n").filter(Boolean)) {
    const entry: unknown = JSON.parse(line);
    if (!isRecord(entry) || entry.type !== "deploy" || !Array.isArray(entry.targets)) continue;
    const address = entry.targets.find((target) => String(target).endsWith(".workers.dev"));
    if (address) return String(address);
  }
  return null;
};

const isAnswering = async (projectLink: string): Promise<boolean> => {
  try {
    return (await fetch(`${projectLink}/${PREVIEWS_PATH}`)).ok;
  } catch {
    return false;
  }
};

// A new address takes a while to work everywhere.
const waitUntilAnswering = async (projectLink: string): Promise<void> => {
  if (await isAnswering(projectLink)) return;
  console.log("\nWaiting for the comment server to come up…");
  const deadline = Date.now() + SERVER_START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    await sleep(SERVER_START_CHECK_INTERVAL_MS);
    if (await isAnswering(projectLink)) return;
  }
  console.log("It isn’t answering yet. Give it a few more minutes before you try a preview.");
};

// Puts the comment server on the account Wrangler is signed in to, and returns
// the project's link. Doing it again updates the code and keeps the comments.
export const deployCommentServer = async (server: CommentServer): Promise<string> => {
  // Away from the project, so Wrangler doesn't pick up the app's own config.
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "team-grab-server-"));
  const outputPath = path.join(directory, "output.ndjson");
  try {
    writeWorkerFolder(directory, server);
    const { status } = spawnSync("npx", ["--yes", WRANGLER_PACKAGE, "deploy"], {
      cwd: directory,
      env: {
        ...process.env,
        WRANGLER_OUTPUT_FILE_PATH: outputPath,
        WRANGLER_HIDE_BANNER: "true",
      },
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    const address = status === 0 ? readDeployedAddress(outputPath) : null;
    if (!address) {
      throw new CliError(
        `The comment server isn’t up; Wrangler’s message above says why. If you aren’t signed in to Cloudflare, run npx ${WRANGLER_PACKAGE} login and try again.`,
      );
    }
    const projectLink = `${address}/${server.projectKey}`;
    await waitUntilAnswering(projectLink);
    return projectLink;
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
