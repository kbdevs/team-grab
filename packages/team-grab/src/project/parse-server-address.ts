import { PACKAGE_NAME } from "../constants.js";
import { CliError } from "../utils/cli-error.js";

// Where a project's comment server is. This is kept in the repository, so the key
// can't be part of it. The errors don't repeat the value, because it may be there.
export const parseServerAddress = (value: string): string => {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    throw new CliError(
      "The address of the comment server is missing or isn’t complete. It looks like https://team-grab-my-app.example.workers.dev.",
    );
  }
  if (url.pathname !== "/") {
    throw new CliError(
      `The address of the comment server is only ${url.origin}. Remove what comes after it. If that is the key and it has been in a repository, replace it with npx ${PACKAGE_NAME} deploy --new-key.`,
    );
  }
  return url.origin;
};
