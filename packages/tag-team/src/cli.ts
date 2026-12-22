import { parseArgs } from "node:util";
import { TAG_TEAM_AGENT_NAME } from "../../react-grab/src/tag-team/protocol.js";
import { listComments } from "./commands/list-comments.js";
import { share } from "./commands/share.js";
import { updateComment } from "./commands/update-comment.js";
import { CliError } from "./utils/cli-error.js";
import { HttpError } from "./utils/http-error.js";
import { parsePort } from "./utils/parse-port.js";

const HELP = `Share a preview anyone can comment on, then hand the comments to your agent.

Share
  tag-team <port or link>          Open a Cloudflare link with commenting on
    --allowed-mail <address>       Only let these people in, like *@acme.com
                                   (needs cloudflared 2026.9.2 or newer)
    --no-tunnel                    Stay on this machine
    --port <number>                Local port for the shared copy

For your agent
  tag-team comments                List open comments with the code they point to
    --wait                         Wait until there is something to do
    --all                          Include resolved comments
    --json                         Print the raw data
  tag-team resolve <number> [note] Close a comment and tell the reviewer what changed
  tag-team reply <number> <text>   Ask the reviewer something
  tag-team reopen <number>         Put a resolved comment back
    --url <preview link>           Work on a preview from another folder or machine
    --as <name>                    Name shown to reviewers (default: ${TAG_TEAM_AGENT_NAME})
`;

const run = async (): Promise<void> => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      all: { type: "boolean", default: false },
      "allowed-mail": { type: "string", multiple: true, default: [] },
      as: { type: "string", default: TAG_TEAM_AGENT_NAME },
      help: { type: "boolean", short: "h", default: false },
      json: { type: "boolean", default: false },
      "no-tunnel": { type: "boolean", default: false },
      port: { type: "string", default: "0" },
      url: { type: "string" },
      version: { type: "boolean", short: "v", default: false },
      wait: { type: "boolean", default: false },
    },
  });
  const [command, ...commandArguments] = positionals;

  if (values.version) {
    console.log(process.env.VERSION);
    return;
  }
  if (values.help || !command) {
    process.stdout.write(HELP);
    return;
  }

  switch (command) {
    case "comments":
      await listComments({
        previewLink: values.url ?? commandArguments[0],
        isJson: values.json,
        isResolvedIncluded: values.all,
        isWaiting: values.wait,
      });
      return;
    case "reply":
    case "resolve":
    case "reopen":
      await updateComment({
        previewLink: values.url,
        action: command,
        number: commandArguments[0],
        text: commandArguments.slice(1).join(" ").trim(),
        author: values.as,
      });
      return;
    default:
      await share({
        target: command,
        port: parsePort(values.port),
        isTunnelEnabled: !values["no-tunnel"],
        allowedMail: values["allowed-mail"],
      });
  }
};

// parseArgs explains unknown and incomplete options well enough on its own.
const isUsageError = (error: unknown): error is Error =>
  error instanceof Error && "code" in error && String(error.code).startsWith("ERR_PARSE_ARGS");

run().catch((error: unknown) => {
  const isExpected = error instanceof CliError || error instanceof HttpError || isUsageError(error);
  console.error(isExpected ? error.message : error);
  process.exit(1);
});
