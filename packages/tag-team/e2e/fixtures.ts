import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { test as baseTest, type Locator, type Page } from "@playwright/test";

const packageDirectory = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cliPath = path.join(packageDirectory, "dist/cli.js");
const siteDirectory = path.join(packageDirectory, "e2e/site");
const runFile = promisify(execFile);

interface SharedPreview {
  url: string;
  // Runs the command line the way an agent does: another process, same folder.
  runCli: (...cliArguments: string[]) => Promise<string>;
}

interface SharedSite extends SharedPreview {
  setPageHeaders: (headers: Record<string, string>) => void;
}

interface Position {
  x: number;
  y: number;
}

interface Fixtures {
  site: SharedSite;
  sharePreview: (target: string) => Promise<SharedPreview>;
}

export const test = baseTest.extend<Fixtures>({
  sharePreview: async ({ baseURL: _baseURL }, use) => {
    const cleanups: Array<() => void> = [];
    await use(async (target) => {
      const directory = fs.mkdtempSync(path.join(os.tmpdir(), "tag-team-e2e-"));
      const environment = { ...process.env, TAG_TEAM_HOME: path.join(directory, "state") };
      const options = { cwd: directory, env: environment };
      const cli = spawn(process.execPath, [cliPath, target, "--no-tunnel"], options);
      cleanups.push(() => {
        cli.kill();
        fs.rmSync(directory, { recursive: true, force: true });
      });
      const [output] = await once(cli.stdout, "data");
      const url = /http:\/\/localhost:\d+/.exec(String(output))?.[0] ?? "";
      return {
        url,
        runCli: async (...cliArguments) => {
          const result = await runFile(process.execPath, [cliPath, ...cliArguments], options);
          return result.stdout;
        },
      };
    });
    for (const cleanup of cleanups) cleanup();
  },

  site: async ({ sharePreview }, use) => {
    let pageHeaders: Record<string, string> = {};
    const server = http.createServer((request, response) => {
      const [pathname] = (request.url ?? "/").split("?");
      const filePath = path.join(siteDirectory, pathname === "/" ? "index.html" : pathname);
      if (!fs.existsSync(filePath)) {
        response.writeHead(404);
        response.end();
        return;
      }
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", ...pageHeaders });
      response.end(fs.readFileSync(filePath));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address() as AddressInfo;
    const preview = await sharePreview(String(port));
    await use({
      ...preview,
      setPageHeaders: (headers) => {
        pageHeaders = headers;
      },
    });
    server.closeAllConnections();
    server.close();
  },
});

export { expect } from "@playwright/test";

export const getPin = (page: Page, number: number): Locator =>
  page.locator(`[data-tag-team-pin="${number}"]`);

export const getInput = (page: Page): Locator => page.locator("[data-tag-team-input]");

export const openPreview = async (page: Page, url: string): Promise<void> => {
  await page.goto(url);
  // The toolbar fades in after half a second and ignores clicks until then.
  await page.locator("[data-react-grab-toolbar].pointer-events-auto").waitFor();
};

const PICK_OFFSET_PX = 30;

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
  await page.locator("[data-tag-team-submit]").click();
  await getInput(page).waitFor({ state: "detached" });
};
