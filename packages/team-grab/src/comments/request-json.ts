import { CliError } from "../utils/cli-error.js";
import { isRecord } from "../utils/is-record.js";

// Null when the server says nothing has changed.
export const requestJson = async (url: string, body?: unknown): Promise<unknown> => {
  const { origin } = new URL(url);
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new CliError(`Couldn’t reach ${origin}. Is the preview still running?`);
  });
  if (response.status === 204) return null;
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new CliError(
      `${origin} isn’t a Team Grab preview, or it asks people to sign in. Run this on the machine that is sharing it.`,
    );
  }
  const result: unknown = await response.json();
  if (!response.ok) {
    const reason = isRecord(result) && typeof result.error === "string" ? result.error : "";
    throw new CliError(reason || `${origin} answered with status ${response.status}.`);
  }
  return result;
};
