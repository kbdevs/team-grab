import fs from "node:fs";
import path from "node:path";

// What decides the output of a build, so a cached one is only used again for the
// same branch and never for production.
const HASHED_VARIABLES = [
  "TEAM_GRAB",
  "TEAM_GRAB_KEY",
  "VERCEL_ENV",
  "VERCEL_GIT_COMMIT_REF",
  "NETLIFY",
  "CONTEXT",
  "HEAD",
  "CF_PAGES",
  "CF_PAGES_BRANCH",
  "WORKERS_CI",
  "WORKERS_CI_BRANCH",
];

// These change with every deployment. Counting them would make the cache useless.
const ADDRESS_VARIABLES = [
  "VERCEL_URL",
  "VERCEL_BRANCH_URL",
  "DEPLOY_URL",
  "DEPLOY_PRIME_URL",
  "CF_PAGES_URL",
];

const usesTurborepo = (startDirectory: string): boolean => {
  let directory = startDirectory;
  while (true) {
    if (fs.existsSync(path.join(directory, "turbo.json"))) return true;
    const parentDirectory = path.dirname(directory);
    if (parentDirectory === directory) return false;
    directory = parentDirectory;
  }
};

export const describeTurborepoSetup = (directory: string): string | null =>
  usesTurborepo(directory)
    ? `This repository uses Turborepo, which hides these variables from builds unless they are listed. Add them to the build task in turbo.json:

  "env": ${JSON.stringify(HASHED_VARIABLES).replaceAll(",", ", ")},
  "passThroughEnv": ${JSON.stringify(ADDRESS_VARIABLES).replaceAll(",", ", ")}`
    : null;
