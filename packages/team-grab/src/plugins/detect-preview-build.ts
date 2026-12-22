import { COMMON_PRODUCTION_BRANCHES } from "../constants.js";

interface PreviewBuild {
  // Empty when the build can't tell which branch it is.
  branch: string;
  // The only addresses the button may show up at, or any address if left out.
  // A build cache can hand a preview's files to production when the code is the
  // same, so the page has to check for itself where it is.
  hosts?: string[];
}

interface DetectPreviewBuildOptions {
  environment: Record<string, string | undefined>;
  productionBranch: string | undefined;
  previewBranch?: string;
  readGitBranch: () => string;
}

const ON_VALUES: readonly (string | undefined)[] = ["on", "true", "1"];
const OFF_VALUES: readonly (string | undefined)[] = ["off", "false", "0"];
const WORKERS_HOSTS = [".workers.dev"];

const getHostnames = (addresses: Array<string | undefined>): string[] =>
  addresses.flatMap((address) => {
    if (!address) return [];
    const url = address.includes("://") ? address : `https://${address}`;
    return URL.canParse(url) ? [new URL(url).hostname] : [];
  });

// Null for production, for local builds, and wherever there's no telling: the
// button must never reach a live site by accident.
export const detectPreviewBuild = ({
  environment,
  productionBranch,
  previewBranch,
  readGitBranch,
}: DetectPreviewBuildOptions): PreviewBuild | null => {
  const isOff = OFF_VALUES.includes(environment.TEAM_GRAB);
  if (isOff) return null;
  if (previewBranch) return { branch: previewBranch };
  const isOn = ON_VALUES.includes(environment.TEAM_GRAB);

  // Cloudflare is the only host here that doesn't say what's production.
  const isOtherThanProduction = (branch: string): boolean =>
    Boolean(branch) && branch !== productionBranch && !COMMON_PRODUCTION_BRANCHES.includes(branch);

  if (environment.VERCEL) {
    const branch = environment.VERCEL_GIT_COMMIT_REF ?? "";
    if (isOn) return { branch };
    const hosts = getHostnames([environment.VERCEL_BRANCH_URL, environment.VERCEL_URL]);
    return environment.VERCEL_ENV === "preview" ? { branch, hosts } : null;
  }
  if (environment.NETLIFY) {
    const branch = environment.HEAD ?? "";
    if (isOn) return { branch };
    const hosts = getHostnames([environment.DEPLOY_PRIME_URL, environment.DEPLOY_URL]);
    const isPreview = ["deploy-preview", "branch-deploy"].includes(environment.CONTEXT ?? "");
    return isPreview ? { branch, hosts } : null;
  }
  if (environment.CF_PAGES) {
    const branch = environment.CF_PAGES_BRANCH ?? "";
    if (isOn) return { branch };
    // https://a1b2c3.my-app.pages.dev becomes .my-app.pages.dev. Production is
    // on my-app.pages.dev itself or on the site's own domain.
    const hosts = getHostnames([environment.CF_PAGES_URL]).map((hostname) =>
      hostname.slice(hostname.indexOf(".")),
    );
    return isOtherThanProduction(branch) ? { branch, hosts } : null;
  }
  if (environment.WORKERS_CI) {
    const branch = environment.WORKERS_CI_BRANCH ?? "";
    if (isOn) return { branch };
    // The build isn't told its address, only that it isn't on the site's domain.
    return isOtherThanProduction(branch) ? { branch, hosts: WORKERS_HOSTS } : null;
  }
  // Build machines often check out a commit and not a branch. Then the name is
  // in a variable, if anywhere.
  const { GITHUB_HEAD_REF, CI_COMMIT_REF_NAME } = environment;
  return isOn ? { branch: readGitBranch() || GITHUB_HEAD_REF || CI_COMMIT_REF_NAME || "" } : null;
};
