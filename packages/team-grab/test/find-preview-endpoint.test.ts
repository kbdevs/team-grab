import { expect, test } from "vite-plus/test";
import { findPreviewEndpoint } from "../src/comments/find-preview-endpoint.js";
import { getPreviewLink } from "../src/project/get-preview-link.js";
import { startApp } from "./start-server.js";

const PROJECT = { server: "https://comments.example.com", projectKey: "the-project-key" };
const PREVIEW_LINK = getPreviewLink(PROJECT, "feat(nav)/new");
const SITE_LINK = getPreviewLink(PROJECT, "");
// What many hosts send for every address they don't know.
const FALLBACK_PAGE = '<script src="nested/app.js"></script>';

const startSite = async (files: Record<string, string>) => {
  const requestedPaths: string[] = [];
  const siteUrl = await startApp((request, response) => {
    const requestPath = request.url ?? "/";
    requestedPaths.push(requestPath);
    const isScript = requestPath.endsWith(".js") && requestPath in files;
    response.writeHead(requestPath === "/moved" ? 302 : 200, {
      location: "/",
      "content-type": isScript ? "text/javascript" : "text/html",
    });
    response.end(files[requestPath] ?? FALLBACK_PAGE);
  });
  return {
    requestedPaths,
    host: new URL(siteUrl).host,
    find: (requestPath = "/") => findPreviewEndpoint(`${siteUrl}${requestPath}`, PROJECT.server),
  };
};

test("reads the script tag that inject adds", async () => {
  const { find, requestedPaths } = await startSite({
    "/": `<head><script async src="${PREVIEW_LINK}/team-grab.js" data-hosts=".a.dev"></script></head>`,
  });
  expect(await find()).toBe(PREVIEW_LINK);
  expect(await find("/moved")).toBe(PREVIEW_LINK);
  expect(requestedPaths).toEqual(["/", "/moved", "/"]);
});

test("fills in the address when the page couldn't be told its branch", async () => {
  const { find, host } = await startSite({
    "/": `<script async src="${SITE_LINK}/team-grab.js"></script>`,
    "/bundled": '<script src="/app.js"></script>',
    "/app.js": `window.__TEAM_GRAB_PREVIEW__={link:"${SITE_LINK}"};`,
  });
  const endpoint = `${SITE_LINK}/${encodeURIComponent(host)}`;
  expect(await find()).toBe(endpoint);
  expect(await find("/bundled")).toBe(endpoint);
});

test.each([
  ["Vite", `window.__TEAM_GRAB_PREVIEW__={link:\`${PREVIEW_LINK}\`,hosts:[\`a.dev\`]};`],
  ["Next.js", `window.__TEAM_GRAB_PREVIEW__=JSON.parse('{"link":"${PREVIEW_LINK}","hosts":[]}');`],
])("finds what the %s plugin put in one of the page's scripts", async (_name, contents) => {
  const { find, requestedPaths } = await startSite({
    "/shop/cart": [
      '<script src="https://analytics.example.com/a.js"></script>',
      "<script async src=/assets/vendor.js></script>",
      '<link rel="modulepreload" href="../assets/entry.js?v=2">',
    ].join(""),
    "/assets/vendor.js": `console.log("${PROJECT.server}/docs")`,
    "/assets/entry.js": contents,
  });
  expect(await find("/shop/cart")).toBe(PREVIEW_LINK);
  expect(requestedPaths.sort()).toEqual(["/assets/entry.js", "/assets/vendor.js", "/shop/cart"]);
});

test("follows what the page's scripts import, the way SvelteKit splits them", async () => {
  const { find, requestedPaths } = await startSite({
    "/": '<script>Promise.all([import("./_app/entry/start.js"),import("./_app/entry/app.js")])</script>',
    "/_app/entry/start.js": 'import{a}from"../chunks/a.js";',
    "/_app/entry/app.js": 'import{a}from"../chunks/a.js";const deps=["../nodes/0.js"];',
    "/_app/chunks/a.js": 'import{b}from"./b.js";import"../entry/start.js";',
    "/_app/chunks/b.js": `import"./a.js";window.__TEAM_GRAB_PREVIEW__={link:"${PREVIEW_LINK}"};`,
  });
  expect(await find()).toBe(PREVIEW_LINK);
  expect(new Set(requestedPaths).size).toBe(requestedPaths.length);
});

test("doesn't get stuck on a page with a big inlined image", async () => {
  const image = "iVBORw0KGgo/".repeat(200_000);
  const { find } = await startSite({
    "/": `<img src="data:image/png;base64,${image}"><script src="/app.js"></script>`,
    "/app.js": `window.__TEAM_GRAB_PREVIEW__={link:"${PREVIEW_LINK}"};`,
  });
  expect(await find()).toBe(PREVIEW_LINK);
});

test("finds nothing on a page without the button, or without a page", async () => {
  const { find, requestedPaths } = await startSite({
    "/": `<a href="https://other.example.com/${PREVIEW_LINK.split("/")[3]}/main">Other</a>`,
  });
  expect(await find()).toBeNull();
  expect(await find("/gone")).toBeNull();
  expect(requestedPaths).toEqual(["/", "/gone", "/nested/app.js"]);
  expect(await findPreviewEndpoint("http://localhost:9", PROJECT.server)).toBeNull();
});
