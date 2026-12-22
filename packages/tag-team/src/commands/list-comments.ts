import { setTimeout as sleep } from "node:timers/promises";
import { formatComments } from "../../../react-grab/src/tag-team/format-comments.js";
import { needsAgent } from "../../../react-grab/src/tag-team/needs-agent.js";
import { openCommentSource } from "../comments/open-comment-source.js";
import { getCliCommand } from "../utils/get-cli-command.js";

interface ListCommentsOptions {
  previewLink: string | undefined;
  isJson: boolean;
  isResolvedIncluded: boolean;
  isWaiting: boolean;
}

export const listComments = async (options: ListCommentsOptions): Promise<void> => {
  const source = openCommentSource(options.previewLink);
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
  const urlOption = options.previewLink ? ` --url ${source.previewUrl}` : "";
  process.stdout.write(
    formatComments({
      comments: listedComments,
      previewUrl: source.previewUrl,
      cliCommand: `${getCliCommand()}${urlOption}`,
    }),
  );
};
