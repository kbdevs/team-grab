import { createRequire } from "node:module";
import path from "node:path";

const FIRST_VERSION_MAJOR = 16;
const FIRST_VERSION_MINOR = 3;

// Since 16.3 a config can add code to every page by itself. Before that the
// project needs an instrumentation-client file that imports it.
export const canInjectIntoNext = (projectDirectory: string): boolean => {
  try {
    const requireFromProject = createRequire(path.join(projectDirectory, "package.json"));
    const { version }: { version: string } = requireFromProject("next/package.json");
    const [major, minor] = version.split(".").map(Number);
    return (
      major > FIRST_VERSION_MAJOR || (major === FIRST_VERSION_MAJOR && minor >= FIRST_VERSION_MINOR)
    );
  } catch {
    return true;
  }
};
