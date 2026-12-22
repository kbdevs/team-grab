import type { ServerResponse } from "node:http";

export const sendWebResponse = async (
  response: ServerResponse,
  webResponse: Response,
): Promise<void> => {
  const body = Buffer.from(await webResponse.arrayBuffer());
  if (response.destroyed) return;
  response.writeHead(webResponse.status, Object.fromEntries(webResponse.headers));
  response.end(body);
};
