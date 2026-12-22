import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { teamGrab } from "../dist/vite.js";
import { BRANCH_PLACEHOLDER, BUILT_SITE_VARIABLE, PROJECT_PLACEHOLDER } from "./constants.js";

const siteDirectory = fileURLToPath(new URL("./site", import.meta.url));

// Builds the test site once, the way a host builds a preview. Tests swap the
// placeholders for a branch and a comment server of their own.
const buildSite = async (): Promise<() => void> => {
  const outputDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "team-grab-e2e-site-"));
  Object.assign(process.env, {
    [BUILT_SITE_VARIABLE]: outputDirectory,
    TEAM_GRAB_KEY: PROJECT_PLACEHOLDER.projectKey,
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: BRANCH_PLACEHOLDER,
    VERCEL_BRANCH_URL: "localhost",
  });
  await build({
    root: siteDirectory,
    configFile: false,
    logLevel: "warn",
    plugins: [teamGrab({ server: PROJECT_PLACEHOLDER.server })],
    build: {
      outDir: outputDirectory,
      emptyOutDir: true,
      rollupOptions: {
        input: ["index.html", "cart.html"].map((fileName) => path.join(siteDirectory, fileName)),
      },
    },
  });
  return () => fs.rmSync(outputDirectory, { recursive: true, force: true });
};

export default buildSite;
