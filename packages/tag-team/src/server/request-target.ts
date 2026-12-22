import http, { type ClientRequest, type OutgoingHttpHeaders } from "node:http";
import https from "node:https";

interface RequestTargetOptions {
  target: URL;
  method: string | undefined;
  path: string | undefined;
  headers: OutgoingHttpHeaders;
}

const httpAgent = new http.Agent({ keepAlive: true });
const httpsAgent = new https.Agent({ keepAlive: true });

export const requestTarget = ({ target, ...options }: RequestTargetOptions): ClientRequest => {
  const isSecure = target.protocol === "https:";
  const { request } = isSecure ? https : http;
  return request({
    ...options,
    agent: isSecure ? httpsAgent : httpAgent,
    // URL keeps the brackets on IPv6 hosts, but the socket API wants them gone.
    host: target.hostname.replace(/^\[|\]$/g, ""),
    port: target.port || undefined,
  });
};
