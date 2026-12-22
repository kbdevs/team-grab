import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import type {
  TeamGrabPreviewSummary,
  TeamGrabSnapshot,
} from "../../react-grab/src/team-grab/protocol.js";
import { openCommentFile } from "../src/comments/open-comment-file.js";
import { MAX_WRITES_PER_WINDOW } from "../src/constants.js";
import { getPreviewLink, type CommentProject } from "../src/project/get-preview-link.js";
import { startCommentServer } from "./start-comment-server.js";
import { OVERLAY_SOURCE, sendRequest, startApp, startPreview } from "./start-server.js";

const DRAFT = {
  author: "Maya",
  text: "Make this button bigger",
  page: "/pricing?plan=pro",
  elements: [{ context: "<button>Buy</button> in Pricing", text: "Buy", selector: "#buy" }],
  anchor: { x: 0.5, y: 0.25 },
  viewport: { width: 390, height: 844, isTouch: true },
};

const createClient = (endpoint: string) => {
  // The comment server outlives each test, and it counts writes per address.
  const address = randomUUID();
  return {
    endpoint,
    send: async (requestPath: string, body: unknown, visitorKey = "maya-key") => {
      const result = await sendRequest(
        `${endpoint}/comments${requestPath}`,
        {
          method: "POST",
          headers: { "x-team-grab-visitor": visitorKey, "cf-connecting-ip": address },
        },
        JSON.stringify(body),
      );
      return { status: result.status, body: JSON.parse(result.body) };
    },
    read: async (visitorKey = "maya-key"): Promise<TeamGrabSnapshot> => {
      const result = await sendRequest(`${endpoint}/comments`, {
        headers: { "x-team-grab-visitor": visitorKey },
      });
      return JSON.parse(result.body);
    },
  };
};

const startSharedApp = async () => {
  const appUrl = await startApp((_request, response) => response.end("app"));
  const preview = await startPreview(appUrl);
  return { ...preview, ...createClient(`${preview.previewUrl}/__team-grab`) };
};

let project: CommentProject = { server: "", projectKey: "" };
let projectLink = "";
let stopCommentServer = async (): Promise<void> => {};
beforeAll(async () => {
  const server = await startCommentServer({ overlaySource: OVERLAY_SOURCE });
  project = server.project;
  projectLink = `${project.server}/${project.projectKey}`;
  stopCommentServer = server.stop;
});
afterAll(() => stopCommentServer());

// With the key a page gets, not the project's own.
const startBranch = async () => createClient(getPreviewLink(project, randomUUID()));

