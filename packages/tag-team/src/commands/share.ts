import fs from "node:fs";
import { createCommentLog } from "../comments/comment-log.js";
import { getLogDirectory, savePreviewRecord } from "../comments/preview-record.js";
import { LOOPBACK_ADDRESS, TARGET_PROBE_TIMEOUT_MS } from "../constants.js";
import { openTunnel } from "../open-tunnel.js";
import { createPreviewServer } from "../server/create-preview-server.js";
import { CliError } from "../utils/cli-error.js";
import { getCliCommand } from "../utils/get-cli-command.js";
import { parseTarget } from "../utils/parse-target.js";

interface ShareOptions {
  target: string;
  port: number;
  isTunnelEnabled: boolean;
  allowedMail: string[];
}

const isAnswering = async (target: URL): Promise<boolean> => {
  try {
    await fetch(target, {
      redirect: "manual",
      signal: AbortSignal.timeout(TARGET_PROBE_TIMEOUT_MS),
    });
    return true;
  } catch {
    return false;
  }
};

export const share = async (options: ShareOptions): Promise<void> => {
  const target = parseTarget(options.target);
  const logDirectory = getLogDirectory(target);
  const server = createPreviewServer({
    target,
    log: createCommentLog(logDirectory),
    overlaySource: fs.readFileSync(new URL("./overlay.js", import.meta.url), "utf8"),
  });

  const port = await new Promise<number>((resolve, reject) => {
    server.once("error", () => {
      reject(new CliError(`Port ${options.port} is taken. Choose another with --port.`));
    });
    server.listen(options.port, LOOPBACK_ADDRESS, () => {
      const address = server.address();
      resolve(address && typeof address === "object" ? address.port : options.port);
    });
  });
  if (!(await isAnswering(target))) {
    console.error(
      `Nothing is answering at ${target.origin} yet. Start the app and the link will work.\n`,
    );
  }

  let previewOrigin = `http://localhost:${port}`;
  if (options.isTunnelEnabled) {
    // Without a handler these skip the exit event that closes the tunnel.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => process.exit(0));
    const tunnel = await openTunnel({ port, allowedMail: options.allowedMail });
    previewOrigin = tunnel.url;
    tunnel.process.on("exit", () => {
      console.error(
        "The Cloudflare link closed. Run the command again for a new one; comments are kept.",
      );
      process.exit(1);
    });
  }

  savePreviewRecord({ previewUrl: previewOrigin, logDirectory });
  const audience = options.isTunnelEnabled
    ? options.allowedMail.length > 0
      ? `Only ${options.allowedMail.join(", ")} can open it.`
      : "Anyone with the link can open the app and comment."
    : "Only this machine can open it.";
  console.log(
    [
      `Preview   ${previewOrigin}${target.pathname}${target.search}`,
      `App       ${target.origin}`,
      "",
      `${audience} Press Ctrl+C to stop sharing. Comments are kept.`,
      "",
      "Then ask your agent to run this and make the changes:",
      `  ${getCliCommand()} comments`,
    ].join("\n"),
  );
};
