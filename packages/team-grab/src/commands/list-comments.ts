import { setTimeout as sleep } from "node:timers/promises";
import { formatComments } from "../../../react-grab/src/team-grab/format-comments.js";
import { needsAgent } from "../../../react-grab/src/team-grab/needs-agent.js";
import { openCommentSource, type CommentSourceOptions } from "../comments/open-comment-source.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { toShellArgument } from "../utils/to-shell-argument.js";

interface ListCommentsOptions extends CommentSourceOptions {
  isJson: boolean;
  isResolvedIncluded: boolean;
  isWaiting: boolean;
}

export const listComments = async (options: ListCommentsOptions): Promise<void> => {
  const source = await openCommentSource(options);
  let comments = await source.read();
  while (options.isWaiting && !comments.some(needsAgent)) {
    await sleep(source.waitIntervalMs);
    comments = await source.read();
  }

  const listedComments = options.isResolvedIncluded
    ? comments
    : comments.filter((comment) => !comment.isResolved);
  if (options.isJson) {
    console.log(JSON.stringify(listedComments, null, 2));
    return;
  }
  const cliCommand = getCliCommand();
  process.stdout.write(
    formatComments({
      comments: listedComments,
      previewUrl: source.previewUrl,
      branch: source.branch,
      cliCommand: `${cliCommand}${source.commandOptions}`,
    }),
  );
  if (comments.some(needsAgent)) return;
  const otherPreviews = await source.listOtherPreviews();
  if (otherPreviews.length === 0) return;
  console.log("\n# Other branches with comments to work on\n");
  for (const { name, openCount } of otherPreviews) {
    console.log(`- ${openCount}: ${cliCommand} comments --branch ${toShellArgument(name)}`);
  }
};
