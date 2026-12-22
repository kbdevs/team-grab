import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { getPreviewLink } from "../src/project/get-preview-link.js";
import {
  expect,
  getInput,
  getPin,
  openPreview,
  pickElement,
  postComment,
  test,
} from "./fixtures.js";

test("an agent finds the comments from the branch, or from the preview's link", async ({
  page,
  site,
  workFolder,
}) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "Shorter, please");
  expect(await site.runCli("comments")).toContain("> Shorter, please");

  const branch = decodeURIComponent(site.endpoint.split("/").at(-1) ?? "");
  execFileSync("git", ["symbolic-ref", "HEAD", "refs/heads/something-else"], { cwd: workFolder });
  const otherBranchGuide = await site.runCli("comments");
  expect(otherBranchGuide).toContain("# 0 comments to work on");
  expect(otherBranchGuide).toContain(`comments --branch ${branch}`);

  const linkGuide = await site.runCli("comments", `${site.url}/cart.html`);
  expect(linkGuide).toContain("> Shorter, please");
  expect(linkGuide).toContain(`--branch ${branch} resolve 1`);
  await page.request.post(`${site.endpoint}/comments`, {
    data: { text: "Left on a deployment that is gone", page: "/" },
    headers: { origin: "http://localhost:9" },
  });
  expect(await site.runCli("comments", "http://localhost:9")).toContain("> Left on a deployment");
  await site.runCli("resolve", "1", "Cut it in half", "--branch", branch);
  await expect(getPin(page, 1)).toBeHidden();
});

test("an agent at the top of a monorepo finds the app further down", async ({
  page,
  site,
  workFolder,
}) => {
  const appDirectory = path.join(workFolder, "apps/web");
  fs.mkdirSync(appDirectory, { recursive: true });
  fs.renameSync(path.join(workFolder, "tag-team.json"), path.join(appDirectory, "tag-team.json"));
  execFileSync("git", ["add", "apps"], { cwd: workFolder });
  await openPreview(page, site.url);
  await postComment(page, "#title", "From the top");
  expect(await site.runCli("comments")).toContain("> From the top");
});

test("explains what is wrong when a link or a branch has no comments", async ({ site }) => {
  const getError = async (...cliArguments: string[]): Promise<string> => {
    const failure = await site.runCli(...cliArguments).catch((error) => error);
    expect(failure.code).toBe(1);
    expect(failure.stderr).not.toContain("    at ");
    return failure.stderr;
  };
  expect(await getError("comments", site.url)).toContain(
    `Nobody has commented on ${site.url} yet.`,
  );
  expect(await getError("resolve", "4")).toContain("There is no comment 4.");
  expect(await getError("comments", "--local")).toContain("nothing has been shared from it");
});

test("says so when the site's security policy blocks the comment server", async ({
  page,
  site,
}) => {
  const { origin } = new URL(site.endpoint);
  const policy = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'";
  site.setPageHeaders({ "content-security-policy": policy });
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await getInput(page).fill("Can anyone hear me?");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText(`Add ${origin} to its connect-src`);

  site.setPageHeaders({ "content-security-policy": `${policy}; connect-src ${origin}` });
  await openPreview(page, site.url);
  await postComment(page, "#title", "Loud and clear");
  await expect(getPin(page, 1)).toBeVisible();
});

test("a preview's build stays quiet if it ends up on another address, like the live site", async ({
  page,
  site,
}) => {
  const commentRequests: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith(new URL(site.endpoint).origin)) {
      commentRequests.push(request.url());
    }
  });
  const overlayLoaded = page.waitForResponse(/overlay.*\.js/);
  await page.goto(site.url.replace("localhost", "127.0.0.1"));
  await overlayLoaded;
  // Longer than the button takes to appear on a preview.
  await page.waitForTimeout(1_500);
  await expect(page.locator("[data-react-grab-toolbar]")).toHaveCount(0);
  await expect(page.locator("[data-tag-team]")).toHaveCount(0);
  expect(commentRequests).toEqual([]);
});

test("asks less often once nobody is using the page, and right away when they're back", async ({
  page,
  site,
}) => {
  let requestCount = 0;
  page.on("request", (request) => {
    if (request.url().startsWith(site.endpoint) && request.method() === "GET") requestCount += 1;
  });
  const countDuring = async (seconds: number): Promise<number> => {
    requestCount = 0;
    for (let elapsed = 0; elapsed < seconds; elapsed += 1) {
      await page.clock.runFor(1_000);
      // Lets the answer in, which is what schedules the next request.
      await page.evaluate(() => fetch("/").then((response) => response.text()));
    }
    return requestCount;
  };

  await page.clock.install();
  await page.goto(site.url);
  await expect.poll(() => requestCount).toBeGreaterThan(0);
  expect(await countDuring(30)).toBeGreaterThanOrEqual(8);
  await countDuring(40);
  expect(await countDuring(60)).toBeLessThanOrEqual(5);
  requestCount = 0;
  await page.mouse.move(200, 200);
  await expect.poll(() => requestCount).toBe(1);
});

test("a script tag from the comment server does the same for sites without a build", async ({
  page,
  site,
  projectLink,
}) => {
  site.addPage(
    "/plain.html",
    `<!doctype html><h1 id="title">Plain page</h1><script async src="${getPreviewLink(projectLink, "")}/tag-team.js"></script>`,
  );
  await openPreview(page, `${site.url}/plain.html`);
  await postComment(page, "#title", "No build needed");
  await expect(getPin(page, 1)).toBeVisible();
  expect(await site.runCli("comments", `${site.url}/plain.html`)).toContain("> No build needed");
});
