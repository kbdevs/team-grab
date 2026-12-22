import fs from "node:fs";
import path from "node:path";
import { addScriptTag } from "../pages/add-script-tag.js";
import { createScriptTag } from "../pages/create-script-tag.js";
import { findHtmlFiles } from "../pages/find-html-files.js";
import { readPreview } from "../plugins/resolve-preview.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";

interface InjectOptions {
  // Where the build wrote its pages.
  folder: string | undefined;
  previewBranch: string | undefined;
}

// Runs at the end of a build and adds the button to its pages, for sites that
// aren't made with something there is a plugin for.
export const inject = ({ folder, previewBranch }: InjectOptions): void => {
  if (!folder) {
    throw new CliError(
      `Add the folder your build writes its pages to, like ${getCliCommand()} inject dist.`,
    );
  }
  const { preview, message } = readPreview({ previewBranch }, process.cwd());
  console.log(message || "Team Grab: this isn’t a preview build, so its pages stay as they are.");
  if (!preview) return;

  const scriptTag = createScriptTag(preview);
  let pageCount = 0;
  for (const filePath of findHtmlFiles(path.resolve(folder))) {
    const page = addScriptTag(fs.readFileSync(filePath), scriptTag);
    if (!page) continue;
    fs.writeFileSync(filePath, page);
    pageCount += 1;
  }
  if (pageCount === 0) {
    throw new CliError(
      `There are no pages in ${folder}. Name the folder your build writes its HTML files to.`,
    );
  }
  console.log(`Added the button to ${pageCount} ${pageCount === 1 ? "page" : "pages"}.`);
};
