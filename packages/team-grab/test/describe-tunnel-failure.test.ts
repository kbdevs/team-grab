import { expect, test } from "vite-plus/test";
import { describeTunnelFailure } from "../src/describe-tunnel-failure.js";

test("explains Cloudflare's rate limit", () => {
  const explanation = describeTunnelFailure([
    "2026-12-22T01:17:41Z INF Requesting new quick Tunnel on trycloudflare.com...",
    "2026-12-22T01:17:41Z ERR Error unmarshaling QuickTunnel response: error code: 1015",
    ` error="invalid character 'e' looking for beginning of value" status_code="429 Too Many Requests"`,
  ]);
  expect(explanation).toContain("Wait a few minutes and try again.");
  expect(explanation).not.toContain("unmarshal");
});

test("explains a cloudflared that predates email gates", () => {
  const explanation = describeTunnelFailure([
    "Incorrect Usage: flag provided but not defined: -allowed-mail",
    "NAME:",
    "   cloudflared tunnel - Use Cloudflare Tunnel to expose private services",
  ]);
  expect(explanation).toContain("brew upgrade cloudflared");
});

test("shows the end of the log for anything else", () => {
  const explanation = describeTunnelFailure([
    "first",
    ...Array.from({ length: 9 }, () => "more"),
    "last",
  ]);
  expect(explanation).toContain("last");
  expect(explanation).not.toContain("first");
});
