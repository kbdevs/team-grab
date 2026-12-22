import { MAX_REQUEST_BODY_BYTES } from "../constants.js";
import { HttpError } from "../utils/http-error.js";

export const readJsonBody = async (request: Request): Promise<unknown> => {
  const tooLong = new HttpError(413, "That comment is too long.");
  // Checked before reading, while there is still a connection to answer on.
  // Leaving the loop below early closes it.
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BODY_BYTES) throw tooLong;

  const decoder = new TextDecoder();
  let lengthBytes = 0;
  let contents = "";
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read().catch(() => {
      throw new HttpError(400, "That comment was cut off. Try again.");
    });
    if (done) break;
    lengthBytes += value.byteLength;
    if (lengthBytes > MAX_REQUEST_BODY_BYTES) throw tooLong;
    contents += decoder.decode(value, { stream: true });
  }
  contents += decoder.decode();
  if (!contents) return {};
  try {
    return JSON.parse(contents);
  } catch {
    throw new HttpError(400, "Send the comment as JSON.");
  }
};
