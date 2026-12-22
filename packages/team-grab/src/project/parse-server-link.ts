import { CliError } from "../utils/cli-error.js";

// The link to a project on its comment server: the address plus the project's
// key, which is what lets a preview read and post comments.
export const parseServerLink = (value: string): string => {
  const url = URL.canParse(value) ? new URL(value) : null;
  const isWebAddress = url?.protocol === "https:" || url?.protocol === "http:";
  const projectKey = url?.pathname.replace(/^\/+|\/+$/g, "");
  if (!url || !isWebAddress || !projectKey) {
    throw new CliError(
      `“${value}” isn’t a comment server link. It looks like https://team-grab-my-app.example.workers.dev/project-key.`,
    );
  }
  return `${url.origin}/${projectKey}`;
};
