import {
  expect,
  getInput,
  getPin,
  openPreview,
  pickElement,
  postComment,
  test,
} from "./fixtures.js";

const LIST_BUTTON = "[data-react-grab-toolbar-action='team-grab-comments']";

test("a comment goes from one visitor to everyone, to the agent, and back resolved", async ({
  browser,
  page,
  site,
}) => {
  test.slow(true, "Goes back and forth, and waits for the other visitor's page each time");
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await Promise.all([openPreview(page, site.url), openPreview(otherPage, site.url)]);

  await pickElement(page, ".buy");
  await getInput(page).fill("Use the brighter green from the logo");
  await page.locator("[data-team-grab-name]").fill("Maya");
  await page.keyboard.press("Enter");
  await expect(getPin(page, 1)).toBeVisible();
  await expect(getPin(otherPage, 1)).toBeVisible();

  const guide = await site.runCli("comments");
  expect(guide).toContain("# 1 comment to work on");
  expect(guide).toContain("> Use the brighter green from the logo");
  expect(guide).toContain('<a class="buy" href="/cart.html">Add to cart</a>');

  await getPin(page, 1).click();
  await site.runCli("reply", "1", "The logo has two. Which one?");
  const thread = page.locator("[data-team-grab-messages]");
  await expect(thread).toContainText("The logo has two. Which one?");
  expect(await site.runCli("comments")).toContain("# Waiting for a reviewer to answer");

  await getInput(page).fill("The lighter one");
  await page.keyboard.press("Enter");
  await expect(thread).toContainText("The lighter one");
  expect(await site.runCli("comments")).toContain("# 1 comment to work on");

  await site.runCli("resolve", "1", "Buy button is #22c55e now");
  await expect(getPin(otherPage, 1)).toBeHidden();
  await otherPage.locator(LIST_BUTTON).click();
  await otherPage.locator("[data-team-grab-tab='resolved']").click();
  await expect(otherPage.locator("[data-team-grab-row='1']")).toContainText(
    "Agent: Buy button is #22c55e now",
  );
  expect(await site.runCli("comments")).toContain("# 0 comments to work on");
  await otherContext.close();
});

test("clicking a link to comment on it doesn't follow it", async ({ page, site }) => {
  await openPreview(page, site.url);
  await pickElement(page, ".buy");
  await expect(getInput(page)).toBeFocused();
  expect(new URL(page.url()).pathname).toBe("/");
  await page.keyboard.press("Escape");
  await page.locator(".buy").click();
  await expect(page).toHaveURL(/cart\.html$/);
});

test("typing and clicking in a comment stays out of the app", async ({ page, site }) => {
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await page.evaluate(() => Reflect.set(window, "appEvents", []));
  await getInput(page).click();
  await page.keyboard.type("Press c or / for shortcuts");
  await page.locator("[data-team-grab-submit]").click();
  await getPin(page, 1).click();
  expect(await page.evaluate(() => Reflect.get(window, "appEvents"))).toEqual([]);
});

test("a new comment arriving doesn't disturb a half-written reply", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "First");
  await getPin(page, 1).click();
  await getInput(page).fill("Still writing this");
  await page.request.post(`${site.endpoint}/comments`, {
    data: { text: "Second", page: "/", elements: [{ context: "", text: "", selector: "#intro" }] },
  });
  await expect(getPin(page, 2)).toBeVisible();
  await expect(getInput(page)).toHaveValue("Still writing this");
  await expect(getInput(page)).toBeFocused();
});

test("a failed post keeps the text and goes through on retry", async ({ page, site }) => {
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await getInput(page).fill("Don't lose this");
  await page.route(`${site.endpoint}/comments`, (route) => route.abort());
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Check your connection and try again");
  await expect(getInput(page)).toHaveValue("Don't lose this");

  await page.unroute(`${site.endpoint}/comments`);
  await page.keyboard.press("Enter");
  await expect(getPin(page, 1)).toBeVisible();
});

test("a stray click keeps a draft open, and Escape keeps its text for next time", async ({
  page,
  site,
}) => {
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await page.mouse.click(5, 400);
  await expect(getInput(page)).toBeHidden();

  await pickElement(page, "#title");
  await getInput(page).fill("Wrong element");
  await page.mouse.click(5, 400);
  await expect(getInput(page)).toHaveValue("Wrong element");
  await page.keyboard.press("Escape");
  await expect(getInput(page)).toBeHidden();
  await pickElement(page, "#intro");
  await expect(getInput(page)).toHaveValue("Wrong element");
});

test("a reload in the middle of a sentence keeps the sentence", async ({ page, site }) => {
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await getInput(page).fill("The agent just reloaded my");
  await openPreview(page, site.url);
  await pickElement(page, "#title");
  await expect(getInput(page)).toHaveValue("The agent just reloaded my");
  await page.locator("[data-team-grab-submit]").click();
  await expect(getPin(page, 1)).toBeVisible();
  await pickElement(page, "#intro");
  await expect(getInput(page)).toHaveValue("");
});

