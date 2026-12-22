import http from "node:http";
import type { AddressInfo } from "node:net";
import net from "node:net";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { describe, expect, onTestFinished, test } from "vite-plus/test";
import { PAGE_HEADERS, sendRequest, startApp, startPreview } from "./start-server.js";

const OVERLAY_TAG = /<script src="\/__team-grab\/overlay\.\w+\.js"><\/script>/;

const sendHtml = (response: http.ServerResponse, html: string): void => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
};

describe("adding the overlay to pages", () => {
  test("puts the script first in <head> and keeps multi-byte text intact", async () => {
    const appUrl = await startApp((_request, response) =>
      sendHtml(
        response,
        "<!doctype html><html><head lang='日本'><title>café 🎉</title></head></html>",
      ),
    );
    const { previewUrl } = await startPreview(appUrl);
    const { body } = await sendRequest(previewUrl, { headers: PAGE_HEADERS });
    expect(body.replace(OVERLAY_TAG, "[overlay]")).toBe(
      "<!doctype html><html><head lang='日本'>[overlay]<title>café 🎉</title></head></html>",
    );
  });

  test.each([
    [
      "no head",
      "<!doctype html><html lang='en'><body>Hi</body></html>",
      "<!doctype html><html lang='en'>[overlay]<body>Hi</body></html>",
    ],
    ["only a doctype", "<!doctype html><p>Hi</p>", "<!doctype html>[overlay]<p>Hi</p>"],
    ["bare markup", "<p>Hi</p>", "[overlay]<p>Hi</p>"],
    [
      "a header element",
      "<html><header>Hi</header></html>",
      "<html>[overlay]<header>Hi</header></html>",
    ],
  ])("handles a page with %s", async (_name, html, expected) => {
    const { previewUrl } = await startPreview(
      await startApp((_request, response) => sendHtml(response, html)),
    );
    const { body } = await sendRequest(previewUrl, { headers: PAGE_HEADERS });
    expect(body.replace(OVERLAY_TAG, "[overlay]")).toBe(expected);
  });

  test.each([
    ["gzip", gzipSync],
    ["br", brotliCompressSync],
  ])("edits pages a host insists on sending as %s", async (encoding, compress) => {
    const appUrl = await startApp((_request, response) => {
      const body = compress("<html><head></head><body>Zipped</body></html>");
      response.writeHead(200, {
        "content-type": "text/html",
        "content-encoding": encoding,
        "content-length": body.length,
      });
      response.end(body);
    });
    const { previewUrl } = await startPreview(appUrl);
    const { body, headers } = await sendRequest(previewUrl, { headers: PAGE_HEADERS });
    expect(body).toMatch(OVERLAY_TAG);
    expect(body).toContain("Zipped");
    expect(headers["content-encoding"]).toBeUndefined();
    expect(headers["content-length"]).toBeUndefined();
  });

  test("streams: the start of a page arrives before the app finishes it", async () => {
    let finishPage = (): void => {};
    const appUrl = await startApp((_request, response) => {
      response.writeHead(200, { "content-type": "text/html" });
      response.write("<html><head></head><body>shell");
      finishPage = () => response.end("late</body></html>");
    });
    const { previewUrl } = await startPreview(appUrl);
    const firstChunk = await new Promise<string>((resolve) => {
      http.get(previewUrl, { headers: PAGE_HEADERS }, (response) => {
        response.once("data", (chunk: Buffer) => resolve(chunk.toString()));
      });
    });
    finishPage();
    expect(firstChunk).toContain("shell");
    expect(firstChunk).toMatch(OVERLAY_TAG);
  });

  test("leaves HTML loaded by fetch(), iframes and other files alone", async () => {
    const appUrl = await startApp((request, response) => {
      if (request.url === "/data.json") {
        response.writeHead(200, { "content-type": "application/json", "content-length": 2 });
        response.end("{}");
        return;
      }
      sendHtml(response, "<html><head></head></html>");
    });
    const { previewUrl } = await startPreview(appUrl);
    for (const destination of ["empty", "iframe"]) {
      const { body } = await sendRequest(previewUrl, {
        headers: { ...PAGE_HEADERS, "sec-fetch-dest": destination },
      });
      expect(body).toBe("<html><head></head></html>");
    }
    const json = await sendRequest(`${previewUrl}/data.json`, { headers: PAGE_HEADERS });
    expect(json.body).toBe("{}");
    expect(json.headers["content-length"]).toBe("2");
  });
});

