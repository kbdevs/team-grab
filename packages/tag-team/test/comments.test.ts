import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vite-plus/test";
import type { TagTeamSnapshot } from "../../react-grab/src/tag-team/protocol.js";
import { createCommentLog } from "../src/comments/comment-log.js";
import { MAX_WRITES_PER_WINDOW } from "../src/constants.js";
import { OVERLAY_SOURCE, sendRequest, startApp, startPreview } from "./start-server.js";

const DRAFT = {
  author: "Maya",
  text: "Make this button bigger",
  page: "/pricing?plan=pro",
  elements: [{ context: "<button>Buy</button> in Pricing", text: "Buy", selector: "#buy" }],
  anchor: { x: 0.5, y: 0.25 },
  viewport: { width: 390, height: 844, isTouch: true },
};

const startCommentPreview = async () => {
  const appUrl = await startApp((_request, response) => response.end("app"));
  const preview = await startPreview(appUrl);
  const send = async (requestPath: string, body: unknown, visitorKey = "maya-key") => {
    const result = await sendRequest(
      `${preview.previewUrl}/__tag-team/comments${requestPath}`,
      { method: "POST", headers: { "x-tag-team-visitor": visitorKey } },
      JSON.stringify(body),
    );
    return { status: result.status, body: JSON.parse(result.body) };
  };
  const read = async (visitorKey = "maya-key"): Promise<TagTeamSnapshot> => {
    const result = await sendRequest(`${preview.previewUrl}/__tag-team/comments`, {
      headers: { "x-tag-team-visitor": visitorKey },
    });
    return JSON.parse(result.body);
  };
  return { ...preview, send, read };
};

describe("commenting", () => {
  test("everyone sees a posted comment, and nobody sees who owns it", async () => {
    const { send, read } = await startCommentPreview();
    const posted = await send("", DRAFT);
    expect(posted.status).toBe(201);

    const snapshot = await read("jonas-key");
    expect(snapshot.comments).toHaveLength(1);
    expect(snapshot.comments[0]).toMatchObject({
      number: 1,
      page: "/pricing?plan=pro",
      isResolved: false,
      canDelete: false,
      messages: [{ author: "Maya", text: "Make this button bigger", isAgent: false }],
    });
    expect(JSON.stringify(snapshot)).not.toMatch(/visitorId|maya-key/);
  });

  test("answers 204 while nothing has changed", async () => {
    const { previewUrl, send, read } = await startCommentPreview();
    await send("", DRAFT);
    const { revision } = await read();
    const url = `${previewUrl}/__tag-team/comments?revision=${revision}`;
    expect((await sendRequest(url)).status).toBe(204);
    await send("/1/reply", { author: "Jonas", text: "Agree" });
    expect((await sendRequest(url)).status).toBe(200);
  });

  test("a thread goes from open to waiting, resolved, and back when a reviewer replies", async () => {
    const { send, read } = await startCommentPreview();
    await send("", DRAFT);
    await send("/1/reply", { author: "Agent", text: "Which size?", isAgent: true });
    await send("/1/resolve", { author: "Agent", text: "Made it 44px", isAgent: true });
    let [comment] = (await read()).comments;
    expect(comment.isResolved).toBe(true);
    expect(comment.messages.map((message) => message.text)).toEqual([
      "Make this button bigger",
      "Which size?",
      "Made it 44px",
    ]);

    await send("/1/reply", { author: "Maya", text: "Still small on my phone" });
    [comment] = (await read()).comments;
    expect(comment.isResolved).toBe(false);
  });

  test("people can delete only their own comment, and only before a reply", async () => {
    const { send, read, stateDirectory } = await startCommentPreview();
    await send("", DRAFT);
    await send("", { ...DRAFT, text: "Second" });
    expect((await send("/1/delete", {}, "someone-else")).status).toBe(403);
    expect((await send("/1/delete", {}, "")).status).toBe(403);
    expect((await send("/1/delete", {})).status).toBe(200);
    expect((await read()).comments.map((comment) => comment.number)).toEqual([2]);

    await send("/2/reply", { author: "Jonas", text: "Agree" }, "jonas-key");
    expect((await send("/2/delete", {})).status).toBe(403);
    const log = fs.readFileSync(path.join(stateDirectory, "comments.jsonl"), "utf8");
    expect(log).toContain("Make this button bigger");
  });

  test("a comment without an owner key can't be deleted by other keyless visitors", async () => {
    const { send } = await startCommentPreview();
    await send("", DRAFT, "");
    expect((await send("/1/delete", {}, "")).status).toBe(403);
  });
});

