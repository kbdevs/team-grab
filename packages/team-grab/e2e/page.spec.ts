import { expect, getPin, openPreview, pickElement, postComment, test } from "./fixtures.js";

test("leaves the page as the server sent it", async ({ page, site }) => {
  await openPreview(page, site.url);
  await expect(page.locator("script[src*='__team-grab']")).toHaveCount(0);
  await postComment(page, "#cart", "Close to the edge");
  await expect(getPin(page, 1)).toBeVisible();
  const sidewaysScroll = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sidewaysScroll).toBe(0);
});

test("comes back after the app replaces everything on the page", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "Still here");
  await page.evaluate(() => {
    document.body.innerHTML = '<h1 id="title">Rendered again</h1>';
  });
  await expect(getPin(page, 1)).toBeVisible();
});

test("a pin points at the exact spot that was clicked", async ({ page, site }) => {
  await openPreview(page, site.url);
  const position = await pickElement(page, "#title");
  await page.keyboard.type("Right here");
  await page.keyboard.press("Enter");
  const bounds = await getPin(page, 1).boundingBox();
  expect(bounds?.x).toBeCloseTo(position.x, 0);
  expect((bounds?.y ?? 0) + (bounds?.height ?? 0)).toBeCloseTo(position.y, 0);
});

test("pins stay on their element while everything around them scrolls", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#cart", "In the sticky header");
  await postComment(page, "#row-2", "In a scrolling list");

  const getDistance = async (selector: string, number: number): Promise<number> => {
    const elementBounds = await page.locator(selector).boundingBox();
    const pinBounds = await getPin(page, number).boundingBox();
    return (pinBounds?.y ?? Infinity) + (pinBounds?.height ?? 0) - (elementBounds?.y ?? 0);
  };
  const headerDistance = await getDistance("#cart", 1);
  const rowDistance = await getDistance("#row-2", 2);

  await page.mouse.move(5, 400);
  await page.mouse.wheel(0, 120);
  // At the very top a pin sits a few pixels low so the page edge doesn't cut it.
  await expect
    .poll(async () => Math.abs((await getDistance("#cart", 1)) - headerDistance))
    .toBeLessThanOrEqual(4);
  await expect.poll(() => getDistance("#row-2", 2)).toBeCloseTo(rowDistance, 0);

  await page.locator(".rows").evaluate((element) => element.scrollTo(0, 300));
  await expect(getPin(page, 2)).toBeHidden();
  await page.locator(".rows").evaluate((element) => element.scrollTo(0, 0));
  await expect(getPin(page, 2)).toBeVisible();
});

test("pins hide with their element and come back with it", async ({ page, site }) => {
  await openPreview(page, site.url);
  await page.locator("#details").evaluate((element) => element.removeAttribute("hidden"));
  await postComment(page, "#details", "Say millimetres");
  await expect(getPin(page, 1)).toBeVisible();
  await page.locator("#details").evaluate((element) => element.setAttribute("hidden", ""));
  await expect(getPin(page, 1)).toBeHidden();
  await page.locator("#details").evaluate((element) => element.removeAttribute("hidden"));
  await expect(getPin(page, 1)).toBeVisible();
});

test("pins follow the app when it changes page without reloading", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "On the home page");
  await page.evaluate(() => history.pushState({}, "", "/somewhere-else"));
  await expect(getPin(page, 1)).toBeHidden();
  await page.evaluate(() => history.back());
  await expect(getPin(page, 1)).toBeVisible();
});

test("comments on the same spot don't hide each other", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "First");
  await postComment(page, "#title", "Second");
  await expect(getPin(page, 2)).toBeVisible();
  const [firstBounds, secondBounds] = await Promise.all([
    getPin(page, 1).boundingBox(),
    getPin(page, 2).boundingBox(),
  ]);
  expect(Math.abs((secondBounds?.y ?? 0) - (firstBounds?.y ?? 0))).toBeGreaterThanOrEqual(23);
});

test("works on a page with a strict content security policy", async ({ mode, page, site }) => {
  test.skip(mode === "installed", "The site sets its own policy; see installed.spec.ts");
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) violations.push(message.text());
  });
  site.setPageHeaders({
    "content-security-policy":
      "default-src 'none'; script-src 'nonce-page'; style-src 'nonce-page'; img-src 'self'",
  });
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await expect(page.locator("[data-team-grab-card]")).toHaveCSS("width", "288px");
  await page.keyboard.type("Posted under a strict policy");
  await page.keyboard.press("Enter");
  await expect(getPin(page, 1)).toBeVisible();
  // The page's own inline style and script have no nonce and stay blocked.
  expect(violations.filter((text) => text.includes("__team-grab"))).toEqual([]);
});

test("never tells react-grab.com about the preview", async ({ page, site }) => {
  const outsideRequests: string[] = [];
  page.on("request", (request) => {
    const isExpected = [site.url, site.endpoint].some((url) => request.url().startsWith(url));
    if (!isExpected) outsideRequests.push(request.url());
  });
  await openPreview(page, site.url);
  await postComment(page, "#title", "Private");
  expect(outsideRequests).toEqual([]);
});

test("stays out of a browser that a script is driving, like in end-to-end tests", async ({
  browser,
  site,
}) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  const overlayLoaded = page.waitForResponse(/overlay.*\.js/);
  await page.goto(site.url);
  await overlayLoaded;
  // Longer than the button takes to appear for a person.
  await page.waitForTimeout(1_500);
  await expect(page.locator("[data-react-grab-toolbar], [data-team-grab]")).toHaveCount(0);
  await context.close();
});