test("the page replacing an element doesn't move the comment being written about it", async ({
  page,
  site,
}) => {
  await openPreview(page, site.url);
  await pickElement(page, ".buy");
  await getInput(page).fill("Half a tho");
  const card = page.locator("[data-team-grab-card]");
  await expect(card).toHaveCSS("position", "absolute");
  const getPosition = () => card.evaluate((element) => getComputedStyle(element).translate);
  const positionBefore = await getPosition();
  await page.locator(".buy").evaluate((element) => element.replaceWith(element.cloneNode(true)));
  await page.keyboard.type("ught");
  await expect(getInput(page)).toHaveValue("Half a thought");
  expect(await getPosition()).toBe(positionBefore);
  await page.keyboard.press("Enter");
  await expect(getPin(page, 1)).toBeVisible();
});

for (const trapEvent of ["focusin", "focusout"]) {
  test(`can comment on a dialog that traps focus with ${trapEvent}`, async ({ page, site }) => {
    await openPreview(page, site.url);
    await page.evaluate((eventName) => {
      const dialog = document.createElement("div");
      dialog.style.cssText = "position:fixed;inset:200px 300px;background:white;padding:24px";
      dialog.innerHTML = '<h2 id="dialog-title">Confirm order</h2><input id="dialog-input" />';
      document.body.append(dialog);
      const input = dialog.querySelector("input");
      input?.focus();
      const pullFocusBack = (event: FocusEvent): void => {
        const nextElement = event.type === "focusin" ? event.target : event.relatedTarget;
        if (nextElement instanceof Node && !dialog.contains(nextElement)) input?.focus();
      };
      document.addEventListener(eventName as "focusin", pullFocusBack, true);
    }, trapEvent);
    await pickElement(page, "#dialog-title");
    await page.keyboard.type("Say what happens next");
    await expect(getInput(page)).toHaveValue("Say what happens next");
    await expect(page.locator("#dialog-input")).toHaveValue("");
  });
}

test("the list opens a comment on the page it was left on", async ({ page, site }) => {
  await openPreview(page, `${site.url}/cart.html`);
  await postComment(page, "#checkout", "Should say Pay now");
  await openPreview(page, site.url);
  await expect(getPin(page, 1)).toBeHidden();

  await page.locator(LIST_BUTTON).click();
  await expect(page.locator("[data-team-grab-row='1']")).toContainText("/cart.html");
  await page.locator("[data-team-grab-row='1']").click();
  await expect(page).toHaveURL(/cart\.html$/);
  await expect(page.locator("[data-team-grab-card]")).toContainText("Should say Pay now");
  await expect(getPin(page, 1)).toHaveAttribute("aria-expanded", "true");
});

test("a comment survives its element disappearing", async ({ page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#intro", "Shorten this");
  await page.locator("#intro").evaluate((element) => element.remove());
  await expect(getPin(page, 1)).toBeHidden();
  await page.locator(LIST_BUTTON).click();
  await page.locator("[data-team-grab-row='1']").click();
  const card = page.locator("[data-team-grab-card]");
  await expect(card).toContainText("Shorten this");
  await expect(card).toContainText("has changed or is hidden");
  await expect(card).toBeInViewport({ ratio: 1 });
});

test("only the person who wrote a comment can delete it", async ({ browser, page, site }) => {
  await openPreview(page, site.url);
  await postComment(page, "#title", "Never mind");
  const otherContext = await browser.newContext();
  const otherPage = await otherContext.newPage();
  await openPreview(otherPage, site.url);
  await getPin(otherPage, 1).click();
  await expect(otherPage.locator("[data-team-grab-resolve]")).toBeVisible();
  await expect(otherPage.locator("[data-team-grab-delete]")).toBeHidden();

  await getPin(page, 1).click();
  await page.locator("[data-team-grab-delete]").click();
  await expect(getPin(page, 1)).toBeHidden();
  await expect(getPin(otherPage, 1)).toBeHidden();
  await otherContext.close();
});

test("copies a prompt an agent can act on from any machine", async ({
  browserName,
  page,
  site,
}) => {
  test.skip(browserName !== "chromium", "Only Chromium lets a test read the clipboard");
  await openPreview(page, site.url);
  await postComment(page, "#title", "Too shouty");
  await page.locator(LIST_BUTTON).click();
  await page.locator("[data-team-grab-copy]").click();
  const copiedText = await page.evaluate(() => navigator.clipboard.readText());
  expect(copiedText).toContain("> Too shouty");
  expect(copiedText).toContain(`curl -sS ${site.endpoint}/comments/1/resolve`);
});

test("works by keyboard, with visible focus", async ({ browserName, page, site }) => {
  test.skip(browserName === "webkit", "Safari only tabs to buttons when that's turned on");
  await openPreview(page, site.url);
  await postComment(page, "#title", "Keyboard user");
  await getPin(page, 1).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(getPin(page, 1)).toBeFocused();
  await expect(getPin(page, 1)).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-team-grab-card]")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(getInput(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-team-grab-card]")).toBeHidden();
  await expect(getPin(page, 1)).toBeFocused();
});
