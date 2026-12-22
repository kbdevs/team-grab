import { execFileSync } from "node:child_process";

// Empty outside a repository and when no branch is checked out, which is how
// many build machines work.
export const getGitBranch = (directory: string): string => {
  try {
    return execFileSync("git", ["symbolic-ref", "--short", "--quiet", "HEAD"], {
      cwd: directory,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
};
