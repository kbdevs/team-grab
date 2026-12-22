import { TUNNEL_LOG_TAIL_LINES } from "./constants.js";

const KNOWN_FAILURES: ReadonlyArray<{ sign: string; explanation: string }> = [
  {
    sign: "flag provided but not defined: -allowed-mail",
    explanation:
      "Your cloudflared is too old for --allowed-mail. Run brew upgrade cloudflared to get 2026.9.2 or newer.",
  },
  {
    sign: "429 Too Many Requests",
    explanation:
      "Cloudflare is limiting new links from this network because many were opened recently. Wait a few minutes and try again.",
  },
];

export const describeTunnelFailure = (logLines: string[]): string => {
  const log = logLines.join("\n");
  const knownFailure = KNOWN_FAILURES.find(({ sign }) => log.includes(sign));
  if (knownFailure) return knownFailure.explanation;
  return `Cloudflare couldn’t open a link.\n${logLines.slice(-TUNNEL_LOG_TAIL_LINES).join("\n")}`;
};