describe("what a public link has to withstand", () => {
  test("rejects empty, oversized, malformed and unknown requests", async () => {
    const { previewUrl, send } = await startCommentPreview();
    expect((await send("", { ...DRAFT, text: "   " })).status).toBe(400);
    expect((await send("", { ...DRAFT, text: "x".repeat(40_000) })).status).toBe(413);
    expect((await send("/9/resolve", {})).status).toBe(404);
    expect((await send("/1/explode", {})).status).toBe(404);
    const url = `${previewUrl}/__tag-team/comments`;
    expect((await sendRequest(url, { method: "POST" }, "{nope")).status).toBe(400);
    expect((await sendRequest(url, { method: "PUT" }, "{}")).status).toBe(405);
  });

  test("trims fields to size and keeps the page on this preview", async () => {
    const { send, read } = await startCommentPreview();
    const outsidePages = [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/.//evil.example",
      "javascript:alert(1)",
    ];
    for (const page of [...outsidePages, "/#/settings?tab=billing"]) {
      await send("", { ...DRAFT, page, author: "x".repeat(500), anchor: { x: 9, y: "no" } });
    }
    const { comments } = await read();
    for (const { page } of comments) {
      expect(new URL(page, "https://preview.example").host).toBe("preview.example");
    }
    expect(comments.at(-1)?.page).toBe("/#/settings?tab=billing");
    expect(comments[0].messages[0].author).toHaveLength(60);
    expect(comments[0].anchor).toEqual({ x: 1, y: 0 });
  });

  test("other websites can't post through a visitor's browser", async () => {
    const { previewUrl, read } = await startCommentPreview();
    const { host } = new URL(previewUrl);
    const postFrom = (origin: string) =>
      sendRequest(
        `${previewUrl}/__tag-team/comments`,
        { method: "POST", headers: { origin } },
        JSON.stringify(DRAFT),
      );
    expect((await postFrom("https://evil.example")).status).toBe(403);
    expect((await postFrom("null")).status).toBe(403);
    expect((await postFrom(`http://${host}`)).status).toBe(201);
    expect((await read()).comments).toHaveLength(1);
  });

  test("slows down one address without blocking the others", async () => {
    const { previewUrl } = await startCommentPreview();
    const postAs = (address: string) =>
      sendRequest(
        `${previewUrl}/__tag-team/comments`,
        { method: "POST", headers: { "cf-connecting-ip": address } },
        JSON.stringify(DRAFT),
      );
    for (let count = 0; count < MAX_WRITES_PER_WINDOW; count += 1) {
      expect((await postAs("203.0.113.1")).status).toBe(201);
    }
    expect((await postAs("203.0.113.1")).status).toBe(429);
    expect((await postAs("203.0.113.2")).status).toBe(201);
  });
});

describe("sharing the log with the command line", () => {
  test("the server picks up what an agent writes to the file, and the other way round", async () => {
    const { send, read, stateDirectory } = await startCommentPreview();
    await send("", DRAFT);
    const agentLog = createCommentLog(stateDirectory);
    expect(agentLog.read().comments[0].messages[0].text).toBe("Make this button bigger");
    agentLog.applyAction(1, "resolve", {
      author: "Agent",
      text: "Done",
      createdAt: Date.now(),
      isAgent: true,
    });
    expect((await read()).comments[0].isResolved).toBe(true);
  });

  test("a line cut short by a crash doesn't take the next comment with it", async () => {
    const { send, read, stateDirectory } = await startCommentPreview();
    await send("", DRAFT);
    fs.appendFileSync(path.join(stateDirectory, "comments.jsonl"), '{"type":"comm');
    await send("", { ...DRAFT, text: "After the crash" });
    expect((await read()).comments.map((comment) => comment.messages[0].text)).toEqual([
      "Make this button bigger",
      "After the crash",
    ]);
  });

  test("agents without the command line can read and resolve over plain HTTP", async () => {
    const { previewUrl, send, read } = await startCommentPreview();
    await send("", DRAFT);
    const guide = await sendRequest(`${previewUrl}/__tag-team/agent`);
    expect(guide.headers["content-type"]).toContain("text/plain");
    expect(guide.body).toContain("> Make this button bigger");
    expect(guide.body).toContain(`curl -sS ${previewUrl}/__tag-team/comments/1/resolve`);
    await sendRequest(
      `${previewUrl}/__tag-team/comments/1/resolve`,
      { method: "POST" },
      '{"isAgent":true,"author":"Agent","text":"Made it 44px tall"}',
    );
    expect((await read()).comments[0].isResolved).toBe(true);
    expect((await sendRequest(`${previewUrl}/__tag-team/agent`)).body).toContain("# 0 comments");
  });

  test("serves the overlay for old pages too, but only caches the current one", async () => {
    const { previewUrl } = await startCommentPreview();
    const stale = await sendRequest(`${previewUrl}/__tag-team/overlay.0123abc.js`);
    expect(stale.body).toBe(OVERLAY_SOURCE);
    expect(stale.headers["cache-control"]).toBe("no-store");
  });
});
