import { spawn, type ChildProcess } from "node:child_process";
import os from "node:os";
import { createInterface } from "node:readline";
import { LOOPBACK_ADDRESS, TUNNEL_START_TIMEOUT_MS } from "./constants.js";
import { describeTunnelFailure } from "./describe-tunnel-failure.js";
import { CliError } from "./utils/cli-error.js";
import { waitUntilResolvable } from "./wait-until-resolvable.js";

interface OpenTunnelOptions {
  port: number;
  allowedMail: string[];
}

export interface Tunnel {
  url: string;
  // False when it couldn't be confirmed that the link works yet.
  isReady: boolean;
  process: ChildProcess;
}

// Quick tunnel names are always hyphenated words, which keeps this from
// matching api.trycloudflare.com in an error message.
const TUNNEL_URL_PATTERN = /https:\/\/[a-z\d]+(?:-[a-z\d]+)+\.trycloudflare\.com/;
const TUNNEL_READY_MESSAGE = "Registered tunnel connection";

export const openTunnel = ({ port, allowedMail }: OpenTunnelOptions): Promise<Tunnel> =>
  new Promise((resolve, reject) => {
    const tunnelProcess = spawn(
      "cloudflared",
      [
        "tunnel",
        "--no-autoupdate",
        // Quick tunnels refuse to start next to a config.yml for another tunnel.
        "--config",
        os.devNull,
        "--url",
        `http://${LOOPBACK_ADDRESS}:${port}`,
        ...allowedMail.flatMap((address) => ["--allowed-mail", address]),
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );
    // Whatever ends this process, don't leave the app exposed behind it.
    process.on("exit", () => tunnelProcess.kill());
    const logLines: string[] = [];
    let isOpen = false;

    const fail = (reason: string): void => {
      clearTimeout(startTimeout);
      tunnelProcess.kill();
      reject(new CliError(reason));
    };
    const startTimeout = setTimeout(
      () => fail(describeTunnelFailure(logLines)),
      TUNNEL_START_TIMEOUT_MS,
    );

    const readLine = (line: string): void => {
      if (isOpen) return;
      logLines.push(line);
      if (!line.includes(TUNNEL_READY_MESSAGE)) return;
      const url = TUNNEL_URL_PATTERN.exec(logLines.join("\n"))?.[0];
      if (!url) return;
      isOpen = true;
      clearTimeout(startTimeout);
      void waitUntilResolvable(new URL(url).hostname).then((isReady) =>
        resolve({ url, isReady, process: tunnelProcess }),
      );
    };
    // Progress goes to stderr, but complaints about options go to stdout.
    createInterface({ input: tunnelProcess.stdout }).on("line", readLine);
    createInterface({ input: tunnelProcess.stderr }).on("line", readLine);

    tunnelProcess.on("error", () => {
      fail(
        "cloudflared isn’t installed. Run brew install cloudflared, or add --no-tunnel to stay on this machine.",
      );
    });
    // "close" and not "exit", which can come before the last lines of output.
    tunnelProcess.on("close", () => fail(describeTunnelFailure(logLines)));
  });
