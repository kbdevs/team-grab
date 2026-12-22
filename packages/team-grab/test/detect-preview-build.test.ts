import { expect, test } from "vite-plus/test";
import { detectPreviewBuild } from "../src/plugins/detect-preview-build.js";

const detect = (environment: Record<string, string>, productionBranch?: string) =>
  detectPreviewBuild({ environment, productionBranch, readGitBranch: () => "from-git" });

const VERCEL = {
  VERCEL: "1",
  VERCEL_ENV: "preview",
  VERCEL_GIT_COMMIT_REF: "fix-nav",
  VERCEL_BRANCH_URL: "my-app-git-fix-nav-acme.vercel.app",
  VERCEL_URL: "my-app-a1b2c3-acme.vercel.app",
};
const NETLIFY = {
  NETLIFY: "true",
  CONTEXT: "deploy-preview",
  HEAD: "fix-nav",
  DEPLOY_PRIME_URL: "https://deploy-preview-12--my-app.netlify.app",
  DEPLOY_URL: "https://a1b2c3--my-app.netlify.app",
};
const PAGES = {
  CF_PAGES: "1",
  CF_PAGES_BRANCH: "fix-nav",
  CF_PAGES_URL: "https://a1b2c3.my-app.pages.dev",
};
const WORKERS = { WORKERS_CI: "1", WORKERS_CI_BRANCH: "fix-nav" };

const NETLIFY_HOSTS = ["deploy-preview-12--my-app.netlify.app", "a1b2c3--my-app.netlify.app"];

test.each([
  ["Vercel", VERCEL, [VERCEL.VERCEL_BRANCH_URL, VERCEL.VERCEL_URL]],
  ["Netlify pull request", NETLIFY, NETLIFY_HOSTS],
  ["Netlify branch", { ...NETLIFY, CONTEXT: "branch-deploy" }, NETLIFY_HOSTS],
  ["Cloudflare Pages", PAGES, [".my-app.pages.dev"]],
  ["Cloudflare Workers", WORKERS, [".workers.dev"]],
])("comments are on for a %s preview, at its own addresses", (_name, environment, hosts) => {
  expect(detect(environment)).toEqual({ branch: "fix-nav", hosts });
});

test.each([
  ["a build on someone's computer", {}],
  ["a build in some other CI", { CI: "true", GITHUB_ACTIONS: "true", GITHUB_HEAD_REF: "fix-nav" }],
  ["Vercel production", { ...VERCEL, VERCEL_ENV: "production" }],
  ["vercel dev", { ...VERCEL, VERCEL_ENV: "development" }],
  ["Vercel without its system variables", { VERCEL: "1" }],
  ["Netlify production", { ...NETLIFY, CONTEXT: "production" }],
  ["netlify dev", { ...NETLIFY, CONTEXT: "dev" }],
  ["Cloudflare Pages on main", { ...PAGES, CF_PAGES_BRANCH: "main" }],
  ["Cloudflare Pages without a branch", { CF_PAGES: "1", CF_PAGES_URL: PAGES.CF_PAGES_URL }],
  ["Cloudflare Workers on master", { ...WORKERS, WORKERS_CI_BRANCH: "master" }],
])("comments stay off for %s", (_name, environment) => {
  expect(detect(environment)).toBeNull();
});

test("a preview that isn't told its address shows the button nowhere", () => {
  const { VERCEL_BRANCH_URL: _branchUrl, VERCEL_URL: _url, ...environment } = VERCEL;
  expect(detect(environment)).toEqual({ branch: "fix-nav", hosts: [] });
});

test("a production branch with another name counts too, next to main and master", () => {
  const detectBranch = (branch: string) =>
    detect({ ...WORKERS, WORKERS_CI_BRANCH: branch }, "release");
  expect(detectBranch("release")).toBeNull();
  expect(detectBranch("main")).toBeNull();
  expect(detectBranch("fix-nav")).not.toBeNull();
});

test("TEAM_GRAB has the last word, about any address", () => {
  expect(detect({ ...VERCEL, TEAM_GRAB: "off" })).toBeNull();
  for (const environment of [VERCEL, NETLIFY, PAGES, WORKERS]) {
    expect(detect({ ...environment, TEAM_GRAB: "on" })).toEqual({ branch: "fix-nav" });
  }
  expect(detect({ ...PAGES, CF_PAGES_BRANCH: "main", TEAM_GRAB: "true" })).toEqual({
    branch: "main",
  });
  expect(detect({ TEAM_GRAB: "on" })).toEqual({ branch: "from-git" });
});

test("a project can name the branch itself, for a host that isn't known", () => {
  const detectNamed = (previewBranch: string | undefined, environment = {}) =>
    detectPreviewBuild({
      environment,
      previewBranch,
      productionBranch: undefined,
      readGitBranch: () => "from-git",
    });
  expect(detectNamed("fix-nav")).toEqual({ branch: "fix-nav" });
  expect(detectNamed("fix-nav", { TEAM_GRAB: "off" })).toBeNull();
  // The variable it comes from isn't set in production.
  expect(detectNamed(undefined)).toBeNull();
  expect(detectNamed("")).toBeNull();
});

test("a CI that checks out a commit instead of a branch names it in a variable", () => {
  const detectDetached = (environment: Record<string, string>) =>
    detectPreviewBuild({ environment, productionBranch: undefined, readGitBranch: () => "" });
  expect(detectDetached({ TEAM_GRAB: "on", GITHUB_HEAD_REF: "fix-nav" })?.branch).toBe("fix-nav");
  expect(detectDetached({ TEAM_GRAB: "on" })?.branch).toBe("");
});