describe("content security policies", () => {
  const getPolicy = async (policy: string): Promise<{ policy: string; body: string }> => {
    const appUrl = await startApp((_request, response) => {
      response.setHeader("content-security-policy", policy);
      sendHtml(response, "<html><head></head></html>");
    });
    const { previewUrl } = await startPreview(appUrl);
    const { headers, body } = await sendRequest(previewUrl, { headers: PAGE_HEADERS });
    return { policy: String(headers["content-security-policy"]), body };
  };

  test("reuses the page's own nonce", async () => {
    const { policy, body } = await getPolicy(
      "script-src 'nonce-abc' 'strict-dynamic'; style-src 'self' 'nonce-abc'; connect-src 'self'",
    );
    expect(policy).toBe(
      "script-src 'nonce-abc' 'strict-dynamic'; style-src 'self' 'nonce-abc'; connect-src 'self'",
    );
    expect(body).toContain('nonce="abc"');
  });

  test("never adds a nonce next to 'unsafe-inline', which would disable it", async () => {
    const { policy } = await getPolicy("default-src https: 'unsafe-inline'; object-src 'none'");
    expect(policy).toBe(
      "default-src https: 'unsafe-inline'; object-src 'none'; script-src https: 'unsafe-inline' 'self'; connect-src https: 'unsafe-inline' 'self'",
    );
  });

  test("opens a locked-down policy just enough", async () => {
    const { policy } = await getPolicy("default-src 'none'; img-src 'self'");
    expect(policy).toBe(
      "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'",
    );
  });

  test("widens every policy when a page sends several", async () => {
    const { policy } = await getPolicy("script-src 'self', script-src https://cdn.example");
    expect(policy).toBe("script-src 'self', script-src https://cdn.example 'self'");
  });
});

