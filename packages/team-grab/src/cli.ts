import { parseArgs } from "node:util";
import { TEAM_GRAB_AGENT_NAME } from "../../react-grab/src/team-grab/protocol.js";
import { deploy } from "./commands/deploy.js";
import { init } from "./commands/init.js";
import { inject } from "./commands/inject.js";
import { listComments } from "./commands/list-comments.js";
import { printKey } from "./commands/print-key.js";
import { printScriptAddress } from "./commands/print-script-address.js";
import { share } from "./commands/share.js";
import { updateComment } from "./commands/update-comment.js";
import { CliError } from "./utils/cli-error.js";
import { HttpError } from "./utils/http-error.js";
import { parsePort } from "./utils/parse-port.js";

const HELP = `Let anyone with a preview link comment on the page, then hand the comments to your agent.

Add it to a project
  team-grab init                     Put a Comment button on every preview deployment
    --deploy                         Create the comment server without asking
    --name <name>                    What to call it, instead of the name in package.json
    --server <address>               Use a comment server that is already there
  team-grab key                      Print the key your host needs to build previews
  team-grab inject <folder>          Add the button to the pages a build wrote there, for
                                     sites that aren't Next.js or Vite. Previews only
    --branch <name>                  The branch, on a host Team Grab doesn't know
  team-grab script                   Print the address of the button's script, for sites
                                     where a server makes the pages
  team-grab deploy                   Update the project's comment server
    --new-key                        Replace its key, so the old one stops working
    --name <name>                    Its name on Cloudflare, if it has its own domain

Share an app you're running
  team-grab <port or link>           Open a Cloudflare link with commenting on
    --allowed-mail <address>         Only let these people in, like *@acme.com
                                     (needs cloudflared 2026.9.2 or newer)
    --no-tunnel                      Stay on this machine
    --port <number>                  Local port for the shared copy

For your agent
  team-grab comments                 List this branch's comments and the code they point to
    --wait                           Wait until there is something to do
    --all                            Include resolved comments
    --json                           Print the raw data
  team-grab resolve <number> [note]  Close a comment and tell the reviewer what changed
  team-grab reply <number> <text>    Ask the reviewer something
  team-grab reopen <number>          Put a resolved comment back
    --branch <name>                  Work on another branch
    --url <preview link>             Work on the preview at this address
    --local                          Work on the app shared from this machine
    --as <name>                      Name shown to reviewers (default: ${TEAM_GRAB_AGENT_NAME})
`;

const run = async (): Promise<void> => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      all: { type: "boolean", default: false },
      "allowed-mail": { type: "string", multiple: true, default: [] },
      as: { type: "string", default: TEAM_GRAB_AGENT_NAME },
      branch: { type: "string" },
      deploy: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      json: { type: "boolean", default: false },
      local: { type: "boolean", default: false },
      name: { type: "string" },
      "new-key": { type: "boolean", default: false },
      "no-tunnel": { type: "boolean", default: false },
      port: { type: "string", default: "0" },
      server: { type: "string" },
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
    case "init":
      await init({
        server: values.server,
        isDeployAllowed: values.deploy,
        name: values.name,
      });
      return;
    case "inject":
      inject({ folder: commandArguments[0], previewBranch: values.branch });
      return;
    case "key":
      printKey();
      return;
    case "script":
      printScriptAddress();
      return;
    case "deploy":
      await deploy({ name: values.name, isKeyReplaced: values["new-key"] });
      return;
    case "comments":
      await listComments({
        link: values.url ?? commandArguments[0],
        branch: values.branch,
        isLocal: values.local,
        isJson: values.json,
        isResolvedIncluded: values.all,
        isWaiting: values.wait,
      });
      return;
    case "reply":
    case "resolve":
    case "reopen":
      await updateComment({
        link: values.url,
        branch: values.branch,
        isLocal: values.local,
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
