import type { TeamGrabCommentAction } from "../../../react-grab/src/team-grab/protocol.js";
import { openCommentSource, type CommentSourceOptions } from "../comments/open-comment-source.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";

interface UpdateCommentOptions extends CommentSourceOptions {
  action: TeamGrabCommentAction;
  number: string | undefined;
  text: string;
  author: string;
}

const RESULT_BY_ACTION: Record<TeamGrabCommentAction, string> = {
  reply: "Replied to",
  resolve: "Resolved",
  reopen: "Reopened",
  delete: "Deleted",
};

export const updateComment = async (options: UpdateCommentOptions): Promise<void> => {
  const { action, author, text } = options;
  const number = Number(options.number);
  if (!Number.isInteger(number) || number < 1) {
    throw new CliError(`Add the comment’s number, like ${getCliCommand()} ${action} 3.`);
  }
  if (action === "reply" && !text) {
    throw new CliError(
      `Add your reply, like ${getCliCommand()} reply ${number} "Which green should I use?"`,
    );
  }
  const source = await openCommentSource(options);
  await source.applyAction(number, action, {
    author,
    text,
    createdAt: Date.now(),
    isAgent: true,
  });
  console.log(`${RESULT_BY_ACTION[action]} comment ${number}.`);
};
