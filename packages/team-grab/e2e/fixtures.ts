import { execFile, execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test as baseTest, type Locator, type Page } from "@playwright/test";
import { getPreviewLink } from "../src/project/get-preview-link.js";
import { startCommentServer } from "../test/start-comment-server.js";
import {
  BRANCH_PLACEHOLDER,
  BUILT_SITE_VARIABLE,
  PICK_OFFSET_PX,
  PROJECT_LINK_PLACEHOLDER,
} from "./constants.js";

const packageDirectory = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cliPath = path.join(packageDirectory, "dist/cli.js");
const overlayPath = path.join(packageDirectory, "dist/overlay.js");
const siteDirectory = path.join(packageDirectory, "e2e/site");
const runFile = promisify(execFile);

interface Preview {
  url: string;
  // Where the page keeps its comments.
  endpoint: string;
  // Runs the command line the way an agent does: another process, same folder.
  runCli: (...cliArguments: string[]) => Promise<string>;
}

interface SiteControls {
  setPageHeaders: (headers: Record<string, string>) => void;
  addPage: (pathname: string, html: string) => void;
}

interface Site extends Preview, SiteControls {}

interface StaticServer {
  port: number;
  controls: SiteControls;
  stop: () => void;
}

interface Position {
  x: number;
  y: number;
}

interface Fixtures {
  site: Site;
  sharePreview: (target: string) => Promise<Preview>;
  workFolder: string;
}

export interface WorkerOptions {
  // "shared": the app goes through `team-grab <port>`. "installed": the package is
  // part of its build, and comments live on a server at another address.
  mode: "shared" | "installed";
}

interface WorkerFixtures extends WorkerOptions {
  projectLink: string;
}

const createCliRunner =
  (directory: string): Preview["runCli"] =>
  async (...cliArguments) => {
    const { stdout } = await runFile(process.execPath, [cliPath, ...cliArguments], {
      cwd: directory,
      env: { ...process.env, TEAM_GRAB_HOME: path.join(directory, "state") },
    });
    return stdout;
  };

const serveSite = async (
  directory: string,
  transform: (contents: string) => string,
): Promise<StaticServer> => {
  let pageHeaders: Record<string, string> = {};
  const addedPages = new Map<string, string>();
  const server = http.createServer((request, response) => {
    const [pathname] = (request.url ?? "/").split("?");
    const addedPage = addedPages.get(pathname);
    if (addedPage) {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(addedPage);
      return;
    }
    const filePath = path.join(directory, pathname === "/" ? "index.html" : pathname);
    if (!fs.existsSync(filePath)) {
      response.writeHead(404);
      response.end();
      return;
    }
    const contentType = filePath.endsWith(".js") ? "text/javascript" : "text/html";
    response.writeHead(200, { "content-type": `${contentType}; charset=utf-8`, ...pageHeaders });
    response.end(transform(fs.readFileSync(filePath, "utf8")));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return {
    port,
    controls: {
      setPageHeaders: (headers) => {
        pageHeaders = headers;
      },
      addPage: (pathname, html) => addedPages.set(pathname, html),
    },
    stop: () => {
      server.closeAllConnections();
      server.close();
    },
  };
};

export const test = baseTest.extend<Fixtures, WorkerFixtures>({
  mode: ["shared", { option: true, scope: "worker" }],

  projectLink: [
    async ({ mode }, use) => {
      if (mode === "shared") {
        await use("");
        return;
      }
      const overlaySource = fs.readFileSync(overlayPath, "utf8");
      const { projectLink, stop } = await startCommentServer({ overlaySource });
      await use(projectLink);
      await stop();
    },
    { scope: "worker" },
  ],

  workFolder: async ({ baseURL: _baseURL }, use) => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "team-grab-e2e-"));
    await use(directory);
    fs.rmSync(directory, { recursive: true, force: true });
  },

  sharePreview: async ({ workFolder }, use) => {
    const cleanups: Array<() => void> = [];
    await use(async (target) => {
      const directory = fs.mkdtempSync(path.join(workFolder, "app-"));
      const cli = spawn(process.execPath, [cliPath, target, "--no-tunnel"], {
        cwd: directory,
        env: { ...process.env, TEAM_GRAB_HOME: path.join(directory, "state") },
      });
      cleanups.push(() => cli.kill());
      const [output] = await once(cli.stdout, "data");
      const url = /http:\/\/localhost:\d+/.exec(String(output))?.[0] ?? "";
      return { url, endpoint: `${url}/__team-grab`, runCli: createCliRunner(directory) };
    });
    for (const cleanup of cleanups) cleanup();
  },

  site: async ({ mode, projectLink, sharePreview, workFolder }, use) => {
    if (mode === "shared") {
      const server = await serveSite(siteDirectory, (contents) => contents);
      const preview = await sharePreview(String(server.port));
      await use({ ...preview, ...server.controls });
      server.stop();
      return;
    }

    const branch = `fix-nav-${randomUUID()}`;
    execFileSync("git", ["init", "--quiet", "--initial-branch", branch], { cwd: workFolder });
    fs.writeFileSync(
      path.join(workFolder, "team-grab.json"),
      JSON.stringify({ server: projectLink }),
    );
    const previewLink = getPreviewLink(projectLink, branch);
    const builtSiteDirectory = process.env[BUILT_SITE_VARIABLE] ?? "";
    const server = await serveSite(builtSiteDirectory, (contents) =>
      contents
        .replaceAll(getPreviewLink(PROJECT_LINK_PLACEHOLDER, BRANCH_PLACEHOLDER), previewLink)
        .replaceAll(BRANCH_PLACEHOLDER, branch),
    );
    await use({
      url: `http://localhost:${server.port}`,
      endpoint: `${previewLink}/${branch}`,
      runCli: createCliRunner(workFolder),
      ...server.controls,
    });
    server.stop();
  },
});

export { expect } from "@playwright/test";

export const getPin = (page: Page, number: number): Locator =>
  page.locator(`[data-team-grab-pin="${number}"]`);

export const getInput = (page: Page): Locator => page.locator("[data-team-grab-input]");

export const openPreview = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  // The toolbar fades in after half a second and ignores clicks until then.
  await page.locator("[data-react-grab-toolbar].pointer-events-auto").waitFor();
};

export const pickElement = async (page: Page, selector: string): Promise<Position> => {
  const isTouch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const toggle = page.locator("[data-react-grab-toolbar-toggle]");
  const element = page.locator(selector);
  await element.scrollIntoViewIfNeeded();
  const bounds = await element.boundingBox();
  if (!bounds) throw new Error(`${selector} is not on screen`);
  // On the words: React Grab reads a click past the end of a line as meaning
  // whatever is behind the text.
  const x = bounds.x + Math.min(PICK_OFFSET_PX, bounds.width / 2);
  const y = bounds.y + bounds.height / 2;
  // By coordinates: while selecting, a shield covers the page on purpose.
  if (isTouch) {
    await toggle.tap();
    await page.touchscreen.tap(x, y);
  } else {
    await toggle.click();
    await page.mouse.click(x, y);
  }
  return { x, y };
};

export const postComment = async (page: Page, selector: string, text: string): Promise<void> => {
  await pickElement(page, selector);
  await getInput(page).fill(text);
  await page.locator("[data-team-grab-submit]").click();
  await getInput(page).waitFor({ state: "detached" });
};
