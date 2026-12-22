import type { IncomingMessage } from "node:http";
import { MAX_REQUEST_BODY_BYTES } from "../constants.js";
import { HttpError } from "../utils/http-error.js";

export const readJsonBody = async (request: IncomingMessage): Promise<unknown> => {
  // Checked before reading, while there is still a connection to answer on.
  // Leaving the loop below early closes it.
  if (Number(request.headers["content-length"]) > MAX_REQUEST_BODY_BYTES) {
    throw new HttpError(413, "That comment is too long.");
  }
  const chunks: Buffer[] = [];
  let lengthBytes = 0;
  for await (const chunk of request) {
    lengthBytes += chunk.length;
    if (lengthBytes > MAX_REQUEST_BODY_BYTES) throw new HttpError(413, "That comment is too long.");
    chunks.push(chunk);
  }
  if (lengthBytes === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Send the comment as JSON.");
  }
};
