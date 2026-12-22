import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vite-plus/test";
import { getPreviewLink } from "../src/project/get-preview-link.js";
import { createStateDirectory } from "./start-server.js";

const cliPath = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const PROJECT = { server: "https://comments.example.com", projectKey: "the-project-key" };
const PREVIEW = {
  TEAM_GRAB_KEY: PROJECT.projectKey,
  CF_PAGES: "1",
  CF_PAGES_BRANCH: "feature/nav",
  CF_PAGES_URL: "https://a1b2c3.my-app.pages.dev",
};
const PRODUCTION = { ...PREVIEW, CF_PAGES_BRANCH: "main" };
const SCRIPT_TAG = `<script async src="${getPreviewLink(PROJECT, "feature/nav")}/team-grab.js" data-hosts=".my-app.pages.dev"></script>`;

const SETTINGS = { "team-grab.json": JSON.stringify({ server: PROJECT.server }) };

const createSite = (files: Record<string, string | Buffer>, settings: object = SETTINGS) => {
  const directory = createStateDirectory();
  for (const [fileName, contents] of Object.entries({ ...settings, ...files })) {
    const filePath = path.join(directory, fileName);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, contents);
  }
  return {
    read: (fileName: string): Buffer => fs.readFileSync(path.join(directory, fileName)),
    inject: (
      cliArguments: string[],
      environment: Record<string, string>,
    ): Promise<{ status: number; output: string }> =>
      new Promise((resolve) => {
        execFile(
          process.execPath,
          [cliPath, "inject", ...cliArguments],
          {
            cwd: directory,
            env: { PATH: process.env.PATH, TEAM_GRAB_HOME: directory, ...environment },
          },
          (error, stdout, stderr) =>
            resolve({ status: Number(error?.code ?? 0), output: `${stdout}${stderr}` }),
        );
      }),
  };
};

test("puts the button on every page of a preview", async () => {
  const site = createSite({
    "out/index.html": "<!doctype html><html><head><title>Home</title></head><body></body></html>",
    "out/docs/setup/index.html": '<html lang="en"><head class="dark">\n<title>Docs</title></head>',
    "out/plain.htm": "<!DOCTYPE html><title>No head tag</title>",
    "out/app.js": "document.write('<head>')",
  });
  const { status, output } = await site.inject(["out"], PREVIEW);
  expect(status, output).toBe(0);
  expect(output).toBe(
    "Team Grab: comments are on for this preview of feature/nav.\nAdded the button to 3 pages.\n",
  );
  expect(site.read("out/index.html").toString()).toBe(
    `<!doctype html><html><head>${SCRIPT_TAG}<title>Home</title></head><body></body></html>`,
  );
  expect(site.read("out/docs/setup/index.html").toString()).toBe(
    `<html lang="en"><head class="dark">${SCRIPT_TAG}\n<title>Docs</title></head>`,
  );
  expect(site.read("out/plain.htm").toString()).toBe(
    `<!DOCTYPE html>${SCRIPT_TAG}<title>No head tag</title>`,
  );
  expect(site.read("out/app.js").toString()).toBe("document.write('<head>')");
});

test("leaves production alone, even with the wrong folder", async () => {
  const page = "<!doctype html><head></head>";
  const site = createSite({ "out/index.html": page });
  for (const [folder, environment] of [
    ["out", PRODUCTION],
    ["out", {}],
    ["dist", PRODUCTION],
  ] as const) {
    const { status, output } = await site.inject([folder], environment);
    expect(status).toBe(0);
    expect(output).toBe("Team Grab: this isn’t a preview build, so its pages stay as they are.\n");
  }
  expect(site.read("out/index.html").toString()).toBe(page);
});

test("only touches whole pages, and changes nothing else in them", async () => {
  const verification = "google-site-verification: google123.html";
  // Windows-1252, where é is one byte that isn't valid UTF-8.
  const page = Buffer.from("<html><head><title>Caf\xe9</title></head></html>", "latin1");
  const site = createSite({ "out/google123.html": verification, "out/index.html": page });
  const { output } = await site.inject(["out"], PREVIEW);
  expect(output).toContain("Added the button to 1 page.");
  expect(site.read("out/google123.html").toString()).toBe(verification);
  const result = site.read("out/index.html");
  const start = Buffer.byteLength("<html><head>");
  expect(result.subarray(0, start)).toEqual(page.subarray(0, start));
  expect(result.subarray(start + SCRIPT_TAG.length)).toEqual(page.subarray(start));
});

test("running it again swaps the button instead of adding another", async () => {
  const site = createSite({ "out/index.html": "<html><head></head></html>" });
  await site.inject(["out"], { ...PREVIEW, CF_PAGES_BRANCH: "older" });
  await site.inject(["out"], PREVIEW);
  await site.inject(["out"], PREVIEW);
  expect(site.read("out/index.html").toString()).toBe(`<html><head>${SCRIPT_TAG}</head></html>`);
});

test("takes the branch by hand on a host it doesn't know", async () => {
  const site = createSite({ "out/index.html": "<html><head></head></html>" });
  await site.inject(["out", "--branch", "feature/nav"], { TEAM_GRAB_KEY: PROJECT.projectKey });
  const page = site.read("out/index.html").toString();
  expect(page).toContain(`${getPreviewLink(PROJECT, "feature/nav")}/team-grab.js"`);
  expect(page).not.toContain("data-hosts");
});

test("says what is missing", async () => {
  const site = createSite({ "out/index.html": "<html><head></head></html>" });
  const withoutFolder = await site.inject([], PREVIEW);
  expect(withoutFolder.status).toBe(1);
  expect(withoutFolder.output).toContain("inject dist");
  const wrongFolder = await site.inject(["dist"], PREVIEW);
  expect(wrongFolder.status).toBe(1);
  expect(wrongFolder.output).toContain("There are no pages in dist.");

  // The site itself is fine, so its deployment should go through.
  const withoutServer = createSite({ "out/index.html": "<html><head></head></html>" }, {});
  const serverResult = await withoutServer.inject(["out"], PREVIEW);
  expect(serverResult.status).toBe(0);
  expect(serverResult.output).toContain("Run npx team-grab init");
  const keyResult = await site.inject(["out"], { ...PREVIEW, TEAM_GRAB_KEY: "" });
  expect(keyResult.status).toBe(0);
  expect(keyResult.output).toContain("settings for previews as TEAM_GRAB_KEY");
  expect(site.read("out/index.html").toString()).toBe("<html><head></head></html>");
});