describe.each([
  ["a shared app", startSharedApp],
  ["a deployed preview", startBranch],
])("commenting on %s", (_name, start) => {
  test("everyone sees a posted comment, and nobody sees who owns it", async () => {
    const { send, read } = await start();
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
    const { endpoint, send, read } = await start();
    expect((await sendRequest(`${endpoint}/comments?revision=0`)).status).toBe(204);
    await send("", DRAFT);
    const { revision } = await read();
    const url = `${endpoint}/comments?revision=${revision}`;
    expect((await sendRequest(url)).status).toBe(204);
    await send("/1/reply", { author: "Jonas", text: "Agree" });
    expect((await sendRequest(url)).status).toBe(200);
    expect((await read()).revision).toBeGreaterThan(revision);
  });

  test("a thread goes from open to waiting, resolved, and back when a reviewer replies", async () => {
    const { send, read } = await start();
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
    const { send, read } = await start();
    await send("", DRAFT);
    await send("", { ...DRAFT, text: "Second" });
    expect((await send("/1/delete", {}, "someone-else")).status).toBe(403);
    expect((await send("/1/delete", {}, "")).status).toBe(403);
    expect((await send("/1/delete", {})).status).toBe(200);
    expect((await read()).comments.map((comment) => comment.number)).toEqual([2]);

    await send("/2/reply", { author: "Jonas", text: "Agree" }, "jonas-key");
    expect((await send("/2/delete", {})).status).toBe(403);
  });

  test("a comment without an owner key can't be deleted by other keyless visitors", async () => {
    const { send } = await start();
    await send("", DRAFT, "");
    expect((await send("/1/delete", {}, "")).status).toBe(403);
  });

  test("rejects empty, oversized, malformed and unknown requests", async () => {
    const { endpoint, send } = await start();
    expect((await send("", { ...DRAFT, text: "   " })).status).toBe(400);
    expect((await send("", { ...DRAFT, text: "x".repeat(40_000) })).status).toBe(413);
    expect((await send("/9/resolve", {})).status).toBe(404);
    expect((await send("/1/explode", {})).status).toBe(404);
    const url = `${endpoint}/comments`;
    expect((await sendRequest(url, { method: "POST" }, "{nope")).status).toBe(400);
    expect((await sendRequest(url, { method: "PUT" }, "{}")).status).toBe(405);
    expect((await sendRequest(`${endpoint}/nothing-here`)).status).toBe(404);
  });

  test("trims fields to size and keeps the page on this preview", async () => {
    const { send, read } = await start();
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

  test("slows down one address without blocking the others", async () => {
    const { endpoint } = await start();
    const [firstAddress, secondAddress] = [randomUUID(), randomUUID()];
    const postAs = (address: string) =>
      sendRequest(
        `${endpoint}/comments`,
        { method: "POST", headers: { "cf-connecting-ip": address } },
        JSON.stringify(DRAFT),
      );
    for (let count = 0; count < MAX_WRITES_PER_WINDOW; count += 1) {
      expect((await postAs(firstAddress)).status).toBe(201);
    }
    expect((await postAs(firstAddress)).status).toBe(429);
    expect((await postAs(secondAddress)).status).toBe(201);
  });

  test("agents without the command line can read and resolve over plain HTTP", async () => {
    const { endpoint, send, read } = await start();
    await send("", DRAFT);
    const guide = await sendRequest(`${endpoint}/agent`);
    expect(guide.headers["content-type"]).toContain("text/plain");
    expect(guide.body).toContain("> Make this button bigger");
    expect(guide.body).toContain(`curl -sS ${endpoint}/comments/1/resolve`);
    await sendRequest(
      `${endpoint}/comments/1/resolve`,
      { method: "POST" },
      '{"isAgent":true,"author":"Agent","text":"Made it 44px tall"}',
    );
    expect((await read()).comments[0].isResolved).toBe(true);
    expect((await sendRequest(`${endpoint}/agent`)).body).toContain("# 0 comments");
  });
});

describe("a shared app", () => {
  test("other websites can't post through a visitor's browser", async () => {
    const { endpoint, previewUrl, read } = await startSharedApp();
    const { host } = new URL(previewUrl);
    const postFrom = (origin: string) =>
      sendRequest(
        `${endpoint}/comments`,
        { method: "POST", headers: { origin } },
        JSON.stringify(DRAFT),
      );
    expect((await postFrom("https://evil.example")).status).toBe(403);
    expect((await postFrom("null")).status).toBe(403);
    expect((await postFrom(`http://${host}`)).status).toBe(201);
    expect((await read()).comments).toHaveLength(1);
  });

  test("keeps deleted comments on disk", async () => {
    const { send, stateDirectory } = await startSharedApp();
    await send("", DRAFT);
    expect((await send("/1/delete", {})).status).toBe(200);
    const log = fs.readFileSync(path.join(stateDirectory, "comments.jsonl"), "utf8");
    expect(log).toContain("Make this button bigger");
  });

  test("the server picks up what an agent writes to the file, and the other way round", async () => {
    const { send, read, stateDirectory } = await startSharedApp();
    await send("", DRAFT);
    const agentLog = openCommentFile(stateDirectory);
    expect(agentLog.read()[0].messages[0].text).toBe("Make this button bigger");
    agentLog.applyAction(1, "resolve", {
      author: "Agent",
      text: "Done",
      createdAt: Date.now(),
      isAgent: true,
    });
    expect((await read()).comments[0].isResolved).toBe(true);
  });

  test("a line cut short by a crash doesn't take the next comment with it", async () => {
    const { send, read, stateDirectory } = await startSharedApp();
    await send("", DRAFT);
    fs.appendFileSync(path.join(stateDirectory, "comments.jsonl"), '{"type":"comm');
    await send("", { ...DRAFT, text: "After the crash" });
    expect((await read()).comments.map((comment) => comment.messages[0].text)).toEqual([
      "Make this button bigger",
      "After the crash",
    ]);
  });

  test("serves the overlay for old pages too, but only caches the current one", async () => {
    const { endpoint } = await startSharedApp();
    const stale = await sendRequest(`${endpoint}/overlay.0123abc.js`);
    expect(stale.body).toBe(OVERLAY_SOURCE);
    expect(stale.headers["cache-control"]).toBe("no-store");
  });
});

describe("the comment server", () => {
  const postFrom = (endpoint: string, origin: string, text: string) =>
    sendRequest(
      `${endpoint}/comments`,
      { method: "POST", headers: { origin, "cf-connecting-ip": randomUUID() } },
      JSON.stringify({ ...DRAFT, text }),
    );
  const listPreviews = async (): Promise<TeamGrabPreviewSummary[]> =>
    JSON.parse((await sendRequest(`${projectLink}/previews`)).body);

  test("lets a preview on any address in, because it has the project's key", async () => {
    const { endpoint } = await startBranch();
    const preflight = await sendRequest(`${endpoint}/comments`, {
      method: "OPTIONS",
      headers: {
        origin: "https://fix-nav.my-app.pages.dev",
        "access-control-request-method": "POST",
        "access-control-request-headers": "x-team-grab-visitor",
      },
    });
    expect(preflight.status).toBe(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe("*");
    expect(preflight.headers["access-control-allow-headers"]).toContain("x-team-grab-visitor");

    const posted = await postFrom(endpoint, "https://fix-nav.my-app.pages.dev", "Hi");
    expect(posted.status).toBe(201);
    expect(posted.headers["access-control-allow-origin"]).toBe("*");
    const refused = await sendRequest(`${endpoint}/comments`, { method: "POST" }, "{}");
    expect(refused.status).toBe(400);
    expect(refused.headers["access-control-allow-origin"]).toBe("*");
  });

  test("tells strangers without the key nothing, and people with an old one what to do", async () => {
    for (const requestPath of ["/", "/wrong-key/previews", "/wrong-key/main/comments", "//"]) {
      const result = await sendRequest(`${project.server}${requestPath}`);
      expect(result.status).toBe(404);
      expect(result.body).not.toContain(project.projectKey);
      expect(result.body).toContain("build that again with the project’s current TEAM_GRAB_KEY");
    }
  });

  test("keeps branches apart, even ones with slashes and parentheses", async () => {
    const names = ["feat(nav)/new-menu", "feat(nav)", "100%-width", "ünïcode"];
    for (const name of names) {
      const endpoint = `${projectLink}/${encodeURIComponent(name)}`;
      await postFrom(endpoint, "https://a.example", `On ${name}`);
      const { comments } = await createClient(endpoint).read();
      expect(comments.map((comment) => comment.messages[0].text)).toEqual([`On ${name}`]);
    }
    const listedNames = (await listPreviews()).map(({ name }) => name);
    expect(listedNames).toEqual(expect.arrayContaining(names));
    const guide = await sendRequest(`${projectLink}/feat(nav)/agent`);
    expect(guide.body).toContain(`curl -sS ${projectLink}/feat%28nav%29/comments/1/resolve`);
  });

  test("refuses names no branch could have", async () => {
    for (const name of ["", "%00", "a%0Ab", "two%20words", "%E0%A4%A", "x".repeat(256)]) {
      expect((await sendRequest(`${projectLink}/${name}/comments`)).status).toBe(404);
    }
  });

  test("lists the previews that need an agent, newest first, with their addresses", async () => {
    const [older, newer] = [`older-${randomUUID()}`, `newer-${randomUUID()}`];
    await postFrom(`${projectLink}/${older}`, "https://1a2b.my-app.pages.dev", "First");
    await postFrom(`${projectLink}/${older}`, "https://older.my-app.pages.dev", "Second");
    await postFrom(`${projectLink}/${newer}`, "https://newer.my-app.pages.dev", "Third");
    await sendRequest(`${projectLink}/${newer}/comments/1/resolve`, { method: "POST" }, "{}");

    const previews = await listPreviews();
    expect(previews.slice(0, 2)).toEqual([
      { name: newer, openCount: 0, origins: ["https://newer.my-app.pages.dev"] },
      {
        name: older,
        openCount: 2,
        origins: ["https://older.my-app.pages.dev", "https://1a2b.my-app.pages.dev"],
      },
    ]);
  });

  test("the key in a preview's page opens that preview and nothing else", async () => {
    const [mine, other] = [`mine-${randomUUID()}`, `other-${randomUUID()}`];
    const previewLink = getPreviewLink(project, mine);
    expect((await postFrom(previewLink, "https://a.example", "Hi")).status).toBe(201);
    expect((await sendRequest(`${previewLink}/agent`)).status).toBe(200);
    const keyLink = previewLink.replace(`/${mine}`, "");
    for (const requestPath of [`/${other}/comments`, `/${other}/agent`, "/previews", "/", ""]) {
      expect((await sendRequest(`${keyLink}${requestPath}`)).status, requestPath).toBe(404);
    }
    expect((await postFrom(`${keyLink}/${other}`, "https://a.example", "Hi")).status).toBe(404);
  });

  test("the key in a preview's page also loads the button, but only for that preview", async () => {
    const previewLink = getPreviewLink(project, "feature/nav");
    const script = await sendRequest(`${previewLink}/team-grab.js`);
    expect(script.status).toBe(200);
    expect(script.headers["content-type"]).toContain("text/javascript");
    expect(script.body).toBe(OVERLAY_SOURCE);
    for (const requestPath of ["/feature%2Fother/team-grab.js", "/team-grab.js"]) {
      const otherScript = previewLink.replace("/feature%2Fnav", requestPath);
      expect((await sendRequest(otherScript)).status, requestPath).toBe(404);
    }
  });

  test("a site that adds the script tag can't list the previews either", async () => {
    const siteLink = getPreviewLink(project, "");
    const overlay = await sendRequest(`${siteLink}/team-grab.js`);
    expect(overlay.headers["content-type"]).toContain("text/javascript");
    expect(overlay.body).toBe(OVERLAY_SOURCE);

    const endpoint = `${siteLink}/${encodeURIComponent("pr-12.acme.dev")}`;
    expect((await postFrom(endpoint, "https://pr-12.acme.dev", "Hi")).status).toBe(201);
    expect((await sendRequest(`${siteLink}/previews`)).status).toBe(404);
  });
});