describe("standing in for the app", () => {
  test("presents same-site requests as local and leaves foreign origins foreign", async () => {
    const seenHeaders: http.IncomingHttpHeaders[] = [];
    const appUrl = await startApp((request, response) => {
      seenHeaders.push(request.headers);
      response.end();
    });
    const { previewUrl } = await startPreview(appUrl);
    const host = "calm-river-shared-preview.trycloudflare.com";
    await sendRequest(previewUrl, {
      headers: { host, origin: `https://${host}`, referer: `https://${host}/cart?step=2` },
    });
    await sendRequest(previewUrl, { headers: { host, origin: "https://evil.example" } });

    expect(seenHeaders[0].host).toBe(new URL(appUrl).host);
    expect(seenHeaders[0].origin).toBe(appUrl);
    expect(seenHeaders[0].referer).toBe(`${appUrl}/cart?step=2`);
    expect(seenHeaders[1].origin).toBe("https://evil.example");
  });

  test("keeps redirects and cookies on the shared link", async () => {
    const appUrl = await startApp((request, response) => {
      const location =
        request.url === "/away"
          ? "https://example.com/login"
          : `https://${request.headers.host}/next?from=app#top`;
      response.writeHead(302, {
        location,
        "set-cookie": ["a=1; Domain=app.example.com; Path=/; HttpOnly", "b=2; Path=/"],
      });
      response.end();
    });
    const { previewUrl } = await startPreview(appUrl);
    const redirect = await sendRequest(previewUrl);
    expect(redirect.headers.location).toBe("/next?from=app#top");
    expect(redirect.headers["set-cookie"]).toEqual(["a=1; Path=/; HttpOnly", "b=2; Path=/"]);
    const awayRedirect = await sendRequest(`${previewUrl}/away`);
    expect(awayRedirect.headers.location).toBe("https://example.com/login");
  });

  test("passes request bodies and methods through", async () => {
    const appUrl = await startApp((request, response) => {
      request.pipe(response.writeHead(200, { "x-method": String(request.method) }));
    });
    const { previewUrl } = await startPreview(appUrl);
    const result = await sendRequest(previewUrl, { method: "PUT" }, "body ".repeat(20_000));
    expect(result.headers["x-method"]).toBe("PUT");
    expect(result.body).toHaveLength(100_000);
  });

  test("explains itself when the app isn't running", async () => {
    const { previewUrl } = await startPreview("http://127.0.0.1:9");
    const get = await sendRequest(previewUrl, { headers: PAGE_HEADERS });
    expect(get.status).toBe(502);
    expect(get.body).toContain("Start the app");
    const post = await sendRequest(previewUrl, { method: "POST" }, "x".repeat(50_000));
    expect(post.status).toBe(502);
  });

  test("survives request targets that aren't valid URLs", async () => {
    const { previewUrl } = await startPreview(
      await startApp((_request, response) => response.end("ok")),
    );
    const { host } = new URL(previewUrl);
    for (const path of ["//", "/%E0%A4%A", "/a b".replace(" ", "%20"), "http://evil.example/"]) {
      const { status } = await sendRequest(`http://${host}`, { path });
      expect(status).toBe(200);
    }
  });

  test("one hostile request never takes the preview down for everyone else", async () => {
    const appUrl = await startApp((request, response) => {
      if (request.url === "/dies") {
        response.writeHead(200, { "content-type": "text/html", "content-length": 500 });
        response.write("<html><head>");
        setTimeout(() => request.socket.destroy(), 20);
        return;
      }
      if (request.url === "/not-really-gzip") {
        response.writeHead(200, { "content-type": "text/html", "content-encoding": "gzip" });
        response.end("plain text");
        return;
      }
      response.end("ok");
    });
    const { previewUrl } = await startPreview(appUrl);
    const { host, port } = new URL(previewUrl);
    const sendRaw = (payload: string): Promise<void> =>
      new Promise((resolve) => {
        const socket = net.connect(Number(port), "127.0.0.1", () => socket.write(payload));
        socket.on("error", () => resolve()).on("close", () => resolve());
        setTimeout(() => socket.destroy(), 150);
      });
    const lines = (...headers: string[]): string => `${headers.join("\r\n")}\r\n\r\n`;

    await Promise.all([
      sendRaw(lines("GET / HTTP/1.1", `Host: ${host}`, `Referer: http://${host}//`)),
      sendRaw(lines("GET / HTTP/1.1", `Host: ${host}`, "Origin: http://[", "Referer: ::::")),
      sendRaw(lines("GET /\u00ff\u0080 HTTP/1.1", `Host: ${host}`)),
      sendRaw(lines("GET http://[ HTTP/1.1", `Host: ${host}`)),
      sendRaw(lines("GET /dies HTTP/1.1", `Host: ${host}`, "Sec-Fetch-Dest: document")),
      sendRaw(lines("GET /not-really-gzip HTTP/1.1", `Host: ${host}`, "Sec-Fetch-Dest: document")),
      sendRaw(lines("POST /upload HTTP/1.1", `Host: ${host}`, "Content-Length: 9999") + "partial"),
      sendRaw(
        lines("POST /__team-grab/comments HTTP/1.1", `Host: ${host}`, "Content-Length: 9999") + "{",
      ),
      sendRaw(lines("GET // HTTP/1.1", `Host: ${host}`, "Connection: Upgrade", "Upgrade: x")),
      sendRaw(lines("GET /ws HTTP/1.1", "Host: ", "Connection: Upgrade", "Upgrade: websocket")),
      sendRaw("complete nonsense\r\n\r\n"),
    ]);
    expect((await sendRequest(previewUrl)).body).toBe("ok");
  });

  test.each([
    "/__open-in-editor?file=src/app.tsx",
    "/__OPEN-in-editor?file=src/app.tsx",
    "/%5f_open-in-editor?file=src/app.tsx",
    "/base/__nextjs_launch-editor?file=page.tsx",
    "/__nextjs_attach-nodejs-inspector",
    "/_next/mcp",
  ])("doesn't let visitors reach %s", async (path) => {
    let didReachApp = false;
    const appUrl = await startApp((_request, response) => {
      didReachApp = true;
      response.end();
    });
    const { previewUrl } = await startPreview(appUrl);
    const { status } = await sendRequest(`${previewUrl}${path}`);
    expect(status).toBe(403);
    expect(didReachApp).toBe(false);
  });

  test("carries WebSockets both ways, including bytes sent with the handshake", async () => {
    const app = http.createServer();
    app.on("upgrade", (request, socket) => {
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nX-Host: ${request.headers.host}\r\n\r\nhello`,
      );
      socket.on("data", (chunk: Buffer) => socket.write(chunk.toString().toUpperCase()));
    });
    await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
    onTestFinished(() => {
      app.closeAllConnections();
      app.close();
    });
    const { port: appPort } = app.address() as AddressInfo;
    const { previewUrl } = await startPreview(`http://127.0.0.1:${appPort}`);

    const client = net.connect(Number(new URL(previewUrl).port), "127.0.0.1");
    onTestFinished(() => {
      client.destroy();
    });
    let received = "";
    client.on("data", (chunk: Buffer) => (received += chunk.toString()));
    client.write(
      "GET /hmr HTTP/1.1\r\nHost: shared.example\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n",
    );
    await expect.poll(() => received).toContain("hello");
    client.write("ping");
    await expect.poll(() => received).toContain("PING");
    expect(received).toContain(`X-Host: 127.0.0.1:${appPort}`);
  });
});
