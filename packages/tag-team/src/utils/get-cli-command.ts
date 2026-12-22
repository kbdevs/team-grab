import fs from "node:fs";
import path from "node:path";

const CLI_NAME = "tag-team";

// What to tell an agent to type: the short name when it's installed, otherwise
// the exact command that is running now.
export const getCliCommand = (): string => {
  const searchDirectories = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  const isInstalled = searchDirectories.some((directory) =>
    fs.existsSync(path.join(directory, CLI_NAME)),
  );
  return isInstalled ? CLI_NAME : `node ${JSON.stringify(path.resolve(process.argv[1]))}`;
};
